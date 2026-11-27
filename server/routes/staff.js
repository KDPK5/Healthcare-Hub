const express = require('express');
const crypto = require('crypto');
const db = require('../db/pool');
const { requireAuth, requireAnyPerm, requireWritable } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');

const router = express.Router();
router.use(requireAuth);

function addMonthsIso(iso, months) {
  const parts = String(iso || new Date().toISOString().slice(0, 10)).slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1 + months, parts[2] || 1));
  return dt.toISOString().slice(0, 10);
}

async function upsertStaffRestriction(client, orgId, staffId, entry, updatedBy) {
  const sRes = await client.query(`SELECT restrictions FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`, [orgId, staffId]);
  const list = Array.isArray(sRes.rows[0]?.restrictions) ? sRes.rows[0].restrictions.filter((r) => r.code !== entry.code) : [];
  if (entry.active !== false) list.push(entry);

  await client.query(`UPDATE staff_members SET restrictions = $1::jsonb, updated_at = NOW() WHERE org_id = $2 AND id = $3`, [
    JSON.stringify(list),
    orgId,
    staffId
  ]);

  const sr = await client.query(
    `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people' AND record_id = $2`,
    [orgId, staffId]
  );
  if (sr.rows.length) {
    const nextPayload = Object.assign({}, sr.rows[0].payload, { restr: list });
    await client.query(
      `UPDATE app_state_records SET payload = $1::jsonb, version = version + 1, updated_by = $2, updated_at = NOW()
        WHERE org_id = $3 AND collection_key = 'people' AND record_id = $4`,
      [JSON.stringify(nextPayload), updatedBy, orgId, staffId]
    );
  }
}

/* ---------- Staff & Locations ---------- */
router.get('/locations', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, name, address, postcode, cqc_location_id AS "cqcLocationId", phone, active
         FROM locations
        WHERE org_id = $1
        ORDER BY name ASC`,
      [req.user.orgId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/staff',
  requireAnyPerm(['staff.profile.view_basic', 'staff.profile.manage', 'staff.leave.manage', 'staff.payroll.view']),
  async (req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT s.id, s.staff_no AS "staffNo", s.name AS "displayName", s.name, s.job_role AS role,
                s.stage, s.contract_type AS contract, s.start_date AS "startDate",
                s.primary_location_id AS "primaryLocationId", l.name AS "primaryLocationName",
                s.active
           FROM staff_members s
           LEFT JOIN locations l ON l.id = s.primary_location_id
          WHERE s.org_id = $1
          ORDER BY s.id ASC`,
        [req.user.orgId]
      );
      res.json({ data: rows.map((r) => ({ ...r, status: r.active ? 'ACTIVE' : 'INACTIVE' })) });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/staff/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, staff_no AS "staffNo", name AS "displayName", name, job_role AS role, stage,
              primary_location_id AS "primaryLocationId", restrictions, active
         FROM staff_members
        WHERE org_id = $1 AND id = $2 LIMIT 1`,
      [req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff member not found' });
    res.json({ ...rows[0], status: rows[0].active ? 'ACTIVE' : 'INACTIVE' });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/staff/:id
 * Updates home base location & automatically flags future shifts with BASE_CHANGED (WF-18 / PC-14).
 */
router.patch(
  '/staff/:id',
  requireWritable,
  requireAnyPerm(['staff.profile.manage']),
  async (req, res, next) => {
    try {
      const { primaryLocationId } = req.body || {};
      let flaggedShifts = 0;

      const updated = await db.withTransaction(async (client) => {
        const { rows } = await client.query(
          `UPDATE staff_members
              SET primary_location_id = COALESCE($1, primary_location_id), updated_at = NOW()
            WHERE org_id = $2 AND id = $3
            RETURNING id, primary_location_id AS "primaryLocationId"`,
          [primaryLocationId || null, req.user.orgId, req.params.id]
        );
        if (!rows.length) return null;

        const sr = await client.query(
          `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people' AND record_id = $2`,
          [req.user.orgId, req.params.id]
        );
        if (sr.rows.length) {
          const nextPayload = Object.assign({}, sr.rows[0].payload, { primaryLocationId: rows[0].primaryLocationId });
          await client.query(
            `UPDATE app_state_records SET payload = $1::jsonb, version = version + 1 WHERE org_id = $2 AND collection_key = 'people' AND record_id = $3`,
            [JSON.stringify(nextPayload), req.user.orgId, req.params.id]
          );
        }

        // Flag future shifts on the rota (WF-18)
        const todayIso = new Date().toISOString().slice(0, 10);
        const rotaRows = await client.query(
          `SELECT record_id, payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'rota'`,
          [req.user.orgId]
        );
        for (const r of rotaRows.rows) {
          const sh = r.payload;
          const crew = [].concat(sh?.crew || [], sh?.pid || [], sh?.who || []);
          if (sh && sh.date >= todayIso && crew.includes(req.params.id)) {
            sh.baseChanged = true;
            sh.flags = Array.from(new Set([...(sh.flags || []), 'BASE_CHANGED']));
            await client.query(
              `UPDATE app_state_records SET payload = $1::jsonb, version = version + 1 WHERE org_id = $2 AND collection_key = 'rota' AND record_id = $3`,
              [JSON.stringify(sh), req.user.orgId, r.record_id]
            );
            flaggedShifts += 1;
          }
        }

        await appendAuditEntry(client, {
          orgId: req.user.orgId,
          actorUserId: req.user.id,
          actorName: req.user.name,
          actorRole: req.user.roleTitle,
          moduleName: 'Staff',
          actionText: `Changed base location for ${req.params.id}; flagged ${flaggedShifts} future shift(s)`,
          recordRef: req.params.id
        });
        return rows[0];
      });

      if (!updated) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff member not found' });
      res.json({ ...updated, flaggedFutureShifts: flaggedShifts });
    } catch (err) {
      next(err);
    }
  }
);

