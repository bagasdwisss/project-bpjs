import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { query } from '../db.js';
import { authenticateToken, requireRole, JWT_SECRET } from '../middleware/auth.js';
import { recordFailedAuth, recordSuccessAuth } from '../middleware/rateLimiter.js';
import {
  registerSessionFingerprint,
  addSessionStream,
  removeSessionStream,
  broadcastInstantKickout,
  getActiveSessionFingerprint
} from '../middleware/deviceGuard.js';
import { logActivity } from '../utils/logger.js';
import { checkImpossibleTravel } from '../utils/velocityDetector.js';
import {
  buildAccountLockKey,
  buildMfaLockKey,
  checkLockout,
  recordFailedAttempt,
  clearLockout,
  MAX_ACCOUNT_FAILED_ATTEMPTS,
  ACCOUNT_LOCKOUT_MINUTES
} from '../utils/loginLockout.js';
import {
  generateTotpSecret,
  encryptTotpSecret,
  decryptTotpSecret,
  verifyTotpCode,
  buildOtpAuthUri,
  generateTotpQrDataUrl,
  generateRecoveryCodes,
  consumeRecoveryCode,
  isMfaRequiredRole
} from '../utils/totpManager.js';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_MAX_AGE_SEC,
  parseCookies,
  setRefreshCookie,
  clearRefreshCookie
} from '../utils/cookies.js';

const router = Router();

const ACCESS_TOKEN_TTL = '15m';
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 900 seconds
const MFA_CHALLENGE_TTL = '5m';
const REFRESH_GRACE_WINDOW_SECONDS = 30; // Concurrency grace window for multi-tab/retry refresh without false reuse revocation

// Dummy hash for constant-time comparison against user enumeration timing attacks
const DUMMY_HASH = '$2a$10$w8T9c0l12F4tU2bO0wT3teqO64h3x4n0s8a1v5y8g3j2k1l9m0n1o';

function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(String(token || ''), 'utf8').digest('hex');
}

function safeHashEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Unpacks refresh_token_families.current_jti (VARCHAR(128)) supporting both:
 * - Legacy 64-char SHA-256 hex: "<curHash64>"
 * - Grace-aware packed format (124 chars): "<curHash64>|<prevHash48>|<rotatedAtSec>"
 */
function parseStoredJtiState(storedValue) {
  const raw = String(storedValue || '').trim();
  if (!raw.includes('|')) {
    return { currentHash: raw, prevPrefix: null, rotatedAtSec: 0 };
  }
  const [currentHash = '', prevPrefix = '', rotatedStr = '0'] = raw.split('|');
  const rotatedAtSec = parseInt(rotatedStr, 10) || 0;
  return {
    currentHash,
    prevPrefix: prevPrefix || null,
    rotatedAtSec
  };
}

function packStoredJtiState(nextHash64, prevHash64, nowSec = Math.floor(Date.now() / 1000)) {
  const prevPrefix48 = String(prevHash64 || '').slice(0, 48);
  return `${nextHash64}|${prevPrefix48}|${nowSec}`;
}

function isWithinGraceMatch(jtiState, incomingHash64, nowSec = Math.floor(Date.now() / 1000)) {
  if (!jtiState.prevPrefix || !jtiState.rotatedAtSec) return false;
  const elapsedSec = nowSec - jtiState.rotatedAtSec;
  if (elapsedSec < 0 || elapsedSec > REFRESH_GRACE_WINDOW_SECONDS) return false;
  return safeHashEqual(jtiState.prevPrefix, String(incomingHash64 || '').slice(0, 48));
}

function signFreshAccessToken(row) {
  const accessPayload = {
    type: 'access',
    user_id: row.user_id,
    unique_id: row.unique_id,
    role_id: row.role_id,
    role: row.role_name,
    session_token: row.session_token || row.current_session_token,
    mfa_verified: isMfaRequiredRole(row) ? Boolean(row.totp_enabled) : false
  };
  return jwt.sign(accessPayload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL
  });
}

function getClientIp(req) {
  return String(
    req.headers['x-forwarded-for']?.split(',')[0] ||
    req.ip ||
    req.socket?.remoteAddress ||
    '127.0.0.1'
  ).trim().slice(0, 45);
}

function serializePublicUser(user) {
  return {
    user_id: user.user_id,
    unique_id: user.unique_id,
    full_name: user.full_name,
    role: user.role_name || user.role,
    role_id: user.role_id,
    status: user.status,
    penempatan: user.penempatan,
    coordinator_id: user.coordinator_id,
    coordinator_name: user.coordinator_name || null,
    totp_enabled: Boolean(user.totp_enabled)
  };
}

/**
 * Issues a 15-minute JWT access token + HttpOnly; Secure; SameSite=Strict refresh token cookie,
 * persists single-session token and refresh family hash in PostgreSQL, and broadcasts instant kickout.
 */
