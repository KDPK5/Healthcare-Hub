const db = require('../db/pool');
const { appendAuditEntry } = require('./ledger');

const BASE_CHECKS = ['ID', 'DBS', 'REF', 'EMP', 'RTW', 'OH', 'MH', 'BLS', 'SG', 'IPC', 'IG', 'IND', 'CV', 'APP', 'IV', 'EMPD', 'CONF', 'ICT'];
const JOB_ROLE_CHECKS = {
  Driver: BASE_CHECKS.concat(['DL', 'DA']),
  'Care assistant': BASE_CHECKS.slice(),
  'Emergency care assistant': BASE_CHECKS.concat(['QUAL', 'DL']),
  Technician: BASE_CHECKS.concat(['QUAL', 'DL', 'DA']),
  Paramedic: BASE_CHECKS.concat(['QUAL', 'HCPC', 'DL', 'DA'])
};

const CONNECTED_COLLECTIONS = [
  { key: 'people', shape: 'map', idField: 'id' },
  { key: 'veh', shape: 'map', idField: 'id' },
  { key: 'def', shape: 'map', idField: 'id' },
  { key: 'inc', shape: 'map', idField: 'id' },
  { key: 'act', shape: 'map', idField: 'id' },
  { key: 'tpl', shape: 'map', idField: 'id' },
  { key: 'aud', shape: 'map', idField: 'id' },
  { key: 'esc', shape: 'map', idField: 'id' },
  { key: 'fjobs', shape: 'map', idField: 'id' },
  { key: 'lic', shape: 'map', idField: 'id' },
  { key: 'clean', shape: 'map', idField: 'id' },
  { key: 'jobStep', shape: 'map', idField: 'id' },
  { key: 'rules', shape: 'map', idField: 'id' },
  { key: 'cmpT', shape: 'map', idField: 'id' },
  { key: 'optOut', shape: 'map', idField: 'id' },
  { key: 'riddor', shape: 'map', idField: 'id' },
  { key: 'med', shape: 'map', idField: 'id' },
  { key: 'dspt', shape: 'map', idField: 'id' },
  { key: 'secure', shape: 'map', idField: 'id' },
  { key: 'stageT', shape: 'map', idField: 'id' },
  { key: 'dcNeed', shape: 'map', idField: 'id' },
  { key: 'notesRead', shape: 'map', idField: 'id' },
  { key: 'kpiT', shape: 'map', idField: 'id' },
  { key: 'cqA', shape: 'map', idField: 'id' },
  { key: 'corr', shape: 'array', idField: 'id' },
  { key: 'sessions', shape: 'array', idField: 'id' },
  { key: 'sup', shape: 'array', idField: 'id' },
  { key: 'cl', shape: 'array', idField: 'v' },
  { key: 'sop', shape: 'array', idField: 'v' },
  { key: 'checks', shape: 'array', idField: 'id' },
  { key: 'jobs', shape: 'array', idField: 'id' },
  { key: 'dep', shape: 'array', idField: 'id' },
  { key: 'pol', shape: 'array', idField: 'id' },
  { key: 'risk', shape: 'array', idField: 'id' },
  { key: 'meet', shape: 'array', idField: 'id' },
  { key: 'sar', shape: 'array', idField: 'id' },
  { key: 'sgr', shape: 'array', idField: 'id' },
  { key: 'bcp', shape: 'array', idField: 'id' },
  { key: 'sick', shape: 'array', idField: 'id' },
  { key: 'prem', shape: 'array', idField: 'id' },
  { key: 'cmp', shape: 'array', idField: 'id' },
  { key: 'rev', shape: 'array', idField: 'id' },
  { key: 'su', shape: 'array', idField: 'id' },
  { key: 'sg', shape: 'array', idField: 'id' },
  { key: 'ret', shape: 'array', idField: 'id' },
  { key: 'tplan', shape: 'array', idField: 'id' },
  { key: 'leave', shape: 'array', idField: 'id' },
  { key: 'rota', shape: 'array', idField: 'id' },
  { key: 'swaps', shape: 'array', idField: 'id' },
  { key: 'ctr', shape: 'array', idField: 'id' },
  { key: 'vis', shape: 'array', idField: 'id' },
  { key: 'clean2', shape: 'array', idField: 'id' },
  { key: 'eq', shape: 'array', idField: 'id' },
  { key: 'cd', shape: 'array', idField: 'id' },
  { key: 'agency', shape: 'array', idField: 'id' },
  { key: 'compl', shape: 'array', idField: 'id' },
  { key: 'ntf', shape: 'array', idField: 'id' },
  { key: 'brc', shape: 'array', idField: 'id' },
  { key: 'acc', shape: 'array', idField: 'id' },
  { key: 'fpp', shape: 'array', idField: 'id' },
  { key: 'pjobs', shape: 'array', idField: 'id' },
  { key: 'loc', shape: 'array', idField: 'n' },
  { key: 'acct', shape: 'array', idField: 'n' },
  { key: 'outbox', shape: 'array', idField: 'cid' },
  { key: 'guardian', shape: 'value' },
  { key: 'sector', shape: 'value' },
  { key: 'supRule', shape: 'value' },
  { key: 'prog', shape: 'value' },
  { key: 'kpi', shape: 'value' },
  { key: 'cqSub', shape: 'value' },
  { key: 'fyi', shape: 'value' },
  { key: 'bcpLog', shape: 'value' },
  { key: 'esclog', shape: 'value' },
  { key: 'fft', shape: 'value' },
  { key: 'o2', shape: 'value' },
  { key: 'rotaEx', shape: 'value' },
  { key: 'ruleProp', shape: 'value' },
  { key: 'dcEvery', shape: 'value' }
];

