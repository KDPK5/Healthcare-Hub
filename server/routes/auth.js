const express = require('express');
const crypto = require('crypto');
const db = require('../db/pool');
const {
  verifyPassword,
  hashSessionToken,
  extractToken,
  requireAuth
} = require('../middleware/auth');
const { appendAuditEntry } = require('../adapters/ledger');

const router = express.Router();

const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 24);

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: SESSION_TTL_HOURS * 3600 * 1000
  };
}

/**
 * POST /api/v1/auth/login
 * Strict credential verification; never honours client-supplied role overrides.
 */
router.post('/login', async (req, res, next) => {
  try {
    const email = String((req.body && req.body.email) || '').trim().toLowerCase();
    const password = String((req.body && req.body.password) || '');
    if (!email || !password) {
      return res.status(400).json({ code: 'CREDENTIALS_REQUIRED', detail: 'Email and password are required' });
    }

    const { rows } = await db.query(
      `SELECT u.*, o.name AS org_name
         FROM users u
         JOIN organisations o ON o.id = u.org_id
        WHERE LOWER(u.email) = $1
        LIMIT 1`,
      [email]
    );

    if (!rows.length) {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', detail: 'Invalid email or password' });
    }

    const user = rows[0];
    if (!user.active) {
      return res.status(403).json({ code: 'ACCOUNT_DISABLED', detail: 'Account is disabled' });
    }

    if (!verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', detail: 'Invalid email or password' });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000);

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO auth_sessions (token_hash, user_id, org_id, role_key, expires_at, ip_address, user_agent)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          tokenHash,
          user.id,
          user.org_id,
          user.role_key,
          expiresAt.toISOString(),
          req.ip || null,
          String(req.headers['user-agent'] || '').slice(0, 250)
        ]
      );
      await client.query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [user.id]);
      await appendAuditEntry(client, {
        orgId: user.org_id,
        actorUserId: user.id,
        actorName: user.display_name,
        actorRole: user.role_title,
        moduleName: 'Settings',
        actionText: 'Signed in via authenticated session',
        recordRef: 'Session'
      });
    });

    res.cookie('hh_session', rawToken, sessionCookieOptions());
    return res.json({
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        orgId: user.org_id,
        orgName: user.org_name,
        staffId: user.staff_id,
        email: user.email,
        role: user.role_key,
        roleTitle: user.role_title,
        name: user.display_name,
        initials: user.initials,
        perms: user.perms || []
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/auth/me
 */
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

/**
 * POST /api/v1/auth/logout
 */
router.post('/logout', async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      const tokenHash = hashSessionToken(token);
      await db.query(`UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1`, [tokenHash]);
    }
    res.clearCookie('hh_session', { path: '/' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
