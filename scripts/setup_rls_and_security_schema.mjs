// scripts/setup_rls_and_security_schema.mjs
// Provisions least-privilege app_runtime role (NOBYPASSRLS, non-owner),
// creates durable lockout / TOTP MFA / refresh cookie schema,
// forces fail-closed PostgreSQL Row-Level Security on all 4 multi-tenant tables,
// and verifies live cross-user isolation as app_runtime.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import pg from 'pg';

const envPath = path.resolve(process.cwd(), '.env');
dotenv.config({ path: envPath });

const adminDbUrl = process.env.DATABASE_URL_ADMIN || process.env.DATABASE_URL;
if (!adminDbUrl) {
  console.error('❌ DATABASE_URL_ADMIN atau DATABASE_URL tidak ditemukan di .env');
  process.exit(1);
}

const TARGET_TABLES = ['attendance_records', 'leave_requests', 'scores', 'peserta'];

function buildStrictIsolationExpression(table) {
  return `(
    current_setting('app.is_admin', true) = 'true'
    OR current_setting('app.is_system', true) = 'true'
    OR ${table}.user_id = NULLIF(current_setting('app.current_user_id', true), '')::int
    OR (
      current_setting('app.current_user_role', true) = 'Koordinator'
      AND EXISTS (
        SELECT 1 FROM users u
        WHERE u.user_id = ${table}.user_id
          AND u.coordinator_id = NULLIF(current_setting('app.current_user_id', true), '')::int
      )
    )
  )`;
}

function buildRuntimeUrl(ownerUrl, username, password) {
  const parsed = new URL(ownerUrl);
  parsed.username = username;
  parsed.password = password;
  return parsed.toString();
}

const adminPool = new pg.Pool({
  connectionString: adminDbUrl,
  ssl: adminDbUrl.includes('localhost') || adminDbUrl.includes('127.0.0.1')
    ? false
    : { rejectUnauthorized: false }
});

