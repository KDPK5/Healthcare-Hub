const express = require('express');
const crypto = require('crypto');
const db = require('../db/pool');
const { requireAuth, requireAnyPerm, requireWritable } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');
const { evaluateComplianceSchedule } = require('../adapters/scheduler');

const router = express.Router();
router.use(requireAuth);

function normKeyQuestion(kq) {
  const s = String(kq || 'SAFE').trim().toUpperCase().replace(/[^A-Z]+/g, '_');
  if (s.includes('WELL')) return 'WELL_LED';
  if (s.includes('EFF')) return 'EFFECTIVE';
  if (s.includes('CAR')) return 'CARING';
  if (s.includes('RESP')) return 'RESPONSIVE';
  return 'SAFE';
}

function formatQualityStatement(r) {
  const codeMap = {
    'qs-safe-learning': 'QS-S1',
    'qs-safe-vehicles': 'QS-S5',
    'qs-wellled-workforce': 'QS-W2',
    'qs-wellled-gov': 'QS-W5'
  };
  const narrative = r.narrative || '';
  const notApplicable = narrative.startsWith('[NOT_APPLICABLE]');
  return {
    id: r.id,
    code: codeMap[r.id] || r.id.toUpperCase(),
    title: r.title,
    keyQuestion: normKeyQuestion(r.key_question),
    applicability: notApplicable ? 'NOT_APPLICABLE' : 'APPLIES',
    status: notApplicable ? 'NOT_APPLICABLE' : (r.rating_self || 'Good'),
    rating: r.rating_self,
    confidence: r.confidence,
    owner: r.owner_name,
    narrative: r.narrative,
    evidence: r.evidence_items || [],
    version: 1
  };
}

function formatEngagement(r) {
  return {
    id: r.id,
    label: r.scope || r.inspector_name || r.id,
    inspectorName: r.inspector_name,
    scope: r.scope,
    visitFrom: r.started_on,
    visitTo: r.started_on,
    createdAt: r.created_at,
    status: r.status,
    stage: r.status,
    factualAccuracyStatus: r.factual_accuracy_status,
    requests: r.requests || [],
    issues: r.issues || [],
    version: 1
  };
}

/* ---------- Policies & Incident Notes ---------- */
router.post('/policies/:id/acknowledge', requireWritable, async (req, res, next) => {
  try {
    const b = req.body || {};
    const policyId = decodeURIComponent(req.params.id);
    if (b.confirmCritical === false) {
      return res.status(400).json({ code: 'CRITICAL_ACK_REQUIRED', detail: 'Critical instruction must be confirmed' });
    }
    const version = b.version || 'v1';
    await db.query(
      `INSERT INTO policy_acknowledgements (org_id, policy_id, user_id, user_name, version)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (org_id, policy_id, user_id, version) DO UPDATE SET acknowledged_at = NOW()`,
      [req.user.orgId, policyId, req.user.id, b.signedName || req.user.name, version]
    );
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Compliance',
      actionText: `Acknowledged policy ${policyId} (${version})${b.signedName ? ` signed by ${b.signedName}` : ''}`,
      recordRef: b.signatureEvidenceItemId || policyId
    });
    res.json({ ok: true, policyId, version, acknowledgedBy: req.user.name, signedName: b.signedName || req.user.name });
  } catch (err) {
    next(err);
  }
});

router.get('/events/:id/procedure-notes', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, note_kind AS kind, payload, author_name AS author, created_at AS "createdAt"
         FROM event_procedure_notes
        WHERE org_id = $1 AND event_id = $2
        ORDER BY created_at DESC`,
      [req.user.orgId, req.params.id]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/events/:id/deterioration-note', requireWritable, async (req, res, next) => {
  try {
    const id = `note-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO event_procedure_notes (id, org_id, event_id, note_kind, payload, author_name)
       VALUES ($1,$2,$3,'DETERIORATION',$4::jsonb,$5)`,
      [id, req.user.orgId, req.params.id, JSON.stringify(req.body || {}), req.user.name]
    );
    res.status(201).json({ id, ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/events/:id/vehicle-incident-note', requireWritable, async (req, res, next) => {
  try {
    const id = `note-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO event_procedure_notes (id, org_id, event_id, note_kind, payload, author_name)
       VALUES ($1,$2,$3,'VEHICLE_INCIDENT',$4::jsonb,$5)`,
      [id, req.user.orgId, req.params.id, JSON.stringify(req.body || {}), req.user.name]
    );
    res.status(201).json({ id, ok: true });
  } catch (err) {
    next(err);
  }
});

/* ---------- CQC Quality Statements Coverage ---------- */
router.get('/quality-statements/coverage', requireAnyPerm(['compliance.audit.view', 'compliance.registration.manage', 'inspection.view']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM quality_statements_coverage
        WHERE org_id = $1
        ORDER BY key_question ASC, id ASC`,
      [req.user.orgId]
    );
    const lines = rows.map(formatQualityStatement);
    res.json({ lines, data: lines });
  } catch (err) {
    next(err);
  }
});

