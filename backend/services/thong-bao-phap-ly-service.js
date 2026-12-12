// Dịch vụ quản lý thông báo cập nhật pháp lý và trạng thái đã đọc theo từng người dùng.

const crypto = require('crypto');
const coSoDuLieuMacDinh = require('../config/db');
const { ROLES } = require('../utils/constants');

const CAC_LOAI_THAY_DOI_HOP_LE = new Set([
  'van_ban_moi',
  'sua_doi_bo_sung',
  'thay_the_van_ban',
  'cap_nhat_du_lieu',
]);

const CAC_TRANG_THAI_XAC_MINH_HOP_LE = new Set(['da_xac_minh', 'cho_xac_minh']);

const CAC_DOI_TUONG_NHAN_HOP_LE = new Set(['tat_ca', 'quan_tri']);

function chuanHoaChuoi(giaTri) {
  if (giaTri === null || giaTri === undefined) return '';
  return String(giaTri).replace(/\s+/g, ' ').trim();
}

function chuanHoaDanhSachDieuKhoan(dieuKhoan) {
  if (!dieuKhoan) return [];
  if (typeof dieuKhoan === 'string') {
    try {
      const ketQua = JSON.parse(dieuKhoan);
      return Array.isArray(ketQua) ? ketQua : [];
    } catch {
      return [chuanHoaChuoi(dieuKhoan)];
    }
  }
  return Array.isArray(dieuKhoan) ? dieuKhoan : [];
}

/**
 * Tạo mã băm SHA-256 cho nội dung pháp lý thực tế của văn bản.
 * Tuyệt đối bỏ qua ngày sửa đổi sitemap (lastmod / last_crawled_mod) để tránh tạo thông báo giả.
 */
function taoMaBamNoiDungVanBan(duLieuVanBan = {}) {
  const dieuKhoanChuanHoa = chuanHoaDanhSachDieuKhoan(duLieuVanBan.dieu_khoang).map((muc) => {
    if (typeof muc === 'string') return chuanHoaChuoi(muc);
    if (muc && typeof muc === 'object') {
      return {
        tieu_de: chuanHoaChuoi(muc.tieu_de || muc.title),
        noi_dung: chuanHoaChuoi(muc.noi_dung || muc.content || muc.mo_ta),
      };
    }
    return '';
  });

  const duLieuChuanHoa = {
    so: chuanHoaChuoi(duLieuVanBan.so),
    ten: chuanHoaChuoi(duLieuVanBan.ten),
    loai: chuanHoaChuoi(duLieuVanBan.type || duLieuVanBan.loai),
    hieu_luc: chuanHoaChuoi(duLieuVanBan.hieuluc || duLieuVanBan.hieu_luc),
    trang_thai: chuanHoaChuoi(duLieuVanBan.status || duLieuVanBan.trang_thai).toLowerCase(),
    mo_ta: chuanHoaChuoi(duLieuVanBan.mo_ta),
    dieu_khoang: dieuKhoanChuanHoa,
  };

  return crypto.createHash('sha256').update(JSON.stringify(duLieuChuanHoa)).digest('hex');
}

function xacDinhDoiTuongDuocXem(vaiTro) {
  return vaiTro === ROLES.ADMIN ? ['tat_ca', 'quan_tri'] : ['tat_ca'];
}

const TU_DIEN_MA_KY_THUAT_TIENG_VIET = {
  CLASSIFICATION_THRESHOLD: 'ngưỡng phân loại hồ sơ',
  CLASSIFICATION_RULE: 'quy tắc phân loại',
  QCVN_THRESHOLD: 'ngưỡng quy chuẩn QCVN',
  NEEDS_LEGAL_VERIFICATION: 'cần xác minh pháp lý',
  PENDING_REVIEW: 'chờ duyệt',
  EXTRACTED: 'đã trích xuất',
  VERIFIED: 'đã xác minh',
  PUBLISHED: 'đã công bố',
  REJECTED: 'đã từ chối',
  INDUSTRY: 'danh mục ngành nghề',
  DRAFT: 'bản nháp',
  QCVN: 'quy chuẩn QCVN',
  LAW: 'văn bản pháp luật',
};

function vietHoaMaKyThuat(vanBan) {
  if (!vanBan) return '';
  let ketQua = String(vanBan);
  for (const [ma, nhan] of Object.entries(TU_DIEN_MA_KY_THUAT_TIENG_VIET)) {
    const bieuThuc = new RegExp(`\\b${ma}\\b`, 'g');
    ketQua = ketQua.replace(bieuThuc, nhan);
  }
  return ketQua;
}

