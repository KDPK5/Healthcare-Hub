const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../db/pool');
const { requireAuth, requireAnyPerm, requireWritable } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');
const { buildFormPdfBuffer } = require('../adapters/pdfGenerator');
const { uploadEvidenceBuffer } = require('../adapters/blobStorage');

const router = express.Router();

const UPLOAD_CODES = {
  CV: 'CV',
  APP: 'Application form',
  ID: 'Identity document',
  RTW: 'Right-to-work evidence',
  DBS: 'DBS certificate',
  QUAL: 'Qualification certificates',
  DL: 'Driving licence and DVLA check',
  EMPD: 'Employee details form',
  IV: 'Interview assessment',
  REF: 'Reference replies',
  OH: 'Health questionnaire'
};

const FORM_DOCS = {
  CONF: [
    ['statement', 'Statement of confidentiality – signed'],
    ['agreement', 'Confidentiality agreement – signed']
  ],
  ICT: [['code', 'ICT and digital communications code – signed']],
  WTD: [['optout', '48-hour opt-out agreement – signed']]
};

router.use(requireAuth);

async function loadStaffPerson(orgId, staffId) {
  const { rows } = await db.query(
    `SELECT * FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`,
    [orgId, staffId]
  );
  return rows[0] || null;
}

async function assembleFormResponse(orgId, staff, code, viewerPerms = []) {
  const formRes = await db.query(
    `SELECT * FROM requirement_forms WHERE org_id = $1 AND staff_id = $2 AND code = $3 LIMIT 1`,
    [orgId, staff.id, code]
  );
  const histRes = await db.query(
    `SELECT at, actor, summary FROM form_history WHERE org_id = $1 AND staff_id = $2 AND code = $3 ORDER BY at ASC`,
    [orgId, staff.id, code]
  );
  const fileRes = await db.query(
    `SELECT id, version_id, kind, doc_key, title, filename, mime_type, size_bytes, created_at, uploaded_by_name, state
       FROM evidence_files
      WHERE org_id = $1 AND staff_id = $2 AND form_code = $3
      ORDER BY created_at ASC`,
    [orgId, staff.id, code]
  );

  const items = staff.items || {};
  const item = items[code] || { s: 'none' };
  const savedValues = formRes.rows.length ? formRes.rows[0].values || {} : {};

  // Mask identity docNo to last 4 chars (WF-02) & mask bank/NI/UTR unless payroll permission held (WF-14/WF-31)
  const values = Object.assign(
    code === 'DBS' ? { _dbsRefs: [] } : {},
    savedValues
  );
  if (code === 'ID' && values.docNo && String(values.docNo).length > 4) {
    values.docNo = '••••' + String(values.docNo).slice(-4);
  }
  const canSeePayroll = viewerPerms.includes('staff.payroll.view') || viewerPerms.includes('staff.payroll.manage');
  if (code === 'EMPD' && !canSeePayroll) {
    if (values.ac) values.ac = '••••••••';
    if (values.sc) values.sc = '••-••-••';
    if (values.ni) values.ni = '•• •• •• •';
    if (values.utr) values.utr = '••••••••••';
  }
  if (code === 'DBS') {
    const refsRes = await db.query(
      `SELECT reason, summary, submitted_on AS "consideredOn", status AS decision, logged_by AS by
         FROM dbs_referrals
        WHERE org_id = $1 AND staff_id = $2
        ORDER BY created_at DESC`,
      [orgId, staff.id]
    );
    values._dbsRefs = refsRes.rows;
  }

  const history = [];
  if (item && (item.s === 'ok' || item.s === 'rcv')) {
    history.push([
      `${item.rcv || '2026-10-22'} 10:14`,
      String(item.by || staff.name).replace(/ \(.*\)/, ''),
      `Submitted ${UPLOAD_CODES[code] || code}`
    ]);
    if (item.s === 'ok' && item.von) {
      history.push([`${item.von} 09:42`, item.vby || 'Sarah Jenkins', 'Verified']);
    }
  }
  for (const h of histRes.rows) {
    history.push([new Date(h.at).toISOString().slice(0, 16).replace('T', ' '), h.actor, h.summary]);
  }

  const files = fileRes.rows.map((f) => ({
    id: f.id,
    versionId: f.version_id,
    kind: f.kind,
    docKey: f.doc_key,
    title: f.title,
    name: f.filename,
    mime: f.mime_type,
    sizeBytes: f.size_bytes,
    at: f.created_at,
    by: f.uploaded_by_name,
    state: f.state
  }));

  // Surface standard virtual file entries for verified seeded items without uploaded binary yet
  if ((item.s === 'ok' || item.s === 'rcv') && files.length === 0) {
    if (UPLOAD_CODES[code]) {
      files.push({
        id: `f-${staff.id}-${code}`,
        versionId: `v-${staff.id}-${code}`,
        kind: 'UPLOAD',
        title: UPLOAD_CODES[code],
        name: item.file || `${code}_${staff.name.replace(/\s+/g, '')}.pdf`,
        mime: 'application/pdf',
        sizeBytes: 94210,
        at: `${item.rcv || '2026-10-22'}T10:15:00Z`,
        by: String(item.by || staff.name).replace(/ \(.*\)/, ''),
        state: item.s === 'ok' ? 'VERIFIED' : 'PENDING_VERIFICATION'
      });
    }
    for (const [docKey, title] of FORM_DOCS[code] || []) {
      files.push({
        id: `g-${staff.id}-${code}-${docKey}`,
        versionId: `vg-${staff.id}-${code}-${docKey}`,
        kind: 'FORM',
        docKey,
        title,
        name: `${code}_${docKey}.pdf`,
        mime: 'application/pdf',
        sizeBytes: 62400,
        at: `${item.rcv || '2026-10-22'}T11:05:00Z`,
        by: item.vby || 'Sarah Jenkins',
        state: item.s === 'ok' ? 'VERIFIED' : 'PENDING_VERIFICATION'
      });
    }
  }

  return {
    values,
    history,
    files,
    item,
    requirementInstanceId: `ri-${staff.id}-${code}`
  };
}

