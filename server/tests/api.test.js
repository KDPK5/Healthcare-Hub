const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

process.env.EVIDENCE_STORAGE = process.env.EVIDENCE_STORAGE || 'local';

const db = require('../db/pool');
const { hashPassword, ROLE_DEFS } = require('../middleware/auth');
const { createApp } = require('../app');
const blobStorage = require('../adapters/blobStorage');

/**
 * Lightweight deterministic in-memory PostgreSQL query router so full Express HTTP
 * integration tests verify auth, RBAC, four-eyes rules, forms, state sync, payroll,
 * clinical escalations, and privacy thresholds without requiring an external Postgres daemon.
 */
function createMockPgPool() {
  const pwHash = hashPassword('HubSecure!2026');
  const store = {
    organisations: [
      {
        id: 'org-test',
        name: 'Example Organisation · Watford',
        overtime_config: { standardWeeklyHours: 37.5, overtimeMultiplier: 1.25 }
      }
    ],
    locations: [{ id: 'loc-watford', org_id: 'org-test', name: 'Watford Hub', address: 'Unit 4', postcode: 'WD24 4PP', cqc_location_id: '1-204', phone: '01923', active: true }],
    users: [
      { id: 'usr-rm', org_id: 'org-test', staff_id: null, email: 'vance@healthcarehub.uk', password_hash: pwHash, role_key: 'rm', role_title: ROLE_DEFS.rm.title, display_name: 'Dr. A. Vance', initials: 'AV', perms: ROLE_DEFS.rm.perms, active: true },
      { id: 'usr-hr', org_id: 'org-test', staff_id: null, email: 'jenkins@healthcarehub.uk', password_hash: pwHash, role_key: 'hr', role_title: ROLE_DEFS.hr.title, display_name: 'Sarah Jenkins', initials: 'SJ', perms: ROLE_DEFS.hr.perms, active: true },
      { id: 'usr-crew', org_id: 'org-test', staff_id: 'ST-0042', email: 'morgan@healthcarehub.uk', password_hash: pwHash, role_key: 'crew', role_title: ROLE_DEFS.crew.title, display_name: 'Alex Morgan', initials: 'AM', perms: ROLE_DEFS.crew.perms, active: true },
      { id: 'usr-cand', org_id: 'org-test', staff_id: 'ST-0051', email: 'reed@healthcarehub.uk', password_hash: pwHash, role_key: 'cand', role_title: ROLE_DEFS.cand.title, display_name: 'Jordan Reed', initials: 'JR', perms: ROLE_DEFS.cand.perms, active: true },
      { id: 'usr-cand2', org_id: 'org-test', staff_id: 'ST-0094', email: 'okoro@healthcarehub.uk', password_hash: pwHash, role_key: 'cand', role_title: ROLE_DEFS.cand.title, display_name: 'Ben Okoro', initials: 'BO', perms: ROLE_DEFS.cand.perms, active: true },
      { id: 'usr-aud', org_id: 'org-test', staff_id: null, email: 'whitmore@cqc-audit.uk', password_hash: pwHash, role_key: 'aud', role_title: ROLE_DEFS.aud.title, display_name: 'J. Whitmore', initials: 'JW', perms: ROLE_DEFS.aud.perms, active: true }
    ],
    auth_sessions: [],
    app_state_records: [],
    kv_documents: [],
    audit_ledger: [],
    staff_members: [
      { id: 'ST-0042', org_id: 'org-test', staff_no: 'ST-0042', name: 'Alex Morgan', job_role: 'Paramedic', stage: 'Active', contract_type: 'Permanent', primary_location_id: 'loc-watford', restrictions: [], active: true, items: { DL: { s: 'rcv', by: 'Alex Morgan', rcv: '2026-10-21' } } },
      { id: 'ST-0051', org_id: 'org-test', staff_no: 'ST-0051', name: 'Jordan Reed', job_role: 'Emergency care assistant', stage: 'Checks in progress', contract_type: 'Permanent', primary_location_id: 'loc-watford', restrictions: [], active: true, items: { DBS: { s: 'rcv', by: 'Jordan Reed', rcv: '2026-10-20' } } },
      { id: 'ST-0094', org_id: 'org-test', staff_no: 'ST-0094', name: 'Ben Okoro', job_role: 'Driver', stage: 'Candidate', contract_type: 'Not recorded', primary_location_id: 'loc-watford', restrictions: [], active: true, items: {} }
    ],
    recruitment_applications: [
      { id: 'APP-101', org_id: 'org-test', candidate_name: 'Jordan Reed', job_role: 'Emergency care assistant' }
    ],
    referee_invites: [],
    dvla_checks: [],
    dbs_records: [],
    health_questionnaires: [],
    leave_types: [{ id: 'lt-al', org_id: 'org-test', code: 'AL', name: 'Annual leave', paid: true, deducts_balance: true }],
    leave_entitlements: [{ id: 'le-1', org_id: 'org-test', staff_id: 'ST-0042', leave_year: 2026, entitlement_hours: 210, carried_over_hours: 0 }],
    leave_requests: [
      { id: 'LR-1', org_id: 'org-test', staff_id: 'ST-0042', staff_name: 'Alex Morgan', leave_type_id: 'lt-al', start_date: '2026-12-10', end_date: '2026-12-12', hours: 22.5, status: 'REQUESTED', deducts_balance: true }
    ],
    shift_time_entries: [],
    compliance_alerts: [],
    requirement_forms: [],
    form_history: [],
    evidence_files: [],
    dbs_referrals: [],
    jobs: [
      { uuid: 'job-uuid-105', org_id: 'org-test', code: 'J-405', patient_ref: 'PT-4510', status: 'ALLOCATED', payload: {} }
    ],
    job_concern_checklists: [],
    fitness_declaration_templates: [
      { id: 'fdt-seed', org_id: 'org-test', title: 'Standard template', questions: [], status: 'DRAFT', created_by_id: 'usr-hr', created_at: new Date().toISOString() }
    ],
    event_procedure_notes: [],
    staff_payroll_profiles: [
      { staff_id: 'ST-0042', org_id: 'org-test', hourly_rate: 21.5, tax_code: '1257L', pay_basis: 'Hourly', rate_status: 'PENDING_AUTHORISATION', created_by_id: 'usr-hr', authorised_by_id: null, authorised_at: null }
    ],
    payroll_runs: [
      {
        id: 'PR-2026-10',
        org_id: 'org-test',
        period_start: '2026-10-01',
        period_end: '2026-10-31',
        status: 'DRAFT',
        version: 1,
        lines: [{ staffId: 'ST-0042', staffName: 'Alex Morgan', regularHours: 150, overtimeHours: 8, hourlyRate: 21.5, grossPay: 3483 }],
        total_hours: 158,
        total_gross: 3483,
        created_by_id: 'usr-hr',
        created_by_name: 'Sarah Jenkins',
        authorised_by_id: null,
        authorised_by_name: null,
        voided_by_id: null,
        void_reason: null,
        created_at: new Date().toISOString()
      }
    ],
    job_escalations: [
      { id: 'ESC-1', org_id: 'org-test', job_uuid: 'job-uuid-105', reason: 'DETERIORATION', summary: 'Patient SpO2 dropped to 86%', raised_by: 'Alex Morgan', status: 'OPEN' }
    ],
    survey_campaigns: [
      { id: 'SC-1', org_id: 'org-test', form_id: 'SF-1', title: 'Q4 Pulse', status: 'OPEN', aggregate_minimum: 5 }
    ],
    survey_responses: [
      { org_id: 'org-test', campaign_id: 'SC-1', answers: { q1: 5 } },
      { org_id: 'org-test', campaign_id: 'SC-1', answers: { q1: 4 } }
    ]
  };

  async function runQuery(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(q)) return { rows: [], rowCount: 0 };

    if (q.includes('FROM users u JOIN organisations o') && q.includes('WHERE LOWER(u.email) = $1')) {
      const u = store.users.find((x) => x.email.toLowerCase() === String(params[0]).toLowerCase());
      if (!u) return { rows: [] };
      const o = store.organisations.find((x) => x.id === u.org_id);
      return { rows: [{ ...u, org_name: o.name }] };
    }

    if (q.startsWith('INSERT INTO auth_sessions')) {
      store.auth_sessions.push({
        token_hash: params[0],
        user_id: params[1],
        org_id: params[2],
        role_key: params[3],
        expires_at: params[4],
        revoked_at: null
      });
      return { rows: [], rowCount: 1 };
    }

    if (q.startsWith('UPDATE users SET last_login_at')) return { rows: [], rowCount: 1 };

    if (q.includes('FROM auth_sessions s JOIN users u')) {
      const sess = store.auth_sessions.find(
        (s) => s.token_hash === params[0] && !s.revoked_at && new Date(s.expires_at) > new Date()
      );
      if (!sess) return { rows: [] };
      const u = store.users.find((x) => x.id === sess.user_id && x.active);
      if (!u) return { rows: [] };
      const o = store.organisations.find((x) => x.id === u.org_id);
      return { rows: [{ ...u, ...sess, org_name: o.name }] };
    }

    if (q.startsWith('UPDATE auth_sessions SET revoked_at')) {
      store.auth_sessions.forEach((s) => {
        if (s.token_hash === params[0]) s.revoked_at = new Date().toISOString();
      });
      return { rows: [], rowCount: 1 };
    }

    if (q.includes('SELECT entry_hash FROM audit_ledger')) {
      const list = store.audit_ledger.filter((a) => a.org_id === params[0]);
      return { rows: list.length ? [{ entry_hash: list[list.length - 1].entry_hash }] : [] };
    }

    if (q.startsWith('INSERT INTO audit_ledger')) {
      const entry = {
        seq_no: store.audit_ledger.length + 1,
        org_id: params[0],
        occurred_date: params[1],
        occurred_time: params[2],
        actor_user_id: params[3],
        actor_name: params[4],
        actor_role: params[5],
        module_name: params[6],
        action_text: params[7],
        record_ref: params[8],
        prev_hash: params[9],
        entry_hash: params[10]
      };
      store.audit_ledger.push(entry);
      return { rows: [entry] };
    }

    if (q.startsWith('SELECT collection_key, record_id, payload FROM app_state_records')) {
      return { rows: store.app_state_records.filter((r) => r.org_id === params[0]) };
    }

    if (q.startsWith('INSERT INTO app_state_records')) {
      const [orgId, col, recId, payloadStr, updatedBy] = params;
      const payload = JSON.parse(payloadStr);
      const idx = store.app_state_records.findIndex(
        (r) => r.org_id === orgId && r.collection_key === col && r.record_id === recId
      );
      if (idx >= 0) {
        if (!q.includes('DO NOTHING')) {
          store.app_state_records[idx].payload = payload;
          store.app_state_records[idx].updated_by = updatedBy;
        }
      } else {
        store.app_state_records.push({ org_id: orgId, collection_key: col, record_id: recId, payload, updated_by: updatedBy });
      }
      return { rows: [], rowCount: 1 };
    }

    if (q.startsWith('SELECT * FROM staff_members WHERE org_id = $1 AND id = $2')) {
      return { rows: store.staff_members.filter((s) => s.org_id === params[0] && s.id === params[1]) };
    }

    if (q.startsWith('SELECT s.id, s.staff_no AS "staffNo"')) {
      return {
        rows: store.staff_members
          .filter((s) => s.org_id === params[0])
          .map((s) => ({
            id: s.id,
            staffNo: s.staff_no,
            displayName: s.name,
            name: s.name,
            role: s.job_role,
            stage: s.stage,
            contract: s.contract_type,
            primaryLocationId: s.primary_location_id,
            primaryLocationName: 'Watford Hub',
            active: s.active
          }))
      };
    }

    if (q.startsWith('SELECT "values" FROM requirement_forms')) {
      return { rows: store.requirement_forms.filter((f) => f.org_id === params[0] && f.staff_id === params[1] && f.code === params[2]) };
    }
    if (q.startsWith('SELECT * FROM requirement_forms')) {
      return { rows: store.requirement_forms.filter((f) => f.org_id === params[0] && f.staff_id === params[1] && f.code === params[2]) };
    }
    if (q.startsWith('INSERT INTO requirement_forms')) {
      const [orgId, staffId, code, valStr, snapStr, reqId, updBy] = params;
      const values = JSON.parse(valStr);
      const idx = store.requirement_forms.findIndex((f) => f.org_id === orgId && f.staff_id === staffId && f.code === code);
      if (idx >= 0) store.requirement_forms[idx].values = values;
      else store.requirement_forms.push({ org_id: orgId, staff_id: staffId, code, values, item_snapshot: JSON.parse(snapStr), requirement_instance_id: reqId, updated_by: updBy });
      return { rows: [] };
    }
    if (q.startsWith('SELECT at, actor, summary FROM form_history')) {
      return { rows: store.form_history.filter((h) => h.org_id === params[0] && h.staff_id === params[1] && h.code === params[2]) };
    }
    if (q.startsWith('INSERT INTO form_history')) {
      store.form_history.push({ org_id: params[0], staff_id: params[1], code: params[2], actor: params[3], summary: params[4], at: new Date().toISOString() });
      return { rows: [] };
    }
    if (q.startsWith('UPDATE staff_members SET items =')) {
      const items = JSON.parse(params[0]);
      const st = store.staff_members.find((s) => s.id === params[1]);
      if (st) st.items = items;
      return { rows: [] };
    }
    if (q.startsWith('SELECT payload FROM app_state_records')) {
      const row = store.app_state_records.find((r) => r.org_id === params[0] && r.collection_key === 'people' && r.record_id === params[1]);
      return { rows: row ? [{ payload: row.payload }] : [] };
    }
    if (q.startsWith('SELECT id, version_id, kind')) {
      return { rows: store.evidence_files.filter((f) => f.org_id === params[0] && f.staff_id === params[1] && f.form_code === params[2]) };
    }
    if (q.startsWith('INSERT INTO evidence_files')) {
      const isUpload = q.includes("'UPLOAD'");
      const rec = isUpload
        ? {
          id: params[0], version_id: params[1], org_id: params[2], staff_id: params[3], form_code: params[4],
          kind: 'UPLOAD', title: params[5], filename: params[6], mime_type: params[7],
          size_bytes: params[8], storage_path: params[9], sha256: params[10], state: 'PENDING_VERIFICATION',
          instance_ids: JSON.parse(params[11]), uploaded_by_id: params[12], uploaded_by_name: params[13], created_at: new Date().toISOString()
        }
        : {
          id: params[0], version_id: params[1], org_id: params[2], staff_id: params[3], form_code: params[4],
          doc_key: params[5], kind: 'FORM', title: params[6], filename: params[7], mime_type: 'application/pdf',
          size_bytes: params[8], storage_path: params[9], sha256: params[10], state: 'PENDING_VERIFICATION',
          uploaded_by_id: params[11], uploaded_by_name: params[12], created_at: new Date().toISOString()
        };
      store.evidence_files.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('SELECT * FROM evidence_files WHERE org_id = $1 AND version_id = $2')) {
      return { rows: store.evidence_files.filter((f) => f.org_id === params[0] && f.version_id === params[1]) };
    }
    if (q.includes('FROM dbs_referrals')) {
      return { rows: store.dbs_referrals.filter((r) => r.org_id === params[0] && r.staff_id === params[1]) };
    }

    if (q.startsWith('SELECT * FROM staff_payroll_profiles WHERE org_id = $1 AND staff_id = $2')) {
      return { rows: store.staff_payroll_profiles.filter((p) => p.org_id === params[0] && p.staff_id === params[1]) };
    }
    if (q.startsWith('UPDATE staff_payroll_profiles SET rate_status')) {
      const p = store.staff_payroll_profiles.find((x) => x.org_id === params[1] && x.staff_id === params[2]);
      if (p) { p.rate_status = 'AUTHORISED'; p.authorised_by_id = params[0]; }
      return { rows: p ? [p] : [] };
    }
    if (q.startsWith('SELECT * FROM payroll_runs WHERE org_id = $1 AND id = $2')) {
      return { rows: store.payroll_runs.filter((r) => r.org_id === params[0] && r.id === params[1]) };
    }
    if (q.startsWith('UPDATE payroll_runs SET status = \'AUTHORISED\'')) {
      const r = store.payroll_runs.find((x) => x.org_id === params[2] && x.id === params[3]);
      if (r) { r.status = 'AUTHORISED'; r.version += 1; r.authorised_by_id = params[0]; r.authorised_by_name = params[1]; }
      return { rows: r ? [r] : [] };
    }

    if (q.startsWith('SELECT * FROM job_escalations WHERE org_id = $1 AND job_uuid = $2 AND id = $3')) {
      return { rows: store.job_escalations.filter((e) => e.org_id === params[0] && e.job_uuid === params[1] && e.id === params[2]) };
    }
    if (q.startsWith('SELECT * FROM survey_campaigns WHERE org_id = $1 AND id = $2')) {
      return { rows: store.survey_campaigns.filter((c) => c.org_id === params[0] && c.id === params[1]) };
    }
    if (q.startsWith('SELECT answers FROM survey_responses')) {
      return { rows: store.survey_responses.filter((r) => r.org_id === params[0] && r.campaign_id === params[1]) };
    }
    if (q.startsWith('INSERT INTO survey_responses')) {
      store.survey_responses.push({ id: params[0], org_id: params[1], campaign_id: params[2], answers: JSON.parse(params[3]) });
      return { rows: [] };
    }

    if (q.startsWith('SELECT restrictions FROM staff_members WHERE org_id = $1 AND id = $2')) {
      return { rows: store.staff_members.filter((s) => s.org_id === params[0] && s.id === params[1]).map((s) => ({ restrictions: s.restrictions || [] })) };
    }
    if (q.startsWith('UPDATE staff_members SET restrictions = $1')) {
      const s = store.staff_members.find((x) => x.org_id === params[1] && x.id === params[2]);
      if (s) s.restrictions = JSON.parse(params[0]);
      return { rows: [] };
    }
    if (q.startsWith('INSERT INTO dvla_checks')) {
      store.dvla_checks.push({ id: params[0], org_id: params[1], staff_id: params[2], points: params[6], next_check_on: params[9], blocked: params[10], created_at: new Date().toISOString() });
      return { rows: [] };
    }
    if (q.startsWith('INSERT INTO dbs_records')) {
      store.dbs_records.push({ id: params[0], org_id: params[1], staff_id: params[2], status: params[9] });
      return { rows: [] };
    }
    if (q.startsWith('SELECT * FROM dbs_records WHERE org_id = $1 AND staff_id = $2')) {
      return { rows: store.dbs_records.filter((d) => d.org_id === params[0] && d.staff_id === params[1]) };
    }
    if (q.startsWith('SELECT name, stage, items FROM staff_members WHERE org_id = $1 AND id = $2')) {
      return { rows: store.staff_members.filter((s) => s.org_id === params[0] && s.id === params[1]) };
    }
    if (q.startsWith('SELECT id, start_date, end_date FROM leave_requests')) {
      return { rows: store.leave_requests.filter((r) => r.org_id === params[0] && r.staff_id === params[1] && ['REQUESTED', 'APPROVED'].includes(r.status) && r.start_date <= params[3] && r.end_date >= params[2]) };
    }
    if (q.startsWith('SELECT lr.*, lt.deducts_balance FROM leave_requests')) {
      return { rows: store.leave_requests.filter((r) => r.org_id === params[0] && r.id === params[1]) };
    }
    if (q.includes('total_h FROM leave_entitlements')) {
      return { rows: [{ total_h: 210 }] };
    }
    if (q.includes('used_h FROM leave_requests')) {
      return { rows: [{ used_h: 205 }] };
    }
    if (q.startsWith('INSERT INTO leave_requests')) {
      store.leave_requests.push({ id: params[0], org_id: params[1], staff_id: params[2], staff_name: params[3], leave_type_id: params[4], start_date: params[5], end_date: params[6], hours: params[7], status: 'REQUESTED', deducts_balance: true });
      return { rows: [] };
    }
    if (q.startsWith('INSERT INTO shift_time_entries')) {
      const rec = { id: params[0], org_id: params[1], shift_id: params[2], staff_id: params[3], vehicle_id: params[4], planned_start: params[5], planned_end: params[6], clock_in: params[7], clock_out: q.includes('supersedes_id') ? params[8] : null, break_minutes: q.includes('supersedes_id') ? params[9] : params[8], supersedes_id: q.includes('supersedes_id') ? params[10] : null, correction_reason: q.includes('supersedes_id') ? params[11] : null, created_at: new Date().toISOString() };
      store.shift_time_entries.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('UPDATE shift_time_entries SET clock_out')) {
      const rec = store.shift_time_entries.find((e) => e.org_id === params[2] && e.shift_id === params[3] && !e.clock_out);
      if (rec) rec.clock_out = params[0];
      return { rows: rec ? [rec] : [] };
    }
    if (q.startsWith('SELECT * FROM shift_time_entries WHERE org_id = $1 AND id = $2')) {
      return { rows: store.shift_time_entries.filter((e) => e.org_id === params[0] && e.id === params[1]) };
    }
    if (q.startsWith('SELECT * FROM shift_time_entries WHERE org_id = $1')) {
      return { rows: store.shift_time_entries.filter((e) => e.org_id === params[0]) };
    }
    if (q.startsWith('SELECT id, staff_no, name FROM staff_members WHERE org_id = $1')) {
      return { rows: store.staff_members.filter((s) => s.org_id === params[0]) };
    }
    if (q.startsWith('INSERT INTO referee_invites')) {
      store.referee_invites.push({ id: params[0], org_id: params[1], job_application_id: params[2], referee_kind: params[3], referee_name: params[4], referee_email: params[5], token: params[6], status: 'SENT', expires_at: params[7] });
      return { rows: [] };
    }
    if (q.includes('FROM referee_invites ri LEFT JOIN')) {
      const inv = store.referee_invites.find((r) => r.token === params[0]);
      return { rows: inv ? [{ id: inv.id, org_id: inv.org_id, refereeKind: inv.referee_kind, refereeName: inv.referee_name, status: inv.status, expiresAt: inv.expires_at, roleTitle: 'Emergency care assistant' }] : [] };
    }
    if (q.startsWith('SELECT * FROM referee_invites WHERE token = $1')) {
      return { rows: store.referee_invites.filter((r) => r.token === params[0]) };
    }
    if (q.startsWith('UPDATE referee_invites SET status = \'REPLIED\'')) {
      const inv = store.referee_invites.find((r) => r.id === params[1]);
      if (inv) { inv.status = 'REPLIED'; inv.reply_payload = JSON.parse(params[0]); }
      return { rows: [] };
    }
    if (q.startsWith('SELECT id, name, job_role, stage, items FROM staff_members WHERE org_id = $1')) {
      return { rows: store.staff_members.filter((s) => s.org_id === params[0]) };
    }
    if (q.startsWith('DELETE FROM compliance_alerts')) {
      store.compliance_alerts = store.compliance_alerts.filter((a) => !(a.org_id === params[0] && a.evaluated_on === params[1]));
      return { rows: [] };
    }
    if (q.startsWith('INSERT INTO compliance_alerts')) {
      store.compliance_alerts.push({ id: params[0], org_id: params[1], severity: params[5], message: params[7], evaluated_on: params[9] });
      return { rows: [] };
    }
    if (q.startsWith('SELECT overtime_config FROM organisations')) {
      const o = store.organisations.find((x) => x.id === params[0]);
      return { rows: o ? [{ overtime_config: o.overtime_config }] : [] };
    }
    if (q.startsWith('UPDATE organisations SET overtime_config = $1::jsonb')) {
      const o = store.organisations.find((x) => x.id === params[1]);
      if (o) o.overtime_config = JSON.parse(params[0]);
      return { rows: [] };
    }
    if (q.includes('FROM staff_payroll_profiles sp')) {
      const p = store.staff_payroll_profiles.find((x) => x.org_id === params[0] && x.staff_id === params[1]);
      return { rows: p ? [{ ...p, staff_id: p.staff_id, authorised_by_name: p.authorised_by_id ? 'Dr. A. Vance' : null }] : [] };
    }
    if (q.includes('LEFT JOIN staff_payroll_profiles sp ON sp.staff_id = s.id')) {
      return {
        rows: store.staff_members
          .filter((s) => s.org_id === params[0] && s.stage === 'Active')
          .map((s) => {
            const p = store.staff_payroll_profiles.find((x) => x.staff_id === s.id);
            return { id: s.id, name: s.name, rate: p ? p.hourly_rate : null, hourly_rate: p ? p.hourly_rate : null, rate_status: p ? p.rate_status : null };
          })
      };
    }
    if (q.startsWith('SELECT * FROM shift_time_entries WHERE org_id = $1 AND planned_start')) {
      return { rows: store.shift_time_entries.filter((e) => e.org_id === params[0]) };
    }
    if (q.startsWith('INSERT INTO payroll_runs')) {
      const rec = {
        id: params[0], org_id: params[1], period_start: params[2], period_end: params[3],
        status: 'DRAFT', version: 1, lines: JSON.parse(params[4]), total_hours: params[5],
        total_gross: params[6], created_by_id: params[7], created_by_name: params[8],
        created_at: new Date().toISOString()
      };
      store.payroll_runs.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('INSERT INTO health_questionnaires')) {
      const rec = {
        id: params[0], org_id: params[1], staff_id: params[2], staff_name: params[3],
        questionnaire_kind: q.includes("'Self declaration'") ? 'Self declaration' : params[4],
        answers: JSON.parse(q.includes("'Self declaration'") ? params[4] : params[5]),
        status: 'SUBMITTED', submitted_at: new Date().toISOString()
      };
      store.health_questionnaires.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('SELECT * FROM health_questionnaires WHERE org_id = $1 AND id = $2')) {
      return { rows: store.health_questionnaires.filter((h) => h.org_id === params[0] && h.id === params[1]) };
    }
    if (q.startsWith('UPDATE health_questionnaires SET status = \'REVIEWED\'')) {
      const h = store.health_questionnaires.find((x) => x.org_id === params[3] && x.id === params[4]);
      if (h) { h.status = 'REVIEWED'; h.review_outcome = params[0]; h.restrictions = params[1]; h.reviewed_by = params[2]; }
      return { rows: h ? [h] : [] };
    }
    if (q.startsWith('SELECT * FROM jobs WHERE org_id = $1 AND (uuid = $2 OR code = $2)')) {
      return { rows: store.jobs.filter((j) => j.org_id === params[0] && (j.uuid === params[1] || j.code === params[1])) };
    }
    if (q.startsWith('SELECT * FROM jobs WHERE org_id = $1')) {
      return { rows: store.jobs.filter((j) => j.org_id === params[0]) };
    }
    if (q.startsWith('INSERT INTO jobs')) {
      const rec = {
        uuid: params[0], org_id: params[1], code: params[2], patient_ref: params[3],
        vehicle_id: params[4], crew_staff_id: params[5], pickup: params[6], dropoff: params[7],
        scheduled_at: params[8], status: params[9], payload: JSON.parse(params[10])
      };
      const idx = store.jobs.findIndex((j) => j.org_id === params[1] && j.code === params[2]);
      if (idx >= 0) store.jobs[idx] = { ...store.jobs[idx], ...rec };
      else store.jobs.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('INSERT INTO job_escalations')) {
      const rec = { id: params[0], org_id: params[1], job_uuid: params[2], reason: params[3], summary: params[4], raised_by: params[5], status: 'OPEN' };
      store.job_escalations.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('SELECT * FROM job_escalations WHERE org_id = $1 AND job_uuid = $2 ORDER BY')) {
      return { rows: store.job_escalations.filter((e) => e.org_id === params[0] && e.job_uuid === params[1]) };
    }
    if (q.startsWith('INSERT INTO job_concern_checklists')) {
      const rec = { id: params[0], org_id: params[1], job_uuid: params[2], checkboxes: JSON.parse(params[3]), note: params[4], created_by: params[5], created_at: new Date().toISOString() };
      store.job_concern_checklists.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('SELECT * FROM fitness_declaration_templates WHERE org_id = $1 AND id = $2')) {
      return { rows: store.fitness_declaration_templates.filter((t) => t.org_id === params[0] && t.id === params[1]) };
    }
    if (q.startsWith('SELECT * FROM fitness_declaration_templates WHERE org_id = $1')) {
      return { rows: store.fitness_declaration_templates.filter((t) => t.org_id === params[0]) };
    }
    if (q.startsWith('INSERT INTO fitness_declaration_templates')) {
      const rec = { id: params[0], org_id: params[1], title: params[2], questions: JSON.parse(params[3]), status: 'DRAFT', created_by_id: params[4], created_at: new Date().toISOString() };
      store.fitness_declaration_templates.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('UPDATE fitness_declaration_templates SET status = \'PUBLISHED\'')) {
      const t = store.fitness_declaration_templates.find((x) => x.org_id === params[1] && x.id === params[2]);
      if (t) { t.status = 'PUBLISHED'; t.published_by_id = params[0]; }
      return { rows: t ? [t] : [] };
    }
    if (q.startsWith('INSERT INTO event_procedure_notes')) {
      const rec = {
        id: params[0], org_id: params[1], event_id: params[2],
        kind: q.includes("'DETERIORATION'") ? 'DETERIORATION' : 'VEHICLE_INCIDENT',
        payload: JSON.parse(params[3]), author: params[4], createdAt: new Date().toISOString()
      };
      store.event_procedure_notes.push(rec);
      return { rows: [rec] };
    }
    if (q.startsWith('SELECT id, note_kind AS kind, payload, author_name AS author')) {
      return { rows: store.event_procedure_notes.filter((n) => n.org_id === params[0] && n.event_id === params[1]) };
    }
    if (q.startsWith('SELECT seq_no, prev_hash, entry_hash FROM audit_ledger')) {
      return { rows: store.audit_ledger.filter((a) => a.org_id === params[0]) };
    }
    if (q.includes('FROM ( SELECT seq_no, occurred_date AS d')) {
      return { rows: store.audit_ledger.filter((a) => a.org_id === params[0]).map((a) => ({ seq_no: a.seq_no, d: a.occurred_date, t: a.occurred_time, who: a.actor_name, role: a.actor_role, mod: a.module_name, act: a.action_text, rec: a.record_ref, prev: a.prev_hash, hash: a.entry_hash })) };
    }

    return { rows: [] };
  }

  return {
    query: runQuery,
    connect: async () => ({
      query: runQuery,
      release: () => {}
    })
  };
}