async function issueSessionTokens({ user, req, res, mfaVerified = false }) {
  const clientIp = getClientIp(req);
  const deviceFp = req.headers['x-device-fingerprint'] || null;
  const sessionToken = crypto.randomUUID();
  const familyId = `fam_${crypto.randomBytes(16).toString('hex')}`;
  const rawRefreshJti = `rt_${crypto.randomBytes(32).toString('hex')}`;
  const hashedRefreshJti = hashOpaqueToken(rawRefreshJti);
  const expiresAt = new Date(Date.now() + REFRESH_COOKIE_MAX_AGE_SEC * 1000);

  if (deviceFp) {
    broadcastInstantKickout(user.user_id, deviceFp, clientIp);
    registerSessionFingerprint(user.user_id, deviceFp, req.headers['user-agent'], clientIp, sessionToken);
  }

  // Optional Impossible Travel guard when coordinates are passed
  if (req.body?.latitude !== undefined && req.body?.longitude !== undefined) {
    await checkImpossibleTravel(user.user_id, req.body.latitude, req.body.longitude, clientIp).catch(() => {});
  }

  // Revoke prior refresh families (Single-Session), persist new refresh family, update session token, and log audit
  await Promise.all([
    query(
      `UPDATE refresh_token_families
       SET is_revoked = TRUE, revocation_reason = 'NEW_LOGIN_SINGLE_SESSION', updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND is_revoked = FALSE`,
      [user.user_id]
    ),
    query(
      `UPDATE users
       SET current_session_token = $1, last_login_at = CURRENT_TIMESTAMP, last_login_ip = $2
       WHERE user_id = $3`,
      [sessionToken, clientIp, user.user_id]
    ),
    logActivity({
      userId: user.user_id,
      action: mfaVerified ? 'LOGIN_MFA_VERIFIED' : 'LOGIN',
      details: `Login sukses${mfaVerified ? ' (TOTP MFA Terverifikasi)' : ''} dari perangkat (${req.headers['user-agent']?.substring(0, 80) || 'Unknown Browser'})`,
      req
    }).catch(() => {})
  ]);

  await query(
    `INSERT INTO refresh_token_families (
       family_id, user_id, current_jti, session_token, device_fingerprint, is_revoked, expires_at
     ) VALUES ($1, $2, $3, $4, $5, FALSE, $6)`,
    [familyId, user.user_id, hashedRefreshJti, sessionToken, deviceFp, expiresAt]
  );

  const payload = {
    type: 'access',
    user_id: user.user_id,
    unique_id: user.unique_id,
    role_id: user.role_id,
    role: user.role_name,
    session_token: sessionToken,
    mfa_verified: Boolean(mfaVerified)
  };

  const token = jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL
  });

  // Set HttpOnly; Secure; SameSite=Strict refresh token cookie (never returned in response JSON)
  setRefreshCookie(res, `${familyId}.${rawRefreshJti}`, REFRESH_COOKIE_MAX_AGE_SEC);

  return {
    token,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    user: serializePublicUser(user)
  };
}

/**
 * POST /login (mounted at /api/auth/login and /api/login)
 * Durable PostgreSQL per-account lockout (5 fails -> 15 min) + mandatory TOTP MFA for Admin & Koordinator
 */
