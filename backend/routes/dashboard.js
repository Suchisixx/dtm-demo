// Tuyến API tổng hợp số liệu thống kê và chỉ số giám sát cho Bảng điều khiển (Dashboard).

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');
const logger = require('../utils/logger');
const { getDashboardStats } = require('../services/dashboard-service');
const { parsePositiveInt, sendValidationError } = require('../utils/validation');

// GET /api/dashboard/stats — tổng hợp số liệu cho bảng điều khiển
router.get('/stats', requireAuth, async (req, res) => {
  const userId = req.user.id;
  const isAdmin = req.user.role === ROLES.ADMIN;
  let filterUserId = null;
  if (isAdmin && req.query.user_id && req.query.user_id !== 'all') {
    filterUserId = parsePositiveInt(req.query.user_id);
    if (!filterUserId) {
      return sendValidationError(
        res,
        'Mã nhân viên lọc không hợp lệ.',
        { user_id: 'Mã nhân viên phải là số nguyên dương.' },
        400
      );
    }
  }

  try {
    const stats = await getDashboardStats({ userId, isAdmin, filterUserId });
    return res.json(stats);
  } catch (error) {
    logger.error('Lỗi tải số liệu Dashboard:', error);
    return res.status(500).json({ error: 'Không thể tải dữ liệu thống kê Bảng điều khiển!' });
  }
});

module.exports = router;