/**
 * GET /api/v1/staff/:id/forms/:code
 */
router.get(
  '/staff/:id/forms/:code',
  requireAnyPerm(['staff.profile.view_basic', 'staff.profile.manage']),
  async (req, res, next) => {
    try {
      const staff = await loadStaffPerson(req.user.orgId, req.params.id);
      if (!staff) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff record not found' });

      // Crew can view only their own profile forms unless holding staff.profile.manage
      if (
        !req.user.perms.includes('staff.profile.manage') &&
        req.user.staffId &&
        req.user.staffId !== staff.id
      ) {
        return res.status(403).json({ code: 'FORBIDDEN', detail: 'Crew may only view their own person file forms' });
      }

      const code = String(req.params.code || '').toUpperCase();
      const payload = await assembleFormResponse(req.user.orgId, staff, code, req.user.perms);
      res.json(payload);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/v1/staff/:id/forms/:code
 */
router.put(
  '/staff/:id/forms/:code',
  requireWritable,
  requireAnyPerm(['staff.profile.manage', 'staff.profile.view_basic']),
  async (req, res, next) => {
    try {
      const staff = await loadStaffPerson(req.user.orgId, req.params.id);
      if (!staff) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff record not found' });

      if (
        !req.user.perms.includes('staff.profile.manage') &&
        req.user.staffId !== staff.id
      ) {
        return res.status(403).json({ code: 'FORBIDDEN', detail: 'Cannot modify another person’s form' });
      }

      const code = String(req.params.code || '').toUpperCase();
      const hasManage = req.user.perms.includes('staff.profile.manage');
      if (!hasManage && ['IV', 'DBS', 'DA'].includes(code)) {
        return res.status(403).json({
          code: 'FORBIDDEN',
          detail: `Section ${code} can only be completed by HR, a driving assessor, or a manager`
        });
      }

      // Equality Act 2010 s.60: self-service health questionnaire cannot be submitted before an offer / post-offer stage
      if (!hasManage && code === 'OH' && staff.stage === 'Candidate') {
        return res.status(403).json({
          code: 'PRE_OFFER_HEALTH_BLOCKED',
          detail: 'Equality Act 2010 s60: health questionnaire opens only after an offer is recorded'
        });
      }

      const body = req.body || {};
      const incomingValues = Object.assign({}, body.values || {});
      const incomingSigs = Object.assign({}, body.signatures || {});

      // Strip HR / Assessor / Manager-only fields for self-service crew & candidate updates
      if (!hasManage) {
        const lockedByForm = {
          CV: ['match', 'disc', 'chkBy', 'chkOn'],
          ID: ['seen', 'copy', 'checkedBy', 'checkedOn'],
          RTW: ['method', 'checkOn', 'by', 'exp', 'follow', 'restr'],
          REF: ['r1st', 'r2st', 'r1sat', 'r1v', 'r1c', 'r2sat', 'r2v', 'r2c'],
          OH: ['outcome', 'adj', 'ohNote'],
          DL: ['aOn', 'aBy', 'aVeh', 'aDoc', 'aEye', 'aComm', 'dvlaOn', 'dvlaNext', 'risk']
            .concat(Array.from({ length: 20 }, (_, i) => `g${i}`)),
          EMPD: ['rate', 'ot', 'rateBy', 'auth'],
          ICT: ['mname', 'mon'],
          WTD: ['mname', 'msig', 'mon']
        };
        for (const k of lockedByForm[code] || []) delete incomingValues[k];
        if (code === 'ICT') delete incomingSigs.ict2;
        if (code === 'WTD') delete incomingSigs.wtd2;
      }

      const existing = await db.query(
        `SELECT "values" FROM requirement_forms WHERE org_id = $1 AND staff_id = $2 AND code = $3 LIMIT 1`,
        [req.user.orgId, staff.id, code]
      );
      const merged = Object.assign({}, existing.rows[0]?.values || {}, incomingValues);
      if (typeof incomingSigs === 'object') {
        for (const [k, v] of Object.entries(incomingSigs)) {
          merged[`sig_${k}`] = v;
        }
      }

      const items = Object.assign({}, staff.items || {});
      const curItem = items[code] || { s: 'none' };
      const todayIso = new Date().toISOString().slice(0, 10);
      const actorLabel = req.user.role === 'cand' ? `${req.user.name} (candidate portal)` : req.user.name;
      if (curItem.s === 'none' || curItem.s === 'req' || curItem.s === 'rej') {
        items[code] = { s: 'rcv', by: actorLabel, rcv: todayIso };
      }

      await db.withTransaction(async (client) => {
        await client.query(
          `INSERT INTO requirement_forms (org_id, staff_id, code, "values", item_snapshot, requirement_instance_id, updated_by, updated_at)
           VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,NOW())
           ON CONFLICT (org_id, staff_id, code)
           DO UPDATE SET "values" = EXCLUDED."values", item_snapshot = EXCLUDED.item_snapshot, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
          [
            req.user.orgId,
            staff.id,
            code,
            JSON.stringify(merged),
            JSON.stringify(items[code]),
            `ri-${staff.id}-${code}`,
            req.user.name
          ]
        );

        await client.query(
          `INSERT INTO form_history (org_id, staff_id, code, actor, summary, "values")
           VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
          [req.user.orgId, staff.id, code, req.user.name, `Updated ${body.tab || code}`, JSON.stringify(merged)]
        );

        await client.query(`UPDATE staff_members SET items = $1::jsonb, updated_at = NOW() WHERE id = $2`, [
          JSON.stringify(items),
          staff.id
        ]);

        // Keep app_state_records['people'] aligned
        const stateRow = await client.query(
          `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people' AND record_id = $2`,
          [req.user.orgId, staff.id]
        );
        if (stateRow.rows.length) {
          const p = Object.assign({}, stateRow.rows[0].payload, { items });
          await client.query(
            `UPDATE app_state_records SET payload = $1::jsonb, version = version + 1, updated_by = $2, updated_at = NOW()
              WHERE org_id = $3 AND collection_key = 'people' AND record_id = $4`,
            [JSON.stringify(p), req.user.name, req.user.orgId, staff.id]
          );
        }

        await appendAuditEntry(client, {
          orgId: req.user.orgId,
          actorUserId: req.user.id,
          actorName: req.user.name,
          actorRole: req.user.roleTitle,
          moduleName: 'Staff',
          actionText: `Updated person file form ${code} for ${staff.name}`,
          recordRef: staff.id
        });
      });

      const updatedStaff = await loadStaffPerson(req.user.orgId, staff.id);
      const responsePayload = await assembleFormResponse(req.user.orgId, updatedStaff, code, req.user.perms);
      res.json(responsePayload);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/v1/staff/:id/forms/:code/documents/:docKey
 * Generates real PDF document, writes to storage & evidence_files, and returns file metadata.
 */
router.post(
  '/staff/:id/forms/:code/documents/:docKey',
  requireWritable,
  requireAnyPerm(['staff.profile.manage', 'staff.profile.view_basic']),
  async (req, res, next) => {
    try {
      const staff = await loadStaffPerson(req.user.orgId, req.params.id);
      if (!staff) return res.status(404).json({ code: 'NOT_FOUND', detail: 'Staff record not found' });

      const code = String(req.params.code || '').toUpperCase();
      const docKey = String(req.params.docKey || 'document');
      const formRes = await db.query(
        `SELECT "values" FROM requirement_forms WHERE org_id = $1 AND staff_id = $2 AND code = $3 LIMIT 1`,
        [req.user.orgId, staff.id, code]
      );
      const values = formRes.rows[0]?.values || {};

      const docTitle =
        (FORM_DOCS[code] || []).find((d) => d[0] === docKey)?.[1] || `${code} ${docKey} record`;
      const pdfBuf = buildFormPdfBuffer({
        title: docTitle,
        staffId: staff.id,
        staffName: staff.name,
        formCode: code,
        docKey,
        values,
        actorName: req.user.name
      });

      const fileId = `g-${staff.id}-${code}-${docKey}-${Date.now()}`;
      const versionId = `vg-${staff.id}-${code}-${docKey}-${crypto.randomBytes(4).toString('hex')}`;
      const filename = `${staff.id}_${code}_${docKey}.pdf`;
      const stored = await uploadEvidenceBuffer({
        orgId: req.user.orgId,
        staffId: staff.id,
        versionId,
        filename,
        buffer: pdfBuf,
        mimeType: 'application/pdf'
      });
      const filePath = stored.storagePath;
      const sha256 = stored.sha256;

      await db.withTransaction(async (client) => {
        await client.query(
          `INSERT INTO evidence_files
            (id, version_id, org_id, staff_id, form_code, doc_key, kind, title, filename, mime_type, size_bytes, storage_path, sha256, state, uploaded_by_id, uploaded_by_name)
           VALUES ($1,$2,$3,$4,$5,$6,'FORM',$7,$8,'application/pdf',$9,$10,$11,'PENDING_VERIFICATION',$12,$13)`,
          [
            fileId,
            versionId,
            req.user.orgId,
            staff.id,
            code,
            docKey,
            docTitle,
            filename,
            pdfBuf.length,
            filePath,
            sha256,
            req.user.id,
            req.user.name
          ]
        );
        await appendAuditEntry(client, {
          orgId: req.user.orgId,
          actorUserId: req.user.id,
          actorName: req.user.name,
          actorRole: req.user.roleTitle,
          moduleName: 'Staff',
          actionText: `Generated PDF ${filename} from form ${code}`,
          recordRef: staff.id
        });
      });

      res.status(201).json({
        id: fileId,
        versionId,
        kind: 'FORM',
        docKey,
        title: docTitle,
        name: filename,
        mime: 'application/pdf',
        sizeBytes: pdfBuf.length,
        at: new Date().toISOString(),
        by: req.user.name,
        state: 'PENDING_VERIFICATION'
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