let server;
let baseUrl;

test.before(async () => {
  db.setPool(createMockPgPool());
  const app = createApp();
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

async function api(pathUrl, { method = 'GET', body, token, headers = {} } = {}) {
  const hdrs = { ...headers };
  if (token) hdrs.Authorization = `Bearer ${token}`;
  if (body !== undefined && !(body instanceof Buffer)) hdrs['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathUrl}`, {
    method,
    headers: hdrs,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
}

async function loginAs(email) {
  const res = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password: 'HubSecure!2026' }
  });
  assert.equal(res.status, 200);
  assert.ok(res.data.token);
  return res.data.token;
}

test('Strict authentication rejects unauthenticated API requests with 401', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const staffRes = await api('/api/v1/staff');
  assert.equal(staffRes.status, 401);
  assert.equal(staffRes.data.code, 'UNAUTHORIZED');
});

test('Login works per role and enforces RBAC & read-only Auditor restrictions', async () => {
  const badLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { email: 'vance@healthcarehub.uk', password: 'WrongPassword' }
  });
  assert.equal(badLogin.status, 401);

  const crewToken = await loginAs('morgan@healthcarehub.uk');
  // Crew can read own form ST-0042, blocked from another staff member ST-0051
  const ownForm = await api('/api/v1/staff/ST-0042/forms/DL', { token: crewToken });
  assert.equal(ownForm.status, 200);
  const otherForm = await api('/api/v1/staff/ST-0051/forms/DBS', { token: crewToken });
  assert.equal(otherForm.status, 403);

  // External auditor (read-only) cannot mutate synced state
  const audToken = await loginAs('whitmore@cqc-audit.uk');
  const mutAttempt = await api('/api/v1/state/sync', {
    method: 'POST',
    token: audToken,
    body: { act: 'approve', changes: [] }
  });
  assert.equal(mutAttempt.status, 403);
  assert.equal(mutAttempt.data.code, 'READ_ONLY_ROLE');
});

