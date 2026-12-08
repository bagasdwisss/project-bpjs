// scripts/validate_env.mjs - Build-Time & Deployment Fail-Fast Secret Gate
import dotenv from 'dotenv';

if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  dotenv.config();
}

const isDeploymentBuild =
  process.env.VERCEL === '1' ||
  Boolean(process.env.VERCEL_ENV) ||
  process.env.NODE_ENV === 'production' ||
  process.env.STRICT_ENV_CHECK === 'true';

try {
  // Always load & validate runtime secrets; fails fast if JWT_SECRET / DATABASE_URL missing or default
  await import('../server/config/secrets.js');
  const envName = process.env.VERCEL_ENV || process.env.NODE_ENV || 'local';
  console.log(`✅ [Env Guard] Validasi secret & konfigurasi lulus (env=${envName}, strict=${isDeploymentBuild}).`);
} catch (err) {
  console.error(err.message || err);
  process.exit(1);
}
