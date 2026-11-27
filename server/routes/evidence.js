const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db/pool');
const { requireAuth, requireWritable } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');
const { buildFormPdfBuffer } = require('../adapters/pdfGenerator');
const {
  UPLOAD_ROOT,
  uploadEvidenceBuffer,
  openDownloadStream,
  createReadSasUrl
} = require('../adapters/blobStorage');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }
});

router.use(requireAuth);

/**
 * POST /api/v1/evidence
 * Multipart file upload backed by private Azurite/Azure Blob (or local fallback) + PostgreSQL metadata row.
 */
router.post('/evidence', requireWritable, upload.single('file'), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file || !file.buffer) {
      return res.status(400).json({ code: 'FILE_REQUIRED', detail: 'No file provided in upload' });
    }

    let instanceIds = [];
    if (req.body && req.body.instanceIds) {
      try {
        instanceIds = Array.isArray(req.body.instanceIds)
          ? req.body.instanceIds
          : JSON.parse(req.body.instanceIds);
      } catch (_) {
        instanceIds = [String(req.body.instanceIds)];
      }
    }

    const firstInst = String(instanceIds[0] || '');
    const instMatch = /^ri-(ST-\d+)-([A-Z]+)$/.exec(firstInst);
    const staffId = req.body.staffId || (instMatch ? instMatch[1] : null);
    const formCode = req.body.formCode || (instMatch ? instMatch[2] : null);

    // Self-service roles may only upload to their own staff file
    if (
      staffId &&
      !req.user.perms.includes('staff.profile.manage') &&
      !req.user.perms.includes('fleet.manage') &&
      !req.user.perms.includes('fleet.vehicle.manage') &&
      req.user.staffId &&
      req.user.staffId !== staffId
    ) {
      return res.status(403).json({ code: 'FORBIDDEN', detail: 'Cannot upload evidence to another person’s file' });
    }

    const itemId = `ev-${crypto.randomUUID()}`;
    const versionId = `vu-${crypto.randomUUID()}`;
    const title = String((req.body && req.body.title) || file.originalname || 'Uploaded evidence');
    const mimeType = file.mimetype || 'application/octet-stream';
    const stored = await uploadEvidenceBuffer({
      orgId: req.user.orgId,
      staffId,
      versionId,
      filename: file.originalname,
      buffer: file.buffer,
      mimeType
    });

    const uploaderLabel = req.user.role === 'cand' ? `${req.user.name} (candidate portal)` : req.user.name;
    let updatedItem = null;

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO evidence_files
          (id, version_id, org_id, staff_id, form_code, kind, title, filename, mime_type, size_bytes, storage_path, sha256, state, instance_ids, uploaded_by_id, uploaded_by_name)
         VALUES ($1,$2,$3,$4,$5,'UPLOAD',$6,$7,$8,$9,$10,$11,'PENDING_VERIFICATION',$12::jsonb,$13,$14)`,
        [
          itemId,
          versionId,
          req.user.orgId,
          staffId,
          formCode,
          title,
          file.originalname,
          mimeType,
          stored.sizeBytes,
          stored.storagePath,
          stored.sha256,
          JSON.stringify(instanceIds),
          req.user.id,
          req.user.name
        ]
      );

      // Move linked requirement item to PENDING VERIFICATION ('rcv'), preserving prior verified metadata for renewals
      if (staffId && formCode) {
        const staffRes = await client.query(
          `SELECT * FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`,
          [req.user.orgId, staffId]
        );
        if (staffRes.rows.length) {
          const stRow = staffRes.rows[0];
          const items = Object.assign({}, stRow.items || {});
          const prevIt = items[formCode] || {};
          const todayIso = new Date().toISOString().slice(0, 10);
          const prevOk = prevIt.s === 'ok'
            ? { exp: prevIt.exp || null, vby: prevIt.vby || null, von: prevIt.von || null }
            : prevIt.s === 'rcv' ? prevIt.prev || null : null;
          updatedItem = {
            s: 'rcv',
            by: uploaderLabel,
            rcv: todayIso,
            file: file.originalname,
            versionId,
            exp: (req.body && req.body.exp) || prevIt.exp || null,
            note: (req.body && req.body.note) || ''
          };
          if (prevOk) updatedItem.prev = prevOk;
          items[formCode] = updatedItem;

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
      }

      await appendAuditEntry(client, {
        orgId: req.user.orgId,
        actorUserId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.roleTitle,
        moduleName: 'Staff',
        actionText: `Uploaded evidence: ${file.originalname}`,
        recordRef: staffId || itemId
      });
    });

    res.status(201).json({
      itemId,
      versionId,
      name: file.originalname,
      sizeBytes: stored.sizeBytes,
      mime: mimeType,
      storageBackend: stored.backend,
      item: updatedItem
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/evidence/:versionId/sas
 * Returns a short-lived (<= 5 minute) read-only SAS URL when stored in Azure/Azurite Blob (WF-02).
 */
router.get('/evidence/:versionId/sas', async (req, res, next) => {
  try {
    const versionId = req.params.versionId;
    const { rows } = await db.query(
      `SELECT * FROM evidence_files WHERE org_id = $1 AND version_id = $2 LIMIT 1`,
      [req.user.orgId, versionId]
    );
    if (!rows.length) {
      return res.status(404).json({ code: 'NOT_FOUND', detail: 'Evidence file not found' });
    }
    const rec = rows[0];
    const sas = await createReadSasUrl(rec.storage_path, req.query.ttl || 5);
    if (!sas) {
      return res.json({
        url: `/api/v1/evidence/${encodeURIComponent(versionId)}/content`,
        ttlMinutes: 5,
        backend: 'local'
      });
    }
    await appendAuditEntry(null, {
      orgId: req.user.orgId,
      actorUserId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.roleTitle,
      moduleName: 'Staff',
      actionText: `Issued <=5 min SAS link for evidence ${rec.filename}`,
      recordRef: rec.staff_id || rec.id
    });
    res.json({ ...sas, backend: 'azure' });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/evidence/:versionId/content
 * Serves uploaded binary (from Azurite/Azure Blob or legacy disk) OR dynamically generated compliance form PDF.
 */
router.get('/evidence/:versionId/content', async (req, res, next) => {
  try {
    const versionId = req.params.versionId;
    const { rows } = await db.query(
      `SELECT * FROM evidence_files WHERE org_id = $1 AND version_id = $2 LIMIT 1`,
      [req.user.orgId, versionId]
    );

    if (rows.length) {
      const rec = rows[0];
      const opened = await openDownloadStream(rec.storage_path);
      if (opened && opened.stream) {
        res.setHeader('Content-Type', rec.mime_type || opened.contentType || 'application/octet-stream');
        res.setHeader('Content-Disposition', `inline; filename="${rec.filename.replace(/"/g, '')}"`);
        return opened.stream.pipe(res);
      }
    }

    // Fallback: synthesize PDF for virtual/seeded versionId format vg-ST-0051-CONF-statement or v-ST-0051-DBS
    const match = /^v(g?)-(ST-\d+)-([A-Z]+)(?:-(.+))?$/.exec(versionId);
    const staffId = match ? match[2] : 'RECORD';
    const formCode = match ? match[3] : 'DOC';
    const docKey = match && match[4] ? match[4] : 'evidence';

    let values = {};
    let staffName = staffId;
    if (match) {
      const staffRes = await db.query(
        `SELECT name FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`,
        [req.user.orgId, staffId]
      );
      if (staffRes.rows.length) staffName = staffRes.rows[0].name;
      const formRes = await db.query(
        `SELECT "values" FROM requirement_forms WHERE org_id = $1 AND staff_id = $2 AND code = $3 LIMIT 1`,
        [req.user.orgId, staffId, formCode]
      );
      if (formRes.rows.length) values = formRes.rows[0].values || {};
    }

    const pdf = buildFormPdfBuffer({
      title: `${formCode} – ${docKey}`,
      staffId,
      staffName,
      formCode,
      docKey,
      values,
      actorName: req.user.name
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${staffId}-${formCode}-${docKey}.pdf"`);
    return res.send(pdf);
  } catch (err) {
    next(err);
  }
});

module.exports = {
  router,
  UPLOAD_ROOT
};
