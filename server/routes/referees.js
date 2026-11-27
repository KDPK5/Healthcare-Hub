const express = require('express');
const db = require('../db/pool');
const { appendAuditEntry } = require('../adapters/ledger');

const router = express.Router();

/**
 * Unauthenticated single-use referee reply endpoints (WF-06).
 * Only exposes minimal role context — zero candidate personal details in URL or payload.
 */
router.get('/public/referees/:token', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT ri.id, ri.org_id, ri.referee_kind AS "refereeKind", ri.referee_name AS "refereeName",
              ri.status, ri.expires_at AS "expiresAt", ra.job_role AS "roleTitle"
         FROM referee_invites ri
         LEFT JOIN recruitment_applications ra ON ra.id = ri.job_application_id
        WHERE ri.token = $1 LIMIT 1`,
      [req.params.token]
    );
    if (!rows.length) return res.status(404).json({ code: 'INVALID_TOKEN', detail: 'Referee invitation not found' });
    const inv = rows[0];
    if (inv.status !== 'SENT') {
      return res.status(410).json({ code: 'ALREADY_SUBMITTED', detail: 'Reference already submitted' });
    }
    if (new Date(inv.expiresAt) < new Date()) {
      return res.status(410).json({ code: 'TOKEN_EXPIRED', detail: 'Reference link has expired' });
    }
    res.json({
      id: inv.id,
      refereeKind: inv.refereeKind,
      refereeName: inv.refereeName,
      roleAppliedFor: inv.roleTitle || 'Crew role',
      expiresAt: inv.expiresAt
    });
  } catch (err) {
    next(err);
  }
});

router.post('/public/referees/:token', async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.relationship || !b.recommendation) {
      return res.status(400).json({ code: 'INVALID_PAYLOAD', detail: 'relationship and recommendation are required' });
    }

    const { rows } = await db.query(`SELECT * FROM referee_invites WHERE token = $1 LIMIT 1`, [req.params.token]);
    if (!rows.length) return res.status(404).json({ code: 'INVALID_TOKEN', detail: 'Referee invitation not found' });

    const inv = rows[0];
    if (inv.status !== 'SENT') return res.status(410).json({ code: 'ALREADY_SUBMITTED', detail: 'Reference already submitted' });
    if (new Date(inv.expires_at) < new Date()) return res.status(410).json({ code: 'TOKEN_EXPIRED', detail: 'Reference link expired' });

    await db.withTransaction(async (client) => {
      await client.query(
        `UPDATE referee_invites SET status = 'REPLIED', reply_payload = $1::jsonb, replied_at = NOW() WHERE id = $2`,
        [JSON.stringify(b), inv.id]
      );
      await appendAuditEntry(client, {
        orgId: inv.org_id,
        actorName: `${inv.referee_name} (Referee portal)`,
        actorRole: 'External referee',
        moduleName: 'Staff',
        actionText: `Submitted reference reply via one-time link (${inv.referee_kind})`,
        recordRef: inv.job_application_id || inv.id
      });
    });

    res.status(201).json({ ok: true, status: 'REPLIED' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