/* ---------- Recruitment & Referee Invites ---------- */
router.get(
  '/recruitment/applications',
  requireAnyPerm(['staff.profile.manage', 'compliance.audit.view']),
  async (req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT id, candidate_name AS "candidateName", email, job_role AS "jobRole", stage, applied_on AS "appliedOn", location_id AS "locationId", payload->>'staffId' AS "staffId", payload
           FROM recruitment_applications
          WHERE org_id = $1
          ORDER BY applied_on DESC`,
        [req.user.orgId]
      );
      res.json({ data: rows });
    } catch (err) {
      next(err);
    }
  }
);

async function handleCreateRefereeInvite(req, res, next) {
  try {
    const b = req.body || {};
    const jobApplicationId = b.jobApplicationId || req.params.id || null;
    const refereeName = b.refereeName;
    const refereeEmail = b.refereeEmail;
    const refereeKind = b.refereeKind || 'LAST_EMPLOYER';
    const expiresInDays = b.expiresInDays;
    if (!refereeName || !refereeEmail) {
      return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'refereeName and refereeEmail are required' });
    }
    const id = `ref-${crypto.randomUUID().slice(0, 8)}`;
    const token = crypto.randomBytes(20).toString('hex');
    const days = Math.max(1, Math.min(60, Number(expiresInDays || 14)));
    const expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();

    await db.query(
      `INSERT INTO referee_invites (id, org_id, job_application_id, referee_kind, referee_name, referee_email, token, status, expires_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'SENT',$8,$9)`,
      [id, req.user.orgId, jobApplicationId, refereeKind, refereeName, refereeEmail, token, expiresAt, req.user.name]
    );

    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Sent one-time referee invite to ${refereeName}`,
      recordRef: req.params.id || jobApplicationId || id
    });

    res.status(201).json({
      id,
      refereeName,
      refereeEmail,
      status: 'SENT',
      expiresAt,
      respondUrl: `/api/v1/public/referees/${token}`
    });
  } catch (err) {
    next(err);
  }
}

