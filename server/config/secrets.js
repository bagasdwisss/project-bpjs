// server/config/secrets.js - Fail-Fast Secret Management & Zero Hardcoded Fallbacks
import crypto from 'crypto';
import dotenv from 'dotenv';

if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  dotenv.config();
}

const FORBIDDEN_DEFAULT_SECRETS = new Set([
  'your_jwt_secret_key_change_in_production',
  'bpjstk-local-dev-secret-fallback-key',
  'bpjstk-jwt-fallback-2026',
  'bpjstk-enterprise-hmac-salt-2026',
  'bpjstk-pdp-blind-index-secure-salt-2026',
  'bpjstk-ed25519-hmac-sha256-master-secret-key-2026',
  'bpjstk-dynamic-id-card-rotating-qr-secret-2026',
  'bpjstk-post-quantum-lattice-dilithium3-master-seed-2026',
  'bpjstk_whatsapp_webhook_token_2026',
  'bpjstk-upload-ticket-secret-2026',
  'changeme',
  'secret',
  'default',
  'password',
  '123456',
  'test-secret',
  'supersecret'
]);

const FORBIDDEN_SUBSTRINGS = [
  'change_in_production',
  'your_jwt_secret',
  'secret-fallback',
  'replace-me',
  'replace_me'
];

export function isProductionOrPreview() {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1' ||
    Boolean(process.env.VERCEL_ENV) ||
    process.env.STRICT_ENV_CHECK === 'true'
  );
}

function isForbiddenSecretValue(value) {
  if (!value || typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if (FORBIDDEN_DEFAULT_SECRETS.has(lower)) return true;
  if (FORBIDDEN_SUBSTRINGS.some((sub) => lower.includes(sub))) return true;
  return false;
}

function resolveDatabaseUrl() {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    (process.env.POSTGRES_HOST
      ? `postgresql://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.POSTGRES_HOST}/${process.env.POSTGRES_DATABASE}?sslmode=require`
      : '');

  return url.trim();
}

/**
 * Validates all required runtime secrets.
 * Refuses to start (throws fatal Error) if any required secret is empty, weak, or equal to a known default.
 */
export function validateRuntimeSecrets() {
  const errors = [];
  const strict = isProductionOrPreview();

  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  if (!jwtSecret) {
    errors.push('JWT_SECRET wajib disetel (tidak boleh kosong; fallback dinonaktifkan).');
  } else if (isForbiddenSecretValue(jwtSecret)) {
    errors.push('JWT_SECRET menggunakan nilai default/placeholder yang dilarang.');
  } else if (jwtSecret.length < 32) {
    errors.push(`JWT_SECRET terlalu pendek (${jwtSecret.length} karakter; minimal 32 karakter acak).`);
  }

  const dbUrl = resolveDatabaseUrl();
  if (!dbUrl) {
    errors.push('DATABASE_URL (atau POSTGRES_URL) wajib disetel (tidak boleh kosong).');
  } else if (strict && (dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1'))) {
    errors.push('DATABASE_URL tidak boleh mengarah ke localhost di environment produksi/preview.');
  }

  // Validate any optionally provided dedicated secret env vars against forbidden defaults
  const optionalSecretNames = [
    'APP_MASTER_SECRET',
    'REFRESH_TOKEN_SECRET',
    'TOTP_ENCRYPTION_KEY',
    'HMAC_SHARED_SECRET',
    'BLIND_INDEX_SECRET',
    'CERTIFICATE_SECRET_KEY',
    'ID_CARD_SECRET_KEY',
    'PQC_MASTER_SEED',
    'UPLOAD_SIGNING_SECRET',
    'WHATSAPP_VERIFY_TOKEN',
    'INIT_DB_KEY',
    'CRON_SECRET'
  ];

  for (const name of optionalSecretNames) {
    const raw = process.env[name];
    if (raw !== undefined && raw.trim() !== '') {
      if (isForbiddenSecretValue(raw)) {
        errors.push(`${name} menggunakan nilai default/placeholder yang dilarang.`);
      } else if (raw.trim().length < 16) {
        errors.push(`${name} terlalu pendek (minimal 16 karakter).`);
      }
    }
  }

  if (errors.length > 0) {
    const modeLabel = process.env.VERCEL_ENV || process.env.NODE_ENV || 'local';
    const message =
      `[FATAL SECURITY CONFIG ERROR - env=${modeLabel}]\n` +
      errors.map((e) => `  - ${e}`).join('\n') +
      `\nAplikasi menolak dijalankan sampai seluruh secret dikonfigurasi dengan benar.`;
    throw new Error(message);
  }

  return { jwtSecret, dbUrl };
}

// Validate immediately on module import (Fail-Fast)
const { jwtSecret: VALIDATED_JWT_SECRET, dbUrl: VALIDATED_DATABASE_URL } = validateRuntimeSecrets();

const MASTER_KDF_KEY = (process.env.APP_MASTER_SECRET || VALIDATED_JWT_SECRET).trim();

/**
 * Returns an explicitly configured secret env var if provided, or derives a
 * cryptographically independent 256-bit domain-separated key via HKDF-SHA256
 * from the required non-fallback master secret (NEVER from hardcoded literals).
 */
export function getDomainSecret(envVarName, domainLabel) {
  const explicit = process.env[envVarName];
  if (explicit && explicit.trim().length >= 16 && !isForbiddenSecretValue(explicit)) {
    return explicit.trim();
  }
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(MASTER_KDF_KEY, 'utf8'),
      Buffer.from('intelly-bpjstk-hkdf-v2', 'utf8'),
      Buffer.from(`domain:${domainLabel}`, 'utf8'),
      32
    )
  ).toString('hex');
}

/**
 * Returns an explicitly configured secret or null (fail-closed, zero fallback).
 */
export function getOptionalSecret(envVarName) {
  const val = process.env[envVarName];
  if (!val || isForbiddenSecretValue(val)) return null;
  return val.trim();
}

export const DATABASE_URL = VALIDATED_DATABASE_URL;
export const JWT_SECRET = VALIDATED_JWT_SECRET;
export const REFRESH_TOKEN_SECRET = getDomainSecret('REFRESH_TOKEN_SECRET', 'refresh-token-v2');
export const TOTP_ENCRYPTION_KEY = getDomainSecret('TOTP_ENCRYPTION_KEY', 'totp');
export const HMAC_SHARED_SECRET = getDomainSecret('HMAC_SHARED_SECRET', 'hmac-request-signing-v2');
export const BLIND_INDEX_SECRET = getDomainSecret('BLIND_INDEX_SECRET', 'pdp-blind-index-v2');
export const CERTIFICATE_SECRET_KEY = getDomainSecret('CERTIFICATE_SECRET_KEY', 'certificate-hmac-v2');
export const ID_CARD_SECRET_KEY = getDomainSecret('ID_CARD_SECRET_KEY', 'rolling-id-qr-v2');
export const PQC_MASTER_SEED = getDomainSecret('PQC_MASTER_SEED', 'pqc-mldsa65-v2');
export const UPLOAD_SIGNING_SECRET = getDomainSecret('UPLOAD_SIGNING_SECRET', 'upload-ticket-v2');
export const WHATSAPP_VERIFY_TOKEN = getOptionalSecret('WHATSAPP_VERIFY_TOKEN');
export const DEFAULT_MASTER_PIN_HASH = getOptionalSecret('DEFAULT_MASTER_PIN_HASH');