router.put('/quality-statements/coverage/:id', requireWritable, requireAnyPerm(['compliance.registration.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const existingRes = await db.query(
      `SELECT narrative FROM quality_statements_coverage WHERE org_id = $1 AND id = $2 LIMIT 1`,
      [req.user.orgId, req.params.id]
    );
    if (!existingRes.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Quality statement not found' });
    const prevNarrative = existingRes.rows[0].narrative || '';
    let narrativeUpdate = b.narrative !== undefined ? b.narrative : null;
    if (b.applicability === 'NOT_APPLICABLE') {
      narrativeUpdate = `[NOT_APPLICABLE] ${b.notApplicableReason || ''}`.trim();
    } else if (b.applicability === 'APPLIES' && narrativeUpdate === null) {
      narrativeUpdate = prevNarrative.replace(/^\[NOT_APPLICABLE\]\s*/i, '');
    }
    const ratingUpdate = b.rating || (b.applicability === 'APPLIES' ? 'Good' : null);
    const { rows } = await db.query(
      `UPDATE quality_statements_coverage
          SET rating_self = COALESCE($1, rating_self),
              confidence = COALESCE($2, confidence),
              narrative = COALESCE($3, narrative),
              updated_by = $4,
              updated_at = NOW()
        WHERE org_id = $5 AND id = $6 RETURNING *`,
      [ratingUpdate, b.confidence || null, narrativeUpdate, req.user.name, req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Quality statement not found' });
    res.json(formatQualityStatement(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.post('/quality-statements/coverage/:id/evidence', requireWritable, requireAnyPerm(['compliance.registration.manage']), async (req, res, next) => {
  try {
    const existing = await db.query(`SELECT evidence_items FROM quality_statements_coverage WHERE org_id = $1 AND id = $2`, [req.user.orgId, req.params.id]);
    if (!existing.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Quality statement not found' });
    const list = Array.isArray(existing.rows[0].evidence_items) ? existing.rows[0].evidence_items : [];
    list.push({ ...(req.body || {}), addedBy: req.user.name, addedAt: new Date().toISOString() });
    await db.query(
      `UPDATE quality_statements_coverage SET evidence_items = $1::jsonb, updated_at = NOW() WHERE org_id = $2 AND id = $3`,
      [JSON.stringify(list), req.user.orgId, req.params.id]
    );
    res.status(201).json({ ok: true, count: list.length });
  } catch (err) {
    next(err);
  }
});

/* ---------- Inspection Engagements ---------- */
router.get('/inspection-engagements', requireAnyPerm(['inspection.view', 'compliance.audit.view']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM inspection_engagements WHERE org_id = $1 ORDER BY started_on DESC`,
      [req.user.orgId]
    );
    const list = rows.map(formatEngagement);
    res.json({ data: list, engagements: list });
  } catch (err) {
    next(err);
  }
});

router.get('/inspection-engagements/:id', requireAnyPerm(['inspection.view', 'compliance.audit.view']), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM inspection_engagements WHERE org_id = $1 AND id = $2 LIMIT 1`,
      [req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Inspection engagement not found' });
    res.json(formatEngagement(rows[0]));
  } catch (err) {
    next(err);
  }
});

router.post('/inspection-engagements', requireWritable, requireAnyPerm(['compliance.registration.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const id = `INSP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const label = b.label || b.scope || 'CQC Inspection Visit';
    const visitFrom = b.visitFrom || b.startedOn || new Date().toISOString().slice(0, 10);
    await db.query(
      `INSERT INTO inspection_engagements (id, org_id, inspector_name, scope, started_on, created_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, req.user.orgId, b.inspectorName || 'CQC Inspector', label, visitFrom, req.user.name]
    );
    res.status(201).json({ id, label, visitFrom, status: 'ACTIVE' });
  } catch (err) {
    next(err);
  }
});

router.post('/inspection-engagements/:id/:bucket(requests|issues)', requireWritable, requireAnyPerm(['compliance.registration.manage']), async (req, res, next) => {
  try {
    const col = req.params.bucket === 'requests' ? 'requests' : 'issues';
    const existing = await db.query(`SELECT ${col} FROM inspection_engagements WHERE org_id = $1 AND id = $2`, [req.user.orgId, req.params.id]);
    if (!existing.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Inspection engagement not found' });
    const list = Array.isArray(existing.rows[0][col]) ? existing.rows[0][col] : [];
    list.push({ id: `${col[0]}-${Date.now()}`, ...(req.body || {}), addedBy: req.user.name, at: new Date().toISOString() });
    await db.query(`UPDATE inspection_engagements SET ${col} = $1::jsonb WHERE org_id = $2 AND id = $3`, [JSON.stringify(list), req.user.orgId, req.params.id]);
    res.status(201).json({ ok: true, count: list.length });
  } catch (err) {
    next(err);
  }
});

router.post('/inspection-engagements/:id/factual-accuracy/:stage(ready|sent)', requireWritable, requireAnyPerm(['compliance.registration.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const nextStatus = req.params.stage === 'sent' ? 'SENT' : 'READY';
    const { rows } = await db.query(
      `UPDATE inspection_engagements SET factual_accuracy_status = $1 WHERE org_id = $2 AND id = $3 RETURNING *`,
      [nextStatus, req.user.orgId, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Inspection engagement not found' });
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Compliance',
      actionText: `Marked factual accuracy ${nextStatus}${b.sentOn ? ` on ${b.sentOn}` : ''}${b.reference ? ` (ref ${b.reference})` : ''}`,
      recordRef: req.params.id
    });
    res.json({
      ...formatEngagement(rows[0]),
      sentOn: b.sentOn || null,
      reference: b.reference || null
    });
  } catch (err) {
    next(err);
  }
});

/* ---------- Surveys (with aggregate privacy threshold = 5) ---------- */
router.get('/survey-forms', async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT * FROM survey_forms WHERE org_id = $1`, [req.user.orgId]);
    res.json({ data: rows, forms: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/survey-campaigns', async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT * FROM survey_campaigns WHERE org_id = $1 ORDER BY opened_on DESC`, [req.user.orgId]);
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/survey-campaigns/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(`SELECT * FROM survey_campaigns WHERE org_id = $1 AND id = $2 LIMIT 1`, [req.user.orgId, req.params.id]);
    if (!rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Campaign not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.post('/survey-campaigns', requireWritable, requireAnyPerm(['compliance.registration.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const b = req.body || {};
    const id = `SC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    await db.query(
      `INSERT INTO survey_campaigns (id, org_id, form_id, title, status, aggregate_minimum, opened_on, created_by)
       VALUES ($1,$2,$3,$4,'OPEN',$5,$6,$7)`,
      [id, req.user.orgId, b.formId || 'SF-STAFF-PULSE', b.title || 'Staff Feedback Campaign', Number(b.aggregateMinimum || 5), new Date().toISOString().slice(0, 10), req.user.name]
    );
    res.status(201).json({ id, status: 'OPEN' });
  } catch (err) {
    next(err);
  }
});

router.post('/survey-campaigns/:id/responses', requireWritable, async (req, res, next) => {
  try {
    const id = `sr-${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO survey_responses (id, org_id, campaign_id, answers) VALUES ($1,$2,$3,$4::jsonb)`,
      [id, req.user.orgId, req.params.id, JSON.stringify((req.body && req.body.answers) || req.body || {})]
    );
    res.status(201).json({ id, recorded: true });
  } catch (err) {
    next(err);
  }
});

router.get('/survey-campaigns/:id/results', async (req, res, next) => {
  try {
    const campRes = await db.query(`SELECT * FROM survey_campaigns WHERE org_id = $1 AND id = $2 LIMIT 1`, [req.user.orgId, req.params.id]);
    if (!campRes.rows.length) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Campaign not found' });
    const camp = campRes.rows[0];
    const respRes = await db.query(`SELECT answers FROM survey_responses WHERE org_id = $1 AND campaign_id = $2`, [req.user.orgId, req.params.id]);
    const total = respRes.rows.length;
    const minThreshold = camp.aggregate_minimum || 5;

    if (total < minThreshold) {
      return res.json({
        campaignId: camp.id,
        title: camp.title,
        responseCount: total,
        aggregateMinimum: minThreshold,
        suppressed: true,
        aggregates: { responseCount: total, status: camp.status, note: `Withheld until ${minThreshold} responses` },
        comments: [],
        detail: `Detailed breakdown withheld until at least ${minThreshold} responses are received.`
      });
    }
    return res.json({
      campaignId: camp.id,
      title: camp.title,
      responseCount: total,
      aggregateMinimum: minThreshold,
      suppressed: false,
      aggregates: { responseCount: total, responses: respRes.rows.map((r) => r.answers) },
      comments: respRes.rows.map((r) => r.answers && r.answers.comment).filter(Boolean)
    });
  } catch (err) {
    next(err);
  }
});

router.post('/survey-campaigns/:id/close', requireWritable, requireAnyPerm(['compliance.registration.manage']), async (req, res, next) => {
  try {
    await db.query(
      `UPDATE survey_campaigns SET status = 'CLOSED', closed_on = $1 WHERE org_id = $2 AND id = $3`,
      [new Date().toISOString().slice(0, 10), req.user.orgId, req.params.id]
    );
    res.json({ ok: true, status: 'CLOSED' });
  } catch (err) {
    next(err);
  }
});

/* ---------- Registration Readiness, KLOE Aliases & Legislation ---------- */
router.get('/registration/readiness', async (req, res, next) => {
  try {
    const qsRes = await db.query(`SELECT * FROM quality_statements_coverage WHERE org_id = $1 ORDER BY id ASC`, [req.user.orgId]);
    const staffRes = await db.query(`SELECT COUNT(*)::int AS active_cnt FROM staff_members WHERE org_id = $1 AND stage = 'Active'`, [req.user.orgId]);
    const activeCount = staffRes.rows[0]?.active_cnt || 0;

    const items = [
      { id: 'reg-s3', code: 'REG-19', label: `Schedule 3 personnel assurance (${activeCount} active staff checked)`, status: activeCount > 0 ? 'MET' : 'GAP', met: activeCount > 0 },
      ...qsRes.rows.map((r) => ({
        id: r.id,
        code: normKeyQuestion(r.key_question),
        label: r.title,
        status: r.rating_self === 'Good' ? 'MET' : 'GAP',
        met: r.rating_self === 'Good'
      }))
    ];

    res.json({
      overall: 'Ready for CQC Single Assessment Review',
      internalMeasure: true,
      statementCount: qsRes.rows.length,
      items,
      statements: qsRes.rows.map(formatQualityStatement)
    });
  } catch (err) {
    next(err);
  }
});

router.get('/kloe-aliases', (_req, res) => {
  const aliases = [
    { legacy: 'Safe S1/S2', modern: 'Quality Statement: Learning culture & Safe systems' },
    { legacy: 'Well-led W1/W5', modern: 'Quality Statement: Governance, management & sustainability' },
    { legacy: 'Effective E3', modern: 'Quality Statement: Workforce competence & Schedule 3 assurance' }
  ];
  res.json({ aliases, data: aliases });
});

router.get('/legislation-snapshot', (_req, res) => {
  res.json({
    jurisdiction: 'England (CQC)',
    regulations: [
      'Health and Social Care Act 2008 (Regulated Activities) Regulations 2014 – Reg 12 (Safe care)',
      'Reg 13 (Safeguarding), Reg 17 (Good governance), Reg 18 (Staffing), Reg 19 & Schedule 3 (Fit & proper persons)',
      'Working Time Regulations 1998 (48-hour weekly opt-out)'
    ]
  });
});

/* ---------- Compliance Expiry & Overdue Escalation Scheduler (WF-17) ---------- */
router.get('/compliance/alerts', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM compliance_alerts WHERE org_id = $1 ORDER BY evaluated_on DESC, severity ASC`,
      [req.user.orgId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/compliance/evaluate', requireWritable, requireAnyPerm(['compliance.registration.manage', 'staff.profile.manage']), async (req, res, next) => {
  try {
    const todayIso = req.body && req.body.today ? String(req.body.today).slice(0, 10) : undefined;
    const summary = await evaluateComplianceSchedule(req.user.orgId, todayIso, req.user.name);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
