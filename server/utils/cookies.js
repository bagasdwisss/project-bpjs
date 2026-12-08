// server/utils/cookies.js - Secure HttpOnly; Secure; SameSite=Strict Cookie Helpers
export const REFRESH_COOKIE_NAME = 'bpjstk_rt';
export const REFRESH_COOKIE_PATH = '/api/auth';
export const REFRESH_COOKIE_MAX_AGE_SEC = 7 * 24 * 60 * 60; // 7 days

/**
 * Parses Cookie request header safely into a key-value map
 */
export function parseCookies(req) {
  const header = req?.headers?.cookie;
  if (!header || typeof header !== 'string') return {};

  const out = {};
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

/**
 * Serializes and sets the HttpOnly; Secure; SameSite=Strict refresh token cookie
 */
export function setRefreshCookie(res, tokenValue, maxAgeSec = REFRESH_COOKIE_MAX_AGE_SEC) {
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(tokenValue)}`,
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
    `Path=${REFRESH_COOKIE_PATH}`,
    `Max-Age=${maxAgeSec}`
  ];
  res.append('Set-Cookie', parts.join('; '));
}

/**
 * Expires and clears the refresh token cookie immediately
 */
export function clearRefreshCookie(res) {
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
    `Path=${REFRESH_COOKIE_PATH}`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ];
  res.append('Set-Cookie', parts.join('; '));
}
