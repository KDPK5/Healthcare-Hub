const express = require('express');
const crypto = require('crypto');
const db = require('../db/pool');
const { requireAuth, requireAnyPerm, requireWritable, checkFourEyes } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');

const router = express.Router();
router.use(requireAuth);

function diffDaysInclusive(a, b) {
  const d1 = Date.parse(String(a).slice(0, 10));
  const d2 = Date.parse(String(b).slice(0, 10));
  if (Number.isNaN(d1) || Number.isNaN(d2)) return 1;
  return Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
}

/* ---------- Leave Types & Balances ---------- */
router.get('/leave-types', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, code, name, paid, deducts_balance AS "countsAgainstBalance", TRUE AS system, TRUE AS active, color
         FROM leave_types WHERE org_id = $1 ORDER BY code ASC`,
      [req.user.orgId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/leave-types', requireWritable, requireAnyPerm(['staff.leave.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.code || !b.name) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'code and name are required' });
    const id = `lt-${String(b.code).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    await db.query(
      `INSERT INTO leave_types (id, org_id, code, name, paid, deducts_balance, color)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
      [id, req.user.orgId, String(b.code).toUpperCase(), b.name, b.paid !== false, b.countsAgainstBalance !== false, b.color || '#00d9ff']
    );
    res.status(201).json({ id, code: String(b.code).toUpperCase(), name: b.name });
  } catch (err) {
    next(err);
  }
});

router.get('/leave-balances', async (req, res, next) => {
  try {
    const leaveYear = Number(req.query.leaveYear || 2026);
    const reqSid = req.query.staffId === 'ME' ? (req.user.staffId || req.user.id) : req.query.staffId;
    const isMgr = req.user.perms.includes('staff.leave.manage') || req.user.role === 'aud' || req.user.role === 'rm' || req.user.role === 'dir';
    const filterSid = reqSid || (!isMgr ? (req.user.staffId || req.user.id) : null);

    const staffRes = await db.query(
      filterSid
        ? `SELECT s.id, s.staff_no, s.name, COALESCE(e.entitlement_hours, 210) AS ent_h, COALESCE(e.carried_over_hours, 0) AS co_h
             FROM staff_members s
             LEFT JOIN leave_entitlements e ON e.org_id = s.org_id AND e.staff_id = s.id AND e.leave_year = $2
            WHERE s.org_id = $1 AND s.id = $3 ORDER BY s.id ASC`
        : `SELECT s.id, s.staff_no, s.name, COALESCE(e.entitlement_hours, 210) AS ent_h, COALESCE(e.carried_over_hours, 0) AS co_h
             FROM staff_members s
             LEFT JOIN leave_entitlements e ON e.org_id = s.org_id AND e.staff_id = s.id AND e.leave_year = $2
            WHERE s.org_id = $1 ORDER BY s.id ASC`,
      filterSid ? [req.user.orgId, leaveYear, filterSid] : [req.user.orgId, leaveYear]
    );
    const reqRes = await db.query(
      `SELECT lr.staff_id, lr.status, lr.hours, lt.code
         FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
        WHERE lr.org_id = $1`,
      [req.user.orgId]
    );

    const data = staffRes.rows.map((s) => {
      const entitledDays = Math.round((Number(s.ent_h) + Number(s.co_h)) / 7.5);
      let usedH = 0;
      let pendH = 0;
      let sickH = 0;
      for (const r of reqRes.rows) {
        if (r.staff_id !== s.id) continue;
        if (r.code === 'SICK' && r.status === 'APPROVED') sickH += Number(r.hours || 0);
        if (r.code === 'AL' || r.code === 'ANNUAL') {
          if (r.status === 'APPROVED') usedH += Number(r.hours || 0);
          if (r.status === 'REQUESTED' || r.status === 'PENDING') pendH += Number(r.hours || 0);
        }
      }
      const usedDays = Math.round(usedH / 7.5);
      const pendingDays = Math.round(pendH / 7.5);
      return {
        staffId: s.id,
        staffNo: s.staff_no,
        displayName: s.name,
        leaveYear,
        startsOn: `${leaveYear}-04-01`,
        endsOn: `${leaveYear + 1}-03-31`,
        note: '',
        lines: [
          {
            typeCode: 'ANNUAL',
            typeName: 'Annual leave',
            countsAgainstBalance: true,
            entitledDays,
            usedDays,
            pendingDays,
            remainingDays: Math.max(0, entitledDays - usedDays - pendingDays)
          },
          {
            typeCode: 'SICK',
            typeName: 'Sickness',
            countsAgainstBalance: false,
            entitledDays: null,
            usedDays: Math.round(sickH / 7.5),
            pendingDays: 0,
            remainingDays: null
          }
        ]
      };
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

router.post('/leave-entitlements', requireWritable, requireAnyPerm(['staff.leave.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.staffId) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'staffId required' });
    const yr = Number(b.leaveYear || 2026);
    const days = Number(b.entitledDays ?? b.days ?? 28);
    const hours = Number(b.entitlementHours || days * 7.5);
    const carry = Number(b.carriedOverHours || 0);
    const id = `le-${b.staffId}-${yr}`;
    await db.query(
      `INSERT INTO leave_entitlements (id, org_id, staff_id, leave_year, entitlement_hours, carried_over_hours, updated_by, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (org_id, staff_id, leave_year)
       DO UPDATE SET entitlement_hours = EXCLUDED.entitlement_hours, carried_over_hours = EXCLUDED.carried_over_hours, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [id, req.user.orgId, b.staffId, yr, hours, carry, req.user.name]
    );
    res.json({ ok: true, id, staffId: b.staffId, leaveYear: yr, entitledDays: days, typeCode: b.typeCode || 'ANNUAL', entitlementHours: hours });
  } catch (err) {
    next(err);
  }
});