function dinhDangNoiDungChiTiet(giaTri, moTaDuPhong = '') {
  if (giaTri === null || giaTri === undefined) return vietHoaMaKyThuat(moTaDuPhong || '');
  if (typeof giaTri === 'string') {
    const daCat = giaTri.trim();
    if (!daCat || daCat === '[object Object]') return vietHoaMaKyThuat(moTaDuPhong || '');
    return vietHoaMaKyThuat(daCat);
  }
  if (Array.isArray(giaTri)) {
    const danhSach = giaTri.map((muc) => dinhDangNoiDungChiTiet(muc, '')).filter(Boolean);
    return danhSach.length ? danhSach.join('\n') : moTaDuPhong || '';
  }
  if (typeof giaTri === 'object') {
    const uuTien = [
      'summary',
      'tomTat',
      'moTa',
      'description',
      'message',
      'note',
      'ghiChu',
      'detail',
      'chiTiet',
    ];
    const cacDong = [];
    for (const khoa of uuTien) {
      if (
        giaTri[khoa] !== undefined &&
        giaTri[khoa] !== null &&
        String(giaTri[khoa]).trim() !== ''
      ) {
        cacDong.push(dinhDangNoiDungChiTiet(giaTri[khoa], ''));
      }
    }
    if (cacDong.length === 0) {
      for (const [k, v] of Object.entries(giaTri)) {
        if (v === undefined || v === null || v === '') continue;
        const giaTriChuoi = typeof v === 'object' ? JSON.stringify(v) : String(v);
        cacDong.push(`${k}: ${giaTriChuoi}`);
      }
    }
    const gop = cacDong.filter(Boolean).join('\n');
    return gop || moTaDuPhong || '';
  }
  return String(giaTri).trim() || moTaDuPhong || '';
}

function chuyenDongThongBao(dong) {
  if (!dong) return null;
  const moTa = vietHoaMaKyThuat(dong.mo_ta_ngan || '');
  return {
    maThongBao: Number(dong.ma_tbpl),
    khoaChongTrung: dong.khoa_chong_trung,
    loaiThayDoi: dong.loai_thay_doi,
    trangThaiXacMinh: dong.trang_thai_xac_minh,
    doiTuongNhan: dong.doi_tuong_nhan,
    tieuDe: vietHoaMaKyThuat(dong.tieu_de),
    moTaNgan: moTa,
    noiDungChiTiet: dinhDangNoiDungChiTiet(dong.noi_dung_chi_tiet, moTa),
    maLuat: dong.ma_luat || null,
    maQcvn: dong.ma_qcvn || null,
    soHieuVanBan: dong.so_hieu_van_ban || null,
    tenVanBanLienQuan: dong.ten_van_ban_lien_quan || null,
    lienKetVanBanGoc: dong.lien_ket_van_ban_goc || null,
    suKienNguon: dong.su_kien_nguon || null,
    phatHienLuc: dong.phat_hien_luc,
    congBoLuc: dong.cong_bo_luc || null,
    daDoc: Boolean(dong.da_doc),
    docLuc: dong.doc_luc || null,
  };
}

/**
 * Tạo mới thông báo pháp lý theo cơ chế chống trùng (idempotent qua khoa_chong_trung).
 */