const COLLECTION_META = Object.fromEntries(CONNECTED_COLLECTIONS.map((c) => [c.key, c]));

function makeHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function normalizeName(s) {
  return String(s || '')
    .replace(/\s*\(.*?\)\s*/g, '')
    .trim()
    .toLowerCase();
}

async function loadOrgState(orgId, user) {
  const { rows } = await db.query(
    `SELECT collection_key, record_id, payload
       FROM app_state_records
      WHERE org_id = $1
      ORDER BY collection_key, record_id`,
    [orgId]
  );

  const grouped = {};
  for (const row of rows) {
    if (!grouped[row.collection_key]) grouped[row.collection_key] = [];
    grouped[row.collection_key].push(row);
  }

  const data = {};
  const needsImport = [];

  for (const meta of CONNECTED_COLLECTIONS) {
    const colRows = grouped[meta.key];
    if (!colRows || colRows.length === 0) {
      needsImport.push(meta.key);
      continue;
    }
    if (meta.shape === 'value') {
      const valRow = colRows.find((r) => r.record_id === '_') || colRows[0];
      data[meta.key] = valRow.payload;
    } else if (meta.shape === 'map') {
      const mapObj = {};
      for (const r of colRows) mapObj[r.record_id] = r.payload;
      data[meta.key] = mapObj;
    } else {
      data[meta.key] = colRows.map((r) => r.payload);
    }
  }

  // Server-side privacy & role redaction for dispatcher, candidate & crew
  if (user && user.role === 'disp' && data.people) {
    const filtered = {};
    for (const [id, p] of Object.entries(data.people)) {
      filtered[id] = {
        id: p.id,
        name: p.name,
        job: p.job,
        stage: p.stage,
        restr: (p.restr || []).map((r) => ({ id: r.id, code: r.code, t: r.t, blocking: r.blocking })),
        approved: p.approved || null
      };
    }
    data.people = filtered;
  } else if (user && user.role === 'cand') {
    if (data.people) {
      const ownId = user.staffId;
      data.people = ownId && data.people[ownId] ? { [ownId]: data.people[ownId] } : {};
    }
    for (const k of ['inc', 'sar']) if (data[k]) data[k] = {};
    for (const k of ['sgr', 'su', 'sick', 'leave', 'corr', 'brc', 'rev', 'fpp']) if (data[k]) data[k] = [];
  } else if (user && user.role === 'crew') {
    const ownId = user.staffId;
    const ownName = normalizeName(user.name);
    if (data.people) {
      const scoped = {};
      for (const [id, p] of Object.entries(data.people)) {
        scoped[id] = id === ownId ? p : { id: p.id, name: p.name, job: p.job, stage: p.stage };
      }
      data.people = scoped;
    }
    for (const k of ['sgr', 'brc', 'sar', 'rev', 'fpp']) {
      if (data[k]) data[k] = Array.isArray(data[k]) ? [] : {};
    }
    if (data.inc && typeof data.inc === 'object') {
      const ownInc = {};
      for (const [k, e] of Object.entries(data.inc)) {
        if (e && (e.who === ownId || normalizeName(e.by) === ownName)) ownInc[k] = e;
      }
      data.inc = ownInc;
    }
    for (const k of ['corr', 'sick', 'leave']) {
      if (Array.isArray(data[k])) {
        data[k] = data[k].filter((r) => r && (r.who === ownId || r.pid === ownId || normalizeName(r.by) === ownName));
      }
    }
    if (Array.isArray(data.su)) {
      data.su = data.su.filter((r) => r && (r.who === ownId || normalizeName(r.by) === ownName));
    }
  }

  return { connected: CONNECTED_COLLECTIONS, needsImport, data };
}