/* ---------- Leave Requests (Overlap Refusal, Balance Gate, Shift-Clash Lookup, Written Decline Reason) ---------- */
router.get('/leave-requests', async (req, res, next) => {
  try {
    const status = req.query.status || null;
    const reqSid = req.query.staffId === 'ME' ? (req.user.staffId || req.user.id) : req.query.staffId;
    const params = [req.user.orgId];
    let sql = `
      SELECT lr.*, lt.code AS type_code, lt.name AS type_name, lt.paid, lt.deducts_balance
        FROM leave_requests lr
        JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.org_id = $1`;
    if (status) {
      params.push(status);
      sql += ` AND lr.status = $${params.length}`;
    }
    if (reqSid) {
      params.push(reqSid);
      sql += ` AND lr.staff_id = $${params.length}`;
    }
    sql += ` ORDER BY lr.created_at DESC`;

    const { rows } = await db.query(sql, params);
    const rotaRes = await db.query(
      `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'rota'`,
      [req.user.orgId]
    );
    const rotaShifts = rotaRes.rows.map((r) => r.payload).filter(Boolean);

    const data = rows.map((r) => {
      const overlaps = rotaShifts
        .filter((sh) => {
          const crew = [].concat(sh.crew || [], sh.pid || [], sh.who || []);
          return crew.includes(r.staff_id) && sh.date >= r.start_date && sh.date <= r.end_date;
        })
        .map((sh) => String(sh.id));

      return {
        id: r.id,
        staffId: r.staff_id,
        staffNo: r.staff_id,
        displayName: r.staff_name,
        requestedBy: r.staff_id,
        typeCode: r.type_code === 'AL' ? 'ANNUAL' : r.type_code,
        typeName: r.type_name,
        paid: r.paid,
        countsAgainstBalance: r.deducts_balance,
        startsOn: r.start_date,
        endsOn: r.end_date,
        days: diffDaysInclusive(r.start_date, r.end_date),
        status: r.status,
        reason: r.reason,
        decidedBy: r.decided_by_name,
        decisionNote: r.decision_note,
        overlapsShiftIds: overlaps,
        createdAt: r.created_at
      };
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

router.post('/leave-requests', requireWritable, requireAnyPerm(['staff.leave.request', 'staff.leave.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const requestedSid = b.staffId && b.staffId !== 'ME' ? b.staffId : null;
    if (requestedSid && requestedSid !== req.user.staffId && !req.user.perms.includes('staff.leave.manage')) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Cannot file leave on behalf of another staff member' });
    }
    const staffId = requestedSid || req.user.staffId;
    if (!staffId) {
      return res.status(400).json({ code: 'STAFF_ID_REQUIRED', detail: 'No staff profile linked to account; specify staffId' });
    }
    const start = String(b.startsOn || b.startDate || '').slice(0, 10);
    const end = String(b.endsOn || b.endDate || start).slice(0, 10);
    if (!start) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'startsOn is required' });
    if (end < start) return res.status(400).json({ code: 'INVALID_DATES', detail: 'endsOn cannot be before startsOn' });

    // Refuse leave overlapping existing REQUESTED or APPROVED leave for same person (WF-22)
    const overlapRes = await db.query(
      `SELECT id, start_date, end_date FROM leave_requests
        WHERE org_id = $1 AND staff_id = $2
          AND status IN ('REQUESTED', 'APPROVED')
          AND start_date <= $4 AND end_date >= $3
        LIMIT 1`,
      [req.user.orgId, staffId, start, end]
    );
    if (overlapRes.rows.length) {
      return res.status(409).json({
        code: 'LEAVE_OVERLAP',
        detail: `Dates overlap existing leave request ${overlapRes.rows[0].id} (${overlapRes.rows[0].start_date} – ${overlapRes.rows[0].end_date})`
      });
    }

    const staffRes = await db.query(`SELECT name FROM staff_members WHERE org_id = $1 AND id = $2`, [req.user.orgId, staffId]);
    const staffName = staffRes.rows[0]?.name || req.user.name;

    const codeLookup = String(b.typeCode || 'AL').toUpperCase() === 'ANNUAL' ? 'AL' : String(b.typeCode || 'AL').toUpperCase();
    const ltRes = await db.query(
      `SELECT id FROM leave_types WHERE org_id = $1 AND (id = $2 OR code = $3) LIMIT 1`,
      [req.user.orgId, b.leaveTypeId || '', codeLookup]
    );
    const leaveTypeId = ltRes.rows[0]?.id || 'lt-al';
    const hours = Number(b.hours || diffDaysInclusive(start, end) * 7.5);
    const id = `lr-${crypto.randomUUID().slice(0, 8)}`;

    await db.query(
      `INSERT INTO leave_requests (id, org_id, staff_id, staff_name, leave_type_id, start_date, end_date, hours, reason, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'REQUESTED')`,
      [id, req.user.orgId, staffId, staffName, leaveTypeId, start, end, hours, b.reason || null]
    );

    res.status(201).json({ id, status: 'REQUESTED' });
  } catch (err) {
    next(err);
  }
});

router.post('/leave-requests/:id/:action(approve|reject|cancel)', requireWritable, async (req, res, next) => {
  try {
    const { id, action } = req.params;
    const note = String((req.body && req.body.note) || (req.body && req.body.reason) || '').trim();

    if (action !== 'cancel' && !req.user.perms.includes('staff.leave.manage')) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Requires staff.leave.manage to approve or reject leave' });
    }
    if (action === 'reject' && note.length < 3) {
      return res.status(400).json({ code: 'REASON_REQUIRED', detail: 'Declining leave requires a written reason (at least 3 characters)' });
    }

    const existing = await db.query(
      `SELECT lr.*, lt.deducts_balance
         FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
        WHERE lr.org_id = $1 AND lr.id = $2 LIMIT 1`,
      [req.user.orgId, id]
    );
    if (!existing.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Leave request not found' });
    const lr = existing.rows[0];

    if (action === 'approve') {
      if (lr.staff_id === req.user.staffId) {
        return res.status(403).json({ code: 'FOUR_EYES_REQUIRED', detail: 'Staff cannot approve their own leave request' });
      }
      if (lr.deducts_balance) {
        const entRes = await db.query(
          `SELECT COALESCE(entitlement_hours, 210) + COALESCE(carried_over_hours, 0) AS total_h
             FROM leave_entitlements WHERE org_id = $1 AND staff_id = $2 ORDER BY leave_year DESC LIMIT 1`,
          [req.user.orgId, lr.staff_id]
        );
        const totalHours = Number(entRes.rows[0]?.total_h || 210);
        const usedRes = await db.query(
          `SELECT COALESCE(SUM(hours), 0) AS used_h
             FROM leave_requests lr2 JOIN leave_types lt2 ON lt2.id = lr2.leave_type_id
            WHERE lr2.org_id = $1 AND lr2.staff_id = $2 AND lr2.status = 'APPROVED' AND lt2.deducts_balance = TRUE`,
          [req.user.orgId, lr.staff_id]
        );
        const remainingHours = totalHours - Number(usedRes.rows[0]?.used_h || 0);
        if (Number(lr.hours || 0) > remainingHours) {
          return res.status(422).json({
            code: 'INSUFFICIENT_LEAVE_BALANCE',
            detail: `Insufficient annual leave balance (${remainingHours.toFixed(1)}h left, requested ${Number(lr.hours).toFixed(1)}h)`
          });
        }
      }
    }

    const nextStatus = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'CANCELLED';
    await db.query(
      `UPDATE leave_requests
          SET status = $1, decided_by_id = $2, decided_by_name = $3, decision_note = $4, decided_at = NOW()
        WHERE org_id = $5 AND id = $6`,
      [nextStatus, req.user.id, req.user.name, note || null, req.user.orgId, id]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `${nextStatus} leave request ${id} (${lr.staff_name})`,
      recordRef: id
    });
    res.json({ ok: true, id, status: nextStatus });
  } catch (err) {
    next(err);
  }
});

/* ---------- Absence Reports & Return to Work (WF-15) ---------- */
router.get('/absence-reports', requireAnyPerm(['staff.leave.manage', 'staff.health.view', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT a.*, s.job_role AS staff_role
         FROM absence_reports a
         LEFT JOIN staff_members s ON s.id = a.staff_id
        WHERE a.org_id = $1 ORDER BY a.created_at DESC`,
      [req.user.orgId]
    );
    res.json({
      data: rows.map((r) => ({
        id: r.id,
        staff: { id: r.staff_id, staffNo: r.staff_id, displayName: r.staff_name, role: r.staff_role || '' },
        firstDay: r.start_date,
        expectedBack: r.expected_return,
        category: String(r.absence_type || 'ILLNESS').toUpperCase(),
        status: r.rtw_at ? 'CLOSED' : r.acknowledged ? 'ACKNOWLEDGED' : 'REPORTED',
        rtwBy: r.rtw_by || null,
        rtwAt: r.rtw_at || null,
        phasedReturnUntil: r.phased_return_until || null,
        futureShiftsFlagged: r.acknowledged ? 0 : 1
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.post('/absence-reports/:id/acknowledge', requireWritable, requireAnyPerm(['staff.leave.manage', 'staff.health.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE absence_reports SET acknowledged = TRUE, acknowledged_by = $1, acknowledged_at = NOW()
        WHERE org_id = $2 AND id = $3 RETURNING *`,
      [req.user.name, req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Absence report not found' });
    res.json({ ok: true, id: rows[0].id, status: 'ACKNOWLEDGED' });
  } catch (err) {
    next(err);
  }
});

router.post('/absence-reports/:id/return-to-work', requireWritable, requireAnyPerm(['staff.leave.manage', 'staff.health.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const { rows } = await db.query(
      `UPDATE absence_reports
          SET acknowledged = TRUE, rtw_by = $1, rtw_at = NOW(), rtw_notes = $2, phased_return_until = $3
        WHERE org_id = $4 AND id = $5 RETURNING *`,
      [req.user.name, b.notes || 'Return-to-work interview completed', b.phasedReturnUntil || null, req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Absence report not found' });
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Recorded return-to-work interview for absence ${req.params.id}`,
      recordRef: rows[0].staff_id
    });
    res.json({ ok: true, id: rows[0].id, status: 'CLOSED', rtwBy: req.user.name });
  } catch (err) {
    next(err);
  }
});

router.get('/staff/me/absence-reports', async (req, res, next) => {
  try {
    const staffId = req.user.staffId || req.user.id;
    const { rows } = await db.query(
      `SELECT id, start_date AS "firstDay", expected_return AS "expectedBack", absence_type AS category, acknowledged, rtw_at AS "rtwAt"
         FROM absence_reports WHERE org_id = $1 AND staff_id = $2 ORDER BY created_at DESC`,
      [req.user.orgId, staffId]
    );
    res.json({
      data: rows.map((r) => ({
        ...r,
        status: r.rtwAt ? 'CLOSED' : r.acknowledged ? 'ACKNOWLEDGED' : 'REPORTED'
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/me/absence-reports', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const staffId = req.user.staffId || req.user.id;
    const firstDay = String(b.firstDay || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const id = `abs-${crypto.randomUUID().slice(0, 8)}`;

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO absence_reports (id, org_id, staff_id, staff_name, absence_type, start_date, expected_return, reason, acknowledged)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE)`,
        [
          id,
          req.user.orgId,
          staffId,
          req.user.name,
          String(b.category || 'ILLNESS').toUpperCase(),
          firstDay,
          b.expectedBack || null,
          b.note || null
        ]
      );
      await appendAuditEntry(client, {
        orgId: req.user.orgId,
        actorUserId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.roleTitle,
        moduleName: 'Crew app',
        actionText: `Reported absence from Crew App (${String(b.category || 'ILLNESS').toUpperCase()}, from ${firstDay})`,
        recordRef: staffId
      });
    });
    res.status(201).json({ id, status: 'REPORTED', firstDay });
  } catch (err) {
    next(err);
  }
});

