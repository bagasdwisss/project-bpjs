// server/db.js - Neon PostgreSQL Connection Pool with Circuit Breaker & AsyncLocalStorage RLS Enforcement
import pg from 'pg';
import { AsyncLocalStorage } from 'async_hooks';
import { DATABASE_URL } from './config/secrets.js';

const { Pool } = pg;

const connectionString = DATABASE_URL;

const pool = new Pool({
  connectionString,
  ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
    ? false
    : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err.message);
});

// =========================================================================
// NATIVE POSTGRESQL ROW-LEVEL SECURITY (RLS) ASYNCLOCALSTORAGE CONTEXT
// =========================================================================
export const rlsContextStorage = new AsyncLocalStorage();

const RLS_PROTECTED_TABLE_REGEX = /\b(attendance_records|leave_requests|scores|peserta)\b/i;
const ALLOWED_RLS_ROLES = new Set(['Peserta', 'Koordinator', 'Administrator', 'System', '']);

function normalizeRlsContext(ctx = {}) {
  const uidNum = Number.parseInt(ctx.userId, 10);
  const userId = Number.isInteger(uidNum) && uidNum > 0 ? String(uidNum) : '';
  const rawRole = String(ctx.role || '').trim();
  const role = ALLOWED_RLS_ROLES.has(rawRole) ? rawRole : '';
  const isAdmin = Boolean(ctx.isAdmin || role === 'Administrator') ? 'true' : 'false';
  const isSystem = Boolean(ctx.isSystem) ? 'true' : 'false';
  return { userId, role, isAdmin, isSystem };
}

export function getCurrentRlsContext() {
  return rlsContextStorage.getStore() || null;
}

export function runWithRlsContext(ctx, fn) {
  return rlsContextStorage.run(normalizeRlsContext(ctx), fn);
}

export function runWithSystemRls(fn) {
  return rlsContextStorage.run(
    { userId: '', role: 'System', isAdmin: 'false', isSystem: 'true' },
    fn
  );
}

/**
 * Applies transaction-local RLS session variables onto a checked-out pg client.
 * Must be called inside an open BEGIN...COMMIT transaction (PgBouncer transaction-pool safe).
 */
export async function applyRlsToClient(client, overrideCtx = null) {
  const ctx = overrideCtx ? normalizeRlsContext(overrideCtx) : getCurrentRlsContext();
  if (!ctx) return false;
  await client.query(
    `SELECT
       set_config('app.current_user_id', $1, true),
       set_config('app.current_user_role', $2, true),
       set_config('app.is_admin', $3, true),
       set_config('app.is_system', $4, true)`,
    [ctx.userId, ctx.role, ctx.isAdmin, ctx.isSystem]
  );
  return true;
}

// =========================================================================
// FEATURE 16: SELF-HEALING POSTGRESQL CONNECTION POOLER (LEAK DETECTOR & AUTO-DRAIN)
// =========================================================================
const activeLeasedClients = new Map();
let totalLeakedRecovered = 0;
const LEAK_THRESHOLD_MS = 20000; // 20 seconds lease limit before auto-drain

pool.on('acquire', (client) => {
  activeLeasedClients.set(client, { acquiredAt: Date.now() });
});

pool.on('release', (err, client) => {
  if (client) {
    activeLeasedClients.delete(client);
  }
});

pool.on('remove', (client) => {
  if (client) {
    activeLeasedClients.delete(client);
  }
});

// Periodic self-healing monitor (every 10s, standalone Node only)
if (!process.env.VERCEL) {
  const leakDetectorInterval = setInterval(() => {
    const now = Date.now();
    for (const [client, entry] of activeLeasedClients.entries()) {
      const elapsed = now - entry.acquiredAt;
      if (elapsed > LEAK_THRESHOLD_MS) {
        console.warn(`🚨 [Self-Healing Pooler] Leaked client detected (leased ${elapsed}ms > ${LEAK_THRESHOLD_MS}ms). Auto-draining connection.`);
        try {
          if (typeof client.release === 'function') {
            client.release(true);
          }
          totalLeakedRecovered++;
        } catch (e) {
          console.error('Error during auto-drain release:', e.message);
        }
        activeLeasedClients.delete(client);
      }
    }
  }, 10000);

  if (leakDetectorInterval.unref) {
    leakDetectorInterval.unref();
  }
}