async function importMissingState(orgId, seedData, user) {
  const current = await loadOrgState(orgId, user);
  const missingKeys = new Set(current.needsImport);

  await db.withTransaction(async (client) => {
    for (const key of missingKeys) {
      const meta = COLLECTION_META[key];
      const val = seedData ? seedData[key] : undefined;
      if (val === undefined || val === null) continue;

      if (meta.shape === 'value') {
        await client.query(
          `INSERT INTO app_state_records (org_id, collection_key, record_id, payload, updated_by)
           VALUES ($1,$2,'_',$3::jsonb,$4)
           ON CONFLICT (org_id, collection_key, record_id) DO NOTHING`,
          [orgId, key, JSON.stringify(val), user.name]
        );
      } else if (meta.shape === 'map' && typeof val === 'object' && !Array.isArray(val)) {
        for (const [recId, recPayload] of Object.entries(val)) {
          await client.query(
            `INSERT INTO app_state_records (org_id, collection_key, record_id, payload, updated_by)
             VALUES ($1,$2,$3,$4::jsonb,$5)
             ON CONFLICT (org_id, collection_key, record_id) DO NOTHING`,
            [orgId, key, String(recId), JSON.stringify(recPayload), user.name]
          );
        }
      } else if (meta.shape === 'array' && Array.isArray(val)) {
        for (let i = 0; i < val.length; i++) {
          const item = val[i];
          const recId = item && item[meta.idField] !== undefined ? String(item[meta.idField]) : String(i);
          await client.query(
            `INSERT INTO app_state_records (org_id, collection_key, record_id, payload, updated_by)
             VALUES ($1,$2,$3,$4::jsonb,$5)
             ON CONFLICT (org_id, collection_key, record_id) DO NOTHING`,
            [orgId, key, recId, JSON.stringify(item), user.name]
          );
        }
      }
    }

    if (seedData && seedData.people && typeof seedData.people === 'object') {
      for (const [id, p] of Object.entries(seedData.people)) {
        await client.query(
          `INSERT INTO staff_members (id, org_id, staff_no, name, job_role, stage, contract_type, start_date, line_manager, restrictions, submitted, approved, items)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [
            id,
            orgId,
            id,
            p.name || id,
            p.job || 'Crew',
            p.stage || 'Checks in progress',
            p.contract || 'Permanent',
            p.start || null,
            p.lm || null,
            JSON.stringify(p.restr || []),
            p.submitted ? JSON.stringify(p.submitted) : null,
            p.approved ? JSON.stringify(p.approved) : null,
            JSON.stringify(p.items || {})
          ]
        );
      }
    }
  });

  const refreshed = await loadOrgState(orgId, user);
  return refreshed.data;
}

function validatePeopleChange(ch, user, todayIso) {
  const before = ch.before || {};
  const after = ch.after;
  if (!after || typeof after !== 'object') return;

  // 1. Separation of duties (WF-02, WF-32): uploader cannot verify their own evidence item
  const beforeItems = before.items || {};
  const afterItems = after.items || {};
  for (const [code, nextIt] of Object.entries(afterItems)) {
    const prevIt = beforeItems[code] || {};
    if (nextIt && nextIt.s === 'ok' && prevIt.s !== 'ok') {
      if (!['rm', 'dir', 'hr', 'fleet', 'gov'].includes(user.role)) {
        throw makeHttpError(403, 'FORBIDDEN', `Role ${user.roleTitle} cannot verify evidence item ${code}`);
      }
      const uploader = normalizeName(nextIt.by);
      const verifier = normalizeName(nextIt.vby || user.name);
      if (uploader && (uploader === verifier || uploader === normalizeName(user.name))) {
        throw makeHttpError(
          403,
          'FOUR_EYES_REQUIRED',
          `Four-eyes control: cannot verify ${code} because it was uploaded/recorded by the same person (${nextIt.by})`
        );
      }
    }
  }

  // 2. Schedule 3 & role-training completeness gate on Ready for review / Approval (WF-10)
  const targetStage = after.stage;
  const stageAdvanced =
    targetStage !== before.stage && (targetStage === 'Ready for review' || targetStage === 'Approved for role');
  const newlyApproved = after.approved && !before.approved;

  if (stageAdvanced || newlyApproved) {
    const reqCodes = JOB_ROLE_CHECKS[after.job] || BASE_CHECKS;
    const missing = [];
    for (const c of reqCodes) {
      const it = afterItems[c];
      if (!it || it.s !== 'ok' || (it.exp && todayIso && it.exp < todayIso)) {
        missing.push(c);
      }
    }
    if (missing.length) {
      throw makeHttpError(
        400,
        'INCOMPLETE_CHECKS',
        `Cannot move ${after.name || ch.id} to ${targetStage}: unverified or expired checks (${missing.join(', ')})`
      );
    }
  }

  // 3. Final Role Approval RM / four-eyes control (WF-10)
  if (newlyApproved) {
    if (!['rm', 'dir'].includes(user.role)) {
      throw makeHttpError(403, 'FORBIDDEN', 'Only Registered Manager or Director can grant final approval for role');
    }
    if (after.submitted && normalizeName(after.submitted.by) === normalizeName(user.name)) {
      throw makeHttpError(403, 'FOUR_EYES_REQUIRED', 'Four-eyes control: submitter cannot approve the same starter for role');
    }
  }
}

async function validateRotaAndSwapChange(client, orgId, ch, todayIso) {
  if (ch.key === 'swaps' && ch.after && ch.after.status === 'Approved' && ch.before?.status !== 'Approved') {
    if (ch.after.colleagueAgreed === false || ch.after.colleagueAgreed === undefined && ch.after.agreedByColleague === false) {
      throw makeHttpError(
        422,
        'SWAP_REQUIRES_COLLEAGUE_AGREEMENT',
        'Shift swap requires colleague agreement before control approval (WF-25)'
      );
    }
  }

  if (ch.key === 'rota') {
    if ((ch.after === null || ch.after === undefined) && ch.before && ch.before.status === 'STARTED') {
      throw makeHttpError(409, 'STARTED_SHIFT_LOCKED', 'A started shift cannot be removed (WF-26)');
    }
    if (ch.after && typeof ch.after === 'object') {
      const crewIds = [].concat(ch.after.crew || ch.after.pid || []).filter(Boolean);
      for (const sid of crewIds) {
        const sRes = await client.query(
          `SELECT stage, job_role, restrictions, items FROM staff_members WHERE org_id = $1 AND id = $2 LIMIT 1`,
          [orgId, sid]
        );
        if (!sRes.rows.length) continue;
        const st = sRes.rows[0];
        if (!['Active', 'Approved for role'].includes(st.stage)) {
          throw makeHttpError(422, 'SAFETY_GATE_BLOCKED', `Staff ${sid} is ${st.stage} and not approved for shift allocation (WF-10)`);
        }
        const restrs = Array.isArray(st.restrictions) ? st.restrictions : [];
        const hasBlock = restrs.some(
          (r) =>
            r &&
            (r.blocking === true ||
              r.code === 'DBS_BLOCKED' ||
              (r.code === 'NO_DRIVING' && /driver|paramedic|technician|emergency/i.test(st.job_role || '')))
        );
        if (hasBlock) {
          throw makeHttpError(422, 'SAFETY_GATE_BLOCKED', `Staff ${sid} has an active statutory/safety blocking restriction`);
        }
      }

      if (ch.after.veh) {
        const defRes = await client.query(
          `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'def'`,
          [orgId]
        );
        const stoppedDef = defRes.rows.find(
          (d) => d.payload && d.payload.veh === ch.after.veh && d.payload.stop === true && d.payload.stage !== 'Signed off' && d.payload.stage !== 'Returned to service'
        );
        if (stoppedDef) {
          throw makeHttpError(
            422,
            'VEHICLE_STOP_USE_BLOCKED',
            `Vehicle ${ch.after.veh} is under stop-use defect ${stoppedDef.payload.id} and cannot be allocated`
          );
        }
      }
    }
  }
}

function validateDomainSyncChange(ch, user) {
  const before = ch.before || {};
  const after = ch.after;
  if (!after || typeof after !== 'object') return;

  const pairs = Array.isArray(after)
    ? after.map((item, idx) => ({
      beforeItem: Array.isArray(before)
        ? (before.find((b) => (item?.id && b?.id === item.id) || (item?.v != null && b?.v === item.v) || (item?.code && b?.code === item.code)) || before[idx] || {})
        : {},
      afterItem: item || {}
    }))
    : [{ beforeItem: before, afterItem: after }];

  if (ch.key === 'prem' || ch.key === 'ctr') {
    for (const { beforeItem, afterItem } of pairs) {
      const prevEv = beforeItem.ev || beforeItem;
      const nextEv = afterItem.ev || afterItem;
      if (nextEv && nextEv.vby && nextEv.vby !== prevEv?.vby) {
        if (!['rm', 'dir', 'gov', 'fleet'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', `Role ${user.roleTitle} cannot verify ${ch.key}`);
        }
        const recorder = normalizeName(nextEv.by || afterItem.by || beforeItem.by);
        const verifier = normalizeName(nextEv.vby || user.name);
        if (recorder && (recorder === verifier || recorder === normalizeName(user.name))) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', `Four-eyes control: recorder cannot verify their own ${ch.key} item`);
        }
      }
    }
  }

  if (ch.key === 'sop' || ch.key === 'pol') {
    for (const { beforeItem, afterItem } of pairs) {
      if (afterItem.state === 'Published' && beforeItem.state !== 'Published') {
        if (!['rm', 'dir', 'gov'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', `Only RM, Director or Governance can publish ${ch.key}`);
        }
        const author = normalizeName(afterItem.by || beforeItem.by);
        if (author && author === normalizeName(user.name)) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', `Four-eyes control: author cannot publish ${ch.key}`);
        }
      }
    }
  }

  if (ch.key === 'ret' || ch.key === 'ruleProp') {
    for (const { beforeItem, afterItem } of pairs) {
      if (afterItem.state === 'Approved' && beforeItem.state !== 'Approved') {
        if (!['rm', 'dir'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', `Only RM or Director can approve ${ch.key}`);
        }
        const proposer = normalizeName(afterItem.by || beforeItem.by);
        if (proposer && proposer === normalizeName(user.name)) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', `Four-eyes control: proposer cannot approve ${ch.key}`);
        }
      }
    }
  }

  if (ch.key === 'cl' || ch.key === 'tpl') {
    for (const { beforeItem, afterItem } of pairs) {
      if ((afterItem.state === 'Published' && beforeItem.state !== 'Published') || (afterItem.pub && afterItem.pub !== beforeItem.pub)) {
        if (!['rm', 'dir', 'gov', 'fleet'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', `Role ${user.roleTitle} cannot publish ${ch.key}`);
        }
        const drafter = normalizeName(afterItem.by || afterItem.draftBy || beforeItem.by);
        if (drafter && drafter === normalizeName(user.name)) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', `Four-eyes control: drafter cannot publish ${ch.key}`);
        }
      }
    }
  }

  if (ch.key === 'def' || ch.key === 'acc') {
    for (const { beforeItem, afterItem } of pairs) {
      if ((afterItem.stage === 'Signed off' || afterItem.stage === 'Returned to service' || afterItem.state === 'Repaired') &&
          beforeItem.stage !== afterItem.stage && beforeItem.state !== afterItem.state) {
        if (!['rm', 'dir', 'gov', 'fleet'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', `Role ${user.roleTitle} cannot release ${ch.key}`);
        }
        const repairer = normalizeName(afterItem.rep?.by || afterItem.repBy || beforeItem.repBy);
        if (repairer && repairer === normalizeName(user.name)) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', `Four-eyes control: repairer cannot sign off their own ${ch.key}`);
        }
      }
    }
  }

  if (ch.key === 'act' || ch.key === 'inc') {
    for (const { beforeItem, afterItem } of pairs) {
      const closing = (afterItem.state === 'Verified' && beforeItem.state !== 'Verified') ||
                      (afterItem.stage === 'Closed' && beforeItem.stage !== 'Closed');
      if (closing) {
        if (!['rm', 'dir', 'gov', 'fleet', 'hr'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', `Role ${user.roleTitle} cannot close ${ch.key}`);
        }
        const creator = normalizeName(afterItem.lead || afterItem.by || beforeItem.by);
        if (creator && creator === normalizeName(user.name)) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', `Four-eyes control: lead/recorder cannot close their own ${ch.key}`);
        }
      }
    }
  }

  if (ch.key === 'fpp') {
    for (const { beforeItem, afterItem } of pairs) {
      if (!beforeItem.id && afterItem.id) {
        if (!['rm', 'dir', 'gov'].includes(user.role)) {
          throw makeHttpError(403, 'FORBIDDEN', 'Only RM, Director or Governance can record Fit & Proper checks');
        }
        if (afterItem.who && normalizeName(afterItem.who) === normalizeName(user.name)) {
          throw makeHttpError(403, 'FOUR_EYES_REQUIRED', 'Four-eyes control: you cannot record your own Fit & Proper check');
        }
      }
    }
  }
}

async function syncStateChanges(orgId, user, { act, today, changes }) {
  if (user.readOnly) {
    throw makeHttpError(403, 'READ_ONLY_ROLE', 'Read-only users cannot modify application state');
  }
  if (!Array.isArray(changes)) {
    throw makeHttpError(400, 'INVALID_PAYLOAD', 'changes must be an array');
  }
  const todayIso = String(today || new Date().toISOString().slice(0, 10)).slice(0, 10);

  await db.withTransaction(async (client) => {
    for (const ch of changes) {
      const meta = COLLECTION_META[ch.key];
      if (!meta) continue;
      const recId = String(ch.id);

      if (ch.key === 'people') {
        validatePeopleChange(ch, user, todayIso);
      }
      if (ch.key === 'rota' || ch.key === 'swaps') {
        await validateRotaAndSwapChange(client, orgId, ch, todayIso);
      }
      if (['prem', 'ctr', 'sop', 'ret', 'ruleProp', 'pol', 'cl', 'tpl', 'def', 'act', 'acc', 'inc', 'fpp'].includes(ch.key)) {
        validateDomainSyncChange(ch, user);
      }

      if (ch.after === null || ch.after === undefined) {
        await client.query(
          `DELETE FROM app_state_records WHERE org_id = $1 AND collection_key = $2 AND record_id = $3`,
          [orgId, ch.key, recId]
        );
      } else {
        await client.query(
          `INSERT INTO app_state_records (org_id, collection_key, record_id, payload, version, updated_by, updated_at)
           VALUES ($1,$2,$3,$4::jsonb,1,$5,NOW())
           ON CONFLICT (org_id, collection_key, record_id)
           DO UPDATE SET payload = EXCLUDED.payload,
                         version = app_state_records.version + 1,
                         updated_by = EXCLUDED.updated_by,
                         updated_at = NOW()`,
          [orgId, ch.key, recId, JSON.stringify(ch.after), user.name]
        );

        if (ch.key === 'jobs' && ch.after && typeof ch.after === 'object' && ch.after.id) {
          const j = ch.after;
          const jUuid = `job-uuid-${j.id}`;
          await client.query(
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
            [
              jUuid,
              orgId,
              j.id,
              j.pt || null,
              j.veh || null,
              Array.isArray(j.crew) ? j.crew[0] || null : (j.crew || null),
              j.from || j.pickup || null,
              j.to || j.dropoff || null,
              j.time || j.date || null,
              'PLANNED',
              JSON.stringify(j)
            ]
          );
        }

        if (ch.key === 'people' && ch.after && typeof ch.after === 'object') {
          const p = ch.after;
          await client.query(
            `INSERT INTO staff_members (id, org_id, staff_no, name, job_role, stage, contract_type, start_date, line_manager, restrictions, submitted, approved, items, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,NOW())
             ON CONFLICT (id) DO UPDATE SET
               name = EXCLUDED.name,
               job_role = EXCLUDED.job_role,
               stage = EXCLUDED.stage,
               contract_type = EXCLUDED.contract_type,
               start_date = EXCLUDED.start_date,
               line_manager = EXCLUDED.line_manager,
               restrictions = EXCLUDED.restrictions,
               submitted = EXCLUDED.submitted,
               approved = EXCLUDED.approved,
               items = EXCLUDED.items,
               updated_at = NOW()`,
            [
              recId,
              orgId,
              recId,
              p.name || recId,
              p.job || 'Crew',
              p.stage || 'Checks in progress',
              p.contract || 'Permanent',
              p.start || null,
              p.lm || null,
              JSON.stringify(p.restr || []),
              p.submitted ? JSON.stringify(p.submitted) : null,
              p.approved ? JSON.stringify(p.approved) : null,
              JSON.stringify(p.items || {})
            ]
          );
        }
      }

      await appendAuditEntry(client, {
        orgId,
        actorUserId: user.id,
        actorName: user.name,
        actorRole: user.roleTitle,
        moduleName: ch.key,
        actionText: `State sync (${act || 'save'}): ${ch.key}/${recId}`,
        recordRef: recId
      });
    }
  });

  const refreshed = await loadOrgState(orgId, user);
  return { data: refreshed.data };
}

module.exports = {
  CONNECTED_COLLECTIONS,
  COLLECTION_META,
  BASE_CHECKS,
  JOB_ROLE_CHECKS,
  loadOrgState,
  importMissingState,
  syncStateChanges
};