router.post('/login', async (req, res) => {
  try {
    const unique_id = req.body.unique_id || req.body.identifier;
    const password = req.body.password;
    const clientIp = getClientIp(req);

    if (!unique_id || !password) {
      return res.status(400).json({
        success: false,
        message: 'Nomor Identitas (Unique ID) dan Kata Sandi wajib diisi.'
      });
    }

    const normalizedId = String(unique_id).trim();
    const accountLockKey = buildAccountLockKey(normalizedId);

    // 1. Durable PostgreSQL per-account lockout check (never locks other office accounts on same IP)
    const existingLock = await checkLockout(accountLockKey);
    if (existingLock.isLocked) {
      res.setHeader('Retry-After', existingLock.remainingSeconds);
      return res.status(429).json({
        success: false,
        code: 'ACCOUNT_LOCKED',
        retryAfterSeconds: existingLock.remainingSeconds,
        message: `Terlalu banyak percobaan login yang gagal. Akun terkunci sementara demi keamanan. Coba lagi dalam ${existingLock.remainingMinutes} menit.`
      });
    }

    const userRes = await query(
      `SELECT u.*, r.role_name, c.full_name AS coordinator_name, c.unique_id AS coordinator_code
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.role_id
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE LOWER(u.unique_id) = LOWER($1)`,
      [normalizedId]
    );

    // Prevent User Enumeration via constant-time dummy bcrypt compare
    if (userRes.rows.length === 0) {
      await bcrypt.compare(password, DUMMY_HASH).catch(() => {});
      const [lockResult] = await Promise.all([
        recordFailedAttempt(accountLockKey, clientIp, {
          keyType: 'ACCOUNT',
          maxAttempts: MAX_ACCOUNT_FAILED_ATTEMPTS,
          lockoutMinutes: ACCOUNT_LOCKOUT_MINUTES
        }),
        recordFailedAuth(clientIp)
      ]);

      if (lockResult.isLocked) {
        res.setHeader('Retry-After', lockResult.remainingSeconds);
        return res.status(429).json({
          success: false,
          code: 'ACCOUNT_LOCKED',
          retryAfterSeconds: lockResult.remainingSeconds,
          message: `Terlalu banyak percobaan login yang gagal. Akun terkunci sementara selama ${lockResult.remainingMinutes} menit.`
        });
      }

      return res.status(401).json({
        success: false,
        message: 'Nomor Identitas atau Kata Sandi yang Anda masukkan salah.'
      });
    }

    const user = userRes.rows[0];

    if (user.status && user.status.toLowerCase() !== 'aktif') {
      return res.status(403).json({
        success: false,
        message: 'Akun Anda sedang tidak aktif. Silakan hubungi administrator.'
      });
    }

    // Verify password strictly with bcrypt (no master backdoor)
    let isMatch = false;
    if (user.password_hash) {
      if (user.password_hash.startsWith('$2a$') || user.password_hash.startsWith('$2b$')) {
        try {
          isMatch = await bcrypt.compare(password, user.password_hash);
        } catch {
          isMatch = false;
        }
      } else {
        isMatch = password.trim() === user.password_hash.trim();
      }
    }

    if (!isMatch) {
      const [lockResult] = await Promise.all([
        recordFailedAttempt(accountLockKey, clientIp, {
          keyType: 'ACCOUNT',
          maxAttempts: MAX_ACCOUNT_FAILED_ATTEMPTS,
          lockoutMinutes: ACCOUNT_LOCKOUT_MINUTES
        }),
        recordFailedAuth(clientIp)
      ]);

      if (lockResult.isLocked) {
        await logActivity({
          userId: user.user_id,
          action: 'ACCOUNT_LOCKED_BRUTE_FORCE',
          details: `Akun ${user.unique_id} dikunci durable (${lockResult.failedAttempts} gagal) selama ${ACCOUNT_LOCKOUT_MINUTES} menit.`,
          req,
          isAnomaly: true,
          anomalyReason: 'Durable Brute-Force Lockout'
        }).catch(() => {});

        res.setHeader('Retry-After', lockResult.remainingSeconds);
        return res.status(429).json({
          success: false,
          code: 'ACCOUNT_LOCKED',
          retryAfterSeconds: lockResult.remainingSeconds,
          message: `Terlalu banyak percobaan login yang gagal (${MAX_ACCOUNT_FAILED_ATTEMPTS}×). Akun terkunci selama ${lockResult.remainingMinutes} menit.`
        });
      }

      return res.status(401).json({
        success: false,
        message: 'Nomor Identitas atau Kata Sandi yang Anda masukkan salah.'
      });
    }

    // Password valid: clear durable account lockout & IP failure counter
    await Promise.all([
      clearLockout(accountLockKey),
      recordSuccessAuth(clientIp)
    ]);

    // 2. Mandatory TOTP MFA Gate for Administrator (role_id=3) and Koordinator (role_id=2)
    if (isMfaRequiredRole(user)) {
      const isAlreadyEnrolled = Boolean(user.totp_enabled && user.totp_secret_encrypted);

      if (isAlreadyEnrolled) {
        const mfaToken = jwt.sign(
          {
            type: 'mfa_challenge',
            purpose: 'verify',
            user_id: user.user_id,
            unique_id: user.unique_id,
            role_id: user.role_id,
            role: user.role_name
          },
          JWT_SECRET,
          { algorithm: 'HS256', expiresIn: MFA_CHALLENGE_TTL }
        );

        return res.json({
          success: true,
          mfaRequired: true,
          mfaSetupRequired: false,
          message: 'Verifikasi dua langkah (TOTP) diperlukan untuk akun Administrator/Koordinator.',
          data: {
            mfaToken,
            user: {
              unique_id: user.unique_id,
              full_name: user.full_name,
              role: user.role_name,
              role_id: user.role_id
            }
          }
        });
      }

      // First-time mandatory enrollment for Admin / Koordinator
      let pendingSecret = null;
      if (user.totp_secret_encrypted) {
        try {
          pendingSecret = decryptTotpSecret(user.totp_secret_encrypted);
        } catch {
          pendingSecret = null;
        }
      }
      if (!pendingSecret) {
        pendingSecret = generateTotpSecret();
        const encrypted = encryptTotpSecret(pendingSecret);
        await query(
          `UPDATE users SET totp_secret_encrypted = $1, totp_enabled = FALSE WHERE user_id = $2`,
          [encrypted, user.user_id]
        );
      }

      const otpauthUrl = buildOtpAuthUri({ uniqueId: user.unique_id, secret: pendingSecret });
      const qrDataUrl = await generateTotpQrDataUrl(otpauthUrl);

      const mfaToken = jwt.sign(
        {
          type: 'mfa_challenge',
          purpose: 'setup',
          user_id: user.user_id,
          unique_id: user.unique_id,
          role_id: user.role_id,
          role: user.role_name
        },
        JWT_SECRET,
        { algorithm: 'HS256', expiresIn: MFA_CHALLENGE_TTL }
      );

      return res.json({
        success: true,
        mfaRequired: true,
        mfaSetupRequired: true,
        message: 'Aktivasi wajib MFA (TOTP Authenticator) diperlukan sebelum mengakses akun Administrator/Koordinator.',
        data: {
          mfaToken,
          otpauthUrl,
          manualKey: pendingSecret,
          qrDataUrl,
          user: {
            unique_id: user.unique_id,
            full_name: user.full_name,
            role: user.role_name,
            role_id: user.role_id
          }
        }
      });
    }

    // 3. Peserta (role_id = 1): issue 15-minute access token + HttpOnly refresh cookie directly
    const sessionData = await issueSessionTokens({ user, req, res, mfaVerified: false });

    return res.json({
      success: true,
      message: 'Login successful',
      data: sessionData
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat login: ' + error.message
    });
  }
});

/**
 * POST /mfa/verify (mounted at /api/auth/mfa/verify)
 * Completes Step-2 TOTP MFA verification (or first-time mandatory TOTP enrollment) for Admin & Koordinator
 */