try {
  // 1. Verify owner role capability
  const whoRes = await adminPool.query(
    `SELECT current_user, current_database(), rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = current_user`
  );
  const currentRole = whoRes.rows[0];
  console.log(`🔧 Connected as owner role: ${currentRole.current_user} (db=${currentRole.current_database}, createrole=${currentRole.rolcreaterole})`);

  if (!currentRole.rolcreaterole) {
    throw new Error(`Role ${currentRole.current_user} tidak memiliki izin CREATEROLE. Gunakan DATABASE_URL_ADMIN (neondb_owner).`);
  }

  // 2. Apply all security schema DDL cleanly under owner role
  console.log('📦 Applying security hardening DDL (login_lockouts, TOTP MFA columns, refresh_token_families)...');
  await adminPool.query(`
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
    ALTER TABLE refresh_token_families ALTER COLUMN current_jti TYPE VARCHAR(128);
    CREATE INDEX IF NOT EXISTS idx_refresh_families_user_active ON refresh_token_families (user_id, is_revoked, expires_at);

    CREATE TABLE IF NOT EXISTS refresh_token_reuse_logs (
      log_id SERIAL PRIMARY KEY,
      family_id VARCHAR(64) NOT NULL,
      user_id INT,
      reused_jti VARCHAR(128),
      ip_address VARCHAR(45),
      user_agent TEXT,
      detected_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS jailed_ips (
      ip VARCHAR(45) PRIMARY KEY,
      reason TEXT NOT NULL,
      jailed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      jailed_until TIMESTAMPTZ NOT NULL,
      is_active BOOLEAN DEFAULT TRUE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_user_date_uniq ON attendance_records(user_id, attendance_date);
  `);

  // 3. Create or update least-privilege app_runtime role (NOT owner, NOBYPASSRLS)
  const runtimePassword = process.env.APP_RUNTIME_DB_PASSWORD || crypto.randomBytes(24).toString('hex');
  const escapedPass = runtimePassword.replace(/'/g, "''");

  const roleExists = await adminPool.query(`SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime'`);
  if (roleExists.rows.length === 0) {
    await adminPool.query(`
      CREATE ROLE app_runtime
      LOGIN
      PASSWORD '${escapedPass}'
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS
    `);
    console.log('✅ Created PostgreSQL role app_runtime (NOBYPASSRLS, NOSUPERUSER, non-owner).');
  } else {
    await adminPool.query(`
      ALTER ROLE app_runtime
      WITH LOGIN
      PASSWORD '${escapedPass}'
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS
    `);
    console.log('✅ Updated PostgreSQL role app_runtime attributes (NOBYPASSRLS, rotated password).');
  }

  // 4. Grant strict DML-only privileges to app_runtime
  const dbName = currentRole.current_database;
  await adminPool.query(`GRANT CONNECT ON DATABASE "${dbName}" TO app_runtime`);
  await adminPool.query(`GRANT USAGE ON SCHEMA public TO app_runtime`);
  await adminPool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime`);
  await adminPool.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO app_runtime`);
  await adminPool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime`);
  await adminPool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO app_runtime`);

  // 5. Optional SECURITY DEFINER helper so app_runtime can refresh materialized view without owning it
  const mvCheck = await adminPool.query(
    `SELECT 1 FROM pg_matviews WHERE schemaname = 'public' AND matviewname = 'mv_batch_performance_summary'`
  );
  if (mvCheck.rows.length > 0) {
    await adminPool.query(`
      CREATE OR REPLACE FUNCTION public.refresh_mv_batch_performance_summary()
      RETURNS void
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $$
      BEGIN
        REFRESH MATERIALIZED VIEW mv_batch_performance_summary;
      END;
      $$;
      REVOKE ALL ON FUNCTION public.refresh_mv_batch_performance_summary() FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION public.refresh_mv_batch_performance_summary() TO app_runtime;
    `);
    console.log('✅ Provisioned SECURITY DEFINER refresh helper for mv_batch_performance_summary.');
  }

  // 6. Enable + FORCE Row-Level Security with FAIL-CLOSED policies on all 4 multi-tenant tables
  for (const table of TARGET_TABLES) {
    const policyName = `policy_isolate_${table}`;
    const expr = buildStrictIsolationExpression(table);
    await adminPool.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
    await adminPool.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
    await adminPool.query(`DROP POLICY IF EXISTS ${policyName} ON ${table}`);
    await adminPool.query(`
      CREATE POLICY ${policyName} ON ${table}
      FOR ALL
      USING ${expr}
      WITH CHECK ${expr}
    `);
    console.log(`🔒 Enforced FORCE ROW LEVEL SECURITY + fail-closed policy on public.${table}`);
  }

  // 7. Build app_runtime connection string and verify LIVE cross-user RLS isolation
  const runtimeUrl = buildRuntimeUrl(adminDbUrl, 'app_runtime', runtimePassword);
  const runtimePool = new pg.Pool({
    connectionString: runtimeUrl,
    ssl: runtimeUrl.includes('localhost') || runtimeUrl.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: false }
  });

  try {
    const verifyRole = await runtimePool.query(
      `SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`
    );
    const rInfo = verifyRole.rows[0];
    console.log('🧪 Connected as runtime role:', rInfo);
    if (rInfo.current_user !== 'app_runtime' || rInfo.rolbypassrls !== false || rInfo.rolsuper !== false) {
      throw new Error('Verifikasi role app_runtime gagal: rolbypassrls harus false!');
    }

    const tblStatus = await runtimePool.query(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity, pg_get_userbyid(c.relowner) AS owner
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = ANY($1)
       ORDER BY c.relname`,
      [TARGET_TABLES]
    );
    console.log('🧪 RLS Table Status:', tblStatus.rows);
    for (const row of tblStatus.rows) {
      if (!row.relrowsecurity || !row.relforcerowsecurity || row.owner === 'app_runtime') {
        throw new Error(`RLS check failed on ${row.relname}: ${JSON.stringify(row)}`);
      }
    }

    // 7a. Fail-closed check: querying without any app.* setting MUST return 0 rows on ALL 4 tables
    for (const table of TARGET_TABLES) {
      const noCtxRes = await runtimePool.query(`SELECT COUNT(*)::int AS cnt FROM ${table}`);
      const cnt = noCtxRes.rows[0].cnt;
      console.log(`🧪 [NO CONTEXT] public.${table} -> ${cnt} rows (expected 0)`);
      if (cnt !== 0) {
        throw new Error(`FAIL-OPEN DETECTED on ${table}: returned ${cnt} rows without RLS context!`);
      }
    }

    // 7b. Cross-user isolation check: Peserta user_id=1 querying another user (user_id != 1) MUST return 0 rows
    const client = await runtimePool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        SELECT
          set_config('app.current_user_id', '1', true),
          set_config('app.current_user_role', 'Peserta', true),
          set_config('app.is_admin', 'false', true),
          set_config('app.is_system', 'false', true)
      `);
      for (const table of TARGET_TABLES) {
        const crossRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM ${table} WHERE user_id != 1`);
        const ownRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM ${table} WHERE user_id = 1`);
        const crossCnt = crossRes.rows[0].cnt;
        const ownCnt = ownRes.rows[0].cnt;
        console.log(`🧪 [Peserta #1] public.${table} -> other_users=${crossCnt} (expected 0), own=${ownCnt}`);
        if (crossCnt !== 0) {
          throw new Error(`ISOLATION BREACH on ${table}: Peserta #1 saw ${crossCnt} rows belonging to other users!`);
        }
      }
      await client.query('COMMIT');
    } finally {
      client.release();
    }

    // 7c. Admin visibility check: Admin with app.is_admin='true' sees rows across users
    const adminCheckClient = await runtimePool.connect();
    try {
      await adminCheckClient.query('BEGIN');
      await adminCheckClient.query(`
        SELECT
          set_config('app.current_user_id', '3', true),
          set_config('app.current_user_role', 'Administrator', true),
          set_config('app.is_admin', 'true', true),
          set_config('app.is_system', 'false', true)
      `);
      const totals = {};
      for (const table of TARGET_TABLES) {
        const res = await adminCheckClient.query(`SELECT COUNT(*)::int AS cnt FROM ${table}`);
        totals[table] = res.rows[0].cnt;
      }
      console.log('🧪 [Administrator via app_runtime] Row totals:', totals);
      await adminCheckClient.query('COMMIT');
    } finally {
      adminCheckClient.release();
    }

    console.log('✅ LIVE RLS ISOLATION VERIFICATION PASSED 100%!');
  } finally {
    await runtimePool.end();
  }

  // 8. Persist updated DATABASE_URL (app_runtime) and DATABASE_URL_ADMIN (owner) in local .env if --write-env flag passed
  if (process.argv.includes('--write-env') && fs.existsSync(envPath)) {
    let envContent = fs.readFileSync(envPath, 'utf8');
    if (!/^DATABASE_URL_ADMIN=/m.test(envContent)) {
      envContent = envContent.trimEnd() + `\nDATABASE_URL_ADMIN=${adminDbUrl}\n`;
    }
    if (/^DATABASE_URL=/m.test(envContent)) {
      envContent = envContent.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${runtimeUrl}`);
    } else {
      envContent = envContent.trimEnd() + `\nDATABASE_URL=${runtimeUrl}\n`;
    }
    fs.writeFileSync(envPath, envContent, 'utf8');
    console.log('✅ Local .env updated: DATABASE_URL now uses app_runtime (DATABASE_URL_ADMIN preserved for migrations).');
  }
} finally {
  await adminPool.end();
}