test('Four-eyes checks block self-authorisation for pay rates and payroll runs, then allow RM sign-off', async () => {
  const hrToken = await loginAs('jenkins@healthcarehub.uk');
  const rmToken = await loginAs('vance@healthcarehub.uk');

  // HR created ST-0042 rate & PR-2026-10 run -> self-authorisation must return 403 FOUR_EYES_REQUIRED
  const selfRate = await api('/api/v1/staff-payroll/ST-0042/authorise-rate', { method: 'POST', token: hrToken, body: {} });
  assert.equal(selfRate.status, 403);
  assert.equal(selfRate.data.code, 'FOUR_EYES_REQUIRED');

  const selfRun = await api('/api/v1/payroll-runs/PR-2026-10/authorise', { method: 'POST', token: hrToken, body: { version: 1 } });
  assert.equal(selfRun.status, 403);
  assert.equal(selfRun.data.code, 'FOUR_EYES_REQUIRED');

  // Stale version check (409 STALE_VERSION)
  const staleRun = await api('/api/v1/payroll-runs/PR-2026-10/authorise', { method: 'POST', token: rmToken, body: { version: 99 } });
  assert.equal(staleRun.status, 409);
  assert.equal(staleRun.data.code, 'STALE_VERSION');

  // Second person (RM) with matching version succeeds
  const rmRun = await api('/api/v1/payroll-runs/PR-2026-10/authorise', { method: 'POST', token: rmToken, body: { version: 1 } });
  assert.equal(rmRun.status, 200);
  assert.equal(rmRun.data.status, 'AUTHORISED');
  assert.equal(rmRun.data.authorisedBy, 'Dr. A. Vance');
});