/* ---------- Working Time Opt-Outs ---------- */
router.get('/working-time-opt-outs', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, staff_id AS "staffId", staff_name AS "displayName", signed_on AS "signedOn",
              status, countersigned_by_name AS "countersignedBy", withdrawn_at AS "withdrawnAt"
         FROM working_time_opt_outs WHERE org_id = $1 ORDER BY signed_on DESC`,
      [req.user.orgId]
    );
    res.json({ data: rows.map((r) => ({ ...r, inForce: r.status === 'COUNTERSIGNED' && !r.withdrawnAt })) });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/me/working-time-opt-out', requireWritable, async (req, res, next) => {
  try {
    const id = `wtd-${crypto.randomUUID().slice(0, 8)}`;
    const staffId = req.user.staffId || req.user.id;
    const signedOn = (req.body && req.body.signedOn) || new Date().toISOString().slice(0, 10);
    await db.query(
      `INSERT INTO working_time_opt_outs (id, org_id, staff_id, staff_name, signed_on, status, notes)
       VALUES ($1,$2,$3,$4,$5,'PENDING_COUNTERSIGN',$6)`,
      [id, req.user.orgId, staffId, req.user.name, signedOn, (req.body && req.body.notes) || null]
    );
    res.status(201).json({ id, status: 'PENDING_COUNTERSIGN' });
  } catch (err) {
    next(err);
  }
});

router.post('/working-time-opt-outs/:id/withdraw', requireWritable, async (req, res, next) => {
  try {
    const existing = await db.query(
      `SELECT * FROM working_time_opt_outs WHERE org_id = $1 AND id = $2 LIMIT 1`,
      [req.user.orgId, req.params.id]
    );
    if (!existing.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Opt-out agreement not found' });
    const row = existing.rows[0];
    const isOwner = req.user.staffId && row.staff_id === req.user.staffId;
    const isMgr = ['rm', 'dir', 'hr'].includes(req.user.role) || req.user.perms.includes('staff.profile.manage');
    if (!isOwner && !isMgr) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Only the staff member or HR/RM can withdraw an opt-out agreement' });
    }
    const { rows } = await db.query(
      `UPDATE working_time_opt_outs SET status = 'WITHDRAWN', withdrawn_at = NOW()
        WHERE org_id = $1 AND id = $2 RETURNING *`,
      [req.user.orgId, req.params.id]
    );
    res.json({ ok: true, id: rows[0].id, status: 'WITHDRAWN' });
  } catch (err) {
    next(err);
  }
});

router.post('/working-time-opt-outs/:id/countersign', requireWritable, requireAnyPerm(['staff.profile.manage', 'staff.leave.manage']), async (req, res, next) => {
  try {
    const existing = await db.query(`SELECT * FROM working_time_opt_outs WHERE org_id = $1 AND id = $2`, [req.user.orgId, req.params.id]);
    if (!existing.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Opt-out agreement not found' });
    if (existing.rows[0].staff_id === req.user.staffId) {
      return res.status(403).json({ code: 'FOUR_EYES_REQUIRED', detail: 'Staff cannot countersign their own WTD opt-out' });
    }
    await db.query(
      `UPDATE working_time_opt_outs SET status = 'COUNTERSIGNED', countersigned_by_id = $1, countersigned_by_name = $2, countersigned_at = NOW()
        WHERE org_id = $3 AND id = $4`,
      [req.user.id, req.user.name, req.user.orgId, req.params.id]
    );
    res.json({ ok: true, status: 'COUNTERSIGNED' });
  } catch (err) {
    next(err);
  }
});

/* ---------- Persisted Append-Only Shift Time, Clock-In/Out & Timesheet Corrections (WF-13 / WF-28) ---------- */
router.get('/shift-time/hours', async (req, res, next) => {
  try {
    const from = String(req.query.from || '2026-10-09').slice(0, 10);
    const to = String(req.query.to || new Date().toISOString().slice(0, 10)).slice(0, 10);

    const staffRes = await db.query(
      `SELECT id, staff_no, name FROM staff_members WHERE org_id = $1 ORDER BY id ASC`,
      [req.user.orgId]
    );
    const steRes = await db.query(
      `SELECT * FROM shift_time_entries
        WHERE org_id = $1
          AND planned_start::date >= $2::date
          AND planned_start::date <= $3::date
        ORDER BY created_at DESC`,
      [req.user.orgId, from, to]
    );

    // Pick latest non-superseded version per shiftId (append-only audit trail preserved)
    const supersededIds = new Set(steRes.rows.map((r) => r.supersedes_id).filter(Boolean));
    const latestRows = steRes.rows.filter((r) => !supersededIds.has(r.id));

    const people = staffRes.rows.map((p) => ({ staffId: p.id, staffName: p.name, staffNo: p.staff_no }));
    const entries = latestRows.map((r) => ({
      entryId: r.id,
      staffId: r.staff_id,
      shiftId: r.shift_id,
      plannedStart: new Date(r.planned_start).toISOString(),
      plannedEnd: new Date(r.planned_end).toISOString(),
      vehicle: r.vehicle_id || null,
      correctionReason: r.correction_reason || null,
      entry: r.clock_in
        ? {
            clockIn: new Date(r.clock_in).toISOString(),
            clockOut: r.clock_out ? new Date(r.clock_out).toISOString() : null,
            breakMinutes: r.break_minutes || 0
          }
        : null
    }));

    res.json({ from, to, people, entries });
  } catch (err) {
    next(err);
  }
});

router.post('/shift-time/clock-in', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const requestedSid = b.staffId && b.staffId !== 'ME' ? b.staffId : null;
    if (requestedSid && requestedSid !== req.user.staffId && !['rm', 'dir', 'hr', 'disp', 'fleet'].includes(req.user.role)) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Cannot clock in for another staff member' });
    }
    const staffId = requestedSid || req.user.staffId;
    if (!staffId) return res.status(400).json({ code: 'STAFF_ID_REQUIRED', detail: 'staffId required' });
    const shiftId = b.shiftId || `sh-${staffId}-${new Date().toISOString().slice(0, 10)}`;
    const now = new Date().toISOString();
    const id = `ste-${crypto.randomUUID().slice(0, 8)}`;

    await db.query(
      `INSERT INTO shift_time_entries (id, org_id, shift_id, staff_id, vehicle_id, planned_start, planned_end, clock_in, break_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        req.user.orgId,
        shiftId,
        staffId,
        b.vehicleId || null,
        b.plannedStart || now,
        b.plannedEnd || new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
        now,
        Number(b.breakMinutes || 30)
      ]
    );
    res.status(201).json({ id, shiftId, clockIn: now });
  } catch (err) {
    next(err);
  }
});