router.post('/mfa/verify', async (req, res) => {
  try {
    const { mfaToken, code, totpCode, recoveryCode } = req.body || {};
    const clientIp = getClientIp(req);
    const submittedOtp = code || totpCode || '';

    if (!mfaToken) {
      return res.status(400).json({
        success: false,
        message: 'Token tantangan MFA tidak ditemukan. Silakan ulangi login.'
      });
    }

    if (!submittedOtp && !recoveryCode) {
      return res.status(400).json({
        success: false,
        message: 'Kode 6-digit TOTP Authenticator atau kode pemulihan wajib diisi.'
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(mfaToken, JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({
        success: false,
        code: 'MFA_CHALLENGE_EXPIRED',
        message: 'Sesi verifikasi MFA telah kedaluwarsa. Silakan login ulang.'
      });
    }

    if (decoded.type !== 'mfa_challenge' || !decoded.user_id) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_MFA_TOKEN',
        message: 'Token verifikasi MFA tidak sah.'
      });
    }

    const mfaLockKey = buildMfaLockKey(decoded.unique_id || decoded.user_id);
    const existingLock = await checkLockout(mfaLockKey);
    if (existingLock.isLocked) {
      res.setHeader('Retry-After', existingLock.remainingSeconds);
      return res.status(429).json({
        success: false,
        code: 'MFA_LOCKED',
        retryAfterSeconds: existingLock.remainingSeconds,
        message: `Terlalu banyak kode MFA salah. Verifikasi dikunci sementara selama ${existingLock.remainingMinutes} menit.`
      });
    }

    const userRes = await query(
      `SELECT u.*, r.role_name, c.full_name AS coordinator_name, c.unique_id AS coordinator_code
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.role_id
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE u.user_id = $1`,
      [decoded.user_id]
    );

    if (userRes.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    const user = userRes.rows[0];
    if (user.status && user.status.toLowerCase() !== 'aktif') {
      return res.status(403).json({ success: false, message: 'Akun Anda sedang dinonaktifkan.' });
    }

    if (!user.totp_secret_encrypted) {
      return res.status(400).json({
        success: false,
        message: 'Konfigurasi TOTP belum diinisialisasi. Silakan login ulang.'
      });
    }

    let verified = false;
    let usedStep = null;
    let usedRecovery = false;
    let remainingRecoveryHashes = null;

    if (recoveryCode && user.totp_enabled) {
      const storedCodes = Array.isArray(user.totp_recovery_codes) ? user.totp_recovery_codes : [];
      const rcRes = consumeRecoveryCode(storedCodes, recoveryCode);
      if (rcRes.valid) {
        verified = true;
        usedRecovery = true;
        remainingRecoveryHashes = rcRes.remainingHashes;
      }
    } else if (submittedOtp) {
      const secret = decryptTotpSecret(user.totp_secret_encrypted);
      const totpRes = verifyTotpCode(secret, submittedOtp, {
        lastUsedStep: user.totp_enabled ? user.totp_last_used_step : null,
        window: 1
      });
      if (totpRes.valid) {
        verified = true;
        usedStep = totpRes.step;
      } else if (totpRes.replayed) {
        return res.status(401).json({
          success: false,
          code: 'TOTP_REPLAYED',
          message: 'Kode TOTP ini sudah digunakan. Tunggu kode 6-digit berikutnya (30 detik).'
        });
      }
    }

    if (!verified) {
      const lockResult = await recordFailedAttempt(mfaLockKey, clientIp, {
        keyType: 'MFA',
        maxAttempts: MAX_ACCOUNT_FAILED_ATTEMPTS,
        lockoutMinutes: ACCOUNT_LOCKOUT_MINUTES
      });

      if (lockResult.isLocked) {
        res.setHeader('Retry-After', lockResult.remainingSeconds);
        return res.status(429).json({
          success: false,
          code: 'MFA_LOCKED',
          retryAfterSeconds: lockResult.remainingSeconds,
          message: `Terlalu banyak kode MFA salah (${MAX_ACCOUNT_FAILED_ATTEMPTS}×). Akun terkunci selama ${lockResult.remainingMinutes} menit.`
        });
      }

      return res.status(401).json({
        success: false,
        code: 'INVALID_TOTP_CODE',
        message: 'Kode verifikasi TOTP tidak valid. Pastikan jam perangkat sinkron dan masukkan 6 digit terbaru.'
      });
    }

    await clearLockout(mfaLockKey);

    let newRecoveryCodesPlaintext = null;
    if (!user.totp_enabled || decoded.purpose === 'setup') {
      const { plaintextCodes, hashedCodes } = generateRecoveryCodes(8);
      newRecoveryCodesPlaintext = plaintextCodes;
      await query(
        `UPDATE users
         SET totp_enabled = TRUE,
             totp_verified_at = CURRENT_TIMESTAMP,
             totp_last_used_step = $1,
             totp_recovery_codes = $2::jsonb
         WHERE user_id = $3`,
        [usedStep, JSON.stringify(hashedCodes), user.user_id]
      );
      user.totp_enabled = true;
    } else if (usedRecovery) {
      await query(
        `UPDATE users SET totp_recovery_codes = $1::jsonb WHERE user_id = $2`,
        [JSON.stringify(remainingRecoveryHashes), user.user_id]
      );
    } else if (usedStep !== null) {
      await query(
        `UPDATE users SET totp_last_used_step = $1 WHERE user_id = $2`,
        [usedStep, user.user_id]
      );
    }

    const sessionData = await issueSessionTokens({ user, req, res, mfaVerified: true });

    return res.json({
      success: true,
      message: newRecoveryCodesPlaintext
        ? 'MFA TOTP berhasil diaktifkan dan login berhasil.'
        : 'Verifikasi MFA berhasil.',
      data: {
        ...sessionData,
        ...(newRecoveryCodesPlaintext ? { recoveryCodes: newRecoveryCodesPlaintext } : {})
      }
    });
  } catch (error) {
    console.error('MFA verify error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memverifikasi MFA: ' + error.message
    });
  }
});

/**
 * POST /refresh (mounted at /api/auth/refresh)
 * Reads HttpOnly; Secure; SameSite=Strict refresh cookie, enforces rotation + reuse detection,
 * and issues a fresh 15-minute in-memory access token.
 */