export const getPoolHealthMetrics = () => {
  const total = pool.totalCount || 10;
  const active = activeLeasedClients.size;
  return {
    totalConnections: pool.totalCount || 0,
    idleConnections: pool.idleCount || 0,
    waitingRequests: pool.waitingCount || 0,
    activeLeased: active,
    totalLeakedRecovered,
    leakThresholdMs: LEAK_THRESHOLD_MS,
    status: active >= Math.max(1, total * 0.9) ? 'CONGESTED' : 'HEALTHY'
  };
};

// =========================================================================
// FEATURE 21: CIRCUIT BREAKER PATTERN FOR CLOUD DATABASE
// =========================================================================
class DatabaseCircuitBreaker {
  constructor(failureThreshold = 5, recoveryTimeoutMs = 15000) {
    this.state = 'CLOSED'; // 'CLOSED' | 'OPEN' | 'HALF_OPEN'
    this.failureCount = 0;
    this.failureThreshold = failureThreshold;
    this.recoveryTimeoutMs = recoveryTimeoutMs;
    this.lastFailureTime = null;
    this.totalSuccess = 0;
    this.totalTripped = 0;
  }

  isOpen() {
    if (this.state === 'OPEN') {
      const now = Date.now();
      if (now - this.lastFailureTime > this.recoveryTimeoutMs) {
        console.warn('⚡ [Circuit Breaker] Entering HALF_OPEN state. Testing single database query probe...');
        this.state = 'HALF_OPEN';
        return false;
      }
      return true;
    }
    return false;
  }

  recordSuccess() {
    this.failureCount = 0;
    this.totalSuccess++;
    if (this.state === 'HALF_OPEN') {
      console.log('✅ [Circuit Breaker] Probe successful. Resetting state to CLOSED.');
      this.state = 'CLOSED';
    }
  }

  recordFailure(err) {
    // Do not trip circuit breaker on application-level SQL / RLS / constraint errors (PG class 22/23/42)
    const pgCode = String(err?.code || '');
    if (pgCode.startsWith('22') || pgCode.startsWith('23') || pgCode.startsWith('42')) {
      return;
    }
    this.failureCount++;
    this.lastFailureTime = Date.now();
    console.error(`⚠️ [Circuit Breaker] DB query failed (${this.failureCount}/${this.failureThreshold}):`, err.message);

    if (this.failureCount >= this.failureThreshold || this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      this.totalTripped++;
      console.error(`🚨 [Circuit Breaker] Database connection tripped to OPEN! Fast-failing for ${this.recoveryTimeoutMs / 1000}s`);
    }
  }

  getStatus() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      totalSuccess: this.totalSuccess,
      totalTripped: this.totalTripped,
      isDegraded: this.state !== 'CLOSED'
    };
  }
}

export const circuitBreaker = new DatabaseCircuitBreaker(5, 15000);

/**
 * Resilient Query Function protected by Circuit Breaker & Transaction-Local RLS Enforcement.
 * Whenever a query touches RLS-protected tables and an authenticated/system RLS context exists,
 * sets transaction-local app.current_user_* settings inside BEGIN..COMMIT (PgBouncer safe).
 * If NO RLS context exists on an RLS table, PostgreSQL FORCE ROW LEVEL SECURITY fails closed (0 rows).
 */