router.post('/shift-time/clock-out', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const shiftId = b.shiftId;
    if (!shiftId) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'shiftId required' });
    const existing = await db.query(
      `SELECT * FROM shift_time_entries WHERE org_id = $1 AND shift_id = $2 AND clock_out IS NULL LIMIT 1`,
      [req.user.orgId, shiftId]
    );
    const openEntry = existing.rows.find((e) => e.shift_id === shiftId && !e.clock_out);
    if (!openEntry) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Open clock-in entry not found for shift' });
    const ownerSid = openEntry.staff_id;
    if (ownerSid && req.user.staffId && ownerSid !== req.user.staffId && !['rm', 'dir', 'hr', 'disp', 'fleet'].includes(req.user.role)) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Cannot clock out another person’s shift' });
    }
    const now = new Date().toISOString();
    const { rows } = await db.query(
      `UPDATE shift_time_entries SET clock_out = $1, break_minutes = COALESCE($2, break_minutes)
        WHERE org_id = $3 AND shift_id = $4 AND clock_out IS NULL
        RETURNING *`,
      [now, b.breakMinutes != null ? Number(b.breakMinutes) : null, req.user.orgId, shiftId]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Open clock-in entry not found for shift' });
    res.json({ ok: true, shiftId, clockOut: now });
  } catch (err) {
    next(err);
  }
});

