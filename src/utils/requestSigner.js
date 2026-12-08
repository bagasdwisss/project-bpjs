// src/utils/requestSigner.js - Session-Bound Time-Stamped HMAC Request Signing (Zero Hardcoded Secret)
import { getAuthoritativeTime } from './trueTime.js';
import { getAccessToken } from '../services/tokenStore.js';

/**
 * Generate random cryptographically secure nonce
 */
export const generateNonce = () => {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
};

/**
 * Sign critical request payload using HMAC-SHA256 bound to the ephemeral in-memory access token.
 * No static secret is ever embedded in client-side JavaScript.
 */
export const signRequest = async (method, path, body = {}) => {
  const timestamp = getAuthoritativeTime().getTime();
  const nonce = generateNonce();
  const bodyStr = body ? JSON.stringify(body) : '';
  const canonicalString = `${method.toUpperCase()}:${path}:${timestamp}:${nonce}:${bodyStr}`;
  const sessionKey = getAccessToken();

  let signature = '';
  try {
    if (sessionKey && typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoder = new TextEncoder();
      const keyData = encoder.encode(sessionKey);
      const cryptoKey = await window.crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );

      const signatureBuffer = await window.crypto.subtle.sign(
        'HMAC',
        cryptoKey,
        encoder.encode(canonicalString)
      );

      const hashArray = Array.from(new Uint8Array(signatureBuffer));
      signature = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn('HMAC browser signing skipped:', err);
  }

  return {
    ...(signature ? { 'X-Signature': signature } : {}),
    'X-Timestamp': String(timestamp),
    'X-Nonce': nonce
  };
};

export default {
  signRequest,
  generateNonce
};