export const query = async (text, params) => {
  if (circuitBreaker.isOpen()) {
    const error = new Error('Database Circuit Breaker is OPEN: Basis data cloud sedang mengalami degradasi koneksi sementara.');
    error.status = 503;
    error.circuitBreaker = true;
    throw error;
  }

  const rlsCtx = rlsContextStorage.getStore();
  const needsRlsScope = Boolean(rlsCtx && typeof text === 'string' && RLS_PROTECTED_TABLE_REGEX.test(text));

  if (needsRlsScope) {
    const client = await pool.connect();
    try {
      await client.query(
        `BEGIN; SELECT set_config('app.current_user_id', '${rlsCtx.userId}', true), set_config('app.current_user_role', '${rlsCtx.role}', true), set_config('app.is_admin', '${rlsCtx.isAdmin}', true), set_config('app.is_system', '${rlsCtx.isSystem}', true)`
      );
      const res = await client.query(text, params);
      await client.query('COMMIT');
      circuitBreaker.recordSuccess();
      return res;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      circuitBreaker.recordFailure(err);
      throw err;
    } finally {
      client.release();
    }
  }

  try {
    const res = await pool.query(text, params);
    circuitBreaker.recordSuccess();
    return res;
  } catch (err) {
    circuitBreaker.recordFailure(err);
    throw err;
  }
};