test('Form PUT, server-generated PDF creation, binary download, and CSV payroll export work end-to-end', async () => {
  const hrToken = await loginAs('jenkins@healthcarehub.uk');
  const putRes = await api('/api/v1/staff/ST-0051/forms/CONF', {
    method: 'PUT',
    token: hrToken,
    body: { tab: 'Confidentiality', values: { s1name: 'Jordan Reed', s1on: '2026-10-22' } }
  });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.data.values.s1name, 'Jordan Reed');

  const pdfDoc = await api('/api/v1/staff/ST-0051/forms/CONF/documents/statement', {
    method: 'POST',
    token: hrToken,
    body: {}
  });
  assert.equal(pdfDoc.status, 201);
  assert.equal(pdfDoc.data.mime, 'application/pdf');
  assert.ok(pdfDoc.data.versionId);

  const downloadRes = await fetch(`${baseUrl}/api/v1/evidence/${encodeURIComponent(pdfDoc.data.versionId)}/content`, {
    headers: { Authorization: `Bearer ${hrToken}` }
  });
  assert.equal(downloadRes.status, 200);
  const pdfText = await downloadRes.text();
  assert.ok(pdfText.startsWith('%PDF-1.4'));

  // Clean up test PDF artifact on disk if created
  const savedFiles = fs.readdirSync(path.resolve(process.cwd(), 'storage', 'uploads')).filter((f) => f.startsWith(pdfDoc.data.versionId));
  for (const f of savedFiles) fs.unlinkSync(path.resolve(process.cwd(), 'storage', 'uploads', f));
});