router.post('/shift-time/corrections', requireWritable, requireAnyPerm(['staff.payroll.manage', 'staff.leave.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.entryId || !b.reason) {
      return res.status(400).json({ code: 'REASON_REQUIRED', detail: 'entryId and written reason are required' });
    }
    const prevRes = await db.query(`SELECT * FROM shift_time_entries WHERE org_id = $1 AND id = $2 LIMIT 1`, [
      req.user.orgId,
      b.entryId
    ]);
    if (!prevRes.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Original time entry not found' });

    const prev = prevRes.rows[0];
    const id = `ste-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO shift_time_entries
        (id, org_id, shift_id, staff_id, vehicle_id, planned_start, planned_end, clock_in, clock_out, break_minutes, supersedes_id, correction_reason, corrected_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id,
        req.user.orgId,
        prev.shift_id,
        prev.staff_id,
        prev.vehicle_id,
        prev.planned_start,
        prev.planned_end,
        b.clockIn || prev.clock_in,
        b.clockOut || prev.clock_out,
        b.breakMinutes != null ? Number(b.breakMinutes) : prev.break_minutes,
        prev.id,
        b.reason,
        req.user.name
      ]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Payroll',
      actionText: `Amended shift ${prev.shift_id} times (${b.reason})`,
      recordRef: prev.staff_id
    });
    res.status(201).json({ id, supersedesId: prev.id, ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/organisation/overtime-config', async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT overtime_config FROM organisations WHERE id = $1 LIMIT 1`, [req.user.orgId]);
    const cfg = rows[0]?.overtime_config || {};
    res.json({
      weeklyContractMinutes: Math.round(Number(cfg.standardWeeklyHours || 37.5) * 60),
      overtimeAfter: 'PLANNED_SHIFT_LENGTH',
      ...cfg
    });
  } catch (err) {
    next(err);
  }
});

