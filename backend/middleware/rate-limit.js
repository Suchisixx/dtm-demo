// Giới hạn tốc độ đăng nhập chống tấn công dò mật khẩu (brute-force).
const rateLimit = require('express-rate-limit');

const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 phút
const LOGIN_RATE_LIMIT_MAX = 10; // tối đa 10 lần / 15 phút / IP

function createLoginRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? LOGIN_RATE_LIMIT_WINDOW_MS,
    limit: options.limit ?? LOGIN_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    skip: options.skip ?? (() => process.env.NODE_ENV === 'test'),
    message: {
      error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 15 phút.',
    },
  });
}

function resolveTrustProxy(rawValue = process.env.TRUST_PROXY) {
  if (rawValue === undefined || rawValue === null) return undefined;
  const normalized = String(rawValue).trim();
  if (!normalized || normalized.toLowerCase() === 'false' || normalized === '0') {
    return undefined;
  }
  if (normalized.toLowerCase() === 'true') {
    return true;
  }
  if (/^\d+$/.test(normalized)) {
    return parseInt(normalized, 10);
  }
  return normalized;
}

module.exports = {
  LOGIN_RATE_LIMIT_WINDOW_MS,
  LOGIN_RATE_LIMIT_MAX,
  createLoginRateLimiter,
  resolveTrustProxy,
};
