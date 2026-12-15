// server/middleware/auth.js - Strict JWT Verification, Access-Type Guard & AsyncLocalStorage RLS Scoping
import jwt from 'jsonwebtoken';
import { query, runWithRlsContext } from '../db.js';
import { JWT_SECRET } from '../config/secrets.js';

/**
 * Middleware to verify short-lived JWT Access Token and bind PostgreSQL RLS context for the request
 */
export const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Akses ditolak. Token tidak disediakan.'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });

    // Prevent MFA challenge or refresh tokens from being accepted as access tokens
    if (decoded.type && decoded.type !== 'access') {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN_TYPE',
        message: 'Token tidak valid untuk akses API.'
      });
    }

    // Fetch user from database to ensure user is active and exists
    const userRes = await query(
      `SELECT u.user_id, u.unique_id, u.full_name, u.email, u.role_id, u.coordinator_id,
              u.status, u.penempatan, u.current_session_token, u.totp_enabled, r.role_name
       FROM users u
       JOIN roles r ON u.role_id = r.role_id
       WHERE u.user_id = $1`,
      [decoded.user_id]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Pengguna tidak ditemukan.'
      });
    }

    const user = userRes.rows[0];

    // Ephemeral Admin Impersonation Verification (#52)
    let impersonationMeta = null;
    if (decoded.impersonation_session_id) {
      const impRes = await query(
        `SELECT session_id, admin_user_id, target_user_id, expires_at
         FROM ephemeral_impersonation_sessions
         WHERE session_id = $1 AND is_active = TRUE AND expires_at > CURRENT_TIMESTAMP
         LIMIT 1`,
        [decoded.impersonation_session_id]
      );
      if (impRes.rows.length === 0 || Number(impRes.rows[0].target_user_id) !== Number(user.user_id)) {
        return res.status(401).json({
          success: false,
          code: 'IMPERSONATION_EXPIRED',
          message: 'Sesi impersonasi telah berakhir atau dicabut oleh Administrator.'
        });
      }
      impersonationMeta = {
        sessionId: impRes.rows[0].session_id,
        adminUserId: impRes.rows[0].admin_user_id,
        expiresAt: impRes.rows[0].expires_at
      };
    } else if (decoded.session_token && (!user.current_session_token || decoded.session_token !== user.current_session_token)) {
      // Single Session Protection: invalidate logged-out tokens or concurrent logins
      return res.status(401).json({
        success: false,
        code: user.current_session_token ? 'CONCURRENT_LOGIN_DETECTED' : 'SESSION_REVOKED',
        message: user.current_session_token
          ? 'Akun Anda terdeteksi baru saja login di perangkat atau browser lain. Sesi ini telah ditutup secara otomatis.'
          : 'Sesi Anda telah berakhir atau Anda telah logout. Silakan login kembali.'
      });
    }

    if (user.status && user.status.toLowerCase() !== 'aktif') {
      return res.status(403).json({
        success: false,
        message: 'Akun Anda sedang dinonaktifkan.'
      });
    }

    req.user = {
      ...user,
      role: user.role_name,
      mfa_verified: Boolean(decoded.mfa_verified),
      impersonation: impersonationMeta
    };

    // Bind strict PostgreSQL Row-Level Security (RLS) context for the entire downstream request chain
    const isAdmin = user.role_id === 3 || user.role_name === 'Administrator';
    return runWithRlsContext(
      {
        userId: user.user_id,
        role: user.role_name,
        isAdmin,
        isSystem: false
      },
      () => next()
    );
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Access token telah kedaluwarsa. Memperbarui sesi...'
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Token tidak valid atau telah kedaluwarsa.'
    });
  }
};

/**
 * Middleware to enforce role restrictions
 * @param  {...string} allowedRoles e.g. 'Administrator', 'Koordinator', 'Peserta'
 */
export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthenticated' });
    }

    const userRole = req.user.role || req.user.role_name;

    const roleMap = {
      1: 'Peserta',
      2: 'Koordinator',
      3: 'Administrator'
    };

    const hasPermission = allowedRoles.some((role) =>
      role.toLowerCase() === (userRole || '').toLowerCase() ||
      role.toLowerCase() === (roleMap[req.user.role_id] || '').toLowerCase()
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: 'Akses dilarang. Anda tidak memiliki izin untuk tindakan ini.'
      });
    }

    next();
  };
};

export { JWT_SECRET };