router.put('/organisation/overtime-config', requireWritable, requireAnyPerm(['staff.payroll.manage', 'compliance.registration.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const cfg = {
      standardWeeklyHours: Number(b.standardWeeklyHours || (b.weeklyContractMinutes ? Number(b.weeklyContractMinutes) / 60 : 37.5)),
      standardShiftHours: Number(b.standardShiftHours || 12),
      overtimeMultiplier: Number(b.overtimeMultiplier || 1.5),
      weekendMultiplier: Number(b.weekendMultiplier || 1.25),
      updatedBy: req.user.name,
      updatedAt: new Date().toISOString()
    };
    await db.query(`UPDATE organisations SET overtime_config = $1::jsonb WHERE id = $2`, [JSON.stringify(cfg), req.user.orgId]);
    res.json({ ok: true, ...cfg, weeklyContractMinutes: Math.round(cfg.standardWeeklyHours * 60) });
  } catch (err) {
    next(err);
  }
});

/* ---------- Staff Payroll & Four-Eyes Payroll Runs ---------- */
router.get('/staff-payroll/:id', requireAnyPerm(['staff.payroll.view', 'staff.payroll.manage']), async (req, res, next) => {
  try {
    const targetStaffId = String(req.params.id || '').replace(/^pay-/, '');
    const { rows } = await db.query(
      `SELECT sp.*, u.display_name AS authoriser_name
         FROM staff_payroll_profiles sp
         LEFT JOIN users u ON u.id = sp.authorised_by_id
        WHERE sp.org_id = $1 AND sp.staff_id = $2 LIMIT 1`,
      [req.user.orgId, targetStaffId]
    );
    if (!rows.length) {
      return res.json({
        id: `pay-${targetStaffId}`,
        staffId: targetStaffId,
        payRateHourly: null,
        overtimeRateHourly: null,
        rateAuthorisedBy: null,
        rateAuthorisedAt: null,
        payFrequency: 'MONTHLY'
      });
    }
    const r = rows[0];
    const rate = Number(r.hourly_rate);
    let meta = {};
    try {
      const mRes = await db.query(
        `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'payrollMeta' AND record_id = $2 LIMIT 1`,
        [req.user.orgId, targetStaffId]
      );
      if (mRes.rows.length && mRes.rows[0].payload) meta = mRes.rows[0].payload;
    } catch (_e) {
      meta = {};
    }
    const otRate = meta.overtimeRateHourly != null ? Number(meta.overtimeRateHourly) : rate * 1.5;
    res.json({
      id: `pay-${r.staff_id}`,
      staffId: r.staff_id,
      payRateHourly: rate.toFixed(2),
      overtimeRateHourly: otRate.toFixed(2),
      rateAuthorisedBy: r.rate_status === 'AUTHORISED' ? r.authoriser_name || r.authorised_by_id : null,
      rateAuthorisedAt: r.authorised_at,
      payFrequency: 'MONTHLY',
      taxCode: r.tax_code,
      employmentStatus: meta.employmentStatus || r.pay_basis,
      niNumber: meta.niNumber || null,
      bankName: meta.bankName || null,
      accountName: meta.accountName || null,
      sortCode: meta.sortCode || null,
      accountNumber: meta.accountNumber || null,
      utr: meta.utr || null,
      effectiveFrom: meta.effectiveFrom || null,
      dateOfBirth: meta.dateOfBirth || null,
      createdById: r.created_by_id
    });
  } catch (err) {
    next(err);
  }
});