async function taoThongBaoPhapLy({
  db = coSoDuLieuMacDinh,
  khoaChongTrung,
  loaiThayDoi,
  trangThaiXacMinh = 'da_xac_minh',
  doiTuongNhan = 'tat_ca',
  tieuDe,
  moTaNgan,
  noiDungChiTiet = null,
  maLuat = null,
  maQcvn = null,
  soHieuVanBan = null,
  tenVanBanLienQuan = null,
  lienKetVanBanGoc = null,
  suKienNguon = null,
  maBamNoiDung = null,
  nguoiTao = null,
} = {}) {
  const khoa = chuanHoaChuoi(khoaChongTrung);
  if (!khoa) throw new Error('THIEU_KHOA_CHONG_TRUNG');
  if (!CAC_LOAI_THAY_DOI_HOP_LE.has(loaiThayDoi)) throw new Error('LOAI_THAY_DOI_KHONG_HOP_LE');
  if (!CAC_TRANG_THAI_XAC_MINH_HOP_LE.has(trangThaiXacMinh))
    throw new Error('TRANG_THAI_XAC_MINH_KHONG_HOP_LE');
  if (!CAC_DOI_TUONG_NHAN_HOP_LE.has(doiTuongNhan)) throw new Error('DOI_TUONG_NHAN_KHONG_HOP_LE');

  const tieuDeSach = vietHoaMaKyThuat(chuanHoaChuoi(tieuDe)).slice(0, 300);
  const moTaSach = vietHoaMaKyThuat(chuanHoaChuoi(moTaNgan));
  if (!tieuDeSach || !moTaSach) throw new Error('THIEU_NOI_DUNG_THONG_BAO');

  const thoiDiemCongBo = trangThaiXacMinh === 'da_xac_minh' ? new Date() : null;

  const ketQua = await db.query(
    `INSERT INTO thong_bao_phap_ly (
       khoa_chong_trung, loai_thay_doi, trang_thai_xac_minh, doi_tuong_nhan,
       tieu_de, mo_ta_ngan, noi_dung_chi_tiet, ma_luat, ma_qcvn,
       so_hieu_van_ban, ten_van_ban_lien_quan, lien_ket_van_ban_goc,
       su_kien_nguon, ma_bam_noi_dung, cong_bo_luc, nguoi_tao
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     ON CONFLICT (khoa_chong_trung) DO NOTHING
     RETURNING *`,
    [
      khoa,
      loaiThayDoi,
      trangThaiXacMinh,
      doiTuongNhan,
      tieuDeSach,
      moTaSach,
      dinhDangNoiDungChiTiet(noiDungChiTiet, moTaSach),
      maLuat || null,
      maQcvn || null,
      soHieuVanBan ? String(soHieuVanBan).trim().slice(0, 120) : null,
      tenVanBanLienQuan ? String(tenVanBanLienQuan).trim().slice(0, 350) : null,
      lienKetVanBanGoc ? String(lienKetVanBanGoc).trim() : null,
      suKienNguon ? String(suKienNguon).trim().slice(0, 60) : null,
      maBamNoiDung ? String(maBamNoiDung).trim().slice(0, 64) : null,
      thoiDiemCongBo,
      Number.isInteger(nguoiTao) ? nguoiTao : null,
    ]
  );

  return {
    daTaoMoi: Boolean(ketQua.rows && ketQua.rows.length > 0),
    thongBao: ketQua.rows?.[0] ? chuyenDongThongBao({ ...ketQua.rows[0], da_doc: false }) : null,
  };
}

/**
 * Đếm số lượng thông báo chưa đọc của riêng người dùng hiện tại.
 */
async function demThongBaoChuaDoc({ db = coSoDuLieuMacDinh, maNguoiDung, vaiTro } = {}) {
  const danhSachDoiTuong = xacDinhDoiTuongDuocXem(vaiTro);
  const ketQua = await db.query(
    `SELECT COUNT(*)::int AS so_luong_chua_doc
     FROM thong_bao_phap_ly tb
     LEFT JOIN trang_thai_thong_bao_nguoi_dung tt
       ON tt.ma_tbpl = tb.ma_tbpl AND tt.ma_nguoi_dung = $1
     WHERE tb.doi_tuong_nhan = ANY($2::text[])
       AND COALESCE(tt.da_doc, FALSE) = FALSE`,
    [maNguoiDung, danhSachDoiTuong]
  );
  return Number(ketQua.rows?.[0]?.so_luong_chua_doc || 0);
}

/**
 * Lấy danh sách thông báo có lọc (tất cả / chưa đọc / đã đọc) và phân trang trong 1 truy vấn.
 */
