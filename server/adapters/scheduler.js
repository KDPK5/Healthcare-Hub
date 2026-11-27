const db = require('../db/pool');
const { appendAuditEntry } = require('./ledger');

const UK_TODAY = () => {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
};

function daysDiff(isoA, isoB) {
  const a = Date.parse(String(isoA).slice(0, 10));
  const b = Date.parse(String(isoB).slice(0, 10));
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((a - b) / 86400000);
}

/**
 * Evaluates all staff compliance requirements, DVLA re-check cadences,
 * DBS 3-year reviews (-90 days chase), warning cascades (90/60/30/14/7d),
 * overdue escalations (1d lead / 7d RM), and leaver access termination on last working day.
 */
async function evaluateComplianceSchedule(orgId, todayIso = UK_TODAY(), actorName = 'System (Scheduler)') {
  const alerts = [];
  const deactivatedLeavers = [];

  await db.withTransaction(async (client) => {
    // Load configured escalation thresholds (Settings #25) and active deputies
    let leadDays = 1;
    let rmDays = 7;
    const escRes = await client.query(
      `SELECT collection_key, record_id, payload
         FROM app_state_records
        WHERE org_id = $1 AND collection_key IN ('esc', 'dep')`,
      [orgId]
    );
    const activeDeputies = {};
    for (const r of escRes.rows) {
      if (r.collection_key === 'esc' && r.payload && typeof r.payload === 'object') {
        if (Number.isFinite(Number(r.payload.lead))) leadDays = Math.max(0, Number(r.payload.lead));
        if (Number.isFinite(Number(r.payload.rm))) rmDays = Math.max(leadDays, Number(r.payload.rm));
      } else if (r.collection_key === 'dep' && r.payload && !r.payload.ended) {
        const d = r.payload;
        if (d.lead && d.from && d.to && d.from <= todayIso && d.to >= todayIso) {
          activeDeputies[d.lead] = d.dep || d.deputy || '';
        }
      }
    }
    const rmDeputySuffix = activeDeputies.rm ? ` (acting deputy: ${activeDeputies.rm})` : '';

    const staffRes = await client.query(
      `SELECT id, name, job_role, stage, items FROM staff_members WHERE org_id = $1`,
      [orgId]
    );
    const dvlaRes = await client.query(
      `SELECT DISTINCT ON (staff_id) staff_id, next_check_on, blocked, points
         FROM dvla_checks
        WHERE org_id = $1
        ORDER BY staff_id, created_at DESC`,
      [orgId]
    );
    const dvlaByStaff = Object.fromEntries(dvlaRes.rows.map((r) => [r.staff_id, r]));

    for (const s of staffRes.rows) {
      const items = s.items || {};
      for (const [code, it] of Object.entries(items)) {
        if (!it || !it.exp) continue;
        const diff = daysDiff(it.exp, todayIso);
        if (diff === null) continue;

        let severity = null;
        let level = null;
        let msg = null;

        if (diff < 0) {
          const od = Math.abs(diff);
          severity = 'RED';
          level = od >= rmDays ? 'ESCALATE_RM' : od >= leadDays ? 'ESCALATE_LEAD' : 'REMIND_OWNER';
          msg = `${s.name} (${s.id}): ${code} expired ${od} day(s) ago (${it.exp})${level === 'ESCALATE_RM' ? rmDeputySuffix : ''}`;
        } else if (diff <= 7 || diff <= 14 || diff <= 30 || (code === 'DBS' && diff <= 90) || diff <= 60) {
          severity = diff <= 14 ? 'AMBER' : 'WARN';
          level = 'OWNER_WARN';
          msg = `${s.name} (${s.id}): ${code} due/expiring in ${diff} day(s) (${it.exp})`;
        }

        if (severity) {
          const id = `al-${s.id}-${code}-${todayIso}`;
          alerts.push({
            id,
            targetType: 'STAFF_ITEM',
            targetId: s.id,
            checkCode: code,
            severity,
            level,
            msg,
            dueDate: it.exp
          });
        }
      }

      const dvla = dvlaByStaff[s.id];
      if (dvla && dvla.next_check_on) {
        const diff = daysDiff(dvla.next_check_on, todayIso);
        if (diff !== null && diff <= 14) {
          const od = Math.abs(diff);
          const lvl = diff < 0 ? (od >= rmDays ? 'ESCALATE_RM' : od >= leadDays ? 'ESCALATE_LEAD' : 'REMIND_OWNER') : 'OWNER_WARN';
          alerts.push({
            id: `al-${s.id}-DVLA-${todayIso}`,
            targetType: 'DVLA_RECHECK',
            targetId: s.id,
            checkCode: 'DL_RECHECK',
            severity: diff < 0 ? 'RED' : 'AMBER',
            level: lvl,
            msg: `${s.name} (${s.id}): DVLA re-check ${diff < 0 ? 'overdue by ' + od + 'd' : 'due in ' + diff + 'd'} (${dvla.next_check_on})${lvl === 'ESCALATE_RM' ? rmDeputySuffix : ''}`,
            dueDate: dvla.next_check_on
          });
        }
      }
    }

    // Revoke active sessions for leavers whose last working day has arrived (WF-19)
    const stateRes = await client.query(
      `SELECT payload FROM app_state_records WHERE org_id = $1 AND collection_key = 'people'`,
      [orgId]
    );
    for (const row of stateRes.rows) {
      const p = row.payload;
      const lastDay = (p && p.leaver && p.leaver.lastDay) || (p && p.left) || null;
      if (p && ((lastDay && lastDay <= todayIso) || p.stage === 'Left')) {
        const upd = await client.query(
          `UPDATE users SET active = FALSE WHERE org_id = $1 AND staff_id = $2 AND active = TRUE RETURNING id, display_name`,
          [orgId, p.id]
        );
        if (upd.rows.length) {
          await client.query(`UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [
            upd.rows[0].id
          ]);
          deactivatedLeavers.push(upd.rows[0].display_name);
        }
      }
    }

    await client.query(`DELETE FROM compliance_alerts WHERE org_id = $1 AND evaluated_on = $2`, [orgId, todayIso]);
    for (const a of alerts) {
      await client.query(
        `INSERT INTO compliance_alerts (id, org_id, target_type, target_id, check_code, severity, escalation_level, message, due_date, evaluated_on)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO UPDATE SET severity = EXCLUDED.severity, message = EXCLUDED.message`,
        [a.id, orgId, a.targetType, a.targetId, a.checkCode, a.severity, a.level, a.msg, a.dueDate, todayIso]
      );
    }

    await appendAuditEntry(client, {
      orgId,
      actorName,
      actorRole: 'Automatic',
      moduleName: 'Compliance',
      actionText: `Daily compliance evaluation ran for ${todayIso}: ${alerts.length} alerts, ${deactivatedLeavers.length} leaver(s) deactivated`,
      recordRef: todayIso
    });
  });

  return { evaluatedOn: todayIso, alertCount: alerts.length, alerts, deactivatedLeavers };
}

module.exports = {
  evaluateComplianceSchedule,
  UK_TODAY
};