router.post('/referee-invites', requireWritable, requireAnyPerm(['staff.profile.manage']), handleCreateRefereeInvite);
router.post('/staff/:id/referee-invites', requireWritable, requireAnyPerm(['staff.profile.manage']), handleCreateRefereeInvite);

/* ---------- Chase Log & Renewals (WF-02 / WF-17) ---------- */
router.post('/staff/:id/chase-log', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const id = `chase-${crypto.randomUUID().slice(0, 8)}`;
    const checkCode = b.kind || b.checkCode || 'REF';
    const outcome = b.chasedOn ? `Chased ${b.chasedOn}` : (b.outcome || 'Pending response');
    await db.query(
      `INSERT INTO staff_chase_log (id, org_id, staff_id, check_code, channel, recipient, summary, outcome, due_date, logged_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id,
        req.user.orgId,
        req.params.id,
        checkCode,
        b.channel || 'Email',
        b.subject || b.recipient || '',
        b.summary || b.note || 'Follow-up chase recorded',
        outcome,
        b.requestedOn || b.dueDate || null,
        req.user.name
      ]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Logged chase on ${checkCode} for ${req.params.id}`,
      recordRef: req.params.id
    });
    res.status(201).json({ ok: true, id });
  } catch (err) {
    next(err);
  }
});

