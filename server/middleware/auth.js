const crypto = require('crypto');
const db = require('../db/pool');

/**
 * Role definitions & server-enforced permission matrix matching HH_APP ROLES + ACCESS.
 * Note: 'pres' (demo presenter) and 'View as' role-switching are intentionally disabled
 * in strict authenticated mode.
 */
const ROLE_DEFS = {
  rm: {
    key: 'rm',
    title: 'Registered Manager',
    perms: [
      'staff.profile.view_basic',
      'staff.profile.manage',
      'staff.health.view',
      'staff.health.manage',
      'staff.leave.request',
      'staff.leave.manage',
      'staff.payroll.view',
      'staff.payroll.manage',
      'fleet.vehicle.manage',
      'fleet.manage',
      'fleet.fitness.view',
      'compliance.audit.view',
      'compliance.registration.manage',
      'inspection.view'
    ],
    readOnly: false
  },
  dir: {
    key: 'dir',
    title: 'Director (deputy Registered Manager)',
    perms: [
      'staff.profile.view_basic',
      'staff.profile.manage',
      'staff.health.view',
      'staff.health.manage',
      'staff.leave.request',
      'staff.leave.manage',
      'staff.payroll.view',
      'staff.payroll.manage',
      'fleet.vehicle.manage',
      'fleet.manage',
      'fleet.fitness.view',
      'compliance.audit.view',
      'compliance.registration.manage',
      'inspection.view'
    ],
    readOnly: false
  },
  hr: {
    key: 'hr',
    title: 'HR Lead',
    perms: [
      'staff.profile.view_basic',
      'staff.profile.manage',
      'staff.health.view',
      'staff.health.manage',
      'staff.leave.request',
      'staff.leave.manage',
      'staff.payroll.view',
      'staff.payroll.manage'
    ],
    readOnly: false
  },
  fleet: {
    key: 'fleet',
    title: 'Fleet Lead',
    perms: [
      'staff.profile.view_basic',
      'staff.leave.request',
      'fleet.vehicle.manage',
      'fleet.manage',
      'fleet.fitness.view',
      'compliance.audit.view'
    ],
    readOnly: false
  },
  gov: {
    key: 'gov',
    title: 'Governance & IPC Lead',
    perms: [
      'staff.profile.view_basic',
      'staff.health.view',
      'staff.health.manage',
      'staff.leave.request',
      'fleet.fitness.view',
      'compliance.audit.view',
      'compliance.registration.manage',
      'inspection.view'
    ],
    readOnly: false
  },
  disp: {
    key: 'disp',
    title: 'Dispatcher',
    perms: [
      'staff.profile.view_basic',
      'staff.leave.request',
      'fleet.fitness.view'
    ],
    readOnly: false
  },
  crew: {
    key: 'crew',
    title: 'Crew – Paramedic / Driver',
    perms: [
      'staff.profile.view_basic',
      'staff.leave.request',
      'fleet.fitness.view'
    ],
    readOnly: false
  },
  cand: {
    key: 'cand',
    title: 'Candidate (portal)',
    perms: [
      'staff.profile.view_basic'
    ],
    readOnly: false
  },
  aud: {
    key: 'aud',
    title: 'External auditor (read-only)',
    perms: [
      'compliance.audit.view',
      'inspection.view'
    ],
    readOnly: true
  }
};

function hashPassword(plainText, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainText), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plainText, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(String(plainText), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashSessionToken(rawToken) {
  const secret = process.env.SESSION_SECRET || 'hh-dev-fallback-secret-change-in-prod';
  return crypto.createHmac('sha256', secret).update(String(rawToken)).digest('hex');
}

function parseCookies(headerValue) {
  const out = {};
  if (!headerValue) return out;
  const parts = headerValue.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = decodeURIComponent(part.slice(0, idx).trim());
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    out[k] = v;
  }
  return out;
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.hh_session || null;
}

/**
 * Strict authentication middleware: resolves user + active role/perms from PostgreSQL auth_sessions.
 */
async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ code: 'UNAUTHORIZED', detail: 'Sign in required' });
    }
    const tokenHash = hashSessionToken(token);
    const { rows } = await db.query(
      `SELECT s.token_hash, s.expires_at, s.revoked_at,
              u.id, u.org_id, u.staff_id, u.email, u.role_key, u.role_title,
              u.display_name, u.initials, u.perms, u.active,
              o.name AS org_name
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         JOIN organisations o ON o.id = u.org_id
        WHERE s.token_hash = $1
          AND s.revoked_at IS NULL
          AND s.expires_at > NOW()
          AND u.active = TRUE
        LIMIT 1`,
      [tokenHash]
    );

    if (!rows.length) {
      return res.status(401).json({ code: 'SESSION_EXPIRED', detail: 'Session invalid or expired' });
    }

    const u = rows[0];
    const roleDef = ROLE_DEFS[u.role_key] || { perms: [], readOnly: true };
    const effectivePerms = Array.from(new Set([...(u.perms || []), ...roleDef.perms]));

    req.authTokenHash = tokenHash;
    req.user = {
      id: u.id,
      orgId: u.org_id,
      orgName: u.org_name,
      staffId: u.staff_id,
      email: u.email,
      role: u.role_key,
      roleTitle: u.role_title,
      name: u.display_name,
      initials: u.initials,
      perms: effectivePerms,
      readOnly: !!roleDef.readOnly
    };
    next();
  } catch (err) {
    next(err);
  }
}

function hasPerm(user, perm) {
  return !!(user && Array.isArray(user.perms) && user.perms.includes(perm));
}

function requireAnyPerm(perms) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: 'UNAUTHORIZED', detail: 'Sign in required' });
    }
    if (!perms.some((p) => hasPerm(req.user, p))) {
      return res.status(403).json({
        code: 'FORBIDDEN',
        detail: `Role ${req.user.roleTitle} does not hold any of: ${perms.join(', ')}`
      });
    }
    next();
  };
}

function requireWritable(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ code: 'UNAUTHORIZED', detail: 'Sign in required' });
  }
  if (req.user.readOnly) {
    return res.status(403).json({
      code: 'READ_ONLY_ROLE',
      detail: `${req.user.roleTitle} has read-only inspection access`
    });
  }
  next();
}

function checkFourEyes(creatorUserId, actingUserId, detailMsg) {
  if (creatorUserId && actingUserId && String(creatorUserId) === String(actingUserId)) {
    const err = new Error(detailMsg || 'Four-eyes control: authoriser cannot be the same person who created/edited this record');
    err.status = 403;
    err.code = 'FOUR_EYES_REQUIRED';
    return err;
  }
  return null;
}

module.exports = {
  ROLE_DEFS,
  hashPassword,
  verifyPassword,
  hashSessionToken,
  extractToken,
  requireAuth,
  hasPerm,
  requireAnyPerm,
  requireWritable,
  checkFourEyes
};