router.post('/refresh', async (req, res) => {
  try {
    const cookies = parseCookies(req);
    const rawCookie = cookies[REFRESH_COOKIE_NAME];

    if (!rawCookie || !rawCookie.includes('.')) {
      return res.status(401).json({
        success: false,
        code: 'REFRESH_COOKIE_MISSING',
        message: 'Sesi refresh tidak tersedia. Silakan login kembali.'
      });
    }

    const dotIdx = rawCookie.indexOf('.');
    const familyId = rawCookie.slice(0, dotIdx);
    const rawJti = rawCookie.slice(dotIdx + 1);
    const incomingJtiHash = hashOpaqueToken(rawJti);
    const clientIp = getClientIp(req);

    const familyRes = await query(
      `SELECT f.*, u.unique_id, u.full_name, u.email, u.role_id, u.coordinator_id,
              u.status, u.penempatan, u.current_session_token, u.totp_enabled,
              r.role_name, c.full_name AS coordinator_name,
              (SELECT COALESCE(inactivity_timeout_minutes, 15) FROM attendance_settings ORDER BY id DESC LIMIT 1) AS inactivity_timeout_minutes
       FROM refresh_token_families f
       JOIN users u ON f.user_id = u.user_id
       JOIN roles r ON u.role_id = r.role_id
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE f.family_id = $1
       LIMIT 1`,
      [familyId]
    );

    if (familyRes.rows.length === 0) {
      clearRefreshCookie(res);
      return res.status(401).json({
        success: false,
        code: 'TOKEN_FAMILY_NOT_FOUND',
        message: 'Sesi tidak ditemukan. Silakan login kembali.'
      });
    }

    const row = familyRes.rows[0];

    if (row.is_revoked || new Date(row.expires_at).getTime() <= Date.now()) {
      clearRefreshCookie(res);
      const isConcurrent = row.revocation_reason === 'NEW_LOGIN_SINGLE_SESSION';
      const isIdleRevoked = row.revocation_reason === 'IDLE_TIMEOUT_EXCEEDED';
      return res.status(401).json({
        success: false,
        code: isConcurrent
          ? 'CONCURRENT_LOGIN_DETECTED'
          : isIdleRevoked
            ? 'SESSION_IDLE_EXPIRED'
            : 'TOKEN_FAMILY_REVOKED',
        message: isConcurrent
          ? 'Akun Anda login di perangkat lain. Sesi ini telah ditutup otomatis.'
          : isIdleRevoked
            ? 'Sesi telah berakhir karena tidak ada aktivitas. Silakan login kembali.'
            : 'Sesi telah kedaluwarsa atau dicabut. Silakan login kembali.'
      });
    }

    // Authoritative server-side inactivity enforcement:
    // Reject stale refresh tokens if inactivity auto-logout is enabled (> 0) and no rotation/activity occurred
    // beyond (inactivity_timeout + access TTL + 5m grace). When set to 0, inactivity auto-logout is disabled.
    const rawIdleMinutes = row.inactivity_timeout_minutes;
    const parsedIdleMinutes = rawIdleMinutes === null || rawIdleMinutes === undefined ? 15 : Number(rawIdleMinutes);
    const isIdleEnforced = Number.isFinite(parsedIdleMinutes) ? parsedIdleMinutes > 0 : true;
    const idleMinutes = isIdleEnforced ? Math.max(1, parsedIdleMinutes) : 0;
    const serverMaxIdleMs = isIdleEnforced
      ? (idleMinutes + Math.ceil(ACCESS_TOKEN_TTL_SECONDS / 60) + 5) * 60 * 1000
      : Infinity;
    const lastFamilyActivityMs = new Date(row.updated_at || row.created_at).getTime();
    if (isIdleEnforced && Number.isFinite(lastFamilyActivityMs) && (Date.now() - lastFamilyActivityMs > serverMaxIdleMs)) {
      await Promise.all([
        query(
          `UPDATE refresh_token_families
           SET is_revoked = TRUE, revocation_reason = 'IDLE_TIMEOUT_EXCEEDED', updated_at = CURRENT_TIMESTAMP
           WHERE family_id = $1`,
          [familyId]
        ),
        row.session_token
          ? query(
              `UPDATE users SET current_session_token = NULL WHERE user_id = $1 AND current_session_token = $2`,
              [row.user_id, row.session_token]
            )
          : Promise.resolve()
      ]).catch(() => {});

      clearRefreshCookie(res);
      return res.status(401).json({
        success: false,
        code: 'SESSION_IDLE_EXPIRED',
        message: 'Sesi telah berakhir karena tidak ada aktivitas dalam waktu lama. Silakan login kembali.'
      });
    }

    if (row.status && row.status.toLowerCase() !== 'aktif') {
      clearRefreshCookie(res);
      return res.status(403).json({
        success: false,
        message: 'Akun Anda sedang dinonaktifkan.'
      });
    }

    // Single-session cross-check
    if (row.session_token && (!row.current_session_token || row.current_session_token !== row.session_token)) {
      await query(
        `UPDATE refresh_token_families SET is_revoked = TRUE, revocation_reason = 'SESSION_MISMATCH', updated_at = CURRENT_TIMESTAMP WHERE family_id = $1`,
        [familyId]
      );
      clearRefreshCookie(res);
      return res.status(401).json({
        success: false,
        code: row.current_session_token ? 'CONCURRENT_LOGIN_DETECTED' : 'SESSION_REVOKED',
        message: row.current_session_token
          ? 'Akun Anda aktif di perangkat lain. Sesi ini telah ditutup.'
          : 'Sesi telah diakhiri.'
      });
    }

    // Reuse detection with 30-second concurrency grace window (same device):
    // Prevents false-positive self-revocation when 2 tabs or a brief network retry present the just-rotated JTI.
    const jtiState = parseStoredJtiState(row.current_jti);
    const isCurrentMatch = safeHashEqual(jtiState.currentHash, incomingJtiHash);
    const incomingFp = String(req.headers['x-device-fingerprint'] || '').trim();
    const storedFp = String(row.device_fingerprint || '').trim();
    const sameDeviceOrUnbound = !storedFp || !incomingFp || storedFp === incomingFp;
    const isGraceMatch = !isCurrentMatch && sameDeviceOrUnbound && isWithinGraceMatch(jtiState, incomingJtiHash);

    if (isGraceMatch) {
      // Another tab in this browser just rotated the cookie within <= 30s.
      // Return a fresh access token WITHOUT revoking the family or overwriting the winning tab's newer cookie.
      const accessToken = signFreshAccessToken(row);
      return res.json({
        success: true,
        data: {
          token: accessToken,
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
          user: serializePublicUser(row),
          graceRetry: true
        }
      });
    }

    if (!isCurrentMatch) {
      await Promise.all([
        query(
          `UPDATE refresh_token_families
           SET is_revoked = TRUE, revocation_reason = 'TOKEN_REUSE_DETECTED', updated_at = CURRENT_TIMESTAMP
           WHERE family_id = $1`,
          [familyId]
        ),
        query(`UPDATE users SET current_session_token = NULL WHERE user_id = $1`, [row.user_id]),
        query(
          `INSERT INTO refresh_token_reuse_logs (family_id, user_id, reused_jti, ip_address, user_agent)
           VALUES ($1, $2, $3, $4, $5)`,
          [familyId, row.user_id, incomingJtiHash.slice(0, 64), clientIp, req.headers['user-agent'] || 'Unknown']
        )
      ]).catch(() => {});

      clearRefreshCookie(res);
      return res.status(401).json({
        success: false,
        code: 'TOKEN_REUSE_THEFT_DETECTED',
        message: 'Terdeteksi penggunaan ulang refresh token. Seluruh sesi dicabut demi keamanan.'
      });
    }

    // Atomic compare-and-swap rotation (preserving previous JTI prefix for the 30s grace window)
    const nextRawJti = `rt_${crypto.randomBytes(32).toString('hex')}`;
    const nextHashJti = hashOpaqueToken(nextRawJti);
    const nextPackedJti = packStoredJtiState(nextHashJti, jtiState.currentHash);

    const rotRes = await query(
      `UPDATE refresh_token_families
       SET current_jti = $1, updated_at = CURRENT_TIMESTAMP
       WHERE family_id = $2 AND current_jti = $3 AND is_revoked = FALSE
       RETURNING family_id`,
      [nextPackedJti, familyId, row.current_jti]
    );

    if (rotRes.rows.length === 0) {
      // Simultaneous rotation race: check if a sibling tab just won rotation and satisfy via grace window
      // NEVER clearRefreshCookie() here because the winning tab already wrote the valid newer cookie!
      const latestRes = await query(
        `SELECT current_jti, is_revoked FROM refresh_token_families WHERE family_id = $1 LIMIT 1`,
        [familyId]
      );
      const latest = latestRes.rows[0];
      if (latest && !latest.is_revoked && sameDeviceOrUnbound && isWithinGraceMatch(parseStoredJtiState(latest.current_jti), incomingJtiHash)) {
        const accessToken = signFreshAccessToken(row);
        return res.json({
          success: true,
          data: {
            token: accessToken,
            expiresIn: ACCESS_TOKEN_TTL_SECONDS,
            user: serializePublicUser(row),
            graceRetry: true
          }
        });
      }
      return res.status(409).json({
        success: false,
        code: 'REFRESH_RACE_CONFLICT',
        message: 'Token sedang diperbarui di tab lain. Mengulang secara otomatis...'
      });
    }

    // Issue fresh 15-minute access token + rotated HttpOnly; Secure; SameSite=Strict cookie
    const accessToken = signFreshAccessToken(row);

    const remainingSec = Math.max(60, Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000));
    setRefreshCookie(res, `${familyId}.${nextRawJti}`, remainingSec);

    return res.json({
      success: true,
      data: {
        token: accessToken,
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        user: serializePublicUser(row)
      }
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui sesi: ' + error.message
    });
  }
});

