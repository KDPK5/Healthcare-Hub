-- Healthcare Hub UK PostgreSQL Schema
-- Full relational persistence for authentication, RBAC, core synced collections,
-- onboarding forms, evidence files, DBS/OH/driving/immunisations, leave/WTD,
-- payroll four-eyes workflow, jobs/fleet escalations, CQC inspection & surveys.

CREATE TABLE IF NOT EXISTS organisations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cqc_provider_id TEXT,
  service_model TEXT,
  overtime_config JSONB NOT NULL DEFAULT '{
    "standardWeeklyHours": 37.5,
    "overtimeMultiplier": 1.25,
    "weekendMultiplier": 1.5,
    "bankHolidayMultiplier": 2.0,
    "nightStart": "20:00",
    "nightEnd": "06:00"
  }'::jsonb,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  postcode TEXT,
  cqc_location_id TEXT,
  phone TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role_key TEXT NOT NULL,
  role_title TEXT NOT NULL,
  display_name TEXT NOT NULL,
  initials TEXT NOT NULL,
  perms TEXT[] NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  ip_address TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

-- Normalized JSON state collection rows (sync engine backing store)
CREATE TABLE IF NOT EXISTS app_state_records (
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  collection_key TEXT NOT NULL,
  record_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, collection_key, record_id)
);
CREATE INDEX IF NOT EXISTS idx_state_collection ON app_state_records(org_id, collection_key);

-- Generic KV document store for legacy claude.use('db') bridge paths
CREATE TABLE IF NOT EXISTS kv_documents (
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  doc_path TEXT NOT NULL,
  payload JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, doc_path)
);

