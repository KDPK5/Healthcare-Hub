require('dotenv').config();
const db = require('./pool');
const { hashPassword, ROLE_DEFS } = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');

const ORG_ID = 'org-example-watford';
const DEFAULT_DEMO_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'HubSecure!2026';

async function seed() {
  const pwHash = hashPassword(DEFAULT_DEMO_PASSWORD);

  await db.withTransaction(async (client) => {
    // 1. Organisation & Overtime Policy
    await client.query(
      `INSERT INTO organisations (id, name, cqc_provider_id, service_model, overtime_config)
       VALUES ($1,$2,$3,$4,$5::jsonb)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
      [
        ORG_ID,
        'Example Organisation · Watford',
        '1-1098472611',
        'Independent Ambulance & Patient Transport',
        JSON.stringify({
          standardWeeklyHours: 37.5,
          overtimeMultiplier: 1.25,
          weekendMultiplier: 1.5,
          bankHolidayMultiplier: 2.0,
          nightStart: '20:00',
          nightEnd: '06:00'
        })
      ]
    );

    // 2. Locations
    const locations = [
      ['loc-watford', 'Watford Hub', 'Unit 4, Imperial Way, Watford', 'WD24 4PP', '1-204918273', '01923 555 010'],
      ['loc-hemel', 'Hemel Hempstead Base', '12 Maylands Ave, Hemel Hempstead', 'HP2 7ES', '1-204918274', '01442 555 020']
    ];
    for (const [id, name, addr, pc, cqc, phone] of locations) {
      await client.query(
        `INSERT INTO locations (id, org_id, name, address, postcode, cqc_location_id, phone)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
        [id, ORG_ID, name, addr, pc, cqc, phone]
      );
    }

    // 3. Authenticated Users (one per real operational role; demo 'pres' role excluded)
    const users = [
      ['usr-rm', null, 'vance@healthcarehub.uk', 'rm', 'Dr. A. Vance', 'AV'],
      ['usr-dir', null, 'hughes@healthcarehub.uk', 'dir', 'Rachel Hughes', 'RH'],
      ['usr-hr', null, 'jenkins@healthcarehub.uk', 'hr', 'Sarah Jenkins', 'SJ'],
      ['usr-fleet', null, 'evans@healthcarehub.uk', 'fleet', 'Dave Evans', 'DE'],
      ['usr-gov', null, 'price@healthcarehub.uk', 'gov', 'Dr. Helen Price', 'HP'],
      ['usr-disp', null, 'nair@healthcarehub.uk', 'disp', 'Priya Nair', 'PN'],
      ['usr-crew', 'ST-0042', 'morgan@healthcarehub.uk', 'crew', 'Alex Morgan', 'AM'],
      ['usr-cand', 'ST-0051', 'reed@healthcarehub.uk', 'cand', 'Jordan Reed', 'JR'],
      ['usr-aud', null, 'whitmore@cqc-audit.uk', 'aud', 'J. Whitmore', 'JW']
    ];
    for (const [id, staffId, email, roleKey, displayName, initials] of users) {
      const def = ROLE_DEFS[roleKey];
      await client.query(
        `INSERT INTO users (id, org_id, staff_id, email, password_hash, role_key, role_title, display_name, initials, perms, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE)
         ON CONFLICT (id) DO UPDATE SET
           role_key = EXCLUDED.role_key,
           role_title = EXCLUDED.role_title,
           display_name = EXCLUDED.display_name,
           perms = EXCLUDED.perms`,
        [id, ORG_ID, staffId, email, pwHash, roleKey, def.title, displayName, initials, def.perms]
      );
    }

    // 4. Staff Members + People S.* state mirror
    const okI = (by, vby, von, exp = null) => ({ s: 'ok', by, rcv: von, vby, von, exp });
    const reqI = (req, due, extra = {}) => ({ s: 'req', req, due, ...extra });
    const rcvI = (by, rcv, file, extra = {}) => ({ s: 'rcv', by, rcv, file, ...extra });

    const peopleMap = {
      'ST-0051': {
        id: 'ST-0051',
        name: 'Jordan Reed',
        job: 'Emergency care assistant',
        stage: 'Checks in progress',
        start: '2026-11-09',
        contract: 'Permanent',
        lm: 'Samira Patel',
        primaryLocationId: 'loc-watford',
        restr: [],
        items: {
          ID: okI('Jordan Reed (candidate portal)', 'Sarah Jenkins', '2026-10-08'),
          RTW: okI('Jordan Reed (candidate portal)', 'Sarah Jenkins', '2026-10-08'),
          EMP: okI('Jordan Reed (candidate portal)', 'Sarah Jenkins', '2026-10-09'),
          DBS: rcvI('Jordan Reed (candidate portal)', '2026-10-20', 'DBS_Enhanced_JReed.pdf', { req: '2026-10-06' }),
          REF: reqI('2026-10-10', '2026-10-24', { chase: ['2026-10-17'], note: '1 of 2 received. Last employer (Herts Patient Transport Ltd) still outstanding.' }),
          OH: reqI('2026-10-14', '2026-10-21', { note: 'OH questionnaire sent to Optima Health.' }),
          QUAL: { s: 'none' },
          DL: reqI('2026-10-15', '2026-10-29'),
          MH: { s: 'none' },
          BLS: { s: 'none' },
          SG: { s: 'none' },
          IPC: { s: 'none' },
          IG: { s: 'none' },
          IND: { s: 'none' },
          CV: okI('Jordan Reed (candidate portal)', 'Sarah Jenkins', '2026-10-06'),
          APP: okI('Jordan Reed (candidate portal)', 'Sarah Jenkins', '2026-10-06'),
          IV: okI('Sarah Jenkins', 'Samira Patel', '2026-10-07'),
          EMPD: rcvI('Jordan Reed (candidate portal)', '2026-11-12', 'Employee_Details_JReed.pdf'),
          CONF: reqI('2026-11-10', '2026-11-24'),
          ICT: okI('Jordan Reed (signed in the hub)', 'Sarah Jenkins', '2026-11-12')
        }
      },
      'ST-0072': {
        id: 'ST-0072',
        name: 'Kiran Shah',
        job: 'Care assistant',
        stage: 'Checks in progress',
        start: '2026-11-02',
        contract: 'Bank',
        lm: 'Samira Patel',
        primaryLocationId: 'loc-watford',
        restr: [],
        items: {
          ID: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-01'),
          DBS: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-07'),
          REF: okI('Sarah Jenkins', 'Dr. Helen Price', '2026-10-09'),
          EMP: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-01'),
          RTW: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-01'),
          OH: okI('Optima Health', 'Sarah Jenkins', '2026-10-10'),
          MH: okI('Samira Patel', 'Sarah Jenkins', '2026-10-12', '2027-10-12'),
          BLS: okI('Samira Patel', 'Sarah Jenkins', '2026-10-12', '2027-10-12'),
          SG: rcvI('Sarah Jenkins', '2026-10-21', 'Safeguarding_L2_KShah.pdf', { note: 'Uploaded by HR, so HR cannot verify it.' }),
          IPC: okI('Samira Patel', 'Sarah Jenkins', '2026-10-13', '2027-10-13'),
          IG: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-13', '2027-10-13'),
          IND: okI('Samira Patel', 'Sarah Jenkins', '2026-10-16'),
          CV: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-01'),
          APP: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-01'),
          IV: okI('Sarah Jenkins', 'Samira Patel', '2026-10-02'),
          EMPD: okI('Kiran Shah (candidate portal)', 'Sarah Jenkins', '2026-10-05'),
          CONF: rcvI('Kiran Shah (candidate portal)', '2026-10-15', 'Confidentiality_KShah.pdf'),
          ICT: okI('Kiran Shah (signed in the hub)', 'Sarah Jenkins', '2026-10-15')
        }
      },
      'ST-0088': {
        id: 'ST-0088',
        name: 'Maya Collins',
        job: 'Technician',
        stage: 'Ready for review',
        start: '2026-10-27',
        contract: 'Permanent',
        lm: 'Samira Patel',
        primaryLocationId: 'loc-hemel',
        restr: [],
        submitted: { by: 'Sarah Jenkins', on: '2026-10-21 16:10', note: 'All checks verified. DBS disclosure: none. References both satisfactory.' },
        items: {
          ID: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-09-29'),
          DBS: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-10-03'),
          REF: okI('Sarah Jenkins', 'Dr. Helen Price', '2026-10-08'),
          EMP: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-09-29'),
          RTW: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-09-29'),
          OH: okI('Optima Health', 'Sarah Jenkins', '2026-10-06'),
          QUAL: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-09-30'),
          DL: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-10-02', '2027-04-02'),
          DA: okI('Samira Patel', 'Sarah Jenkins', '2026-10-14', '2029-10-14'),
          MH: okI('Samira Patel', 'Sarah Jenkins', '2026-10-15', '2027-10-15'),
          BLS: okI('Samira Patel', 'Sarah Jenkins', '2026-10-15', '2027-10-15'),
          SG: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-10-15', '2029-10-15'),
          IPC: okI('Samira Patel', 'Sarah Jenkins', '2026-10-16', '2027-10-16'),
          IG: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-10-16', '2027-10-16'),
          IND: okI('Samira Patel', 'Sarah Jenkins', '2026-10-20'),
          CV: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-09-29'),
          APP: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-09-29'),
          IV: okI('Sarah Jenkins', 'Samira Patel', '2026-10-01'),
          EMPD: okI('Maya Collins (candidate portal)', 'Sarah Jenkins', '2026-10-04'),
          CONF: okI('Maya Collins (signed in the hub)', 'Sarah Jenkins', '2026-10-05'),
          ICT: okI('Maya Collins (signed in the hub)', 'Sarah Jenkins', '2026-10-05')
        }
      },
      'ST-0094': {
        id: 'ST-0094',
        name: 'Ben Okoro',
        job: 'Driver',
        stage: 'Candidate',
        start: '',
        contract: 'Not recorded',
        lm: '',
        primaryLocationId: 'loc-watford',
        restr: [],
        items: {}
      },
      'ST-0042': {
        id: 'ST-0042',
        name: 'Alex Morgan',
        job: 'Paramedic',
        stage: 'Active',
        start: '2023-03-06',
        contract: 'Permanent',
        lm: 'Samira Patel',
        primaryLocationId: 'loc-watford',
        restr: [],
        approved: { by: 'Dr. A. Vance', on: '2023-03-02 11:20', role: 'Paramedic' },
        items: {
          ID: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-14'),
          DBS: okI('Alex Morgan', 'Sarah Jenkins', '2025-11-02', '2028-11-02'),
          REF: okI('Sarah Jenkins', 'Dr. A. Vance', '2023-02-20'),
          EMP: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-14'),
          RTW: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-14'),
          OH: okI('Optima Health', 'Sarah Jenkins', '2023-02-22'),
          QUAL: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-14'),
          HCPC: okI('Alex Morgan', 'Sarah Jenkins', '2025-08-31', '2027-08-31'),
          DL: okI('Alex Morgan', 'Sarah Jenkins', '2026-10-21', '2027-11-30'),
          DA: okI('Samira Patel', 'Sarah Jenkins', '2024-05-10', '2027-05-10'),
          MH: okI('Samira Patel', 'Sarah Jenkins', '2026-02-11', '2027-02-11'),
          BLS: okI('Samira Patel', 'Sarah Jenkins', '2026-11-05', '2027-11-05'),
          SG: okI('Alex Morgan', 'Sarah Jenkins', '2025-03-01', '2028-03-01'),
          IPC: okI('Samira Patel', 'Sarah Jenkins', '2026-01-20', '2027-01-20'),
          IG: okI('Alex Morgan', 'Sarah Jenkins', '2026-04-02', '2027-04-02'),
          IND: okI('Samira Patel', 'Sarah Jenkins', '2023-03-10'),
          CV: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-14'),
          APP: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-14'),
          IV: okI('Sarah Jenkins', 'Samira Patel', '2023-02-16'),
          EMPD: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-20'),
          CONF: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-20'),
          ICT: okI('Alex Morgan', 'Sarah Jenkins', '2023-02-20'),
          WTD: okI('Alex Morgan', 'Dr. A. Vance', '2023-02-25')
        }
      },
      'ST-0043': {
        id: 'ST-0043',
        name: 'Lee Davies',
        job: 'Driver',
        stage: 'Active',
        start: '2024-06-03',
        contract: 'Permanent',
        lm: 'Samira Patel',
        primaryLocationId: 'loc-watford',
        restr: [],
        approved: { by: 'Dr. A. Vance', on: '2024-05-30 09:05', role: 'Driver' },
        items: {
          ID: okI('Lee Davies', 'Sarah Jenkins', '2024-05-14'),
          DBS: okI('Lee Davies', 'Sarah Jenkins', '2024-05-20', '2027-05-20'),
          REF: okI('Sarah Jenkins', 'Dr. A. Vance', '2024-05-22'),
          EMP: okI('Lee Davies', 'Sarah Jenkins', '2024-05-14'),
          RTW: okI('Lee Davies', 'Sarah Jenkins', '2024-05-14'),
          OH: okI('Optima Health', 'Sarah Jenkins', '2024-05-24'),
          DL: okI('Lee Davies', 'Sarah Jenkins', '2026-07-01', '2027-01-01'),
          DA: okI('Samira Patel', 'Sarah Jenkins', '2024-06-10', '2027-06-10'),
          MH: okI('Samira Patel', 'Sarah Jenkins', '2025-10-15', '2026-10-15'),
          BLS: okI('Samira Patel', 'Sarah Jenkins', '2026-03-02', '2027-03-02'),
          SG: okI('Lee Davies', 'Sarah Jenkins', '2024-06-05', '2027-06-05'),
          IPC: okI('Samira Patel', 'Sarah Jenkins', '2026-03-02', '2027-03-02'),
          IG: okI('Lee Davies', 'Sarah Jenkins', '2026-04-10', '2027-04-10'),
          IND: okI('Samira Patel', 'Sarah Jenkins', '2024-06-07'),
          CV: okI('Lee Davies', 'Sarah Jenkins', '2024-05-14'),
          APP: okI('Lee Davies', 'Sarah Jenkins', '2024-05-14'),
          IV: okI('Sarah Jenkins', 'Samira Patel', '2024-05-16'),
          EMPD: okI('Lee Davies', 'Sarah Jenkins', '2024-05-18'),
          CONF: okI('Lee Davies', 'Sarah Jenkins', '2024-05-18'),
          ICT: okI('Lee Davies', 'Sarah Jenkins', '2024-05-18')
        }
      },
      'ST-0089': {
        id: 'ST-0089',
        name: 'Ellis Grant',
        job: 'Care assistant',
        stage: 'Active',
        start: '2025-01-13',
        contract: 'Permanent',
        lm: 'Samira Patel',
        primaryLocationId: 'loc-hemel',
        approved: { by: 'Rachel Hughes', on: '2025-01-09 15:30', role: 'Care assistant' },
        restr: [
          {
            id: 'R-14',
            t: 'No lone working until return-to-work supervision',
            by: 'Dr. A. Vance',
            on: '2026-10-19 10:00',
            until: '2026-10-30',
            reason: 'Returning from 6 weeks sickness absence; phased return agreed with OH.'
          }
        ],
        items: {
          ID: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-02'),
          DBS: okI('Ellis Grant', 'Sarah Jenkins', '2026-10-22', '2029-10-22'),
          REF: okI('Sarah Jenkins', 'Dr. A. Vance', '2025-01-06'),
          EMP: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-02'),
          RTW: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-02'),
          OH: okI('Optima Health', 'Sarah Jenkins', '2026-10-17'),
          MH: okI('Samira Patel', 'Sarah Jenkins', '2025-11-20', '2026-11-20'),
          BLS: okI('Samira Patel', 'Sarah Jenkins', '2026-01-15', '2027-01-15'),
          SG: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-20', '2028-01-20'),
          IPC: okI('Samira Patel', 'Sarah Jenkins', '2026-01-15', '2027-01-15'),
          IG: okI('Ellis Grant', 'Sarah Jenkins', '2026-02-01', '2027-02-01'),
          IND: okI('Samira Patel', 'Sarah Jenkins', '2025-01-17'),
          CV: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-02'),
          APP: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-02'),
          IV: okI('Sarah Jenkins', 'Samira Patel', '2025-01-03'),
          EMPD: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-05'),
          CONF: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-05'),
          ICT: okI('Ellis Grant', 'Sarah Jenkins', '2025-01-05')
        }
      }
    };

    for (const [id, p] of Object.entries(peopleMap)) {
      await client.query(
        `INSERT INTO staff_members (id, org_id, staff_no, user_id, name, email, job_role, stage, contract_type, start_date, line_manager, primary_location_id, restrictions, submitted, approved, items)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, stage = EXCLUDED.stage, submitted = EXCLUDED.submitted, approved = EXCLUDED.approved, items = EXCLUDED.items`,
        [
          id,
          ORG_ID,
          id,
          id === 'ST-0042' ? 'usr-crew' : null,
          p.name,
          `${p.name.toLowerCase().replace(/[^a-z]+/g, '.')}@healthcarehub.uk`,
          p.job,
          p.stage,
          p.contract,
          p.start || null,
          p.lm || null,
          p.primaryLocationId,
          JSON.stringify(p.restr || []),
          p.submitted ? JSON.stringify(p.submitted) : null,
          p.approved ? JSON.stringify(p.approved) : null,
          JSON.stringify(p.items || {})
        ]
      );
      await client.query(
        `INSERT INTO app_state_records (org_id, collection_key, record_id, payload, updated_by)
         VALUES ($1,'people',$2,$3::jsonb,'System Seed')
         ON CONFLICT (org_id, collection_key, record_id) DO UPDATE SET payload = EXCLUDED.payload`,
        [ORG_ID, id, JSON.stringify(p)]
      );
    }

    // 5. Recruitment applications
    await client.query(
      `INSERT INTO recruitment_applications (id, org_id, candidate_name, email, job_role, stage, applied_on, location_id, payload)
       VALUES
         ('APP-101', $1, 'Jordan Reed', 'jordan.reed@example.uk', 'Emergency care assistant', 'Offer accepted', '2026-09-28', 'loc-watford', '{"source":"NHS Jobs"}'::jsonb),
         ('APP-102', $1, 'Ben Okoro', 'ben.okoro@example.uk', 'Driver', 'Shortlisted', '2026-10-14', 'loc-watford', '{"source":"Indeed"}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    // 6. DBS Red Mark Criteria & Initial Records
    const redMarks = [
      ['RM-BARRED', 'Match on Adults or Children Barred List', 'CRITICAL', true, 'Immediate deployment bar & legal prohibition check'],
      ['RM-SEX-OFF', 'Sexual or violent offence conviction (unspent or spent)', 'HIGH', true, 'Mandatory Registered Manager risk assessment & panel review'],
      ['RM-DISHONEST', 'Fraud, theft, or dishonesty within past 5 years', 'MEDIUM', true, 'Documented RM proportionality assessment required'],
      ['RM-DRIVING', 'Drink/drug driving offence within past 3 years', 'HIGH', true, 'Exclude from driving duties pending DVLA & RM review']
    ];
    for (const [code, label, sev, rmReq, guide] of redMarks) {
      await client.query(
        `INSERT INTO dbs_red_mark_criteria (code, label, severity, requires_rm_signoff, guidance)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (code) DO NOTHING`,
        [code, label, sev, rmReq, guide]
      );
    }

    await client.query(
      `INSERT INTO dbs_records (id, org_id, staff_id, certificate_number, level, issue_date, update_service, status, recorded_by)
       VALUES
         ('DBS-0042', $1, 'ST-0042', '001849201944', 'Enhanced + Adults & Children Barred Lists', '2025-11-02', TRUE, 'Clear', 'Sarah Jenkins'),
         ('DBS-0089', $1, 'ST-0089', '001920118823', 'Enhanced + Adults Barred List', '2026-10-22', TRUE, 'Clear', 'Sarah Jenkins')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    // 7. Health questionnaires, driving assessments, immunisations
    await client.query(
      `INSERT INTO health_questionnaires (id, org_id, staff_id, staff_name, questionnaire_kind, answers, status, review_outcome, reviewed_by)
       VALUES
         ('HQ-101', $1, 'ST-0088', 'Maya Collins', 'Pre-employment', '{"q01":false,"q04":false,"q14":false}'::jsonb, 'REVIEWED', 'FIT', 'Dr. Helen Price'),
         ('HQ-102', $1, 'ST-0051', 'Jordan Reed', 'Pre-employment', '{"q01":false,"q11":"Mild historic strain 2022"}'::jsonb, 'SUBMITTED', NULL, NULL),
         ('HQ-103', $1, 'ST-0089', 'Ellis Grant', 'Return to work', '{"q01":true,"q01Days":4,"q11":true}'::jsonb, 'REVIEWED', 'FIT_WITH_ADJUSTMENTS', 'Dr. Helen Price')
       ON CONFLICT (id) DO UPDATE SET review_outcome = EXCLUDED.review_outcome`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO driving_assessments (id, org_id, staff_id, assessment_type, assessed_on, assessor, outcome, next_due, notes, created_by)
       VALUES
         ('DA-201', $1, 'ST-0042', 'Blue-light / Emergency response (IHCD)', '2024-05-10', 'Samira Patel', 'Pass', '2027-05-10', 'All 20 highway code & vehicle control checks satisfactory', 'Sarah Jenkins'),
         ('DA-202', $1, 'ST-0088', 'Standard PTS & WAV Handling', '2026-10-14', 'Samira Patel', 'Pass', '2029-10-14', 'Passed smooth braking & wheelchair lock check', 'Sarah Jenkins')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO immunisations (id, org_id, staff_id, vaccine, dose, administered_on, expiry_date, verified_by, notes)
       VALUES
         ('IMM-301', $1, 'ST-0042', 'Hepatitis B', 'Booster', '2024-02-15', '2029-02-15', 'Optima Health', 'Titre > 100 mIU/mL'),
         ('IMM-302', $1, 'ST-0042', 'Tetanus / Diphtheria / Polio', 'Booster', '2023-03-01', '2033-03-01', 'Optima Health', 'Verified at onboarding')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    // 8. Leave types, entitlements, leave requests, absence reports, WTD opt-outs
    const lTypes = [
      ['lt-al', 'AL', 'Annual leave', true, true, '#00d9ff'],
      ['lt-sick', 'SICK', 'Sickness absence', true, false, '#ff4d6d'],
      ['lt-comp', 'COMP', 'Compassionate leave', true, false, '#a855f7'],
      ['lt-trn', 'TRN', 'Study / Mandatory training leave', true, false, '#10e898']
    ];
    for (const [id, code, name, paid, deduct, color] of lTypes) {
      await client.query(
        `INSERT INTO leave_types (id, org_id, code, name, paid, deducts_balance, color)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [id, ORG_ID, code, name, paid, deduct, color]
      );
    }

    for (const sid of ['ST-0042', 'ST-0043', 'ST-0089', 'ST-0088']) {
      await client.query(
        `INSERT INTO leave_entitlements (id, org_id, staff_id, leave_year, entitlement_hours, carried_over_hours, updated_by)
         VALUES ($1,$2,$3,2026,210.00,15.00,'Sarah Jenkins')
         ON CONFLICT (org_id, staff_id, leave_year) DO NOTHING`,
        [`le-${sid}-2026`, ORG_ID, sid]
      );
    }

    await client.query(
      `INSERT INTO leave_requests (id, org_id, staff_id, staff_name, leave_type_id, start_date, end_date, hours, reason, status)
       VALUES
         ('LR-501', $1, 'ST-0042', 'Alex Morgan', 'lt-al', '2026-11-16', '2026-11-18', 24.00, 'Family break', 'REQUESTED'),
         ('LR-502', $1, 'ST-0043', 'Lee Davies', 'lt-al', '2026-10-05', '2026-10-06', 16.00, 'Autumn half-term', 'APPROVED')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO absence_reports (id, org_id, staff_id, staff_name, absence_type, start_date, expected_return, reason, acknowledged, acknowledged_by)
       VALUES
         ('ABS-601', $1, 'ST-0089', 'Ellis Grant', 'ILLNESS', '2026-09-07', '2026-10-19', 'Post-operative recovery (OH phased return active)', TRUE, 'Sarah Jenkins'),
         ('ABS-602', $1, 'ST-0043', 'Lee Davies', 'ILLNESS', '2026-10-22', '2026-10-24', 'Seasonal viral illness', FALSE, NULL)
       ON CONFLICT (id) DO UPDATE SET absence_type = EXCLUDED.absence_type`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO working_time_opt_outs (id, org_id, staff_id, staff_name, signed_on, status, countersigned_by_id, countersigned_by_name)
       VALUES
         ('WTD-701', $1, 'ST-0042', 'Alex Morgan', '2026-04-01', 'COUNTERSIGNED', 'usr-rm', 'Dr. A. Vance'),
         ('WTD-702', $1, 'ST-0043', 'Lee Davies', '2026-10-20', 'PENDING_COUNTERSIGN', NULL, NULL)
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    // 9. Payroll Profiles & Sample Draft Run
    await client.query(
      `INSERT INTO staff_payroll_profiles (staff_id, org_id, hourly_rate, tax_code, pay_basis, rate_status, created_by_id, authorised_by_id, authorised_at)
       VALUES
         ('ST-0042', $1, 21.50, '1257L', 'Hourly', 'AUTHORISED', 'usr-hr', 'usr-rm', NOW()),
         ('ST-0043', $1, 15.80, '1257L', 'Hourly', 'AUTHORISED', 'usr-hr', 'usr-rm', NOW()),
         ('ST-0089', $1, 14.50, '1257L', 'Hourly', 'PENDING_AUTHORISATION', 'usr-hr', NULL, NULL)
       ON CONFLICT (staff_id) DO NOTHING`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO payroll_runs (id, org_id, period_start, period_end, status, version, lines, total_hours, total_gross, created_by_id, created_by_name)
       VALUES
         ('PR-2026-10', $1, '2026-10-01', '2026-10-31', 'DRAFT', 1, $2::jsonb, 304.00, 5672.20, 'usr-hr', 'Sarah Jenkins')
       ON CONFLICT (id) DO NOTHING`,
      [
        ORG_ID,
        JSON.stringify([
          { staffId: 'ST-0042', staffName: 'Alex Morgan', regularHours: 150, overtimeHours: 12, hourlyRate: 21.50, grossPay: 3547.50 },
          { staffId: 'ST-0043', staffName: 'Lee Davies', regularHours: 134, overtimeHours: 8, hourlyRate: 15.80, grossPay: 2306.80 }
        ])
      ]
    );

    // 10. Jobs, Escalations & Fitness Declaration Template
    const jobsList = [
      ['job-uuid-104', 'J-104', 'PT-4471', 'AMB-01', 'ST-0042', 'Watford General', 'Lister Outpatients', '2026-10-22 08:30', 'EN_ROUTE'],
      ['job-uuid-105', 'J-105', 'PT-4476', 'AMB-03', null, 'Watford Discharge Lounge', 'Rickmansworth Care Home', '2026-10-22 13:00', 'ESCALATED'],
      ['job-uuid-117', 'J-117', 'PT-4480', 'AMB-01', 'ST-0042', 'St Albans Clinic', 'Watford Hub', '2026-10-22 09:30', 'PLANNED']
    ];
    for (const [uuid, code, pt, veh, crew, pick, drop, sched, status] of jobsList) {
      await client.query(
        `INSERT INTO jobs (uuid, org_id, code, patient_ref, vehicle_id, crew_staff_id, pickup, dropoff, scheduled_at, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (uuid) DO NOTHING`,
        [uuid, ORG_ID, code, pt, veh, crew, pick, drop, sched, status]
      );
    }

    await client.query(
      `INSERT INTO job_escalations (id, org_id, job_uuid, reason, summary, raised_by, status)
       VALUES ('ESC-901', $1, 'job-uuid-105', 'VEHICLE_GROUNDED', 'AMB-03 stopped due to tail-lift pressure loss; requires reassignment', 'Priya Nair', 'OPEN')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO fitness_declaration_templates (id, org_id, title, questions, status, created_by_id, published_by_id, published_at)
       VALUES ('FDT-01', $1, 'Pre-Shift Crew Fitness & Fatigue Declaration v1', $2::jsonb, 'PUBLISHED', 'usr-gov', 'usr-rm', NOW())
       ON CONFLICT (id) DO NOTHING`,
      [
        ORG_ID,
        JSON.stringify([
          { id: 'rested', label: 'Have you had at least 11 hours continuous rest since your last shift?', requiredYes: true },
          { id: 'alcohol', label: 'Are you free from the influence of alcohol or impairing medication?', requiredYes: true },
          { id: 'injury', label: 'Do you have any acute injury or illness affecting safe patient handling or driving?', requiredYes: false }
        ])
      ]
    );

    const todayIso = new Date().toISOString().slice(0, 10);
    for (const dDate of Array.from(new Set(['2026-10-22', todayIso]))) {
      await client.query(
        `INSERT INTO fitness_declarations (id, org_id, template_id, declaration_date, staff_id, staff_name, fit_for_duty, answers)
         VALUES
           ($1, $2, 'FDT-01', $3, 'ST-0042', 'Alex Morgan', TRUE, '{"temperatureBand":"NORMAL"}'::jsonb),
           ($4, $2, 'FDT-01', $3, 'ST-0043', 'Lee Davies', TRUE, '{"temperatureBand":"NORMAL"}'::jsonb),
           ($5, $2, 'FDT-01', $3, 'ST-0089', 'Ellis Grant', FALSE, '{"temperatureBand":"HIGH"}'::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [`fd-042-${dDate}`, ORG_ID, dDate, `fd-043-${dDate}`, `fd-089-${dDate}`]
      );
    }

    // 11. CQC Quality Statements, Inspection Engagement & Surveys
    const qsRows = [
      ['qs-safe-learning', 'SAFE', 'Learning culture', 'Good', 'High', 'Dr. Helen Price'],
      ['qs-safe-vehicles', 'SAFE', 'Safe environments & equipment', 'Good', 'Medium', 'Dave Evans'],
      ['qs-wellled-workforce', 'WELL_LED', 'Capable, compassionate and inclusive leaders', 'Good', 'High', 'Dr. A. Vance'],
      ['qs-wellled-gov', 'WELL_LED', 'Governance, management and sustainability', 'Requires improvement', 'Medium', 'Rachel Hughes']
    ];
    for (const [id, kq, title, rating, conf, owner] of qsRows) {
      await client.query(
        `INSERT INTO quality_statements_coverage (id, org_id, key_question, title, rating_self, confidence, owner_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET key_question = EXCLUDED.key_question`,
        [id, ORG_ID, kq, title, rating, conf, owner]
      );
    }

    await client.query(
      `INSERT INTO inspection_engagements (id, org_id, inspector_name, scope, started_on, status, factual_accuracy_status, created_by)
       VALUES ('INSP-2026-Q4', $1, 'J. Whitmore (CQC Assessment Team)', 'Safe & Well-led Key Questions — Watford Hub', '2026-10-15', 'ACTIVE', 'DRAFT', 'Dr. A. Vance')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    await client.query(
      `INSERT INTO survey_forms (id, org_id, title, audience, questions)
       VALUES ('SF-STAFF-PULSE', $1, 'Quarterly Crew Safety & Speak-Up Pulse', 'Staff', $2::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID, JSON.stringify([{ id: 'q1', text: 'I feel safe raising patient safety concerns (1-5)' }, { id: 'q2', text: 'Vehicle readiness & equipment checks are respected (1-5)' }])]
    );

    await client.query(
      `INSERT INTO survey_campaigns (id, org_id, form_id, title, status, aggregate_minimum, opened_on, created_by)
       VALUES ('SC-2026-Q4', $1, 'SF-STAFF-PULSE', 'Q4 2026 Crew Pulse', 'OPEN', 5, '2026-10-01', 'Dr. Helen Price')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    // 12. DVLA Checks & Real Append-Only Shift Time Entries
    await client.query(
      `INSERT INTO dvla_checks (id, org_id, staff_id, method, driver_number_masked, points, higher_risk, checked_on, next_check_on, blocked, recorded_by)
       VALUES
         ('DVLA-042', $1, 'ST-0042', 'SHARE_CODE', '****9012', 0, FALSE, '2026-10-01', '2027-04-01', FALSE, 'Dave Evans'),
         ('DVLA-043', $1, 'ST-0043', 'MANUAL', '****4481', 3, FALSE, '2026-07-01', '2027-01-01', FALSE, 'Sarah Jenkins')
       ON CONFLICT (id) DO NOTHING`,
      [ORG_ID]
    );

    const shiftBaseDates = [todayIso, '2026-10-22', '2026-10-21', '2026-10-20'];
    const shiftStaff = [
      ['ST-0042', 'AMB-01', 30],
      ['ST-0043', 'AMB-02', 45],
      ['ST-0089', null, 0],
      ['ST-0088', 'AMB-05', 15]
    ];
    for (let dIdx = 0; dIdx < shiftBaseDates.length; dIdx++) {
      const d = shiftBaseDates[dIdx];
      for (let sIdx = 0; sIdx < shiftStaff.length; sIdx++) {
        const [sid, veh, otMins] = shiftStaff[sIdx];
        const shId = `sh-${sid}-${d}`;
        const pStart = `${d}T07:00:00Z`;
        const pEnd = `${d}T19:00:00Z`;
        const cOutDate = new Date(Date.parse(pEnd) + (30 + otMins) * 60000).toISOString();
        await client.query(
          `INSERT INTO shift_time_entries (id, org_id, shift_id, staff_id, vehicle_id, planned_start, planned_end, clock_in, clock_out, break_minutes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,30)
           ON CONFLICT (id) DO NOTHING`,
          [`ste-${shId}`, ORG_ID, shId, sid, veh, pStart, pEnd, pStart, cOutDate]
        );
      }
    }

    // Initial Audit Ledger record
    const existingLedger = await client.query(`SELECT COUNT(*)::int AS cnt FROM audit_ledger WHERE org_id = $1`, [ORG_ID]);
    if (existingLedger.rows[0].cnt === 0) {
      await appendAuditEntry(client, {
        orgId: ORG_ID,
        occurredDate: '22 Oct 2026',
        occurredTime: '08:00:00',
        actorName: 'System (PostgreSQL Seed)',
        actorRole: 'Automatic',
        moduleName: 'Settings',
        actionText: 'Initial database schema & Schedule 3 compliance baseline seeded',
        recordRef: 'System'
      });
    }
  });

  console.log('Seed completed cleanly.');
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      const msg =
        (err && err.message) ||
        (err && Array.isArray(err.errors) && err.errors.map((e) => e.message).join('; ')) ||
        (err && err.code) ||
        String(err);
      console.error('Seed failed:', msg);
      process.exit(1);
    });
}

module.exports = { seed, ORG_ID, DEFAULT_DEMO_PASSWORD };
