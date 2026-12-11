// Tuyến API xác thực người dùng: đăng nhập, đăng xuất và kiểm tra phiên làm việc qua HttpOnly Cookie.

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { logAudit } = require('../utils/audit');
const logger = require('../utils/logger');
const {
  JWT_SECRET,
  JWT_EXPIRY,
  COOKIE_NAME,
  getSessionCookieOptions,
  getClearCookieOptions,
  ACTIONS,
} = require('../utils/constants');
const { sendValidationError, isNonEmptyString } = require('../utils/validation');
require('dotenv').config();

// POST /api/auth/login — đăng nhập
router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  const fieldErrors = {};
  if (!isNonEmptyString(username)) {
    fieldErrors.username = 'Vui lòng nhập tên đăng nhập.';
  }
  if (!isNonEmptyString(password)) {
    fieldErrors.password = 'Vui lòng nhập mật khẩu.';
  }
  if (Object.keys(fieldErrors).length > 0) {
    return sendValidationError(
      res,
      'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu!',
      fieldErrors,
      400
    );
  }

  try {
    const userRes = await db.query('SELECT * FROM users WHERE username = $1', [
      username.toLowerCase().trim(),
    ]);

    if (userRes.rowCount === 0) {
      await logAudit(null, ACTIONS.LOGIN_FAILED, req, { username });
      return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác!' });
    }

    const user = userRes.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      await logAudit(user.id, ACTIONS.LOGIN_FAILED, req, { username });
      return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác!' });
    }

    // Tạo JWT Token
    const payload = {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRY });

    // Gửi JWT qua cookie HttpOnly + SameSite=Lax (hiệu lực 24 giờ) để chống XSS/CSRF
    res.cookie(COOKIE_NAME, token, getSessionCookieOptions());

    await logAudit(user.id, ACTIONS.LOGIN, req);

    return res.json({
      success: true,
      message: 'Đăng nhập thành công!',
      user: {
        id: user.id,
        username: user.username,
        fullName: user.full_name,
        role: user.role,
      },
    });
  } catch (error) {
    logger.error('Lỗi API Login:', error);
    return res.status(500).json({ error: 'Đã xảy ra lỗi trên hệ thống!' });
  }
});

// POST /api/auth/logout — đăng xuất
router.post('/logout', async (req, res) => {
  const token = req.cookies[COOKIE_NAME];
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      await logAudit(decoded.id, ACTIONS.LOGOUT, req);
    } catch (e) {
      // Bỏ qua lỗi khi xóa cookie phiên
    }
  }
  res.clearCookie(COOKIE_NAME, getClearCookieOptions());
  return res.json({ message: 'Đăng xuất thành công!' });
});

// GET /api/auth/me — lấy thông tin phiên hiện tại
router.get('/me', async (req, res) => {
  const token = req.cookies[COOKIE_NAME];

  if (!token) {
    return res.json({ loggedIn: false });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return res.json({
      loggedIn: true,
      user: decoded,
    });
  } catch (error) {
    res.clearCookie(COOKIE_NAME, getClearCookieOptions());
    return res.json({ loggedIn: false });
  }
});

module.exports = router;