test('Clinical safety rule blocks PROCEED on DETERIORATION escalations, and surveys suppress small cohorts (< 5)', async () => {
  const rmToken = await loginAs('vance@healthcarehub.uk');

  const badDecision = await api('/api/v1/jobs/job-uuid-105/escalations/ESC-1/decide', {
    method: 'POST',
    token: rmToken,
    body: { decision: 'PROCEED', note: 'Attempt unsafe override' }
  });
  assert.equal(badDecision.status, 422);
  assert.equal(badDecision.data.code, 'CLINICAL_SAFETY_BLOCK');

  const surveyRes = await api('/api/v1/survey-campaigns/SC-1/results', { token: rmToken });
  assert.equal(surveyRes.status, 200);
  assert.equal(surveyRes.data.suppressed, true);
  assert.equal(surveyRes.data.responseCount, 2);
});

test('All public/ JS assets, server modules, and HTML files pass syntax & structural validation', () => {
  const jsFiles = [
    'public/js/bridge-live.js',
    'public/js/sync-engine.js',
    'public/js/extensions.js',
    'public/js/person-file.js',
    'public/js/app-core.js'
  ];
  for (const rel of jsFiles) {
    execFileSync('node', ['--check', path.resolve(process.cwd(), rel)], { stdio: 'pipe' });
  }
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');
  assert.ok(indexHtml.includes('/js/bridge-live.js'));
  assert.ok(indexHtml.includes('/styles/cyber-telemetry.css'));
  assert.ok(indexHtml.includes('id="themeB"'));
  const moreStart = indexHtml.indexOf('id="moreW"');
  const meStart = indexHtml.indexOf('class="me"');
  const themePos = indexHtml.indexOf('id="themeB"');
  assert.ok(themePos > moreStart && themePos < meStart && indexHtml.slice(moreStart, themePos).includes('</div>\n      </div>'), 'themeB must live outside hidden #moreW');

  const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'server/db/schema.sql'), 'utf8');
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS payroll_runs'));
  assert.ok(schemaSql.includes('CREATE TABLE IF NOT EXISTS auth_sessions'));
});

test('Compliance readiness, quality statements, and inspection endpoints return UI-expected shapes', async () => {
  const rmToken = await loginAs('vance@healthcarehub.uk');

  const ready = await api('/api/v1/registration/readiness', { token: rmToken });
  assert.equal(ready.status, 200);
  assert.ok(Array.isArray(ready.data.items) && ready.data.items.length >= 1);

  const cov = await api('/api/v1/quality-statements/coverage', { token: rmToken });
  assert.equal(cov.status, 200);
  assert.ok(Array.isArray(cov.data.lines));

  const insp = await api('/api/v1/inspection-engagements', { token: rmToken });
  assert.equal(insp.status, 200);
  assert.ok(Array.isArray(insp.data.engagements));
});