let coreSchemaPromise = null;
export async function ensureCoreSchema() {
  if (coreSchemaPromise) return coreSchemaPromise;
  coreSchemaPromise = (async () => {
    try {
      // Skip DDL cleanly when connected as least-privilege runtime role (e.g., app_runtime)
      const ownerRes = await pool.query(
        `SELECT current_user AS role_name,
                COALESCE(pg_get_userbyid(c.relowner) = current_user, FALSE) AS is_owner
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'users'
         LIMIT 1`
      );
      if (ownerRes.rows.length > 0 && ownerRes.rows[0].is_owner === false) {
        return;
      }

      await pool.query(`
        CREATE TABLE IF NOT EXISTS certificates (
          certificate_id SERIAL PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
          certificate_number VARCHAR(100) NOT NULL UNIQUE,
          issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
          predicate VARCHAR(100) DEFAULT 'Sangat Memuaskan (Grade A)',
          score_average NUMERIC(5, 2) DEFAULT 90.00,
          digital_signature_hash VARCHAR(255) NOT NULL,
          batch_name VARCHAR(100) DEFAULT 'Batch 1 - Gelombang Berjalan',
          status VARCHAR(50) DEFAULT 'Terbit',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE certificates
        ADD COLUMN IF NOT EXISTS certificate_type VARCHAR(50) DEFAULT 'Kelulusan',
        ADD COLUMN IF NOT EXISTS design_theme VARCHAR(50) DEFAULT 'emerald',
        ADD COLUMN IF NOT EXISTS issued_by INT REFERENCES users(user_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS digital_signature VARCHAR(255),
        ADD COLUMN IF NOT EXISTS signature_algorithm VARCHAR(32) DEFAULT 'HMAC-SHA256',
        ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS reissue_requested BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS reissue_reason TEXT,
        ADD COLUMN IF NOT EXISTS reissue_requested_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS reissue_requested_by INT REFERENCES users(user_id) ON DELETE SET NULL;

        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS email VARCHAR(150),
        ADD COLUMN IF NOT EXISTS current_session_token VARCHAR(128),
        ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(45),
        ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT,
        ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS totp_verified_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS totp_last_used_step BIGINT,
        ADD COLUMN IF NOT EXISTS totp_recovery_codes JSONB DEFAULT '[]'::jsonb;

        CREATE TABLE IF NOT EXISTS login_lockouts (
          lock_key VARCHAR(160) PRIMARY KEY,
          key_type VARCHAR(20) NOT NULL DEFAULT 'ACCOUNT',
          failed_attempts INT NOT NULL DEFAULT 0,
          window_started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          locked_until TIMESTAMPTZ,
          last_ip VARCHAR(45),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_login_lockouts_locked_until ON login_lockouts (locked_until);

        CREATE TABLE IF NOT EXISTS refresh_token_families (
          family_id VARCHAR(64) PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
          current_jti VARCHAR(128) NOT NULL,
          session_token VARCHAR(128),
          device_fingerprint VARCHAR(255),
          is_revoked BOOLEAN DEFAULT FALSE,
          revocation_reason VARCHAR(100),
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          expires_at TIMESTAMPTZ NOT NULL
        );
        ALTER TABLE refresh_token_families
        ADD COLUMN IF NOT EXISTS session_token VARCHAR(128),
        ADD COLUMN IF NOT EXISTS device_fingerprint VARCHAR(255);

        CREATE TABLE IF NOT EXISTS refresh_token_reuse_logs (
          log_id SERIAL PRIMARY KEY,
          family_id VARCHAR(64) NOT NULL,
          user_id INT,
          reused_jti VARCHAR(128),
          ip_address VARCHAR(45),
          user_agent TEXT,
          detected_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        ALTER TABLE attendance_settings
        ADD COLUMN IF NOT EXISTS inactivity_timeout_minutes INT DEFAULT 15;

        CREATE TABLE IF NOT EXISTS geofence_locations (
          id SERIAL PRIMARY KEY,
          name VARCHAR(150) NOT NULL,
          category VARCHAR(50) DEFAULT 'kantor',
          address TEXT,
          latitude NUMERIC(10, 7) NOT NULL,
          longitude NUMERIC(10, 7) NOT NULL,
          radius_meters INT DEFAULT 150,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE geofence_locations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

        ALTER TABLE documents
        ADD COLUMN IF NOT EXISTS description TEXT,
        ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'Terverifikasi',
        ADD COLUMN IF NOT EXISTS download_count INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS file_data TEXT;

        CREATE TABLE IF NOT EXISTS upload_tickets (
          ticket_id VARCHAR(64) PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
          filename VARCHAR(255) NOT NULL,
          file_type VARCHAR(100) NOT NULL,
          signature VARCHAR(128) NOT NULL,
          used BOOLEAN DEFAULT FALSE,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS pow_challenges (
          challenge_id VARCHAR(64) PRIMARY KEY,
          prefix VARCHAR(64) NOT NULL,
          difficulty INT NOT NULL DEFAULT 4,
          expires_at TIMESTAMPTZ NOT NULL,
          used BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        DELETE FROM tiered_storage_registry a USING tiered_storage_registry b
        WHERE a.file_id < b.file_id AND a.entity_type = b.entity_type AND a.entity_id = b.entity_id;

        DELETE FROM broadcast_dismissals a USING broadcast_dismissals b
        WHERE a.id < b.id AND a.broadcast_id = b.broadcast_id AND a.user_id = b.user_id;

        CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_user_date_uniq ON attendance_records(user_id, attendance_date);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_progress_user_id_uniq ON progress(user_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_user_batches_user_batch_uniq ON user_batches(user_id, batch_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_tiered_storage_entity_uniq ON tiered_storage_registry(entity_type, entity_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_broadcast_dismissal_uniq ON broadcast_dismissals(broadcast_id, user_id);

        ALTER TABLE peserta DROP CONSTRAINT IF EXISTS peserta_status_pendaftaran_check;
        ALTER TABLE peserta ADD CONSTRAINT peserta_status_pendaftaran_check
          CHECK (status_pendaftaran IN ('BARU DAFTAR', 'MENUNGGU PEMBAYARAN', 'MENUNGGU VERIFIKASI', 'PEMBAYARAN BERHASIL', 'PEMBAYARAN', 'LENGKAP'));
      `);
    } catch (err) {
      console.warn('[DB Init] Core schema ensure notice:', err.message);
      coreSchemaPromise = null;
    }
  })();
  return coreSchemaPromise;
}

export async function ensureCertificateSchema() {
  return ensureCoreSchema();
}

// Ensure core tables, columns, and unique constraints on boot when connected as owner
ensureCoreSchema().catch((err) => {
  console.warn('[DB Boot] Schema ensure error:', err.message);
});

export { pool };
export default pool;