router.patch('/staff/:id/chase-log/:chaseId', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const outcome = b.outcome || (b.chasedOn ? `Chased ${b.chasedOn}` : null);
    const summary = b.summary || b.note || null;
    const { rows } = await db.query(
      `UPDATE staff_chase_log SET outcome = COALESCE($1, outcome), summary = COALESCE($2, summary)
        WHERE org_id = $3 AND staff_id = $4 AND id = $5 RETURNING *`,
      [outcome, summary, req.user.orgId, req.params.id, req.params.chaseId]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Chase record not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.get('/staff/me/renewal-requests', async (req, res, next) => {
  try {
    const staffId = req.user.staffId || req.user.id;
    const { rows } = await db.query(
      `SELECT id, check_code AS "checkCode", status, due_date AS "uploadBy", note
         FROM staff_renewal_requests WHERE org_id = $1 AND staff_id = $2 ORDER BY created_at DESC`,
      [req.user.orgId, staffId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/me/renewal-requests/:id/complete', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const { rows } = await db.query(
      `SELECT * FROM staff_renewal_requests WHERE org_id = $1 AND id = $2 LIMIT 1`,
      [req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Renewal request not found' });

    const r = rows[0];
    if (req.user.staffId && req.user.staffId !== r.staff_id && !req.user.perms.includes('staff.profile.manage')) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Cannot complete another person’s renewal' });
    }

    // Never turn item green on upload: set PENDING_VERIFICATION ('rcv')
    await db.withTransaction(async (client) => {
      await client.query(`UPDATE staff_renewal_requests SET status = 'UPLOADED' WHERE id = $1`, [r.id]);
      const st = await client.query(`SELECT items FROM staff_members WHERE id = $1`, [r.staff_id]);
      if (st.rows.length) {
        const items = Object.assign({}, st.rows[0].items || {});
        const prev = items[r.check_code];
        items[r.check_code] = {
          s: 'rcv',
          by: req.user.name,
          rcv: new Date().toISOString().slice(0, 10),
          file: b.filename || b.evidenceVersionId || 'Uploaded_Renewal.pdf',
          prev: prev && prev.s === 'ok' ? prev : undefined
        };
        await client.query(`UPDATE staff_members SET items = $1::jsonb WHERE id = $2`, [JSON.stringify(items), r.staff_id]);
        const appRec = await client.query(
          `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people' AND record_id = $2`,
          [req.user.orgId, r.staff_id]
        );
        if (appRec.rows.length && appRec.rows[0].payload) {
          const nextPayload = Object.assign({}, appRec.rows[0].payload, { items });
          await client.query(
            `UPDATE app_state_records SET payload = $1::jsonb, version = version + 1, updated_by = $2, updated_at = NOW()
              WHERE org_id = $3 AND collection_key = 'people' AND record_id = $4`,
            [JSON.stringify(nextPayload), req.user.name, req.user.orgId, r.staff_id]
          );
        }
      }
      await appendAuditEntry(client, {
        orgId: req.user.orgId,
        actorUserId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.roleTitle,
        moduleName: 'Staff',
        actionText: `Completed renewal upload for ${r.check_code} (awaiting verification)`,
        recordRef: r.staff_id
      });
    });

    res.json({ ok: true, id: r.id, status: 'UPLOADED', itemState: 'PENDING_VERIFICATION' });
  } catch (err) {
    next(err);
  }
});

router.get('/staff/:id/renewal-requests', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, check_code AS "checkCode", status, due_date AS "uploadBy", note, chase_count AS "chaseCount"
         FROM staff_renewal_requests
        WHERE org_id = $1 AND staff_id = $2
        ORDER BY created_at DESC`,
      [req.user.orgId, req.params.id]
    );
    const today = new Date().toISOString().slice(0, 10);
    res.json({
      data: rows.map((r) => ({
        ...r,
        overdue: Boolean(r.uploadBy && r.uploadBy < today && (r.status === 'REQUESTED' || r.status === 'OPEN'))
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/:id/checks/:code/renewal-request', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const id = `rr-${crypto.randomUUID().slice(0, 8)}`;
    const b = req.body || {};
    await db.query(
      `INSERT INTO staff_renewal_requests (id, org_id, staff_id, check_code, status, due_date, note, requested_by)
       VALUES ($1,$2,$3,$4,'OPEN',$5,$6,$7)`,
      [id, req.user.orgId, req.params.id, req.params.code.toUpperCase(), b.uploadBy || b.dueDate || null, b.note || null, req.user.name]
    );
    res.status(201).json({ id, checkCode: req.params.code.toUpperCase(), status: 'OPEN' });
  } catch (err) {
    next(err);
  }
});

router.post('/staff-renewal-requests/:id/chase', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE staff_renewal_requests SET chase_count = chase_count + 1, last_chased_at = NOW()
        WHERE org_id = $1 AND id = $2 RETURNING *`,
      [req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Renewal request not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.post('/staff-renewal-requests/:id/cancel', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE staff_renewal_requests SET status = 'CANCELLED' WHERE org_id = $1 AND id = $2 RETURNING *`,
      [req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Renewal request not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/* ---------- DVLA Checks: > 6 Points Hard Block + 3m / 6m Re-Check Cadence (WF-03 / PC-01) ---------- */
router.get('/staff/:id/dvla-checks', requireAnyPerm(['staff.profile.manage', 'fleet.manage', 'fleet.vehicle.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM dvla_checks WHERE org_id = $1 AND staff_id = $2 ORDER BY created_at DESC`,
      [req.user.orgId, req.params.id]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/:id/dvla-checks', requireWritable, requireAnyPerm(['staff.profile.manage', 'fleet.manage', 'fleet.vehicle.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const points = Number(b.points || 0);
    const higherRisk = Boolean(b.higherRisk || points > 0);
    const checkedOn = String(b.checkedOn || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const nextCheckOn = b.nextCheckOn || addMonthsIso(checkedOn, higherRisk ? 3 : 6);
    const blocked = points > 6; // PC-01 locked rule: > 6 points = NO_DRIVING, no override
    const rawNum = String(b.driverNumber || '').trim();
    const maskedNum = rawNum ? '****' + rawNum.slice(-4) : null;
    const id = `dvla-${crypto.randomUUID().slice(0, 8)}`;

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO dvla_checks (id, org_id, staff_id, method, share_code, driver_number_masked, points, higher_risk, checked_on, next_check_on, blocked, notes, recorded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          id,
          req.user.orgId,
          req.params.id,
          String(b.method || (b.shareCode ? 'SHARE_CODE' : 'MANUAL')).toUpperCase(),
          b.shareCode || null,
          maskedNum,
          points,
          higherRisk,
          checkedOn,
          nextCheckOn,
          blocked,
          b.notes || null,
          req.user.name
        ]
      );

      await upsertStaffRestriction(
        client,
        req.user.orgId,
        req.params.id,
        {
          id: 'NO_DRIVING',
          code: 'NO_DRIVING',
          active: blocked,
          blocking: blocked,
          t: `DVLA penalty points (${points} > 6) — NO_DRIVING safety block`,
          by: req.user.name,
          on: checkedOn
        },
        req.user.name
      );

      await appendAuditEntry(client, {
        orgId: req.user.orgId,
        actorUserId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.roleTitle,
        moduleName: 'Staff',
        actionText: `Recorded DVLA check (${points} pts, next ${nextCheckOn})${blocked ? ' [NO_DRIVING BLOCK APPLIED]' : ''}`,
        recordRef: req.params.id
      });
    });

    res.status(201).json({ id, staffId: req.params.id, points, higherRisk, checkedOn, nextCheckOn, blocked });
  } catch (err) {
    next(err);
  }
});

/* ---------- DBS & Red Marks (WF-05) ---------- */
router.get('/dbs-red-mark-criteria', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT code AS id, code AS "offenceCategory", label AS "checklistPrompt",
              CASE WHEN requires_rm_signoff THEN 'ACCEPTED_WITH_RISK_ASSESSMENT' ELSE 'PENDING' END AS "suggestedDecision",
              requires_rm_signoff AS "custodyTriggersRed", TRUE AS active
         FROM dbs_red_mark_criteria
        ORDER BY code ASC`
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/staff/:id/dbs', requireAnyPerm(['staff.profile.manage', 'staff.health.view']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM dbs_records WHERE org_id = $1 AND staff_id = $2 ORDER BY created_at DESC`,
      [req.user.orgId, req.params.id]
    );
    // Audit every read of sensitive DBS disclosure details (WF-05)
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Viewed restricted DBS record for ${req.params.id}`,
      recordRef: req.params.id
    });
    const formatted = rows.map((r, idx) => {
      let parsed = null;
      if (typeof r.risk_assessment === 'string' && r.risk_assessment.trim().startsWith('{')) {
        try {
          parsed = JSON.parse(r.risk_assessment);
        } catch (_e) {
          parsed = null;
        }
      }
      const data = parsed || {
        eligibility: r.level || 'ENHANCED_BARRED',
        certificateNumber: r.certificate_number || '',
        issueDate: r.issue_date || '',
        updateServiceConsent: Boolean(r.update_service),
        disclosure: r.risk_assessment ? 'INFORMATION_DISCLOSED' : 'CLEAR',
        riskDecision: r.status || 'CLEAR',
        riskAssessmentSummary: r.risk_assessment || ''
      };
      return {
        ...r,
        current: idx === 0,
        data
      };
    });
    res.json({ data: formatted });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/:id/dbs', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const pd = b.data && typeof b.data === 'object' ? b.data : null;
    const id = `dbs-${crypto.randomUUID().slice(0, 8)}`;
    const status = String(b.status || pd?.riskDecision || 'Clear');
    const isBlocked = status === 'NOT_ACCEPTED';
    const certNumber = b.certificateNumber || pd?.certificateNumber || null;
    const level = b.level || pd?.eligibility || 'Enhanced with barred lists';
    const issueDate = b.issueDate || pd?.issueDate || null;
    const updateService = b.updateService !== undefined ? Boolean(b.updateService) : Boolean(pd?.updateServiceConsent);
    const riskAssessment = b.riskAssessment || (pd ? JSON.stringify(pd) : null);

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO dbs_records (id, org_id, staff_id, certificate_number, level, issue_date, update_service, red_marks, risk_assessment, status, recorded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)`,
        [
          id,
          req.user.orgId,
          req.params.id,
          certNumber,
          level,
          issueDate,
          updateService,
          JSON.stringify(b.redMarks || []),
          riskAssessment,
          status,
          req.user.name
        ]
      );

      await upsertStaffRestriction(
        client,
        req.user.orgId,
        req.params.id,
        {
          id: 'DBS_BLOCKED',
          code: 'DBS_BLOCKED',
          active: isBlocked,
          blocking: isBlocked,
          t: 'DBS disclosure NOT_ACCEPTED — allocation blocked (no override)',
          by: req.user.name,
          on: new Date().toISOString().slice(0, 10)
        },
        req.user.name
      );

      await appendAuditEntry(client, {
        orgId: req.user.orgId,
        actorUserId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.roleTitle,
        moduleName: 'Staff',
        actionText: `Recorded DBS status ${status} for ${req.params.id}`,
        recordRef: req.params.id
      });
    });

    res.status(201).json({ id, ok: true, blocked: isBlocked });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/:id/dbs-referrals', requireWritable, requireAnyPerm(['staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const id = `dbsref-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO dbs_referrals (id, org_id, staff_id, reason, summary, dbs_reference, submitted_on, status, logged_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        req.user.orgId,
        req.params.id,
        b.reason || 'Disclosure referral',
        b.summary || b.reason || '',
        b.dbsReference || null,
        b.consideredOn || new Date().toISOString().slice(0, 10),
        b.decision || 'REFERRED',
        req.user.name
      ]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Recorded DBS referral decision for ${req.params.id}`,
      recordRef: req.params.id
    });
    res.status(201).json({ id, ok: true });
  } catch (err) {
    next(err);
  }
});