async function layDanhSachThongBao({
  db = coSoDuLieuMacDinh,
  maNguoiDung,
  vaiTro,
  boLoc = 'tat_ca',
  trang = 1,
  gioiHan = 20,
} = {}) {
  const danhSachDoiTuong = xacDinhDoiTuongDuocXem(vaiTro);
  const trangHopLe = Math.max(1, parseInt(trang, 10) || 1);
  const gioiHanHopLe = Math.min(50, Math.max(1, parseInt(gioiHan, 10) || 20));
  const viTriBatDau = (trangHopLe - 1) * gioiHanHopLe;

  let dieuKienDoc = '';
  if (boLoc === 'chua_doc') {
    dieuKienDoc = 'AND COALESCE(tt.da_doc, FALSE) = FALSE';
  } else if (boLoc === 'da_doc') {
    dieuKienDoc = 'AND COALESCE(tt.da_doc, FALSE) = TRUE';
  }

  const [ketQuaDem, ketQuaDanhSach, soLuongChuaDoc] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS tong_so
       FROM thong_bao_phap_ly tb
       LEFT JOIN trang_thai_thong_bao_nguoi_dung tt
         ON tt.ma_tbpl = tb.ma_tbpl AND tt.ma_nguoi_dung = $1
       WHERE tb.doi_tuong_nhan = ANY($2::text[]) ${dieuKienDoc}`,
      [maNguoiDung, danhSachDoiTuong]
    ),
    db.query(
      `SELECT tb.*,
              COALESCE(tt.da_doc, FALSE) AS da_doc,
              tt.doc_luc
       FROM thong_bao_phap_ly tb
       LEFT JOIN trang_thai_thong_bao_nguoi_dung tt
         ON tt.ma_tbpl = tb.ma_tbpl AND tt.ma_nguoi_dung = $1
       WHERE tb.doi_tuong_nhan = ANY($2::text[]) ${dieuKienDoc}
       ORDER BY tb.phat_hien_luc DESC, tb.ma_tbpl DESC
       LIMIT $3 OFFSET $4`,
      [maNguoiDung, danhSachDoiTuong, gioiHanHopLe, viTriBatDau]
    ),
    demThongBaoChuaDoc({ db, maNguoiDung, vaiTro }),
  ]);

  const tongSo = Number(ketQuaDem.rows?.[0]?.tong_so || 0);
  const tongSoTrang = Math.max(1, Math.ceil(tongSo / gioiHanHopLe));

  return {
    danhSach: (ketQuaDanhSach.rows || []).map(chuyenDongThongBao),
    soLuongChuaDoc,
    phanTrang: {
      trang: trangHopLe,
      gioiHan: gioiHanHopLe,
      tongSo,
      tongSoTrang,
    },
  };
}

/**
 * Lấy chi tiết 1 thông báo kèm kiểm tra quyền truy cập và thông tin văn bản liên quan.
 */
async function layChiTietThongBao({
  db = coSoDuLieuMacDinh,
  maThongBao,
  maNguoiDung,
  vaiTro,
} = {}) {
  const maSo = parseInt(maThongBao, 10);
  if (!Number.isInteger(maSo) || maSo <= 0) {
    const loi = new Error('Mã thông báo không hợp lệ.');
    loi.maTrangThai = 400;
    throw loi;
  }

  const ketQua = await db.query(
    `SELECT tb.*,
            COALESCE(tt.da_doc, FALSE) AS da_doc,
            tt.doc_luc,
            l.so AS luat_so_hieu,
            l.ten AS luat_ten,
            l.link AS luat_lien_ket,
            l.status AS luat_trang_thai,
            l.effective_date AS luat_ngay_hieu_luc,
            q.ten AS qcvn_ten,
            q.standard_code AS qcvn_ma_tieu_chuan
     FROM thong_bao_phap_ly tb
     LEFT JOIN trang_thai_thong_bao_nguoi_dung tt
       ON tt.ma_tbpl = tb.ma_tbpl AND tt.ma_nguoi_dung = $2
     LEFT JOIN laws l ON l.id = tb.ma_luat
     LEFT JOIN qcvns q ON q.id = tb.ma_qcvn
     WHERE tb.ma_tbpl = $1`,
    [maSo, maNguoiDung]
  );

  const dong = ketQua.rows?.[0];
  if (!dong) {
    const loi = new Error('Không tìm thấy thông báo pháp lý.');
    loi.maTrangThai = 404;
    throw loi;
  }

  const danhSachDoiTuong = xacDinhDoiTuongDuocXem(vaiTro);
  if (!danhSachDoiTuong.includes(dong.doi_tuong_nhan)) {
    const loi = new Error('Bạn không có quyền xem thông báo này.');
    loi.maTrangThai = 403;
    throw loi;
  }

  const thongBao = chuyenDongThongBao(dong);
  thongBao.vanBanLienKet = dong.ma_luat
    ? {
        loai: 'luat',
        ma: dong.ma_luat,
        soHieu: dong.luat_so_hieu || dong.so_hieu_van_ban,
        ten: dong.luat_ten || dong.ten_van_ban_lien_quan,
        lienKet: dong.luat_lien_ket || dong.lien_ket_van_ban_goc,
        trangThai: dong.luat_trang_thai || null,
        ngayHieuLuc: dong.luat_ngay_hieu_luc || null,
      }
    : dong.ma_qcvn
      ? {
          loai: 'qcvn',
          ma: dong.ma_qcvn,
          soHieu: dong.qcvn_ma_tieu_chuan || dong.so_hieu_van_ban || dong.ma_qcvn,
          ten: dong.qcvn_ten || dong.ten_van_ban_lien_quan,
          lienKet: dong.lien_ket_van_ban_goc || null,
        }
      : null;

  return thongBao;
}

/**
 * Đánh dấu đã đọc hoặc chưa đọc cho 1 thông báo của người dùng hiện tại.
 */
async function capNhatTrangThaiDoc({
  db = coSoDuLieuMacDinh,
  maThongBao,
  maNguoiDung,
  vaiTro,
  daDoc = true,
} = {}) {
  const maSo = parseInt(maThongBao, 10);
  if (!Number.isInteger(maSo) || maSo <= 0) {
    const loi = new Error('Mã thông báo không hợp lệ.');
    loi.maTrangThai = 400;
    throw loi;
  }

  const kiemTra = await db.query(
    `SELECT ma_tbpl, doi_tuong_nhan FROM thong_bao_phap_ly WHERE ma_tbpl = $1`,
    [maSo]
  );
  const dong = kiemTra.rows?.[0];
  if (!dong) {
    const loi = new Error('Không tìm thấy thông báo pháp lý.');
    loi.maTrangThai = 404;
    throw loi;
  }

  const danhSachDoiTuong = xacDinhDoiTuongDuocXem(vaiTro);
  if (!danhSachDoiTuong.includes(dong.doi_tuong_nhan)) {
    const loi = new Error('Bạn không có quyền thao tác trên thông báo này.');
    loi.maTrangThai = 403;
    throw loi;
  }

  const giaTriDoc = Boolean(daDoc);
  const thoiDiemDoc = giaTriDoc ? new Date() : null;

  await db.query(
    `INSERT INTO trang_thai_thong_bao_nguoi_dung (ma_nguoi_dung, ma_tbpl, da_doc, doc_luc, cap_nhat_luc)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
     ON CONFLICT (ma_nguoi_dung, ma_tbpl)
     DO UPDATE SET
       da_doc = EXCLUDED.da_doc,
       doc_luc = CASE WHEN EXCLUDED.da_doc THEN COALESCE(trang_thai_thong_bao_nguoi_dung.doc_luc, EXCLUDED.doc_luc) ELSE NULL END,
       cap_nhat_luc = CURRENT_TIMESTAMP`,
    [maNguoiDung, maSo, giaTriDoc, thoiDiemDoc]
  );

  const soLuongChuaDoc = await demThongBaoChuaDoc({ db, maNguoiDung, vaiTro });
  return {
    maThongBao: maSo,
    daDoc: giaTriDoc,
    docLuc: thoiDiemDoc,
    soLuongChuaDoc,
  };
}

/**
 * Đánh dấu tất cả thông báo trong phạm vi quyền của người dùng hiện tại là đã đọc.
 */
async function danhDauTatCaDaDoc({ db = coSoDuLieuMacDinh, maNguoiDung, vaiTro } = {}) {
  const danhSachDoiTuong = xacDinhDoiTuongDuocXem(vaiTro);

  const ketQua = await db.query(
    `INSERT INTO trang_thai_thong_bao_nguoi_dung (ma_nguoi_dung, ma_tbpl, da_doc, doc_luc, cap_nhat_luc)
     SELECT $1, tb.ma_tbpl, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
     FROM thong_bao_phap_ly tb
     LEFT JOIN trang_thai_thong_bao_nguoi_dung tt
       ON tt.ma_tbpl = tb.ma_tbpl AND tt.ma_nguoi_dung = $1
     WHERE tb.doi_tuong_nhan = ANY($2::text[])
       AND COALESCE(tt.da_doc, FALSE) = FALSE
     ON CONFLICT (ma_nguoi_dung, ma_tbpl)
     DO UPDATE SET
       da_doc = TRUE,
       doc_luc = COALESCE(trang_thai_thong_bao_nguoi_dung.doc_luc, CURRENT_TIMESTAMP),
       cap_nhat_luc = CURRENT_TIMESTAMP`,
    [maNguoiDung, danhSachDoiTuong]
  );

  const soLuongChuaDoc = await demThongBaoChuaDoc({ db, maNguoiDung, vaiTro });
  return {
    soLuongDaCapNhat: Number(ketQua.rowCount || 0),
    soLuongChuaDoc,
  };
}

module.exports = {
  taoMaBamNoiDungVanBan,
  taoThongBaoPhapLy,
  demThongBaoChuaDoc,
  layDanhSachThongBao,
  layChiTietThongBao,
  capNhatTrangThaiDoc,
  danhDauTatCaDaDoc,
};
