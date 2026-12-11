// Lớp trung gian xác thực JWT từ HttpOnly Cookie và kiểm tra phân quyền Quản trị viên (RBAC).

const jwt = require('jsonwebtoken');
require('dotenv').config();
const {
  JWT_SECRET,
  JWT_EXPIRY,
  COOKIE_NAME,
  JWT_SLIDING_REFRESH_THRESHOLD_MS,
  ROLES,
  getSessionCookieOptions,
  getClearCookieOptions,
} = require('../utils/constants');

function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ error: 'Chưa đăng nhập! Vui lòng đăng nhập.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, username, fullName, role }

    // Gia hạn phiên trượt: nếu token hợp lệ còn dưới 6 giờ thì tự động cấp lại cookie phiên mới
    const remainingMs =
      typeof decoded.exp === 'number' ? decoded.exp * 1000 - Date.now() : Infinity;
    if (remainingMs > 0 && remainingMs < JWT_SLIDING_REFRESH_THRESHOLD_MS) {
      const refreshedToken = jwt.sign(
        {
          id: decoded.id,
          username: decoded.username,
          fullName: decoded.fullName,
          role: decoded.role,
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRY }
      );
      res.cookie(COOKIE_NAME, refreshedToken, getSessionCookieOptions());
    }

    next();
  } catch (error) {
    res.clearCookie(COOKIE_NAME, getClearCookieOptions());
    return res
      .status(401)
      .json({ error: 'Phiên làm việc hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.' });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== ROLES.ADMIN) {
      return res
        .status(403)
        .json({ error: 'Quyền truy cập bị từ chối! Bạn không có quyền Quản trị.' });
    }
    next();
  });
}

module.exports = {
  requireAuth,
  requireAdmin,
};