/* ---------- Health Questionnaires (Equality Act 2010 s.60 Gate & OH Read Redaction), Driving, Immunisations ---------- */
router.get('/health-questionnaires', requireAnyPerm(['staff.health.view', 'staff.health.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, staff_id AS "staffId", staff_id AS "staffNo", staff_name AS "displayName",
              questionnaire_kind AS kind, answers, status, review_outcome AS outcome,
              restrictions AS adjustments, reviewed_by AS "reviewedBy",
              submitted_at AS "submittedAt", submitted_at AS "openedAt"
         FROM health_questionnaires
        WHERE org_id = $1
        ORDER BY submitted_at DESC`,
      [req.user.orgId]
    );

    const canSeeRawAnswers = req.user.role === 'gov' || req.user.perms.includes('staff.health.manage');
    const redacted = rows.map((r) => ({
      ...r,
      answers: canSeeRawAnswers ? r.answers : null
    }));

    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Viewed health questionnaires (${canSeeRawAnswers ? 'OH clinical detail' : 'outcome summary only'})`,
      recordRef: 'HealthQueue'
    });

    res.json({ data: redacted });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/me/health-questionnaire', requireWritable, async (req, res, next) => {
  try {
    const staffId = req.user.staffId || req.user.id;
    const staffRes = await db.query(`SELECT * FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`, [
      req.user.orgId,
      staffId
    ]);
    const stRow = staffRes.rows[0];
    if (stRow && stRow.stage === 'Candidate' && !req.user.perms.includes('staff.profile.manage')) {
      return res.status(403).json({
        code: 'PRE_OFFER_HEALTH_BLOCK',
        detail: 'Equality Act 2010 s.60: pre-employment health questionnaire cannot be opened before an offer is recorded'
      });
    }

    const id = `hq-${crypto.randomUUID().slice(0, 8)}`;
    const todayIso = new Date().toISOString().slice(0, 10);
    const byLabel = req.user.role === 'cand' ? `${req.user.name} (candidate portal)` : req.user.name;

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO health_questionnaires (id, org_id, staff_id, staff_name, questionnaire_kind, answers, status)
         VALUES ($1,$2,$3,$4,'Self declaration',$5::jsonb,'SUBMITTED')`,
        [id, req.user.orgId, staffId, req.user.name, JSON.stringify((req.body && req.body.answers) || req.body || {})]
      );

      if (stRow) {
        const items = Object.assign({}, stRow.items || {});
        items.OH = { s: 'rcv', by: byLabel, rcv: todayIso, file: 'Health_Questionnaire_C_H.pdf' };
        await client.query(`UPDATE staff_members SET items = $1::jsonb, updated_at = NOW() WHERE id = $2`, [
          JSON.stringify(items),
          staffId
        ]);
        const stateRow = await client.query(
          `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people' AND record_id = $2`,
          [req.user.orgId, staffId]
        );
        if (stateRow.rows.length) {
          const nextPayload = Object.assign({}, stateRow.rows[0].payload, { items });
          await client.query(
            `UPDATE app_state_records SET payload = $1::jsonb, version = version + 1, updated_by = $2, updated_at = NOW()
              WHERE org_id = $3 AND collection_key = 'people' AND record_id = $4`,
            [JSON.stringify(nextPayload), req.user.name, req.user.orgId, staffId]
          );
        }
      }
    });

    res.status(201).json({ id, status: 'SUBMITTED' });
  } catch (err) {
    next(err);
  }
});

