// Lớp trung gian chống CSRF bằng cách kiểm tra header Origin cho các yêu cầu ghi dữ liệu (/api/*).

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const DEV_ALLOWED_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function normalizeOrigin(origin) {
  if (typeof origin !== 'string') return '';
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

function buildAllowedOrigins(req) {
  const allowed = new Set();
  const host = req.get('host');
  if (host) {
    allowed.add(normalizeOrigin(`${req.protocol}://${host}`));
  }

  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
  configured.forEach((item) => allowed.add(item));

  if (process.env.NODE_ENV !== 'production') {
    DEV_ALLOWED_ORIGINS.forEach((item) => allowed.add(normalizeOrigin(item)));
  }

  return allowed;
}

function requireSameOrigin(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const rawOrigin = req.get('origin');
  if (!rawOrigin) {
    // Cho qua khi không có Origin (curl, bài kiểm thử tự động, gọi từ tiến trình máy chủ)
    return next();
  }

  const normalizedOrigin = normalizeOrigin(rawOrigin);
  const allowedOrigins = buildAllowedOrigins(req);

  if (!allowedOrigins.has(normalizedOrigin)) {
    return res.status(403).json({
      error: 'Yêu cầu bị từ chối: nguồn gửi không hợp lệ.',
    });
  }

  return next();
}

module.exports = {
  requireSameOrigin,
  buildAllowedOrigins,
  normalizeOrigin,
};
