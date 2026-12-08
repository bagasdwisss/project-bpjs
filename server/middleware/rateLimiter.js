// server/middleware/rateLimiter.js - Sliding-Window Rate Limiter & Durable Distributed IP Jail
import { query } from '../db.js';
import { recordFailedAttempt, clearLockout } from '../utils/loginLockout.js';

const ipWindows = new Map();
// Short-lived local read cache of durable DB IP jails (prevents DB hit on every request)
const dbJailCache = new Map(); // ip -> { jailedUntilMs, checkedAtMs }
const JAIL_CACHE_TTL_MS = 5000;

// High threshold for IP-level credential stuffing so shared office WiFi is NOT blocked by 1 user mistyping password
const IP_STUFFING_MAX_FAILS = 40;
const IP_JAIL_MINUTES = 15;

// Helper to clean up expired windows periodically (every 10 minutes)
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of ipWindows.entries()) {
    if (now - data.startTime > 120000) ipWindows.delete(ip);
  }
  for (const [ip, entry] of dbJailCache.entries()) {
    if (now - entry.checkedAtMs > 60000) dbJailCache.delete(ip);
  }
}, 600000);
if (cleanupTimer.unref) cleanupTimer.unref();

/**
 * Durable distributed IP stuffing tracker (per-account lockout is enforced separately at 5 attempts).
 */
export const recordFailedAuth = async (ip) => {
  const safeIp = String(ip || '127.0.0.1').trim().slice(0, 45);
  try {
    const res = await recordFailedAttempt(`ip:${safeIp}`, safeIp, {
      keyType: 'IP',
      maxAttempts: IP_STUFFING_MAX_FAILS,
      windowMinutes: 15,
      lockoutMinutes: IP_JAIL_MINUTES
    });
    if (res.isLocked) {
      const jailUntilMs = res.lockedUntil ? new Date(res.lockedUntil).getTime() : Date.now() + IP_JAIL_MINUTES * 60000;
      dbJailCache.set(safeIp, { jailedUntilMs: jailUntilMs, checkedAtMs: Date.now() });
      await query(
        `INSERT INTO jailed_ips (ip, reason, jailed_until, is_active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (ip) DO UPDATE SET
           reason = EXCLUDED.reason,
           jailed_until = GREATEST(jailed_ips.jailed_until, EXCLUDED.jailed_until),
           is_active = TRUE`,
        [safeIp, 'Credential stuffing terdistribusi (>= 40 kegagalan autentikasi dalam 15 menit)', new Date(jailUntilMs)]
      ).catch(() => {});
      console.warn(`🚨 [Security Alert] IP ${safeIp} di-JAIL secara durable hingga ${new Date(jailUntilMs).toISOString()}!`);
    }
  } catch (err) {
    console.warn('[RateLimiter] Durable IP fail record skipped:', err.message);
  }
};

export const invalidateIpJailCache = (ip) => {
  if (ip) {
    dbJailCache.delete(String(ip).trim());
  } else {
    dbJailCache.clear();
  }
};

export const recordSuccessAuth = async (ip) => {
  const safeIp = String(ip || '127.0.0.1').trim().slice(0, 45);
  await clearLockout(`ip:${safeIp}`).catch(() => {});
};

async function getActiveIpJailMs(clientIp) {
  const now = Date.now();
  const cached = dbJailCache.get(clientIp);
  if (cached && now - cached.checkedAtMs < JAIL_CACHE_TTL_MS) {
    return cached.jailedUntilMs > now ? cached.jailedUntilMs : 0;
  }

  try {
    const res = await query(
      `SELECT jailed_until FROM jailed_ips
       WHERE ip = $1 AND is_active = TRUE AND jailed_until > CURRENT_TIMESTAMP
       LIMIT 1`,
      [clientIp]
    );
    const jailedUntilMs = res.rows.length > 0 ? new Date(res.rows[0].jailed_until).getTime() : 0;
    dbJailCache.set(clientIp, { jailedUntilMs, checkedAtMs: now });
    return jailedUntilMs > now ? jailedUntilMs : 0;
  } catch {
    return 0;
  }
}

export const slidingWindowRateLimiter = (options = {}) => {
  const windowMs = options.windowMs || 60 * 1000;
  const maxRequests = options.max || 180;

  return async (req, res, next) => {
    const clientIp = (
      req.headers['x-forwarded-for']?.split(',')[0] ||
      req.socket.remoteAddress ||
      '127.0.0.1'
    ).trim();

    const now = Date.now();

    // 1. Check durable PostgreSQL IP Jail (cached 5s locally)
    const jailedUntilMs = await getActiveIpJailMs(clientIp);
    if (jailedUntilMs > now) {
      const remainingSec = Math.ceil((jailedUntilMs - now) / 1000);
      res.setHeader('Retry-After', remainingSec);
      res.setHeader('X-Jail-Status', 'ACTIVE');
      return res.status(403).json({
        success: false,
        code: 'IP_JAILED',
        message: `Akses ditolak. IP Anda (${clientIp}) telah di-jail sementara selama ${Math.ceil(remainingSec / 60)} menit lagi karena indikasi serangan brute-force / credential stuffing.`,
        remainingSeconds: remainingSec
      });
    }

    // 2. Sliding Window Counter
    let windowData = ipWindows.get(clientIp);
    if (!windowData || now - windowData.startTime > windowMs) {
      windowData = { count: 1, startTime: now };
      ipWindows.set(clientIp, windowData);
    } else {
      windowData.count += 1;
    }

    const remaining = Math.max(0, maxRequests - windowData.count);
    const resetTime = Math.ceil((windowData.startTime + windowMs) / 1000);

    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', resetTime);

    if (windowData.count > maxRequests) {
      res.setHeader('Retry-After', Math.ceil((windowData.startTime + windowMs - now) / 1000));
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Batas frekuensi request terlampaui (Rate Limit Exceeded). Harap perlambat laju interaksi Anda.'
      });
    }

    next();
  };
};

export default slidingWindowRateLimiter;
