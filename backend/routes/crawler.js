const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { runCrawler, getCrawlerRunningState } = require('../utils/crawler');
const { requireAdmin } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');
const logger = require('../utils/logger');
const { CRAWLER_SETTING_KEY, ACTIONS } = require('../utils/constants');
const { isVietnamesePhysicalSchema } = require('../services/repository-shared');

// 1. GET settings — xem trạng thái thu thập tự động
router.get('/settings', requireAdmin, async (req, res) => {
  try {
    const settingRes = await db.query('SELECT value FROM system_settings WHERE key = $1', [CRAWLER_SETTING_KEY]);
    const isEnabled = settingRes.rowCount > 0 && settingRes.rows[0].value === 'true';
    return res.json({
      success: true,
      autoCrawlEnabled: isEnabled,
      isRunning: getCrawlerRunningState(),
    });
  } catch (err) {
    logger.error('Lỗi khi lấy cấu hình crawler:', err);
    return res.status(500).json({ error: 'Không thể lấy cấu hình từ cơ sở dữ liệu.' });
  }
});

// 2. POST settings — bật/tắt thu thập tự động
router.post('/settings', requireAdmin, async (req, res) => {
  const { enabled } = req.body;

  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'Dữ liệu enabled không hợp lệ. Phải là true hoặc false.' });
  }

  try {
    const val = enabled ? 'true' : 'false';
    const useViSchema = await isVietnamesePhysicalSchema(db);
    if (useViSchema) {
      await db.query(
        `INSERT INTO cai_dat_he_thong (khoa, gia_tri)
         VALUES ($1, $2)
         ON CONFLICT (khoa) DO UPDATE SET gia_tri = EXCLUDED.gia_tri`,
        [CRAWLER_SETTING_KEY, val]
      );
    } else {
      await db.query(
        `INSERT INTO system_settings (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [CRAWLER_SETTING_KEY, val]
      );
    }

    await logAudit(req.user.id, ACTIONS.UPDATE_CRAWLER_SETTINGS, req, {
      auto_crawl_enabled: enabled,
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Đã ${enabled ? 'BẬT' : 'TẮT'} tính năng tự động cập nhật văn bản pháp lý định kỳ.`,
    });
  } catch (err) {
    logger.error('Lỗi khi cập nhật cấu hình crawler:', err);
    return res.status(500).json({ error: 'Không thể lưu cấu hình mới.' });
  }
});

// 3. POST run — chạy trình thu thập văn bản thủ công ngay lập tức
router.post('/run', requireAdmin, async (req, res) => {
  if (getCrawlerRunningState()) {
    return res.status(409).json({
      error: 'Hệ thống đang thực hiện một tiến trình đồng bộ dữ liệu pháp lý khác. Vui lòng đợi hoàn tất!',
    });
  }

  try {
    logger.info(`[Admin Manual Trigger] Admin ${req.user.fullName} kích hoạt cập nhật thủ công.`);

    const result = await runCrawler(req.user.id);
    const sec = (result.durationMs / 1000).toFixed(2);

    await logAudit(req.user.id, ACTIONS.TRIGGER_MANUAL_CRAWL, req, {
      createdCount: result.createdCount,
      updatedCount: result.updatedCount,
      expiredUpdatedCount: result.expiredUpdatedCount,
      protectedVerifiedCount: result.protectedVerifiedCount || 0,
    }).catch(() => {});

    return res.json({
      success: true,
      ...result,
      stats: result,
      message: `Hoàn tất kiểm tra ${result.totalSitemapUrls} liên kết (${result.totalMainDocs} văn bản gốc) trong ${sec} giây: Đưa vào hàng đợi duyệt ${result.createdCount}, Ghi nhận cập nhật ${result.updatedCount}, Cảnh báo hết hiệu lực ${result.expiredUpdatedCount || 0}, Bỏ qua không đổi ${result.skippedExistingCount}.`,
    });
  } catch (err) {
    if (err.message === 'CRAWLER_BUSY') {
      return res.status(409).json({
        error: 'Quá trình đồng bộ dữ liệu pháp lý đang được thực hiện. Vui lòng đợi hoàn tất.',
      });
    }
    logger.error('Lỗi trong quá trình quét thủ công:', err);
    return res.status(500).json({ error: 'Không thể hoàn tất quá trình đồng bộ dữ liệu pháp lý. Vui lòng thử lại sau.' });
  }
});

// 4. GET history — xem lịch sử cập nhật văn bản
router.get('/history', requireAdmin, async (req, res) => {
  try {
    const historyRes = await db.query(`
      SELECT h.id, h.law_id, h.action, h.updated_at, h.description, u.full_name as updated_by_name
      FROM law_update_history h
      LEFT JOIN users u ON h.updated_by = u.id
      ORDER BY h.updated_at DESC
      LIMIT 100
    `);

    return res.json({
      success: true,
      history: historyRes.rows,
    });
  } catch (err) {
    logger.error('Lỗi lấy lịch sử cập nhật:', err);
    return res.status(500).json({ error: 'Không thể lấy danh sách lịch sử cập nhật.' });
  }
});

module.exports = router;