router.post('/staff/:id/health-questionnaire', requireWritable, requireAnyPerm(['staff.health.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const staffRes = await db.query(`SELECT name, stage, items FROM staff_members WHERE org_id = $1 AND id = $2`, [req.user.orgId, req.params.id]);
    if (!staffRes.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff record not found' });

    const staff = staffRes.rows[0];
    const hasOffer = staff.stage !== 'Candidate' || (staff.items && staff.items.IV && staff.items.IV.s === 'ok');
    if (!hasOffer) {
      return res.status(403).json({
        code: 'PRE_OFFER_HEALTH_BLOCK',
        detail: 'Equality Act 2010 s.60: pre-employment health questionnaire cannot be opened before an offer is recorded'
      });
    }

    const b = req.body || {};
    const id = `hq-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO health_questionnaires (id, org_id, staff_id, staff_name, questionnaire_kind, answers, status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,'SUBMITTED')`,
      [id, req.user.orgId, req.params.id, staff.name, b.kind || 'Pre-employment', JSON.stringify(b.answers || b)]
    );
    res.status(201).json({ id, status: 'SUBMITTED' });
  } catch (err) {
    next(err);
  }
});

router.post('/health-questionnaires/:id/review', requireWritable, requireAnyPerm(['staff.health.manage']), async (req, res, next) => {
  try {
    const existing = await db.query(`SELECT * FROM health_questionnaires WHERE org_id = $1 AND id = $2 LIMIT 1`, [req.user.orgId, req.params.id]);
    if (!existing.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Health questionnaire not found' });
    if (existing.rows[0].staff_id === req.user.staffId) {
      return res.status(403).json({ code: 'FOUR_EYES_REQUIRED', detail: 'Cannot review your own health questionnaire' });
    }

    const b = req.body || {};
    const outcome = String(b.outcome || 'FIT').toUpperCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    let updatedRow;

    await db.withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE health_questionnaires
            SET status = 'REVIEWED', review_outcome = $1, restrictions = $2, reviewed_by = $3, reviewed_at = NOW()
          WHERE org_id = $4 AND id = $5 RETURNING *`,
        [outcome, b.adjustments || b.restrictions || null, req.user.name, req.user.orgId, req.params.id]
      );
      updatedRow = rows[0];

      // Sync OH clearance status back to staff_members + app_state_records
      const sid = existing.rows[0].staff_id;
      const stRes = await client.query(`SELECT items FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`, [req.user.orgId, sid]);
      if (stRes.rows.length) {
        const items = Object.assign({}, stRes.rows[0].items || {});
        const curOh = Object.assign({}, items.OH || {});
        if (outcome === 'UNFIT' || outcome === 'NOT_FIT') {
          items.OH = Object.assign(curOh, { s: 'rej', by: curOh.by || existing.rows[0].staff_name, rej: { why: b.adjustments || b.restrictions || 'OH review: adjustments or follow-up needed', by: req.user.name, on: todayIso } });
        } else {
          items.OH = Object.assign(curOh, { s: 'ok', by: curOh.by || existing.rows[0].staff_name, vby: req.user.name, von: todayIso, file: curOh.file || 'Health_Questionnaire_C_H.pdf' });
        }
        await client.query(`UPDATE staff_members SET items = $1::jsonb, updated_at = NOW() WHERE id = $2`, [JSON.stringify(items), sid]);
        const stateRow = await client.query(`SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people' AND record_id = $2`, [req.user.orgId, sid]);
        if (stateRow.rows.length) {
          const nextPayload = Object.assign({}, stateRow.rows[0].payload, { items });
          await client.query(`UPDATE app_state_records SET payload = $1::jsonb, version = version + 1, updated_by = $2, updated_at = NOW() WHERE org_id = $3 AND collection_key = 'people' AND record_id = $4`, [JSON.stringify(nextPayload), req.user.name, req.user.orgId, sid]);
        }
      }
    });

    res.json(updatedRow);
  } catch (err) {
    next(err);
  }
});