/**
 * GET /mfa/status - Authenticated user inspects their own TOTP MFA status
 */
router.get('/mfa/status', authenticateToken, async (req, res) => {
  try {
    const r = await query(
      `SELECT totp_enabled, totp_verified_at, COALESCE(jsonb_array_length(totp_recovery_codes), 0)::int AS recovery_codes_remaining
       FROM users WHERE user_id = $1`,
      [req.user.user_id]
    );
    const row = r.rows[0] || {};
    return res.json({
      success: true,
      data: {
        requiredForRole: isMfaRequiredRole(req.user),
        enabled: Boolean(row.totp_enabled),
        verifiedAt: row.totp_verified_at || null,
        recoveryCodesRemaining: Number(row.recovery_codes_remaining || 0)
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /mfa/reset/:userId - Administrator resets MFA for a user who lost their Authenticator device
 */
router.post('/mfa/reset/:userId', authenticateToken, requireRole('Administrator'), async (req, res) => {
  try {
    const targetId = Number.parseInt(req.params.userId, 10);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' });
    }

    const updated = await query(
      `UPDATE users
       SET totp_secret_encrypted = NULL,
           totp_enabled = FALSE,
           totp_verified_at = NULL,
           totp_last_used_step = NULL,
           totp_recovery_codes = '[]'::jsonb,
           current_session_token = NULL
       WHERE user_id = $1
       RETURNING user_id, unique_id, full_name`,
      [targetId]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    await query(
      `UPDATE refresh_token_families SET is_revoked = TRUE, revocation_reason = 'ADMIN_MFA_RESET', updated_at = CURRENT_TIMESTAMP WHERE user_id = $1`,
      [targetId]
    );

    await logActivity({
      userId: req.user.user_id,
      action: 'ADMIN_RESET_MFA',
      details: `Administrator mereset konfigurasi TOTP MFA untuk ${updated.rows[0].unique_id} (${updated.rows[0].full_name}).`,
      req
    }).catch(() => {});

    return res.json({
      success: true,
      message: `MFA untuk ${updated.rows[0].unique_id} telah direset. Pengguna akan diminta menautkan ulang Authenticator saat login berikutnya.`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /me
 */
router.get('/me', authenticateToken, (req, res) => {
  return res.json({
    success: true,
    data: req.user
  });
});

/**
 * POST /logout
 * Works with either valid access token OR HttpOnly refresh cookie so logout always revokes server session.
 */
router.post('/logout', async (req, res) => {
  try {
    const reason = req.body?.reason;
    const detail = reason === 'idle_timeout'
      ? 'Sesi ditutup otomatis: Inaktivitas pengguna melebihi 15 menit'
      : 'Sesi pengguna diakhiri / logout manual';

    let userId = null;

    // 1. Try Bearer access token first
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.slice(7).trim(), JWT_SECRET, { algorithms: ['HS256'], ignoreExpiration: true });
        if (decoded?.user_id) userId = decoded.user_id;
      } catch {
        // ignore invalid token
      }
    }

    // 2. Also read & revoke refresh token family from HttpOnly cookie
    const cookies = parseCookies(req);
    const rawCookie = cookies[REFRESH_COOKIE_NAME];
    if (rawCookie && rawCookie.includes('.')) {
      const familyId = rawCookie.slice(0, rawCookie.indexOf('.'));
      const famRes = await query(
        `UPDATE refresh_token_families
         SET is_revoked = TRUE, revocation_reason = 'USER_LOGOUT', updated_at = CURRENT_TIMESTAMP
         WHERE family_id = $1
         RETURNING user_id`,
        [familyId]
      ).catch(() => ({ rows: [] }));
      if (!userId && famRes.rows[0]?.user_id) {
        userId = famRes.rows[0].user_id;
      }
    }

    if (userId) {
      await Promise.all([
        query(`UPDATE users SET current_session_token = NULL WHERE user_id = $1`, [userId]),
        query(
          `UPDATE refresh_token_families
           SET is_revoked = TRUE, revocation_reason = 'USER_LOGOUT', updated_at = CURRENT_TIMESTAMP
           WHERE user_id = $1 AND is_revoked = FALSE`,
          [userId]
        ),
        logActivity({
          req,
          userId,
          action: 'LOGOUT',
          description: detail
        }).catch(() => {})
      ]);
    }

    clearRefreshCookie(res);

    return res.json({
      success: true,
      message: 'Logout berhasil.'
    });
  } catch (error) {
    clearRefreshCookie(res);
    return res.json({ success: true, message: 'Logged out' });
  }
});

/**
 * POST /change-password
 */
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { current_password, old_password, new_password, new_password_confirmation } = req.body;
    const effectiveCurrentPassword = current_password ?? old_password;

    if (!effectiveCurrentPassword) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi lama wajib diisi.'
      });
    }

    if (!new_password || new_password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi baru minimal harus 6 karakter.'
      });
    }

    if (new_password_confirmation && new_password !== new_password_confirmation) {
      return res.status(400).json({
        success: false,
        message: 'Konfirmasi kata sandi baru tidak cocok.'
      });
    }

    const userRes = await query(`SELECT * FROM users WHERE user_id = $1`, [req.user.user_id]);
    const user = userRes.rows[0];

    let isMatch = false;
    if (user.password_hash) {
      isMatch = await bcrypt.compare(String(effectiveCurrentPassword), user.password_hash);
    }

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi lama tidak sesuai.'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(new_password, salt);

    await query(
      `UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
      [newHash, req.user.user_id]
    );

    await logActivity({
      req,
      userId: req.user.user_id,
      action: 'PASSWORD_CHANGE',
      description: 'User changed their password'
    });

    return res.json({
      success: true,
      message: 'Kata sandi berhasil diperbarui.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui kata sandi: ' + error.message
    });
  }
});

/**
 * GET /profile
 */
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const result = await query(
      `SELECT u.user_id, u.unique_id, u.full_name, u.role_id, u.coordinator_id, u.status, u.penempatan,
              u.totp_enabled, u.totp_verified_at, u.created_at, u.updated_at, r.role_name, c.full_name AS coordinator_name
       FROM users u
       JOIN roles r ON u.role_id = r.role_id
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE u.user_id = $1`,
      [req.user.user_id]
    );

    return res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data profil: ' + error.message
    });
  }
});

/**
 * PUT /profile
 */
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { full_name, penempatan } = req.body;
    const normalizedPenempatan = penempatan
      ? (String(penempatan).trim().toLowerCase() === 'lapangan' ? 'Lapangan'
        : String(penempatan).trim().toLowerCase() === 'kantor' ? 'Kantor'
        : String(penempatan).trim())
      : null;

    const result = await query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           penempatan = COALESCE($2, penempatan),
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $3
       RETURNING user_id, unique_id, full_name, role_id, status, penempatan, updated_at`,
      [full_name, normalizedPenempatan, req.user.user_id]
    );

    return res.json({
      success: true,
      message: 'Profil berhasil diperbarui.',
      data: result.rows[0]
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui profil: ' + error.message
    });
  }
});

