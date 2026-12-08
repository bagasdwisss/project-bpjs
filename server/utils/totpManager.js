// server/utils/totpManager.js - RFC 6238 TOTP MFA Engine with AES-256-GCM Encryption & Replay Protection
import crypto from 'crypto';
import QRCode from 'qrcode';
import { TOTP_ENCRYPTION_KEY } from '../config/secrets.js';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_ISSUER = 'Intelly BPJSTK';

function getEncryptionKeyBuffer() {
  return crypto.createHash('sha256').update(TOTP_ENCRYPTION_KEY, 'utf8').digest();
}

/**
 * RFC 4648 Base32 encode (without padding)
 */
export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/**
 * RFC 4648 Base32 decode
 */
export function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/=+$/g, '').replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];

  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Generates a cryptographically strong 160-bit Base32 TOTP secret
 */
export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

/**
 * Encrypts a Base32 TOTP secret with AES-256-GCM before storing in PostgreSQL
 */
export function encryptTotpSecret(base32Secret) {
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(base32Secret), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a stored AES-256-GCM TOTP secret
 */
export function decryptTotpSecret(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;

  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKeyBuffer();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Computes RFC 6238 / RFC 4226 6-digit TOTP code for a given counter step
 */
export function generateTotpCodeForStep(base32Secret, step) {
  const key = base32Decode(base32Secret);
  const counterBuf = Buffer.alloc(8);
  const bigStep = BigInt(step);
  counterBuf.writeBigUInt64BE(bigStep, 0);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

export function generateTotpCode(base32Secret, timestampMs = Date.now(), stepOffset = 0) {
  const step = Math.floor(timestampMs / 1000 / TOTP_PERIOD_SECONDS) + stepOffset;
  return generateTotpCodeForStep(base32Secret, step);
}

/**
 * Verifies a 6-digit TOTP code with ±1 window tolerance and replay protection
 */
export function verifyTotpCode(base32Secret, inputCode, options = {}) {
  const window = options.window ?? 1;
  const lastUsedStep = options.lastUsedStep !== null && options.lastUsedStep !== undefined
    ? Number(options.lastUsedStep)
    : null;
  const nowMs = options.timestampMs ?? Date.now();

  const sanitized = String(inputCode || '').replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(sanitized)) {
    return { valid: false, reason: 'INVALID_FORMAT' };
  }

  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  const inputBuf = Buffer.from(sanitized, 'utf8');

  for (let offset = -window; offset <= window; offset++) {
    const candidateStep = currentStep + offset;
    const expectedCode = generateTotpCodeForStep(base32Secret, candidateStep);
    const expectedBuf = Buffer.from(expectedCode, 'utf8');

    if (crypto.timingSafeEqual(inputBuf, expectedBuf)) {
      if (lastUsedStep !== null && candidateStep <= lastUsedStep) {
        return { valid: false, replayed: true, reason: 'CODE_ALREADY_USED' };
      }
      return { valid: true, step: candidateStep };
    }
  }

  return { valid: false, reason: 'MISMATCH' };
}

/**
 * Builds standard otpauth:// URI for Google Authenticator / Authy / Microsoft Authenticator
 */
export function buildOtpAuthUri({ uniqueId, secret, issuer = TOTP_ISSUER }) {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(String(uniqueId || 'USER').trim())}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS)
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export async function generateTotpQrDataUrl(otpauthUrl) {
  return QRCode.toDataURL(otpauthUrl, {
    width: 240,
    margin: 2,
    color: {
      dark: '#09090B',
      light: '#FFFFFF'
    }
  });
}

function hashRecoveryCode(code) {
  const normalized = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHmac('sha256', TOTP_ENCRYPTION_KEY).update(`rc:${normalized}`).digest('hex');
}

/**
 * Generates 8 single-use recovery codes (plaintext returned once to user, hashed stored in DB)
 */
export function generateRecoveryCodes(count = 8) {
  const plaintextCodes = [];
  const hashedCodes = [];

  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plaintextCodes.push(formatted);
    hashedCodes.push(hashRecoveryCode(formatted));
  }

  return { plaintextCodes, hashedCodes };
}

/**
 * Constant-time checks and consumes a single-use recovery code
 */
export function consumeRecoveryCode(storedHashedCodes = [], inputCode = '') {
  const list = Array.isArray(storedHashedCodes) ? storedHashedCodes : [];
  if (!inputCode || list.length === 0) {
    return { valid: false, remainingHashes: list };
  }

  const candidateHash = hashRecoveryCode(inputCode);
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  let matchedIndex = -1;

  for (let i = 0; i < list.length; i++) {
    try {
      const targetBuf = Buffer.from(String(list[i] || ''), 'hex');
      if (targetBuf.length === candidateBuf.length && crypto.timingSafeEqual(candidateBuf, targetBuf)) {
        matchedIndex = i;
      }
    } catch {
      // ignore malformed entry
    }
  }

  if (matchedIndex === -1) {
    return { valid: false, remainingHashes: list };
  }

  const remainingHashes = list.filter((_, idx) => idx !== matchedIndex);
  return { valid: true, remainingHashes };
}

export function isMfaRequiredRole(user) {
  if (!user) return false;
  const roleId = Number(user.role_id);
  const roleName = String(user.role_name || user.role || '').toLowerCase();
  return roleId === 3 || roleId === 2 || roleName === 'administrator' || roleName === 'koordinator';
}