router.post('/staff-payroll', requireWritable, requireAnyPerm(['staff.payroll.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const targetStaffId = String(b.staffId || '').replace(/^pay-/, '');
    if (!targetStaffId || (b.payRateHourly == null && !b.niNumber && !b.bankName && !b.sortCode && !b.accountNumber && !b.employmentStatus && !b.overtimeRateHourly)) {
      return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'staffId and payRateHourly or starter payroll fields required' });
    }
    const existingRes = await db.query(
      `SELECT hourly_rate FROM staff_payroll_profiles WHERE org_id = $1 AND staff_id = $2 LIMIT 1`,
      [req.user.orgId, targetStaffId]
    );
    const effectiveHourly = b.payRateHourly != null ? Number(b.payRateHourly) : Number(existingRes.rows[0]?.hourly_rate || 15);
    await db.query(
      `INSERT INTO staff_payroll_profiles (staff_id, org_id, hourly_rate, tax_code, pay_basis, rate_status, created_by_id, authorised_by_id, authorised_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,'PENDING_AUTHORISATION',$6,NULL,NULL,NOW())
       ON CONFLICT (staff_id)
       DO UPDATE SET hourly_rate = EXCLUDED.hourly_rate, tax_code = EXCLUDED.tax_code, pay_basis = EXCLUDED.pay_basis,
                     rate_status = 'PENDING_AUTHORISATION', created_by_id = EXCLUDED.created_by_id,
                     authorised_by_id = NULL, authorised_at = NULL, updated_at = NOW()`,
      [targetStaffId, req.user.orgId, effectiveHourly, b.taxCode || '1257L', b.employmentStatus || b.payBasis || 'Hourly', req.user.id]
    );
    const metaPayload = {};
    for (const k of ['niNumber', 'bankName', 'accountName', 'sortCode', 'accountNumber', 'utr', 'employmentStatus', 'overtimeRateHourly', 'effectiveFrom', 'dateOfBirth']) {
      if (b[k] !== undefined && b[k] !== '') metaPayload[k] = b[k];
    }
    if (Object.keys(metaPayload).length) {
      await db.query(
        `INSERT INTO app_state_records (org_id, collection_key, record_id, payload, version, updated_by, updated_at)
         VALUES ($1,'payrollMeta',$2,$3::jsonb,1,$4,NOW())
         ON CONFLICT (org_id, collection_key, record_id)
         DO UPDATE SET payload = app_state_records.payload || EXCLUDED.payload, version = app_state_records.version + 1, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [req.user.orgId, targetStaffId, JSON.stringify(metaPayload), req.user.name]
      );
    }
    res.json({ ok: true, staffId: targetStaffId, rateStatus: 'PENDING_AUTHORISATION' });
  } catch (err) {
    next(err);
  }
});

router.post('/staff-payroll/:id/authorise-rate', requireWritable, requireAnyPerm(['staff.payroll.manage']), async (req, res, next) => {
  try {
    const targetStaffId = String(req.params.id || '').replace(/^pay-/, '');
    const { rows } = await db.query(`SELECT * FROM staff_payroll_profiles WHERE org_id = $1 AND staff_id = $2 LIMIT 1`, [
      req.user.orgId,
      targetStaffId
    ]);
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff payroll profile not found' });

    const fourEyesErr = checkFourEyes(
      rows[0].created_by_id,
      req.user.id,
      'Four-eyes control: you cannot authorise a pay rate that you set yourself'
    );
    if (fourEyesErr) return res.status(403).json({ code: fourEyesErr.code, detail: fourEyesErr.message });

    await db.query(
      `UPDATE staff_payroll_profiles SET rate_status = 'AUTHORISED', authorised_by_id = $1, authorised_at = NOW()
        WHERE org_id = $2 AND staff_id = $3`,
      [req.user.id, req.user.orgId, targetStaffId]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Payroll',
      actionText: `Authorised pay rate for ${targetStaffId}`,
      recordRef: targetStaffId
    });
    res.json({ ok: true, staffId: targetStaffId, rateAuthorisedBy: req.user.name });
  } catch (err) {
    next(err);
  }
});

function formatPayrollRun(r, includeLines = false) {
  const base = {
    id: r.id,
    v: r.version,
    version: r.version,
    periodStart: r.period_start,
    periodEnd: r.period_end,
    status: r.status,
    calculation: 'GROSS_RATE_X_HOURS',
    note: 'Gross pay only',
    createdBy: r.created_by_name,
    createdById: r.created_by_id,
    authorisedBy: r.authorised_by_name,
    voidedBy: r.voided_by_id,
    voidReason: r.void_reason,
    gross: Number(r.total_gross).toFixed(2),
    lineCount: Array.isArray(r.lines) ? r.lines.length : 0,
    createdAt: r.created_at
  };
  if (includeLines) {
    base.lines = (r.lines || []).map((l) => ({
      staffId: l.staffId,
      staffNo: l.staffId,
      displayName: l.staffName || l.displayName,
      ordinaryHours: Number(l.regularHours || l.ordinaryHours || 0).toFixed(2),
      overtimeHours: Number(l.overtimeHours || 0).toFixed(2),
      ordinaryRate: Number(l.hourlyRate || l.ordinaryRate || 0).toFixed(2),
      overtimeRate: (Number(l.hourlyRate || l.ordinaryRate || 0) * 1.5).toFixed(2),
      ordinaryGross: (Number(l.regularHours || 0) * Number(l.hourlyRate || 0)).toFixed(2),
      overtimeGross: (Number(l.overtimeHours || 0) * Number(l.hourlyRate || 0) * 1.5).toFixed(2),
      gross: Number(l.grossPay || l.gross || 0).toFixed(2),
      included: true,
      warnings: l.warnings || []
    }));
  }
  return base;
}

router.get('/payroll-runs', requireAnyPerm(['staff.payroll.view', 'staff.payroll.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT * FROM payroll_runs WHERE org_id = $1 ORDER BY created_at DESC`, [req.user.orgId]);
    res.json({ data: rows.map((r) => formatPayrollRun(r, false)) });
  } catch (err) {
    next(err);
  }
});

router.get('/payroll-runs/:id', requireAnyPerm(['staff.payroll.view', 'staff.payroll.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT * FROM payroll_runs WHERE org_id = $1 AND id = $2 LIMIT 1`, [
      req.user.orgId,
      req.params.id
    ]);
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Payroll run not found' });
    res.json(formatPayrollRun(rows[0], true));
  } catch (err) {
    next(err);
  }
});

