const express = require('express');
const crypto = require('crypto');
const db = require('../db/pool');
const { requireAuth, requireAnyPerm, requireWritable, checkFourEyes } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');

const router = express.Router();
router.use(requireAuth);

/* ---------- Jobs & Escalations ---------- */
router.get('/jobs', async (req, res, next) => {
  try {
    const code = req.query.code || null;
    const params = [req.user.orgId];
    let sql = `SELECT * FROM jobs WHERE org_id = $1`;
    if (code) {
      params.push(String(code));
      sql += ` AND code = $2`;
    }
    sql += ` ORDER BY code ASC`;
    const { rows } = await db.query(sql, params);
    const enriched = rows.map((r) => ({ id: r.uuid, ...r }));
    res.json({ data: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/jobs', requireWritable, requireAnyPerm(['fleet.vehicle.manage', 'fleet.manage', 'compliance.registration.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const code = String(b.code || b.id || `J-${Date.now() % 10000}`);
    const uuid = String(b.uuid || `job-uuid-${code}`);
    await db.query(
      `INSERT INTO jobs (uuid, org_id, code, patient_ref, vehicle_id, crew_staff_id, pickup, dropoff, scheduled_at, status, payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
       ON CONFLICT (uuid) DO UPDATE SET
         patient_ref = EXCLUDED.patient_ref,
         vehicle_id = EXCLUDED.vehicle_id,
         crew_staff_id = EXCLUDED.crew_staff_id,
         pickup = EXCLUDED.pickup,
         dropoff = EXCLUDED.dropoff,
         scheduled_at = EXCLUDED.scheduled_at,
         payload = EXCLUDED.payload`,
      [uuid, req.user.orgId, code, b.pt || b.patientRef || null, b.veh || null, b.crewId || null, b.from || b.pickup || null, b.to || b.dropoff || null, b.time || b.scheduledAt || null, b.status || 'PLANNED', JSON.stringify(b)]
    );
    res.status(201).json({ id: uuid, uuid, code });
  } catch (err) {
    next(err);
  }
});

router.get('/jobs/:uuid', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM jobs WHERE org_id = $1 AND (uuid = $2 OR code = $2) LIMIT 1`,
      [req.user.orgId, req.params.uuid]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Job not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.get('/jobs/:uuid/escalations', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM job_escalations WHERE org_id = $1 AND job_uuid = $2 ORDER BY created_at DESC`,
      [req.user.orgId, req.params.uuid]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/jobs/:uuid/escalations', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const summary = String(b.summary || b.note || '').trim();
    if (!b.reason || !summary) {
      return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'reason and summary are required' });
    }
    const id = `esc-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO job_escalations (id, org_id, job_uuid, reason, summary, raised_by, status)
       VALUES ($1,$2,$3,$4,$5,$6,'OPEN')`,
      [id, req.user.orgId, req.params.uuid, String(b.reason).toUpperCase(), summary, req.user.name]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Work planner',
      actionText: `Raised escalation (${b.reason}) on job ${req.params.uuid}`,
      recordRef: req.params.uuid
    });
    res.status(201).json({ id, status: 'OPEN' });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/jobs/:uuid/escalations/:eid/decide',
  requireWritable,
  requireAnyPerm(['fleet.vehicle.manage', 'fleet.manage', 'compliance.registration.manage']),
  async (req, res, next) => {
    try {
      const b = req.body || {};
      const decision = String(b.decision || '').toUpperCase();
      if (!decision) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'decision is required' });

      const { rows } = await db.query(
        `SELECT * FROM job_escalations WHERE org_id = $1 AND job_uuid = $2 AND id = $3 LIMIT 1`,
        [req.user.orgId, req.params.uuid, req.params.eid]
      );
      if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Escalation not found' });

      // Clinical safety guard preserved from domain model: never proceed if patient deteriorates
      if (rows[0].reason === 'DETERIORATION' && decision === 'PROCEED') {
        return res.status(422).json({
          code: 'CLINICAL_SAFETY_BLOCK',
          detail: 'Clinical safety rule: PROCEED is forbidden when escalation reason is DETERIORATION (must stand down / call 999)'
        });
      }

      const updated = await db.query(
        `UPDATE job_escalations
            SET status = 'DECIDED', decision = $1, decision_note = $2, decided_by = $3, decided_at = NOW()
          WHERE org_id = $4 AND id = $5 RETURNING *`,
        [decision, b.note || null, req.user.name, req.user.orgId, req.params.eid]
      );
      res.json(updated.rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/jobs/:uuid/concern-checklist', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM job_concern_checklists WHERE org_id = $1 AND job_uuid = $2 ORDER BY created_at DESC LIMIT 10`,
      [req.user.orgId, req.params.uuid]
    );
    const latest = rows[0] || { items: {} };
    res.json({ ...latest, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/jobs/:uuid/concern-checklist', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const items = b.items || b;
    const id = `cc-${crypto.randomUUID().slice(0, 8)}`;
    const redFlags = ['newChestPain', 'breathingDifficulty', 'reducedConsciousness', 'seizureOrCollapse', 'severeBleeding', 'newConfusion', 'fastSigns', 'beyondFirstAid'];
    const flagged = redFlags.filter((k) => Boolean(items && items[k]));
    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO job_concern_checklists (id, org_id, job_uuid, items, completed_by)
         VALUES ($1,$2,$3,$4::jsonb,$5)`,
        [id, req.user.orgId, req.params.uuid, JSON.stringify(items), req.user.name]
      );
      if (flagged.length) {
        const escId = `esc-${crypto.randomUUID().slice(0, 8)}`;
        await client.query(
          `INSERT INTO job_escalations (id, org_id, job_uuid, reason, summary, raised_by, status)
           VALUES ($1,$2,$3,'DETERIORATION',$4,$5,'OPEN')`,
          [escId, req.user.orgId, req.params.uuid, `Red-flag clinical concern checklist: ${flagged.join(', ')}`, req.user.name]
        );
      }
    });
    res.status(201).json({ id, ok: true, escalated: flagged.length > 0 });
  } catch (err) {
    next(err);
  }
});

router.get('/jobs/:uuid/handling', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM job_handling_assessments WHERE org_id = $1 AND job_uuid = $2 ORDER BY created_at DESC LIMIT 10`,
      [req.user.orgId, req.params.uuid]
    );
    const latest = rows[0] || { equipment: [] };
    res.json({ ...latest, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/jobs/:uuid/handling', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const id = `ha-${crypto.randomUUID().slice(0, 8)}`;
    const outcome = String(b.outcome || 'SAFE_TO_MOVE').toUpperCase();
    const notesText = [b.stage, b.outcome, b.stopReason, b.notes || b.note].filter(Boolean).join(' · ') || null;
    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO job_handling_assessments (id, org_id, job_uuid, mobility_level, equipment, crew_required, notes, assessed_by)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`,
        [
          id,
          req.user.orgId,
          req.params.uuid,
          b.mobilityLevel || (b.stage ? `On-scene ${b.stage}` : 'Assisted transfer'),
          JSON.stringify(b.equipment || []),
          Number(b.crewRequired || b.crewCount || 2),
          notesText,
          req.user.name
        ]
      );
      if (outcome === 'STOP') {
        const escId = `esc-${crypto.randomUUID().slice(0, 8)}`;
        await client.query(
          `INSERT INTO job_escalations (id, org_id, job_uuid, reason, summary, raised_by, status)
           VALUES ($1,$2,$3,'BARIATRIC',$4,$5,'OPEN')`,
          [escId, req.user.orgId, req.params.uuid, `Handling STOP (${b.stage || 'ON_SCENE'}): ${b.stopReason || b.note || 'Manual handling cannot proceed safely'}`, req.user.name]
        );
      }
    });
    res.status(201).json({ id, ok: true, escalated: outcome === 'STOP' });
  } catch (err) {
    next(err);
  }
});

/* ---------- Daily Crew Fitness Declarations ---------- */
router.get('/fitness-declarations', async (req, res, next) => {
  try {
    const date = String(req.query.date || new Date().toISOString().slice(0, 10));
    const canViewAll = ['rm', 'dir', 'gov', 'fleet', 'aud'].includes(req.user.role) || req.user.perms.includes('fleet.fitness.view');
    const filterSid = req.query.staffId === 'ME' ? (req.user.staffId || req.user.id) : (req.query.staffId || (!canViewAll ? (req.user.staffId || req.user.id) : null));
    const { rows } = await db.query(
      filterSid
        ? `SELECT staff_id || ' · ' || staff_name AS "staffId", staff_id AS "rawStaffId", submitted_at AS "capturedAt",
                  COALESCE(answers->>'temperatureBand', 'NORMAL') AS "temperatureBand", fit_for_duty AS "allOk"
             FROM fitness_declarations WHERE org_id = $1 AND declaration_date = $2 AND staff_id = $3 ORDER BY submitted_at DESC`
        : `SELECT staff_id || ' · ' || staff_name AS "staffId", staff_id AS "rawStaffId", submitted_at AS "capturedAt",
                  COALESCE(answers->>'temperatureBand', 'NORMAL') AS "temperatureBand", fit_for_duty AS "allOk"
             FROM fitness_declarations WHERE org_id = $1 AND declaration_date = $2 ORDER BY submitted_at DESC`,
      filterSid ? [req.user.orgId, date, filterSid] : [req.user.orgId, date]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/fitness-declarations', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const staffId = b.staffId || req.user.staffId || req.user.id;
    const declDate = String(b.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const tempBand = String(b.temperatureBand || 'NORMAL').toUpperCase();
    const fitForDuty = b.allOk !== undefined ? Boolean(b.allOk) : (tempBand === 'NORMAL' && b.alcoholClear !== false && b.medsClear !== false);
    const id = `fd-${crypto.randomUUID().slice(0, 8)}`;

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO fitness_declarations (id, org_id, template_id, declaration_date, staff_id, staff_name, fit_for_duty, answers)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
        [
          id,
          req.user.orgId,
          b.templateId || 'FDT-01',
          declDate,
          staffId,
          req.user.name,
          fitForDuty,
          JSON.stringify({ temperatureBand: tempBand, alcoholClear: b.alcoholClear !== false, medsClear: b.medsClear !== false, note: b.note || '' })
        ]
      );
      await appendAuditEntry(client, {
        orgId: req.user.orgId,
        actorUserId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.roleTitle,
        moduleName: 'Crew app',
        actionText: `Submitted Fit-for-duty declaration (${fitForDuty ? 'FIT' : 'NOT FIT – blocked'})`,
        recordRef: staffId
      });
    });

    res.status(201).json({ id, staffId, declarationDate: declDate, temperatureBand: tempBand, allOk: fitForDuty });
  } catch (err) {
    next(err);
  }
});

router.get('/fitness-declaration-templates', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM fitness_declaration_templates WHERE org_id = $1 ORDER BY created_at DESC`,
      [req.user.orgId]
    );
    const data = rows.map((r) => {
      const q = r.questions;
      const items = Array.isArray(q) ? q : (q && Array.isArray(q.items) ? q.items : []);
      const temperatureBands = q && Array.isArray(q.temperatureBands) ? q.temperatureBands : [
        { code: 'NORMAL', label: '34–37.3 °C', ok: true },
        { code: 'HIGH', label: 'Above 37.3 °C', ok: false },
        { code: 'LOW', label: 'Below 34 °C', ok: false }
      ];
      return {
        ...r,
        items,
        temperatureBands,
        createdById: r.created_by_id,
        createdBy: r.created_by_id
      };
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

router.post('/fitness-declaration-templates', requireWritable, requireAnyPerm(['fleet.vehicle.manage', 'compliance.registration.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const id = `fdt-${crypto.randomUUID().slice(0, 8)}`;
    const payload = Array.isArray(b.temperatureBands)
      ? { items: b.items || b.questions || [], temperatureBands: b.temperatureBands }
      : (b.items || b.questions || []);
    await db.query(
      `INSERT INTO fitness_declaration_templates (id, org_id, title, questions, status, created_by_id)
       VALUES ($1,$2,$3,$4::jsonb,'DRAFT',$5)`,
      [id, req.user.orgId, b.title || 'Fitness Declaration Template', JSON.stringify(payload), req.user.id]
    );
    res.status(201).json({ id, status: 'DRAFT', version: 1, createdById: req.user.id, createdBy: req.user.name });
  } catch (err) {
    next(err);
  }
});

router.post('/fitness-declaration-templates/:id/publish', requireWritable, requireAnyPerm(['fleet.vehicle.manage', 'compliance.registration.manage']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM fitness_declaration_templates WHERE org_id = $1 AND id = $2 LIMIT 1`,
      [req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Template not found' });

    const fourEyesErr = checkFourEyes(
      rows[0].created_by_id,
      req.user.id,
      'Four-eyes control: template must be published by a second person'
    );
    if (fourEyesErr) return res.status(403).json({ code: fourEyesErr.code, detail: fourEyesErr.message });

    await db.query(
      `UPDATE fitness_declaration_templates SET status = 'PUBLISHED', published_by_id = $1, published_at = NOW()
        WHERE org_id = $2 AND id = $3`,
      [req.user.id, req.user.orgId, req.params.id]
    );
    res.json({ ok: true, id: req.params.id, status: 'PUBLISHED' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