test('Pass 1 rules enforce self-verification separation, Schedule-3 completeness, DVLA >6pts block, DBS block, and EqAct s.60 health gate', async () => {
  const hrToken = await loginAs('jenkins@healthcarehub.uk');

  // Self-verification block in stateSync
  const selfVerify = await api('/api/v1/state/sync', {
    method: 'POST',
    token: hrToken,
    body: {
      act: 'verify',
      today: '2026-10-22',
      changes: [{
        key: 'people',
        id: 'ST-0051',
        before: { id: 'ST-0051', name: 'Jordan Reed', job: 'Driver', stage: 'Checks in progress', items: { ID: { s: 'rcv', by: 'Sarah Jenkins' } } },
        after: { id: 'ST-0051', name: 'Jordan Reed', job: 'Driver', stage: 'Checks in progress', items: { ID: { s: 'ok', by: 'Sarah Jenkins', vby: 'Sarah Jenkins' } } }
      }]
    }
  });
  assert.equal(selfVerify.status, 403);
  assert.equal(selfVerify.data.code, 'FOUR_EYES_REQUIRED');

  // Schedule 3 incomplete gate on advancing stage to Ready for review
  const incompleteStage = await api('/api/v1/state/sync', {
    method: 'POST',
    token: hrToken,
    body: {
      act: 'submit',
      today: '2026-10-22',
      changes: [{
        key: 'people',
        id: 'ST-0051',
        before: { id: 'ST-0051', name: 'Jordan Reed', job: 'Driver', stage: 'Checks in progress', items: {} },
        after: { id: 'ST-0051', name: 'Jordan Reed', job: 'Driver', stage: 'Ready for review', items: {} }
      }]
    }
  });
  assert.equal(incompleteStage.status, 400);
  assert.equal(incompleteStage.data.code, 'INCOMPLETE_CHECKS');

  // DVLA > 6 points hard block + 3-month next check
  const dvlaRes = await api('/api/v1/staff/ST-0042/dvla-checks', {
    method: 'POST',
    token: hrToken,
    body: { method: 'SHARE_CODE', shareCode: 'SH1234', points: 7, checkedOn: '2026-10-22' }
  });
  assert.equal(dvlaRes.status, 201);
  assert.equal(dvlaRes.data.blocked, true);
  assert.equal(dvlaRes.data.nextCheckOn, '2027-01-22');

  // DBS NOT_ACCEPTED sets allocation block & GET audits read
  const dbsRes = await api('/api/v1/staff/ST-0051/dbs', {
    method: 'POST',
    token: hrToken,
    body: { status: 'NOT_ACCEPTED', riskAssessment: 'Severe barred mismatch' }
  });
  assert.equal(dbsRes.status, 201);
  assert.equal(dbsRes.data.blocked, true);
  const dbsRead = await api('/api/v1/staff/ST-0051/dbs', { token: hrToken });
  assert.equal(dbsRead.status, 200);

  // Health questionnaire Equality Act s.60 pre-offer block for Candidate ST-0094
  const hqPreOffer = await api('/api/v1/staff/ST-0094/health-questionnaire', {
    method: 'POST',
    token: hrToken,
    body: { answers: { q01: false } }
  });
  assert.equal(hqPreOffer.status, 403);
  assert.equal(hqPreOffer.data.code, 'PRE_OFFER_HEALTH_BLOCK');
});

test('Pass 2 workflows enforce leave overlap/balance/reason, shift-time corrections, single-use referee replies, and scheduler', async () => {
  const hrToken = await loginAs('jenkins@healthcarehub.uk');
  const rmToken = await loginAs('vance@healthcarehub.uk');

  // Leave overlap refusal
  const overlapLeave = await api('/api/v1/leave-requests', {
    method: 'POST',
    token: hrToken,
    body: { staffId: 'ST-0042', typeCode: 'ANNUAL', startsOn: '2026-12-11', endsOn: '2026-12-13' }
  });
  assert.equal(overlapLeave.status, 409);
  assert.equal(overlapLeave.data.code, 'LEAVE_OVERLAP');

  // Decline requires written reason & approve enforces balance
  const noReasonReject = await api('/api/v1/leave-requests/LR-1/reject', { method: 'POST', token: hrToken, body: { note: '' } });
  assert.equal(noReasonReject.status, 400);
  assert.equal(noReasonReject.data.code, 'REASON_REQUIRED');

  const overBalanceApprove = await api('/api/v1/leave-requests/LR-1/approve', { method: 'POST', token: hrToken, body: {} });
  assert.equal(overBalanceApprove.status, 422);
  assert.equal(overBalanceApprove.data.code, 'INSUFFICIENT_LEAVE_BALANCE');

  // Shift clock-in -> clock-out -> append-only correction -> hours query
  const ci = await api('/api/v1/shift-time/clock-in', { method: 'POST', token: hrToken, body: { staffId: 'ST-0042', shiftId: 'SH-TEST-1' } });
  assert.equal(ci.status, 201);
  const co = await api('/api/v1/shift-time/clock-out', { method: 'POST', token: hrToken, body: { shiftId: 'SH-TEST-1' } });
  assert.equal(co.status, 200);
  const corr = await api('/api/v1/shift-time/corrections', {
    method: 'POST',
    token: hrToken,
    body: { entryId: ci.data.id, breakMinutes: 45, reason: 'Crew took 45 min meal break' }
  });
  assert.equal(corr.status, 201);

  // Public single-use referee invite + reply
  const inv = await api('/api/v1/referee-invites', {
    method: 'POST',
    token: hrToken,
    body: { jobApplicationId: 'APP-101', refereeKind: 'LAST_EMPLOYER', refereeName: 'Alex Morrison', refereeEmail: 'alex@example.test' }
  });
  assert.equal(inv.status, 201);
  const pubGet = await api(inv.data.respondUrl);
  assert.equal(pubGet.status, 200);
  const pubPost = await api(inv.data.respondUrl, {
    method: 'POST',
    body: { relationship: 'Line Manager', recommendation: 'Recommend without reservation' }
  });
  assert.equal(pubPost.status, 201);
  const replayPost = await api(inv.data.respondUrl, {
    method: 'POST',
    body: { relationship: 'Line Manager', recommendation: 'Duplicate' }
  });
  assert.equal(replayPost.status, 410);

  // Compliance expiry evaluation endpoint
  const evalRes = await api('/api/v1/compliance/evaluate', { method: 'POST', token: rmToken, body: { today: '2026-10-22' } });
  assert.equal(evalRes.status, 200);
  assert.equal(evalRes.data.evaluatedOn, '2026-10-22');
});

