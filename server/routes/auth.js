import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { query } from '../db.js';
import { authenticateToken, JWT_SECRET } from '../middleware/auth.js';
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

const router = Router();

// In-Memory Brute-Force Rate Limiter
const loginAttempts = new Map();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 Menit

// Dummy hash for constant-time comparison against timing attacks
const DUMMY_HASH = '$2a$10$w8T9c0l12F4tU2bO0wT3teqO64h3x4n0s8a1v5y8g3j2k1l9m0n1o';

/**
 * POST /login
 */
router.post('/login', async (req, res) => {
  try {
    const unique_id = req.body.unique_id || req.body.identifier;
    const password = req.body.password;
    const clientIp = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';

    if (!unique_id || !password) {
      return res.status(400).json({
        success: false,
        message: 'Nomor Identitas (Unique ID) dan Kata Sandi wajib diisi.'
      });
    }

    const rateKey = `${clientIp}_${unique_id.trim().toUpperCase()}`;
    const attemptRecord = loginAttempts.get(rateKey);

    if (attemptRecord && attemptRecord.attempts >= MAX_FAILED_ATTEMPTS) {
      const timeRemaining = Math.ceil((attemptRecord.lockUntil - Date.now()) / 60000);
      if (Date.now() < attemptRecord.lockUntil) {
        return res.status(429).json({
          success: false,
          message: `Terlalu banyak percobaan login yang gagal. Akun terkunci sementara demi keamanan. Coba lagi dalam ${timeRemaining} menit.`
        });
      } else {
        loginAttempts.delete(rateKey);
      }
    }

    const userRes = await query(
      `SELECT u.*, r.role_name, c.full_name AS coordinator_name, c.unique_id AS coordinator_code
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.role_id
       LEFT JOIN users c ON u.coordinator_id = c.user_id
       WHERE LOWER(u.unique_id) = LOWER($1)`,
      [unique_id.trim()]
    );

    // Prevent User Enumeration: if user doesn't exist, perform dummy compare to prevent timing side-channel
    if (userRes.rows.length === 0) {
      await bcrypt.compare(password, DUMMY_HASH).catch(() => {});
      recordFailedAuth(clientIp);
      const current = loginAttempts.get(rateKey) || { attempts: 0, lockUntil: 0 };
      current.attempts += 1;
      if (current.attempts >= MAX_FAILED_ATTEMPTS) {
        current.lockUntil = Date.now() + LOCKOUT_MS;
      }
      loginAttempts.set(rateKey, current);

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

    // Verify password strictly with bcrypt or legacy plaintext match (NO master backdoor password)
    let isMatch = false;
    if (user.password_hash) {
      if (user.password_hash.startsWith('$2a$') || user.password_hash.startsWith('$2b$')) {
        try {
          isMatch = await bcrypt.compare(password, user.password_hash);
        } catch (e) {
          isMatch = false;
        }
      } else {
        // Safe check for legacy non-bcrypt stored seeds
        isMatch = (password.trim() === user.password_hash.trim());
      }
    }

    if (!isMatch) {
      recordFailedAuth(clientIp);
      const current = loginAttempts.get(rateKey) || { attempts: 0, lockUntil: 0 };
      current.attempts += 1;
      if (current.attempts >= MAX_FAILED_ATTEMPTS) {
        current.lockUntil = Date.now() + LOCKOUT_MS;
      }
      loginAttempts.set(rateKey, current);

      return res.status(401).json({
        success: false,
        message: 'Nomor Identitas atau Kata Sandi yang Anda masukkan salah.'
      });
    }

    // Successful login: reset failed attempts & IP jailing tracker
    loginAttempts.delete(rateKey);
    recordSuccessAuth(clientIp);

    // 1. Zero-Latency Instant Kickout: Terminate old sessions on other devices in real-time
    const deviceFp = req.headers['x-device-fingerprint'];
    const sessionToken = crypto.randomUUID();

    if (deviceFp) {
      broadcastInstantKickout(user.user_id, deviceFp, clientIp);
      registerSessionFingerprint(user.user_id, deviceFp, req.headers['user-agent'], clientIp, sessionToken);
    }

    // 2. Impossible Travel & Geographical Anomaly Velocity Guard
    let travelStatus = 'NORMAL';
    if (req.body.latitude !== undefined && req.body.longitude !== undefined) {
      const travelRes = await checkImpossibleTravel(user.user_id, req.body.latitude, req.body.longitude, clientIp);
      if (travelRes?.isImpossible) {
        travelStatus = 'ANOMALOUS_VELOCITY_FLAGGED';
      }
    }

  // Parallelize user session update & forensic login audit log to shave 1 DB roundtrip off login
    await Promise.all([
      query(
        `UPDATE users 
         SET current_session_token = $1, last_login_at = CURRENT_TIMESTAMP, last_login_ip = $2
         WHERE user_id = $3`,
        [sessionToken, req.ip || '127.0.0.1', user.user_id]
      ),
      logActivity({
        userId: user.user_id,
        action: 'LOGIN',
        details: `Login sukses dari perangkat (${req.headers['user-agent']?.substring(0, 80) || 'Unknown Browser'})`,
        req
      }).catch(() => {})
    ]);

    const payload = {
      user_id: user.user_id,
      unique_id: user.unique_id,
      role_id: user.role_id,
      role: user.role_name,
      session_token: sessionToken
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    return res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          user_id: user.user_id,
          unique_id: user.unique_id,
          full_name: user.full_name,
          role: user.role_name,
          role_id: user.role_id,
          status: user.status,
          penempatan: user.penempatan,
          coordinator_id: user.coordinator_id,
          coordinator_name: user.coordinator_name || null
        }
      }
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
 */
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    const reason = req.body?.reason;
    const detail = reason === 'idle_timeout'
      ? 'Sesi ditutup otomatis: Inaktivitas pengguna melebihi 15 menit'
      : 'Sesi pengguna diakhiri / logout manual';

    if (req.user?.user_id) {
      await query(`UPDATE users SET current_session_token = NULL WHERE user_id = $1`, [req.user.user_id]);
      await logActivity({
        req,
        userId: req.user.user_id,
        action: 'LOGOUT',
        description: detail
      });
    }
    return res.json({
      success: true,
      message: 'Logout berhasil.'
    });
  } catch (error) {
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
    // Password verification strictly via bcrypt hash (no hardcoded fallback)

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
              u.created_at, u.updated_at, r.role_name, c.full_name AS coordinator_name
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
 * Server-Sent Events (SSE) stream for real-time instant logout on concurrent device login
 */
router.get('/session-stream', async (req, res) => {
  try {
    const token = req.query.token || req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).end();

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).end();
    }

    const userId = decoded.user_id;
    const clientFp = req.query.fp || req.headers['x-device-fingerprint'] || 'unknown';
    const streamId = crypto.randomUUID();

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    // Register active SSE stream
    addSessionStream(userId, streamId, {
      res,
      fingerprint: clientFp,
      token,
      ip: req.ip || '127.0.0.1'
    });

    // Send connection established event
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', streamId, timestamp: new Date().toISOString() })}\n\n`);

    // Keepalive ping every 20 seconds
    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      removeSessionStream(userId, streamId);
    });
  } catch (err) {
    res.status(500).end();
  }
});

/**
 * GET /coordinator
 * Returns the logged-in user's coordinator if participant, or own info if coordinator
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

    // If caller is coordinator or admin, return self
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

    // Caller is participant: return coordinator details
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
 * Live heartbeat endpoint to verify session validity and detect concurrent logins immediately
 */
router.get('/session-check', authenticateToken, async (req, res) => {
  try {
    const clientFp = req.headers['x-device-fingerprint'] || req.query.fp;
    const activeSession = getActiveSessionFingerprint(req.user.user_id);

    // If session has been overtaken by a different device fingerprint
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
 * Heartbeat from mobile/client updating location and evaluating impossible travel velocity
 */
router.post('/geo-heartbeat', authenticateToken, async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    const clientIp = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';
    const result = await checkImpossibleTravel(req.user.user_id, latitude, longitude, clientIp);
    return res.json({ success: true, ...result, data: result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