/**
 * GET /session-stream
 * Server-Sent Events (SSE) stream for real-time instant logout on concurrent device login.
 * Authenticates primarily via HttpOnly refresh cookie (no token exposed in URL query string).
 */
router.get('/session-stream', async (req, res) => {
  try {
    let userId = null;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (bearerToken) {
      try {
        const decoded = jwt.verify(bearerToken, JWT_SECRET, { algorithms: ['HS256'] });
        if (!decoded.type || decoded.type === 'access') {
          userId = decoded.user_id;
        }
      } catch {
        // fall through to cookie check
      }
    }

    if (!userId) {
      const cookies = parseCookies(req);
      const rawCookie = cookies[REFRESH_COOKIE_NAME];
      if (rawCookie && rawCookie.includes('.')) {
        const dotIdx = rawCookie.indexOf('.');
        const familyId = rawCookie.slice(0, dotIdx);
        const rawJti = rawCookie.slice(dotIdx + 1);
        const jtiHash = hashOpaqueToken(rawJti);
        const famRes = await query(
          `SELECT f.user_id, f.current_jti, f.is_revoked, f.expires_at, f.updated_at, f.created_at,
                  f.session_token, u.current_session_token,
                  (SELECT COALESCE(inactivity_timeout_minutes, 15) FROM attendance_settings ORDER BY id DESC LIMIT 1) AS inactivity_timeout_minutes
           FROM refresh_token_families f
           JOIN users u ON f.user_id = u.user_id
           WHERE f.family_id = $1 LIMIT 1`,
          [familyId]
        );
        const fam = famRes.rows[0];
        if (fam && !fam.is_revoked && new Date(fam.expires_at).getTime() > Date.now()) {
          const famJtiState = parseStoredJtiState(fam.current_jti);
          const jtiValid = safeHashEqual(famJtiState.currentHash, jtiHash) || isWithinGraceMatch(famJtiState, jtiHash);
          if (jtiValid) {
            const rawIdleMinutes = fam.inactivity_timeout_minutes;
            const parsedIdleMinutes = rawIdleMinutes === null || rawIdleMinutes === undefined ? 15 : Number(rawIdleMinutes);
            const isIdleEnforced = Number.isFinite(parsedIdleMinutes) ? parsedIdleMinutes > 0 : true;
            const idleMinutes = isIdleEnforced ? Math.max(1, parsedIdleMinutes) : 0;
            const serverMaxIdleMs = isIdleEnforced
              ? (idleMinutes + Math.ceil(ACCESS_TOKEN_TTL_SECONDS / 60) + 5) * 60 * 1000
              : Infinity;
            const lastActivityMs = new Date(fam.updated_at || fam.created_at).getTime();
            const sessionMatches = !fam.session_token || (fam.current_session_token && fam.current_session_token === fam.session_token);
            const withinIdleWindow = !isIdleEnforced || (Number.isFinite(lastActivityMs) && (Date.now() - lastActivityMs <= serverMaxIdleMs));
            if (sessionMatches && withinIdleWindow) {
              userId = fam.user_id;
            }
          }
        }
      }
    }

    if (!userId) {
      return res.status(401).end();
    }

    const clientFp = req.query.fp || req.headers['x-device-fingerprint'] || 'unknown';
    const streamId = crypto.randomUUID();

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    addSessionStream(userId, streamId, {
      res,
      fingerprint: clientFp,
      ip: getClientIp(req)
    });

    res.write(`retry: 15000\ndata: ${JSON.stringify({ type: 'CONNECTED', streamId, timestamp: new Date().toISOString() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    // On Vercel Serverless, close cleanly before the platform function timeout to avoid HTTP 500
    const serverlessCloseTimer = process.env.VERCEL
      ? setTimeout(() => {
          clearInterval(keepAlive);
          removeSessionStream(userId, streamId);
          try { res.end(); } catch {}
        }, 8000)
      : null;

    req.on('close', () => {
      clearInterval(keepAlive);
      if (serverlessCloseTimer) clearTimeout(serverlessCloseTimer);
      removeSessionStream(userId, streamId);
    });
  } catch {
    if (!res.headersSent) {
      res.status(500).end();
    } else {
      try { res.end(); } catch {}
    }
  }
});

/**
 * GET /coordinator
 */
router.get(['/coordinator', '/api/coordinator'], authenticateToken, async (req, res) => {
  try {
    const userId = req.user.user_id;

    const userRes = await query(
      `SELECT u.user_id, u.unique_id, u.full_name, u.role_id, u.coordinator_id,
              c.user_id as coordinator_user_id, c.unique_id as coordinator_unique_id,
              c.full_name as coordinator_name, c.email as coordinator_email,
              c.penempatan as coordinator_penempatan
       FROM users u
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE u.user_id = $1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' });
    }

    const row = userRes.rows[0];

    if (row.role_id === 2 || row.role_id === 3) {
      return res.json({
        success: true,
        data: {
          user_id: row.user_id,
          unique_id: row.unique_id,
          full_name: row.full_name,
          role_id: row.role_id
        }
      });
    }

    if (!row.coordinator_name) {
      return res.json({
        success: true,
        data: null,
        message: 'Belum ada koordinator yang ditugaskan.'
      });
    }

    return res.json({
      success: true,
      data: {
        user_id: row.coordinator_user_id,
        unique_id: row.coordinator_unique_id,
        full_name: row.coordinator_name,
        email: row.coordinator_email || `${row.coordinator_unique_id}@bpjsketenagakerjaan.go.id`,
        penempatan: row.coordinator_penempatan || 'Kantor Cabang BPJSTK'
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /session-check
 */
router.get('/session-check', authenticateToken, async (req, res) => {
  try {
    const clientFp = req.headers['x-device-fingerprint'] || req.query.fp;
    const activeSession = getActiveSessionFingerprint(req.user.user_id);

    if (activeSession && clientFp && activeSession.fingerprint !== clientFp) {
      return res.json({
        success: false,
        valid: false,
        reason: 'CONCURRENT_DEVICE_LOGIN',
        message: 'Akun Anda baru saja masuk dari perangkat lain.'
      });
    }

    return res.json({
      success: true,
      valid: true,
      user_id: req.user.user_id,
      session_token: req.user.current_session_token
    });
  } catch (error) {
    return res.status(500).json({ success: false, valid: false, message: error.message });
  }
});

/**
 * POST /geo-heartbeat
 */
router.post('/geo-heartbeat', authenticateToken, async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    const clientIp = getClientIp(req);
    const result = await checkImpossibleTravel(req.user.user_id, latitude, longitude, clientIp);
    return res.json({ success: true, ...result, data: result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