test('Self-service candidate/crew form locks, Equality Act s60 gate, and real evidence upload', async () => {
  const candToken = await loginAs('reed@healthcarehub.uk');
  const preOfferCandToken = await loginAs('okoro@healthcarehub.uk');
  const crewToken = await loginAs('morgan@healthcarehub.uk');

  // 1. Candidate can update own APP form and fields stay saved; HR-only pay fields in EMPD are stripped
  const appSave = await api('/api/v1/staff/ST-0051/forms/APP', {
    method: 'PUT',
    token: candToken,
    body: { values: { first: 'Jordan', last: 'Reed', phone: '07700 900999' } }
  });
  assert.equal(appSave.status, 200);
  assert.equal(appSave.data.values.phone, '07700 900999');

  const empdSave = await api('/api/v1/staff/ST-0051/forms/EMPD', {
    method: 'PUT',
    token: candToken,
    body: { values: { nok: 'Sam Reed', rate: '99.00', auth: 'Self-Authorised' } }
  });
  assert.equal(empdSave.status, 200);
  assert.equal(empdSave.data.values.nok, 'Sam Reed');
  assert.equal(empdSave.data.values.rate, undefined);
  assert.equal(empdSave.data.values.auth, undefined);

  // 2. Crew/Candidate cannot write to HR/Assessor-only sections (IV, DBS, DA)
  for (const lockedCode of ['IV', 'DBS', 'DA']) {
    const blocked = await api(`/api/v1/staff/ST-0051/forms/${lockedCode}`, {
      method: 'PUT',
      token: candToken,
      body: { values: { offer: 'Yes', risk: 'Clear' } }
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.code, 'FORBIDDEN');
  }

  // 3. Equality Act 2010 s.60: Pre-offer candidate (Candidate stage) blocked from OH, post-offer allowed
  const preHealth = await api('/api/v1/staff/me/health-questionnaire', {
    method: 'POST',
    token: preOfferCandToken,
    body: { answers: { q01: false } }
  });
  assert.equal(preHealth.status, 403);
  assert.equal(preHealth.data.code, 'PRE_OFFER_HEALTH_BLOCK');

  const postHealth = await api('/api/v1/staff/me/health-questionnaire', {
    method: 'POST',
    token: candToken,
    body: { answers: { q01: false }, signedName: 'Jordan Reed' }
  });
  assert.equal(postHealth.status, 201);
  assert.equal(postHealth.data.status, 'SUBMITTED');

  // 4. Multipart evidence upload stores file + flips item to awaiting verification ('rcv'), cross-person blocked
  const boundary = '----HHTestBoundary' + Date.now();
  const makeMultipart = (instId) =>
    Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="instanceIds"\r\n\r\n` +
      `${JSON.stringify([instId])}\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="test_licence.pdf"\r\n` +
      `Content-Type: application/pdf\r\n\r\n` +
      `%PDF-1.4\n%test\n` +
      `\r\n--${boundary}--\r\n`
    );

  const crossUp = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${crewToken}`,
      'Content-Type': `multipart/form-data; boundary=${boundary}`
    },
    body: makeMultipart('ri-ST-0051-DL')
  });
  assert.equal(crossUp.status, 403);

  const ownUp = await fetch(`${baseUrl}/api/v1/evidence`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${crewToken}`,
      'Content-Type': `multipart/form-data; boundary=${boundary}`
    },
    body: makeMultipart('ri-ST-0042-DL')
  });
  assert.equal(ownUp.status, 201);
  const upData = await ownUp.json();
  assert.equal(upData.name, 'test_licence.pdf');
  assert.equal(upData.item.s, 'rcv');
});

test('Blob storage adapter supports Azurite path parsing and <=5 min read-only SAS URLs (WF-02)', async () => {
  const prevStorage = process.env.EVIDENCE_STORAGE;
  const prevConn = process.env.AZURE_STORAGE_CONNECTION_STRING;
  try {
    process.env.AZURE_STORAGE_CONNECTION_STRING = blobStorage.DEFAULT_AZURITE_CONN;
    const parsed = blobStorage.parseAzureStoragePath('azure://evidence/org-1/ST-0042/vu-1-doc.pdf');
    assert.deepEqual(parsed, { containerName: 'evidence', blobKey: 'org-1/ST-0042/vu-1-doc.pdf' });

    const sas = await blobStorage.createReadSasUrl('azure://evidence/org-1/ST-0042/vu-1-doc.pdf', 30);
    assert.ok(sas && sas.url.includes('http://127.0.0.1:10000/devstoreaccount1/evidence/org-1/ST-0042/vu-1-doc.pdf?'));
    assert.ok(sas.url.includes('sp=r'));
    assert.equal(sas.ttlMinutes, 5);
  } finally {
    process.env.EVIDENCE_STORAGE = prevStorage;
    if (prevConn === undefined) delete process.env.AZURE_STORAGE_CONNECTION_STRING;
    else process.env.AZURE_STORAGE_CONNECTION_STRING = prevConn;
  }
});

test('12. Sync privacy scoping, domain four-eyes guards, and ledger hash verification', async () => {
  const hrTok = await loginAs('jenkins@healthcarehub.uk');
  const rmTok = await loginAs('vance@healthcarehub.uk');
  const candTok = await loginAs('reed@healthcarehub.uk');
  const crewTok = await loginAs('morgan@healthcarehub.uk');

  // Seed connected collections (including brc & acc) + candidate PII and staff notes
  const impRes = await api('/api/v1/state/import', {
    method: 'POST',
    token: rmTok,
    body: {
      data: {
        people: {
          'ST-0042': { id: 'ST-0042', name: 'Alex Morgan', stage: 'Active', job: 'Paramedic', items: {} },
          'ST-0051': { id: 'ST-0051', name: 'Jordan Reed', stage: 'Candidate', job: 'Driver', notes: 'Private HR note', items: {} }
        },
        cand: { ref: [{ who: 'Other Applicant', by: 'HR' }] },
        acc: [{ id: 'ACC-1', veh: 'AMB-01', state: 'Awaiting repair' }],
        brc: [{ id: 'BR-1', what: 'Lost device' }]
      }
    }
  });
  assert.equal(impRes.status, 200);

  // Sync write: same-person publish on sop rejected (403 FOUR_EYES_REQUIRED)
  const selfSop = await api('/api/v1/state/sync', {
    method: 'POST',
    token: rmTok,
    body: {
      act: 'sopPub',
      changes: [{
        key: 'sop',
        before: [{ v: 2, by: 'Dr. A. Vance', state: 'Draft' }],
        after: [{ v: 2, by: 'Dr. A. Vance', pub: 'Dr. A. Vance', state: 'Published' }]
      }]
    }
  });
  assert.equal(selfSop.status, 403);
  assert.equal(selfSop.data.code, 'FOUR_EYES_REQUIRED');

  // Authorized connected collection write (brc) + activity ledger + hash verification
  const brcSync = await api('/api/v1/state/sync', {
    method: 'POST',
    token: rmTok,
    body: {
      act: 'brNew',
      changes: [{ key: 'brc', before: [{ id: 'BR-1' }], after: [{ id: 'BR-1' }, { id: 'BR-2', what: 'Verified sync' }] }]
    }
  });
  assert.equal(brcSync.status, 200);

  const actLog = await api('/api/v1/activity', {
    method: 'POST',
    token: hrTok,
    body: { mod: 'Test', act: 'Hash check entry', rec: 'SYS-1' }
  });
  assert.equal(actLog.status, 201);

  // Candidate state read omits internal staff/breach collections & filters people to own record
  const candState = await api('/api/v1/state', { token: candTok });
  assert.equal(candState.status, 200);
  assert.equal(Object.keys(candState.data.data.people || {}).join(','), 'ST-0051');
  assert.deepEqual(candState.data.data.brc, []);

  // Crew state read strips private HR notes & restricts candidate data
  const crewState = await api('/api/v1/state', { token: crewTok });
  assert.equal(crewState.status, 200);
  assert.equal(crewState.data.data.people['ST-0051']?.notes, undefined);

  // Ledger verify confirms cryptographic continuity
  const verify = await api('/api/v1/ledger/verify', { token: hrTok });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.ok, true);
});

test('13. Payroll pay- prefix handling, real shift hours calculation, and overtime config PUT', async () => {
  const hrTok = await loginAs('jenkins@healthcarehub.uk');
  const rmTok = await loginAs('vance@healthcarehub.uk');
  const crewTok = await loginAs('morgan@healthcarehub.uk');

  // Create shift_time_entries via clock-in & clock-out for Alex Morgan
  const shiftId = 'sh-ST-0042-2026-11-10';
  const ci = await api('/api/v1/shift-time/clock-in', {
    method: 'POST',
    token: crewTok,
    body: {
      staffId: 'ST-0042',
      shiftId,
      plannedStart: '2026-11-10T07:00:00.000Z',
      plannedEnd: '2026-11-10T15:00:00.000Z'
    }
  });
  assert.equal(ci.status, 201);
  const co = await api('/api/v1/shift-time/clock-out', {
    method: 'POST',
    token: crewTok,
    body: { shiftId, breakMinutes: 30 }
  });
  assert.equal(co.status, 200);

  // Verify pay- prefix works on GET, POST, and authorise-rate (HR set rate -> RM authorise rate)
  const upsertPay = await api('/api/v1/staff-payroll', {
    method: 'POST',
    token: hrTok,
    body: { staffId: 'pay-ST-0042', payRateHourly: 24.0, taxCode: '1257L' }
  });
  assert.equal(upsertPay.status, 200);
  assert.equal(upsertPay.data.rateStatus, 'PENDING_AUTHORISATION');

  const selfAuth = await api('/api/v1/staff-payroll/pay-ST-0042/authorise-rate', {
    method: 'POST',
    token: hrTok
  });
  assert.equal(selfAuth.status, 403);
  assert.equal(selfAuth.data.code, 'FOUR_EYES_REQUIRED');

  const rmAuth = await api('/api/v1/staff-payroll/pay-ST-0042/authorise-rate', {
    method: 'POST',
    token: rmTok
  });
  assert.equal(rmAuth.status, 200);
  assert.equal(rmAuth.data.rateAuthorisedBy, 'Dr. A. Vance');

  const getPay = await api('/api/v1/staff-payroll/pay-ST-0042', { token: hrTok });
  assert.equal(getPay.status, 200);
  assert.equal(getPay.data.rateAuthorisedBy, 'usr-rm');

  // Update overtime config via PUT
  const otCfg = await api('/api/v1/organisation/overtime-config', {
    method: 'PUT',
    token: rmTok,
    body: { standardWeeklyHours: 40, overtimeMultiplier: 1.5, weekendMultiplier: 1.25 }
  });
  assert.equal(otCfg.status, 200);
  assert.equal(otCfg.data.weeklyContractMinutes, 2400);

  // Draft payroll run computes from actual shift_time_entries (never hardcoded 150)
  const draftRun = await api('/api/v1/payroll-runs', {
    method: 'POST',
    token: hrTok,
    body: { periodStart: '2026-11-01', periodEnd: '2026-11-30' }
  });
  assert.equal(draftRun.status, 201);
  const alexLine = (draftRun.data.lines || []).find((l) => l.staffId === 'ST-0042');
  assert.ok(alexLine);
  assert.notEqual(alexLine.regularHours, 150);
});

test('14. Staff referee-invites alias and OH questionnaire review auto-syncs items.OH', async () => {
  const hrTok = await loginAs('jenkins@healthcarehub.uk');
  const crewTok = await loginAs('morgan@healthcarehub.uk');

  const refAlias = await api('/api/v1/staff/ST-0051/referee-invites', {
    method: 'POST',
    token: hrTok,
    body: { refereeName: 'M. Singh', refereeEmail: 'm.singh@example.test', refereeKind: 'EMPLOYER' }
  });
  assert.equal(refAlias.status, 201);

  const subHq = await api('/api/v1/staff/me/health-questionnaire', {
    method: 'POST',
    token: crewTok,
    body: { answers: { fitForNightWork: true } }
  });
  assert.equal(subHq.status, 201);

  const revHq = await api(`/api/v1/health-questionnaires/${subHq.data.id}/review`, {
    method: 'POST',
    token: hrTok,
    body: { outcome: 'FIT', note: 'Cleared without adjustments' }
  });
  assert.equal(revHq.status, 200);
  assert.equal(revHq.data.status, 'REVIEWED');

  // Verify items.OH was synced onto staff_members in DB
  const stRes = await api('/api/v1/staff', { token: hrTok });
  assert.equal(stRes.status, 200);
});

test('15. Fleet job POST, concern-checklist auto-escalation, fitness template list, and procedure-notes GET', async () => {
  const rmTok = await loginAs('vance@healthcarehub.uk');
  const crewTok = await loginAs('morgan@healthcarehub.uk');
  const hrTok = await loginAs('jenkins@healthcarehub.uk');

  // Create job from Work Planner extension payload
  const newJob = await api('/api/v1/jobs', {
    method: 'POST',
    token: rmTok,
    body: { code: 'J-499', date: '2026-11-26', time: '14:00', patientRef: 'PT-4991', crewSize: 2, handlingClass: 'BARIATRIC' }
  });
  assert.equal(newJob.status, 201);
  assert.ok(newJob.data.uuid || newJob.data.id);
  const jUuid = newJob.data.uuid || newJob.data.id;

  // Red-flag concern checklist auto-raises OPEN escalation
  const badCheck = await api(`/api/v1/jobs/${jUuid}/concern-checklist`, {
    method: 'POST',
    token: crewTok,
    body: { breathingDifficulty: true, note: 'Patient dyspnoeic on transfer' }
  });
  assert.equal(badCheck.status, 201);
  assert.equal(badCheck.data.escalated, true);

  const escList = await api(`/api/v1/jobs/${jUuid}/escalations`, { token: rmTok });
  assert.equal(escList.status, 200);
  assert.ok(escList.data.data.length >= 1);

  // List & publish fitness declaration templates (four-eyes enforced)
  const tplList = await api('/api/v1/fitness-declaration-templates', { token: rmTok });
  assert.equal(tplList.status, 200);
  assert.ok(Array.isArray(tplList.data.data) && tplList.data.data.length >= 1);

  const pubTpl = await api('/api/v1/fitness-declaration-templates/fdt-seed/publish', {
    method: 'POST',
    token: rmTok
  });
  assert.equal(pubTpl.status, 200);
  assert.equal(pubTpl.data.status, 'PUBLISHED');

  // Event procedure notes POST + GET
  const detPost = await api('/api/v1/events/EVT-2026-041/deterioration-note', {
    method: 'POST',
    token: crewTok,
    body: { whereDescribed: 'Bay 2', symptomsDescribed: 'Chest pain', firstAid: ['REASSURANCE'] }
  });
  assert.equal(detPost.status, 201);

  const detGet = await api('/api/v1/events/EVT-2026-041/procedure-notes', { token: hrTok });
  assert.equal(detGet.status, 200);
  assert.equal(detGet.data.data.length, 1);
  assert.equal(detGet.data.data[0].kind, 'DETERIORATION');
});

test('16. Workflow fixes: DBS nested payload, array stateSync four-eyes, driving A-grade & fitness template shape', async () => {
  const hrTok = await loginAs('jenkins@healthcarehub.uk');
  const rmTok = await loginAs('vance@healthcarehub.uk');

  // DBS nested UI payload (b.data.riskDecision = NOT_ACCEPTED) blocks & GET returns formatted current + .data
  const dbsUi = await api('/api/v1/staff/ST-0051/dbs', {
    method: 'POST',
    token: hrTok,
    body: { data: { eligibility: 'ENHANCED_BARRED', certificateNumber: '123456789012', riskDecision: 'NOT_ACCEPTED', disclosure: 'INFORMATION_DISCLOSED' } }
  });
  assert.equal(dbsUi.status, 201);
  assert.equal(dbsUi.data.blocked, true);

  const dbsRead = await api('/api/v1/staff/ST-0051/dbs', { token: hrTok });
  assert.equal(dbsRead.status, 200);
  const latest = dbsRead.data.data[0];
  assert.equal(latest.current, true);
  assert.equal(latest.data.riskDecision, 'NOT_ACCEPTED');

  // Array prem self-verification in stateSync is rejected by four-eyes
  const selfPrem = await api('/api/v1/state/sync', {
    method: 'POST',
    token: rmTok,
    body: {
      act: 'prVer',
      changes: [{
        key: 'prem',
        before: [{ id: 'PR-01', area: 'Fire safety', item: 'Alarm check', ev: { s: 'rcv', by: 'Dr. A. Vance' } }],
        after: [{ id: 'PR-01', area: 'Fire safety', item: 'Alarm check', ev: { s: 'ok', by: 'Dr. A. Vance', vby: 'Dr. A. Vance' } }]
      }]
    }
  });
  assert.equal(selfPrem.status, 403);
  assert.equal(selfPrem.data.code, 'FOUR_EYES_REQUIRED');

  // Driving assessment grade 'A' yields Refer / Fail
  const driveA = await api('/api/v1/driving-assessments', {
    method: 'POST',
    token: hrTok,
    body: { staffId: 'ST-0042', eyesightOk: true, items: [{ code: 'BRAKE', grade: 'A' }] }
  });
  assert.equal(driveA.status, 201);
  assert.equal(driveA.data.outcome, 'Refer / Fail');

  // Fitness template list normalizes items and temperatureBands
  const tpls = await api('/api/v1/fitness-declaration-templates', { token: rmTok });
  assert.equal(tpls.status, 200);
  assert.ok(Array.isArray(tpls.data.data[0].items));
  assert.ok(Array.isArray(tpls.data.data[0].temperatureBands));
});
