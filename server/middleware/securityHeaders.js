// server/middleware/securityHeaders.js - Enterprise HTTP Header Hardening (Strict CSP without unsafe-inline/unsafe-eval)
export const securityHeadersMiddleware = (req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

  // 1. Strict Content Security Policy (Zero 'unsafe-inline', zero 'unsafe-eval')
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "media-src 'self' blob:",
    "connect-src 'self' https://nominatim.openstreetmap.org https://fonts.googleapis.com https://fonts.gstatic.com",
    "object-src 'none'",
    "frame-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProd ? ['upgrade-insecure-requests'] : []),
    'report-uri /api/security/csp-report'
  ];

  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

  // 2. Strict Permissions-Policy (Restricting device hardware APIs to same-origin explicitly)
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), display-capture=(self)'
  );

  // 3. MIME Sniffing Protection
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // 4. Clickjacking Prevention
  res.setHeader('X-Frame-Options', 'DENY');

  // 5. Strict Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // 6. Strict-Transport-Security (HSTS: 1 Year, includes subdomains + preload)
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  // 7. Cross-Origin Protections
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');

  next();
};

export default securityHeadersMiddleware;