router.post('/driving-assessments', requireWritable, requireAnyPerm(['staff.profile.manage', 'fleet.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.staffId) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'staffId is required' });
    if (req.user.staffId && b.staffId === req.user.staffId) {
      return res.status(403).json({ code: 'FOUR_EYES_REQUIRED', detail: 'Assessor cannot record their own driving assessment' });
    }
    const id = `da-${crypto.randomUUID().slice(0, 8)}`;
    const assessedOn = b.assessedOn || new Date().toISOString().slice(0, 10);
    const itemsList = Array.isArray(b.items) ? b.items : [];
    const hasConcern = itemsList.some((x) => x && (x.grade === 'UNSATISFACTORY' || x.grade === 'A'));
    const outcome = b.outcome || (b.eyesightOk === false || hasConcern ? 'Refer / Fail' : 'Pass');
    const notesText = [b.licenceLast4 ? `Licence ends ${b.licenceLast4}` : null, b.notes || b.comments || null].filter(Boolean).join(' · ') || null;
    await db.query(
      `INSERT INTO driving_assessments (id, org_id, staff_id, assessment_type, assessed_on, assessor, outcome, next_due, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id,
        req.user.orgId,
        b.staffId,
        b.assessmentType || 'Emergency response',
        assessedOn,
        b.assessor || req.user.name,
        outcome,
        b.nextDue || b.licenceExpiresOn || null,
        notesText,
        req.user.name
      ]
    );
    res.status(201).json({ id, ok: true, outcome });
  } catch (err) {
    next(err);
  }
});

router.post('/immunisations', requireWritable, requireAnyPerm(['staff.health.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.staffId || !b.vaccine) {
      return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'staffId and vaccine are required' });
    }
    const id = `imm-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO immunisations (id, org_id, staff_id, vaccine, dose, administered_on, expiry_date, verified_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        req.user.orgId,
        b.staffId,
        b.vaccine,
        b.dose || b.doseLabel || null,
        b.administeredOn || b.givenOn || new Date().toISOString().slice(0, 10),
        b.expiryDate || null,
        req.user.name,
        b.notes || null
      ]
    );
    res.status(201).json({ id, ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
