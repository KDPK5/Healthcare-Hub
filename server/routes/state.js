const express = require('express');
const db = require('../db/pool');
const { requireAuth, requireWritable } = require('../middleware/auth');
const { loadOrgState, importMissingState, syncStateChanges } = require('../adapters/stateSync');
const { appendAuditEntry } = require('../adapters/ledger');

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/v1/state?today=YYYY-MM-DD
 * Returns full hydrated S.* collections from PostgreSQL + authenticated user profile.
 */
router.get('/state', async (req, res, next) => {
  try {
    const state = await loadOrgState(req.user.orgId, req.user);
    res.json({
      connected: state.connected,
      needsImport: state.needsImport,
      data: state.data,
      me: {
        id: req.user.id,
        name: req.user.name,
        initials: req.user.initials,
        staffNo: req.user.staffId,
        role: req.user.role,
        roleTitle: req.user.roleTitle,
        perms: req.user.perms,
        orgId: req.user.orgId,
        orgName: req.user.orgName
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/state/import
 * Imports any collections that do not yet exist in PostgreSQL.
 */
router.post('/state/import', requireWritable, async (req, res, next) => {
  try {
    const data = await importMissingState(req.user.orgId, req.body && req.body.data, req.user);
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/state/sync
 * Transactional diff application with RBAC and four-eyes guards.
 */
router.post('/state/sync', requireWritable, async (req, res, next) => {
  try {
    const result = await syncStateChanges(req.user.orgId, req.user, req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/activity
 * Appends immutable audit ledger entry from interactive UI actions.
 */
router.post('/activity', async (req, res, next) => {
  try {
    const { mod, act, rec, date, time } = req.body || {};
    if (!act) return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'act is required' });
    const entry = await appendAuditEntry(null, {
      orgId: req.user.orgId,
      occurredDate: date,
      occurredTime: time,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: String(mod || 'General'),
      actionText: String(act),
      recordRef: String(rec || mod || 'General')
    });
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/ledger
 * Returns latest 500 audit ledger rows (chronological), or incremental rows when afterSeq is set.
 */
router.get('/ledger', async (req, res, next) => {
  try {
    const afterSeq = req.query.afterSeq != null ? Number(req.query.afterSeq) : null;
    if (Number.isFinite(afterSeq) && afterSeq >= 0) {
      const { rows } = await db.query(
        `SELECT seq_no, occurred_date AS d, occurred_time AS t,
                actor_name AS who, actor_role AS role, module_name AS mod,
                action_text AS act, record_ref AS rec, prev_hash AS p, entry_hash AS h
           FROM audit_ledger
          WHERE org_id = $1 AND seq_no > $2
          ORDER BY seq_no ASC
          LIMIT 500`,
        [req.user.orgId, afterSeq]
      );
      return res.json({ entries: rows });
    }
    const { rows } = await db.query(
      `SELECT * FROM (
         SELECT seq_no, occurred_date AS d, occurred_time AS t,
                actor_name AS who, actor_role AS role, module_name AS mod,
                action_text AS act, record_ref AS rec, prev_hash AS p, entry_hash AS h
           FROM audit_ledger
          WHERE org_id = $1
          ORDER BY seq_no DESC
          LIMIT 500
       ) sub
       ORDER BY seq_no ASC`,
      [req.user.orgId]
    );
    res.json({ entries: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/ledger/verify
 * Verifies the cryptographic prev_hash/entry_hash linkage across persisted audit_ledger rows.
 */
router.get('/ledger/verify', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT seq_no, prev_hash, entry_hash
         FROM audit_ledger
        WHERE org_id = $1
        ORDER BY seq_no ASC`,
      [req.user.orgId]
    );
    let brokenAt = null;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].prev_hash && rows[i - 1].entry_hash && rows[i].prev_hash !== rows[i - 1].entry_hash) {
        brokenAt = rows[i].seq_no;
        break;
      }
    }
    res.json({ ok: brokenAt === null, totalEntries: rows.length, brokenAt });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/kv/:docPath(*) & PUT /api/v1/kv/:docPath(*)
 */
router.get('/kv/*', async (req, res, next) => {
  try {
    const docPath = req.params[0];
    const { rows } = await db.query(
      `SELECT payload FROM kv_documents WHERE org_id = $1 AND doc_path = $2 LIMIT 1`,
      [req.user.orgId, docPath]
    );
    if (!rows.length) {
      return res.json({ exists: false, data: null });
    }
    return res.json({ exists: true, data: rows[0].payload });
  } catch (err) {
    next(err);
  }
});

router.put('/kv/*', requireWritable, async (req, res, next) => {
  try {
    const docPath = req.params[0];
    const payload = req.body && req.body.data !== undefined ? req.body.data : req.body;
    await db.query(
      `INSERT INTO kv_documents (org_id, doc_path, payload, updated_by, updated_at)
       VALUES ($1,$2,$3::jsonb,$4,NOW())
       ON CONFLICT (org_id, doc_path)
       DO UPDATE SET payload = EXCLUDED.payload, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [req.user.orgId, docPath, JSON.stringify(payload || {}), req.user.name]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
