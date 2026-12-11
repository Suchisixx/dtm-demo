// Tuyến API Thông báo cập nhật pháp lý và quản lý trạng thái đọc theo từng tài khoản.

const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const logger = require('../utils/logger');
const {
  demThongBaoChuaDoc,
  layDanhSachThongBao,
  layChiTietThongBao,
  capNhatTrangThaiDoc,
  danhDauTatCaDaDoc,
} = require('../services/thong-bao-phap-ly-service');

router.use(requireAuth);

// GET /api/thong-bao — Lấy danh sách thông báo pháp lý theo bộ lọc (tat_ca | chua_doc | da_doc)
router.get('/', async (req, res) => {
  try {
    const boLoc = ['tat_ca', 'chua_doc', 'da_doc'].includes(req.query.bo_loc)
      ? req.query.bo_loc
      : 'tat_ca';
    const trang = parseInt(req.query.trang, 10) || 1;
    const gioiHan = parseInt(req.query.gioi_han, 10) || 20;

    const ketQua = await layDanhSachThongBao({
      db,
      maNguoiDung: req.user.id,
      vaiTro: req.user.role,
      boLoc,
      trang,
      gioiHan,
    });

    return res.json(ketQua);
  } catch (loi) {
    logger.error('Lỗi GET /api/thong-bao:', loi);
    return res.status(500).json({ error: 'Không thể tải danh sách thông báo pháp lý.' });
  }
});

// GET /api/thong-bao/chua-doc — Lấy số lượng thông báo chưa đọc của người dùng hiện tại
router.get('/chua-doc', async (req, res) => {
  try {
    const soLuongChuaDoc = await demThongBaoChuaDoc({
      db,
      maNguoiDung: req.user.id,
      vaiTro: req.user.role,
    });
    return res.json({ soLuongChuaDoc });
  } catch (loi) {
    logger.error('Lỗi GET /api/thong-bao/chua-doc:', loi);
    return res.status(500).json({ error: 'Không thể tải số lượng thông báo chưa đọc.' });
  }
});

// POST /api/thong-bao/danh-dau-tat-ca-da-doc — Đánh dấu toàn bộ thông báo thuộc phạm vi quyền là đã đọc
router.post('/danh-dau-tat-ca-da-doc', async (req, res) => {
  try {
    const ketQua = await danhDauTatCaDaDoc({
      db,
      maNguoiDung: req.user.id,
      vaiTro: req.user.role,
    });
    return res.json({
      thanhCong: true,
      ...ketQua,
      message: 'Đã đánh dấu tất cả thông báo là đã đọc.',
    });
  } catch (loi) {
    logger.error('Lỗi POST /api/thong-bao/danh-dau-tat-ca-da-doc:', loi);
    return res.status(500).json({ error: 'Không thể cập nhật trạng thái đọc.' });
  }
});

// GET /api/thong-bao/:id — Xem chi tiết 1 thông báo pháp lý
router.get('/:id', async (req, res) => {
  try {
    const thongBao = await layChiTietThongBao({
      db,
      maThongBao: req.params.id,
      maNguoiDung: req.user.id,
      vaiTro: req.user.role,
    });
    return res.json({ thongBao });
  } catch (loi) {
    const maTrangThai = loi.maTrangThai || 500;
    if (maTrangThai >= 500) logger.error('Lỗi GET /api/thong-bao/:id:', loi);
    return res.status(maTrangThai).json({
      error: maTrangThai >= 500 ? 'Không thể tải chi tiết thông báo.' : loi.message,
    });
  }
});

// PATCH /api/thong-bao/:id/trang-thai-doc — Đánh dấu đã đọc hoặc chưa đọc cho 1 thông báo
router.patch('/:id/trang-thai-doc', async (req, res) => {
  try {
    const { daDoc } = req.body || {};
    if (typeof daDoc !== 'boolean') {
      return res
        .status(400)
        .json({ error: 'Trường daDoc phải là kiểu boolean (true hoặc false).' });
    }

    const ketQua = await capNhatTrangThaiDoc({
      db,
      maThongBao: req.params.id,
      maNguoiDung: req.user.id,
      vaiTro: req.user.role,
      daDoc,
    });

    return res.json({
      thanhCong: true,
      ...ketQua,
    });
  } catch (loi) {
    const maTrangThai = loi.maTrangThai || 500;
    if (maTrangThai >= 500) logger.error('Lỗi PATCH /api/thong-bao/:id/trang-thai-doc:', loi);
    return res.status(maTrangThai).json({
      error: maTrangThai >= 500 ? 'Không thể cập nhật trạng thái đọc thông báo.' : loi.message,
    });
  }
});

module.exports = router;
