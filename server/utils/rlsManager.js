// server/utils/rlsManager.js - Fail-Closed PostgreSQL Row-Level Security (RLS) Policy Enforcement
import { query, pool } from '../db.js';

export const TARGET_TABLES = ['attendance_records', 'leave_requests', 'scores', 'peserta'];

/**
 * Builds strict, fail-closed RLS USING / WITH CHECK expression for a multi-tenant table.
 * ZERO IS NULL fallback and ZERO app.bypass_rls backdoor.
 */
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

/**
 * Initializes and forces Row-Level Security (RLS) policies on the 4 core multi-tenant tables.
 * If connected as least-privilege runtime role (non-owner, e.g., app_runtime), verifies active RLS status instead of DDL.
 */
export async function setupRlsPolicies(dbClient = null) {
  const exec = (sql, params) => (dbClient ? dbClient.query(sql, params) : query(sql, params));
  const results = [];

  // Check if current DB role owns the target tables
  const ownerCheck = await exec(
    `SELECT current_user AS role_name,
            COALESCE(pg_get_userbyid(c.relowner) = current_user, FALSE) AS is_owner
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'attendance_records'
     LIMIT 1`
  );
  const isOwner = Boolean(ownerCheck.rows[0]?.is_owner);

  if (!isOwner) {
    // Least-privilege runtime role (e.g. app_runtime) cannot run ALTER TABLE by design; verify active enforcement
    const status = await getRlsStatus();
    return (status.tables || []).map((t) => ({
      table: t.table_name,
      rlsEnabled: Boolean(t.rls_enabled),
      rlsForced: Boolean(t.rls_forced),
      policyName: `policy_isolate_${t.table_name}`,
      status: t.rls_enabled && t.rls_forced ? 'ACTIVE_ENFORCED_RUNTIME' : 'REQUIRES_OWNER_MIGRATION'
    }));
  }

  for (const table of TARGET_TABLES) {
    try {
      const policyName = `policy_isolate_${table}`;
      const expr = buildStrictIsolationExpression(table);

      await exec(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
      await exec(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
      await exec(`DROP POLICY IF EXISTS ${policyName} ON ${table}`);
      await exec(`
        CREATE POLICY ${policyName} ON ${table}
        FOR ALL
        USING ${expr}
        WITH CHECK ${expr}
      `);

      results.push({ table, rlsEnabled: true, rlsForced: true, policyName, status: 'ACTIVE' });
    } catch (err) {
      results.push({ table, rlsEnabled: false, rlsForced: false, error: err.message, status: 'FAILED' });
    }
  }

  return results;
}

/**
 * Inspects Row-Level Security configuration and runtime role privilege status
 */
export async function getRlsStatus() {
  try {
    const [res, roleRes] = await Promise.all([
      query(`
        SELECT 
          c.relname as table_name,
          c.relrowsecurity as rls_enabled,
          c.relforcerowsecurity as rls_forced,
          pg_get_userbyid(c.relowner) as table_owner,
          COALESCE(
            json_agg(
              json_build_object(
                'policy_name', p.polname,
                'cmd', p.polcmd,
                'roles', p.polroles::text
              )
            ) FILTER (WHERE p.polname IS NOT NULL), '[]'::json
          ) as policies
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_policy p ON p.polrelid = c.oid
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1)
        GROUP BY c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relowner
        ORDER BY c.relname ASC
      `, [TARGET_TABLES]),
      query(`
        SELECT current_user as current_role, rolbypassrls, rolsuper
        FROM pg_roles
        WHERE rolname = current_user
        LIMIT 1
      `)
    ]);

    const roleInfo = roleRes.rows[0] || { current_role: 'unknown', rolbypassrls: true, rolsuper: false };
    const allForced = res.rows.length === TARGET_TABLES.length && res.rows.every((r) => r.rls_enabled && r.rls_forced);

    return {
      success: true,
      currentRole: roleInfo.current_role,
      roleBypassRls: Boolean(roleInfo.rolbypassrls),
      enforcedForCurrentRole: !roleInfo.rolbypassrls && !roleInfo.rolsuper && allForced,
      tables: res.rows,
      enforcedAt: new Date().toISOString()
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Executes a callback within a scoped PostgreSQL transaction with user RLS settings
 */
export async function withRlsContext(userId, isAdmin = false, callback, role = '') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `SELECT
         set_config('app.current_user_id', $1, true),
         set_config('app.current_user_role', $2, true),
         set_config('app.is_admin', $3, true),
         set_config('app.is_system', 'false', true)`,
      [userId ? String(userId) : '', role || (isAdmin ? 'Administrator' : 'Peserta'), isAdmin ? 'true' : 'false']
    );

    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
