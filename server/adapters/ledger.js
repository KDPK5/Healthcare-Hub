const crypto = require('crypto');
const db = require('../db/pool');

function fnv1aHex(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function formatDateUK(iso) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parts = String(iso || new Date().toISOString()).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[2])} ${months[Number(parts[1]) - 1]} ${parts[0]}`;
}

async function appendAuditEntry(clientOrPool, {
  orgId,
  occurredDate,
  occurredTime,
  actorUserId,
  actorName,
  actorRole,
  moduleName,
  actionText,
  recordRef
}) {
  const runner = clientOrPool || db;
  const now = new Date();
  const d = occurredDate || formatDateUK(now.toISOString());
  const t = occurredTime || now.toISOString().slice(11, 19);

  const prevRes = await runner.query(
    `SELECT entry_hash FROM audit_ledger WHERE org_id = $1 ORDER BY seq_no DESC LIMIT 1`,
    [orgId]
  );
  const prevHash = prevRes.rows.length ? prevRes.rows[0].entry_hash : '00000000';
  const entryHash = fnv1aHex(`${prevHash}${d}${t}${actorName}${actionText}${recordRef}`);

  const { rows } = await runner.query(
    `INSERT INTO audit_ledger
      (org_id, occurred_date, occurred_time, actor_user_id, actor_name, actor_role, module_name, action_text, record_ref, prev_hash, entry_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      orgId,
      d,
      t,
      actorUserId || null,
      actorName,
      actorRole,
      moduleName || 'General',
      actionText,
      recordRef || moduleName || 'General',
      prevHash,
      entryHash
    ]
  );
  return rows[0];
}

module.exports = {
  appendAuditEntry,
  formatDateUK,
  fnv1aHex
};