-- Immutable hash-chained audit ledger
CREATE TABLE IF NOT EXISTS audit_ledger (
  seq_no BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  occurred_date TEXT NOT NULL,
  occurred_time TEXT NOT NULL,
  actor_user_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  module_name TEXT NOT NULL,
  action_text TEXT NOT NULL,
  record_ref TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_ledger_org ON audit_ledger(org_id, seq_no);

-- Staff profiles & Schedule 3 summary mirror
CREATE TABLE IF NOT EXISTS staff_members (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_no TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT,
  job_role TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'Checks in progress',
  contract_type TEXT NOT NULL DEFAULT 'Permanent',
  start_date TEXT,
  line_manager TEXT,
  primary_location_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
  restrictions JSONB NOT NULL DEFAULT '[]'::jsonb,
  submitted JSONB,
  approved JSONB,
  items JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_staff_org ON staff_members(org_id);

-- Structured 16 person-file forms + audit history
CREATE TABLE IF NOT EXISTS requirement_forms (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  code TEXT NOT NULL,
  "values" JSONB NOT NULL DEFAULT '{}'::jsonb,
  item_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  requirement_instance_id TEXT NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, staff_id, code)
);

CREATE TABLE IF NOT EXISTS form_history (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  code TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor TEXT NOT NULL,
  summary TEXT NOT NULL,
  "values" JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS evidence_files (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL UNIQUE,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT,
  form_code TEXT,
  doc_key TEXT,
  kind TEXT NOT NULL DEFAULT 'UPLOAD',
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT NOT NULL,
  sha256 TEXT,
  state TEXT NOT NULL DEFAULT 'AVAILABLE',
  instance_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  uploaded_by_id TEXT,
  uploaded_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Recruitment, referees, chases, renewal requests
CREATE TABLE IF NOT EXISTS recruitment_applications (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  candidate_name TEXT NOT NULL,
  email TEXT,
  job_role TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'Shortlisted',
  applied_on TEXT NOT NULL,
  location_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referee_invites (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  job_application_id TEXT,
  referee_kind TEXT NOT NULL,
  referee_name TEXT NOT NULL,
  referee_email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'SENT',
  expires_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_chase_log (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  check_code TEXT NOT NULL,
  channel TEXT NOT NULL,
  recipient TEXT,
  summary TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'Pending response',
  due_date TEXT,
  logged_by TEXT NOT NULL,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_renewal_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  check_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'REQUESTED',
  due_date TEXT,
  note TEXT,
  chase_count INTEGER NOT NULL DEFAULT 0,
  last_chased_at TIMESTAMPTZ,
  requested_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- DBS, Health, Driving, Immunisations
CREATE TABLE IF NOT EXISTS dbs_red_mark_criteria (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  severity TEXT NOT NULL,
  requires_rm_signoff BOOLEAN NOT NULL DEFAULT TRUE,
  guidance TEXT
);

CREATE TABLE IF NOT EXISTS dbs_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  certificate_number TEXT,
  level TEXT NOT NULL DEFAULT 'Enhanced + Barred Lists',
  issue_date TEXT,
  update_service BOOLEAN NOT NULL DEFAULT FALSE,
  red_marks JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_assessment TEXT,
  status TEXT NOT NULL DEFAULT 'Clear',
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dbs_referrals (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  summary TEXT NOT NULL,
  dbs_reference TEXT,
  submitted_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Referred to DBS',
  logged_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS health_questionnaires (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  questionnaire_kind TEXT NOT NULL DEFAULT 'Pre-employment',
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'SUBMITTED',
  review_outcome TEXT,
  restrictions TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driving_assessments (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  assessment_type TEXT NOT NULL,
  assessed_on TEXT NOT NULL,
  assessor TEXT NOT NULL,
  outcome TEXT NOT NULL,
  next_due TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS immunisations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  vaccine TEXT NOT NULL,
  dose TEXT,
  administered_on TEXT NOT NULL,
  expiry_date TEXT,
  verified_by TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Leave, entitlements, requests, absence, WTD opt-outs
CREATE TABLE IF NOT EXISTS leave_types (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  paid BOOLEAN NOT NULL DEFAULT TRUE,
  deducts_balance BOOLEAN NOT NULL DEFAULT TRUE,
  color TEXT NOT NULL DEFAULT '#00d9ff'
);

CREATE TABLE IF NOT EXISTS leave_entitlements (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  leave_year INTEGER NOT NULL,
  entitlement_hours NUMERIC(8,2) NOT NULL DEFAULT 210.00,
  carried_over_hours NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, staff_id, leave_year)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  leave_type_id TEXT NOT NULL REFERENCES leave_types(id),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  hours NUMERIC(8,2) NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  decided_by_id TEXT,
  decided_by_name TEXT,
  decision_note TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS absence_reports (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  absence_type TEXT NOT NULL DEFAULT 'Sickness',
  start_date TEXT NOT NULL,
  expected_return TEXT,
  reason TEXT,
  acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_by TEXT,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS working_time_opt_outs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  signed_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_COUNTERSIGN',
  countersigned_by_id TEXT,
  countersigned_by_name TEXT,
  countersigned_at TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  notes TEXT
);

-- Payroll (server enforces four-eyes authorisation + optimistic version lock)
CREATE TABLE IF NOT EXISTS staff_payroll_profiles (
  staff_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  hourly_rate NUMERIC(10,2) NOT NULL DEFAULT 15.00,
  tax_code TEXT NOT NULL DEFAULT '1257L',
  pay_basis TEXT NOT NULL DEFAULT 'Hourly',
  rate_status TEXT NOT NULL DEFAULT 'AUTHORISED',
  created_by_id TEXT NOT NULL,
  authorised_by_id TEXT,
  authorised_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  version INTEGER NOT NULL DEFAULT 1,
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_gross NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_by_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  authorised_by_id TEXT,
  authorised_by_name TEXT,
  authorised_at TIMESTAMPTZ,
  voided_by_id TEXT,
  void_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Jobs, dynamic escalations, concern checklists, bariatric/handling & daily fitness
CREATE TABLE IF NOT EXISTS jobs (
  uuid TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  patient_ref TEXT,
  vehicle_id TEXT,
  crew_staff_id TEXT,
  pickup TEXT,
  dropoff TEXT,
  scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'PLANNED',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS job_escalations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  job_uuid TEXT NOT NULL REFERENCES jobs(uuid) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  summary TEXT NOT NULL,
  raised_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  decision TEXT,
  decision_note TEXT,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_concern_checklists (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  job_uuid TEXT NOT NULL REFERENCES jobs(uuid) ON DELETE CASCADE,
  items JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS job_handling_assessments (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  job_uuid TEXT NOT NULL REFERENCES jobs(uuid) ON DELETE CASCADE,
  mobility_level TEXT NOT NULL,
  equipment JSONB NOT NULL DEFAULT '[]'::jsonb,
  crew_required INTEGER NOT NULL DEFAULT 2,
  notes TEXT,
  assessed_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fitness_declaration_templates (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  created_by_id TEXT NOT NULL,
  published_by_id TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fitness_declarations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL REFERENCES fitness_declaration_templates(id),
  declaration_date TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  fit_for_duty BOOLEAN NOT NULL,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Policies, incident procedure notes, CQC quality statements, inspections, surveys
CREATE TABLE IF NOT EXISTS policy_acknowledgements (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT 'v1',
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, policy_id, user_id, version)
);

CREATE TABLE IF NOT EXISTS event_procedure_notes (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  note_kind TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  author_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quality_statements_coverage (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  key_question TEXT NOT NULL,
  title TEXT NOT NULL,
  rating_self TEXT NOT NULL DEFAULT 'Good',
  confidence TEXT NOT NULL DEFAULT 'Medium',
  owner_name TEXT,
  narrative TEXT,
  evidence_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inspection_engagements (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  inspector_name TEXT NOT NULL,
  scope TEXT NOT NULL,
  started_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  factual_accuracy_status TEXT NOT NULL DEFAULT 'DRAFT',
  requests JSONB NOT NULL DEFAULT '[]'::jsonb,
  issues JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS survey_forms (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  audience TEXT NOT NULL,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS survey_campaigns (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  form_id TEXT NOT NULL REFERENCES survey_forms(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  aggregate_minimum INTEGER NOT NULL DEFAULT 5,
  opened_on TEXT NOT NULL,
  closed_on TEXT,
  created_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS survey_responses (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL REFERENCES survey_campaigns(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pass 1 & 2 Workflow Tables: DVLA checks, append-only Shift Time & Corrections, Compliance Scheduler Alerts
ALTER TABLE referee_invites
  ADD COLUMN IF NOT EXISTS reply_payload JSONB,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;

ALTER TABLE absence_reports
  ADD COLUMN IF NOT EXISTS rtw_by TEXT,
  ADD COLUMN IF NOT EXISTS rtw_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rtw_notes TEXT,
  ADD COLUMN IF NOT EXISTS phased_return_until TEXT;

CREATE TABLE IF NOT EXISTS dvla_checks (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'MANUAL',
  share_code TEXT,
  driver_number_masked TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  higher_risk BOOLEAN NOT NULL DEFAULT FALSE,
  checked_on TEXT NOT NULL,
  next_check_on TEXT NOT NULL,
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dvla_staff ON dvla_checks(org_id, staff_id);

CREATE TABLE IF NOT EXISTS shift_time_entries (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  shift_id TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  vehicle_id TEXT,
  planned_start TIMESTAMPTZ NOT NULL,
  planned_end TIMESTAMPTZ NOT NULL,
  clock_in TIMESTAMPTZ,
  clock_out TIMESTAMPTZ,
  break_minutes INTEGER NOT NULL DEFAULT 30,
  supersedes_id TEXT,
  correction_reason TEXT,
  corrected_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shift_time_org ON shift_time_entries(org_id, staff_id, planned_start);

CREATE TABLE IF NOT EXISTS compliance_alerts (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  check_code TEXT NOT NULL,
  severity TEXT NOT NULL,
  escalation_level TEXT NOT NULL,
  message TEXT NOT NULL,
  due_date TEXT,
  evaluated_on TEXT NOT NULL,
  acknowledged_by TEXT,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_compliance_alerts_org ON compliance_alerts(org_id, evaluated_on);

