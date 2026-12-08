// src/services/tokenStore.js
// Pure In-Memory Access Token & User Session Store (ZERO localStorage / sessionStorage token persistence).
// Short-lived (15m) access tokens live strictly in JS closure memory;
// long-lived refresh tokens live exclusively in HttpOnly; Secure; SameSite=Strict cookies managed by the backend.

let memoryAccessToken = null;
let memoryUser = null;

// Actively scrub any legacy tokens left in localStorage from older app versions
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem('token');
    window.localStorage.removeItem('user');
  } catch {
    // Ignore restricted storage environments
  }
}

export function getAccessToken() {
  return memoryAccessToken;
}

export function setAccessToken(token) {
  memoryAccessToken = typeof token === 'string' && token.length > 0 ? token : null;
}

export function getMemoryUser() {
  return memoryUser;
}

export function setMemoryUser(user) {
  memoryUser = user && typeof user === 'object' ? user : null;
}

export function clearMemoryAuth() {
  memoryAccessToken = null;
  memoryUser = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('token');
      window.localStorage.removeItem('user');
      window.localStorage.removeItem('last_active_time');
      window.sessionStorage.removeItem('bpjs_cached_coordinator');
    } catch {
      // Ignore storage cleanup errors
    }
  }
}