router.post('/payroll-runs', requireWritable, requireAnyPerm(['staff.payroll.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const periodStart = b.periodStart || '2026-10-01';
    const periodEnd = b.periodEnd || new Date().toISOString().slice(0, 10);
    const id = `PR-${periodStart.slice(0, 7)}-${crypto.randomBytes(2).toString('hex')}`;

    const staffRes = await db.query(
      `SELECT s.id, s.name, sp.hourly_rate AS rate, sp.rate_status
         FROM staff_members s
         LEFT JOIN staff_payroll_profiles sp ON sp.staff_id = s.id
        WHERE s.org_id = $1 AND s.stage = 'Active'`,
      [req.user.orgId]
    );
    const steRes = await db.query(
      `SELECT id, supersedes_id, staff_id, planned_start, planned_end, clock_in, clock_out, break_minutes
         FROM shift_time_entries
        WHERE org_id = $1
          AND planned_start::date >= $2::date
          AND planned_start::date <= $3::date`,
      [req.user.orgId, periodStart, periodEnd]
    );
    const supersededIds = new Set(steRes.rows.map((r) => r.supersedes_id).filter(Boolean));
    const hrsByStaff = {};
    for (const e of steRes.rows) {
      if (supersededIds.has(e.id) || !e.clock_in || !e.clock_out) continue;
      const workedHrs = Math.max(0, (new Date(e.clock_out) - new Date(e.clock_in)) / 3600000 - Number(e.break_minutes || 0) / 60);
      const plannedHrs = e.planned_start && e.planned_end ? Math.max(0, (new Date(e.planned_end) - new Date(e.planned_start)) / 3600000) : 12;
      const reg = Math.min(workedHrs, plannedHrs);
      const ot = Math.max(0, workedHrs - plannedHrs);
      if (!hrsByStaff[e.staff_id]) hrsByStaff[e.staff_id] = { reg: 0, ot: 0 };
      hrsByStaff[e.staff_id].reg += reg;
      hrsByStaff[e.staff_id].ot += ot;
    }

    const lines = staffRes.rows
      .filter((s) => s.rate_status === 'AUTHORISED' && s.rate != null)
      .map((s) => {
        const rate = Number(s.rate);
        const h = hrsByStaff[s.id] || { reg: 0, ot: 0 };
        const regularHours = Number(h.reg.toFixed(2));
        const overtimeHours = Number(h.ot.toFixed(2));
        const grossPay = Number((regularHours * rate + overtimeHours * rate * 1.5).toFixed(2));
        const warnings = regularHours + overtimeHours === 0 ? ['No completed clock-in/out entries in period'] : [];
        return { staffId: s.id, staffName: s.name, regularHours, overtimeHours, hourlyRate: rate, grossPay, warnings };
      });
    const totalHours = Number(lines.reduce((acc, l) => acc + l.regularHours + l.overtimeHours, 0).toFixed(2));
    const totalGross = Number(lines.reduce((acc, l) => acc + l.grossPay, 0).toFixed(2));

    const { rows } = await db.query(
      `INSERT INTO payroll_runs (id, org_id, period_start, period_end, status, version, lines, total_hours, total_gross, created_by_id, created_by_name)
       VALUES ($1,$2,$3,$4,'DRAFT',1,$5::jsonb,$6,$7,$8,$9)
       RETURNING *`,
      [id, req.user.orgId, periodStart, periodEnd, JSON.stringify(lines), totalHours, totalGross, req.user.id, req.user.name]
    );
    res.status(201).json(formatPayrollRun(rows[0], true));
  } catch (err) {
    next(err);
  }
});

router.post('/payroll-runs/:id/authorise', requireWritable, requireAnyPerm(['staff.payroll.manage']), async (req, res, next) => {
  try {
    const expectedVersion = req.headers['if-match'] ? Number(req.headers['if-match']) : req.body?.version;
    const { rows } = await db.query(`SELECT * FROM payroll_runs WHERE org_id = $1 AND id = $2 LIMIT 1`, [
      req.user.orgId,
      req.params.id
    ]);
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Payroll run not found' });

    const run = rows[0];
    if (run.status !== 'DRAFT') {
      return res.status(409).json({ code: 'RUN_LOCKED', detail: `Payroll run is already ${run.status}` });
    }
    if (expectedVersion != null && Number(expectedVersion) !== run.version) {
      return res.status(409).json({
        code: 'STALE_VERSION',
        detail: 'Payroll run changed since it was opened; refresh before authorising'
      });
    }

    const fourEyesErr = checkFourEyes(
      run.created_by_id,
      req.user.id,
      'Four-eyes control: payroll run must be authorised by a different person from the creator'
    );
    if (fourEyesErr) return res.status(403).json({ code: fourEyesErr.code, detail: fourEyesErr.message });

    const updated = await db.query(
      `UPDATE payroll_runs
          SET status = 'AUTHORISED', version = version + 1, authorised_by_id = $1, authorised_by_name = $2, authorised_at = NOW()
        WHERE org_id = $3 AND id = $4 RETURNING *`,
      [req.user.id, req.user.name, req.user.orgId, req.params.id]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Payroll',
      actionText: `Authorised payroll run ${req.params.id}`,
      recordRef: req.params.id
    });
    res.json(formatPayrollRun(updated.rows[0], true));
  } catch (err) {
    next(err);
  }
});

router.post('/payroll-runs/:id/void', requireWritable, requireAnyPerm(['staff.payroll.manage']), async (req, res, next) => {
  try {
    const reason = String((req.body && req.body.reason) || '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ code: 'REASON_REQUIRED', detail: 'Voiding a payroll run requires a written reason' });
    }
    const { rows } = await db.query(
      `UPDATE payroll_runs SET status = 'VOID', version = version + 1, voided_by_id = $1, void_reason = $2
        WHERE org_id = $3 AND id = $4 RETURNING *`,
      [req.user.id, reason, req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Payroll run not found' });
    res.json(formatPayrollRun(rows[0], false));
  } catch (err) {
    next(err);
  }
});

router.get('/payroll-runs/:id/export', requireAnyPerm(['staff.payroll.view', 'staff.payroll.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT * FROM payroll_runs WHERE org_id = $1 AND id = $2 LIMIT 1`, [
      req.user.orgId,
      req.params.id
    ]);
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Payroll run not found' });
    const run = formatPayrollRun(rows[0], true);
    if (run.status !== 'AUTHORISED') {
      return res.status(409).json({ code: 'EXPORT_REQUIRES_AUTHORISED', detail: 'Only AUTHORISED payroll runs may be exported' });
    }
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Payroll',
      actionText: `Exported payroll CSV for run ${run.id}`,
      recordRef: run.id
    });
    const header = 'Staff ID,Name,Ordinary Hours,Overtime Hours,Ordinary Rate,Overtime Rate,Gross Pay';
    const csvLines = run.lines.map(
      (l) => `"${l.staffId}","${l.displayName}",${l.ordinaryHours},${l.overtimeHours},${l.ordinaryRate},${l.overtimeRate},${l.gross}`
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="payroll-${run.id}.csv"`);
    res.send([header, ...csvLines].join('\n'));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
