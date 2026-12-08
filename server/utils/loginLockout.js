// server/utils/loginLockout.js - Durable PostgreSQL Per-Account & MFA Lockout Store
// Survives Vercel Serverless cold starts and scales across parallel instances via atomic UPSERT.
import { query } from '../db.js';

export const MAX_ACCOUNT_FAILED_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_MINUTES = 15;
export const ACCOUNT_WINDOW_MINUTES = 15;

export function buildAccountLockKey(identifier) {
  return `acct:${String(identifier || '').trim().toUpperCase()}`;
}

export function buildMfaLockKey(identifier) {
  return `mfa:${String(identifier || '').trim().toUpperCase()}`;
}

/**
 * Checks whether a lock_key (e.g. acct:ADM001 or mfa:ADM001) is currently locked in PostgreSQL.
 */
export async function checkLockout(lockKey) {
  const res = await query(
    `SELECT failed_attempts,
            locked_until,
            GREATEST(0, CEIL(EXTRACT(EPOCH FROM (locked_until - CURRENT_TIMESTAMP))))::int AS remaining_seconds
     FROM login_lockouts
     WHERE lock_key = $1
       AND locked_until IS NOT NULL
       AND locked_until > CURRENT_TIMESTAMP
     LIMIT 1`,
    [lockKey]
  );

  if (res.rows.length === 0) {
    return {
      isLocked: false,
      failedAttempts: 0,
      lockedUntil: null,
      remainingSeconds: 0,
      remainingMinutes: 0
    };
  }

  const row = res.rows[0];
  const remainingSeconds = Math.max(1, Number(row.remaining_seconds) || 60);
  return {
    isLocked: true,
    failedAttempts: Number(row.failed_attempts) || MAX_ACCOUNT_FAILED_ATTEMPTS,
    lockedUntil: row.locked_until,
    remainingSeconds,
    remainingMinutes: Math.max(1, Math.ceil(remainingSeconds / 60))
  };
}

/**
 * Atomically increments failed attempts in PostgreSQL using a single UPSERT with a sliding/fixed window.
 * Race-condition safe under parallel brute-force bursts across multiple serverless instances.
 */
export async function recordFailedAttempt(lockKey, clientIp = '127.0.0.1', options = {}) {
  const keyType = options.keyType || 'ACCOUNT';
  const maxAttempts = options.maxAttempts || MAX_ACCOUNT_FAILED_ATTEMPTS;
  const windowMinutes = options.windowMinutes || ACCOUNT_WINDOW_MINUTES;
  const lockoutMinutes = options.lockoutMinutes || ACCOUNT_LOCKOUT_MINUTES;
  const safeIp = String(clientIp || '127.0.0.1').slice(0, 45);

  const res = await query(
    `INSERT INTO login_lockouts (
       lock_key, key_type, failed_attempts, window_started_at, locked_until, last_ip, updated_at
     )
     VALUES ($1, $2, 1, CURRENT_TIMESTAMP, NULL, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (lock_key) DO UPDATE SET
       failed_attempts = CASE
         WHEN login_lockouts.window_started_at < CURRENT_TIMESTAMP - ($4 * INTERVAL '1 minute')
              AND (login_lockouts.locked_until IS NULL OR login_lockouts.locked_until <= CURRENT_TIMESTAMP)
         THEN 1
         ELSE login_lockouts.failed_attempts + 1
       END,
       window_started_at = CASE
         WHEN login_lockouts.window_started_at < CURRENT_TIMESTAMP - ($4 * INTERVAL '1 minute')
              AND (login_lockouts.locked_until IS NULL OR login_lockouts.locked_until <= CURRENT_TIMESTAMP)
         THEN CURRENT_TIMESTAMP
         ELSE login_lockouts.window_started_at
       END,
       locked_until = CASE
         WHEN login_lockouts.locked_until IS NOT NULL AND login_lockouts.locked_until > CURRENT_TIMESTAMP
         THEN login_lockouts.locked_until
         WHEN (
           CASE
             WHEN login_lockouts.window_started_at < CURRENT_TIMESTAMP - ($4 * INTERVAL '1 minute')
                  AND (login_lockouts.locked_until IS NULL OR login_lockouts.locked_until <= CURRENT_TIMESTAMP)
             THEN 1
             ELSE login_lockouts.failed_attempts + 1
           END
         ) >= $5
         THEN CURRENT_TIMESTAMP + ($6 * INTERVAL '1 minute')
         ELSE NULL
       END,
       last_ip = EXCLUDED.last_ip,
       updated_at = CURRENT_TIMESTAMP
     RETURNING
       failed_attempts,
       locked_until,
       (locked_until IS NOT NULL AND locked_until > CURRENT_TIMESTAMP) AS is_locked,
       GREATEST(0, COALESCE(CEIL(EXTRACT(EPOCH FROM (locked_until - CURRENT_TIMESTAMP))), 0))::int AS remaining_seconds`,
    [lockKey, keyType, safeIp, windowMinutes, maxAttempts, lockoutMinutes]
  );

  const row = res.rows[0];
  const remainingSeconds = Number(row.remaining_seconds) || 0;
  return {
    failedAttempts: Number(row.failed_attempts) || 1,
    isLocked: Boolean(row.is_locked),
    lockedUntil: row.locked_until,
    remainingSeconds,
    remainingMinutes: remainingSeconds > 0 ? Math.max(1, Math.ceil(remainingSeconds / 60)) : 0
  };
}

/**
 * Resets lockout counter on successful authentication.
 */
export async function clearLockout(lockKey) {
  await query(`DELETE FROM login_lockouts WHERE lock_key = $1`, [lockKey]).catch(() => {});
}
