// Khởi tạo lược đồ hai bảng thuần Việt phục vụ Thông báo cập nhật pháp lý.

async function ensureThongBaoPhapLySchema(db) {
  const kiemTraBangCha = await db.query(
    `SELECT
       EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'nguoi_dung' AND c.relkind IN ('r', 'p')
       ) AS co_nguoi_dung,
       EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'luat' AND c.relkind IN ('r', 'p')
       ) AS co_luat,
       EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'quy_chuan_qcvn' AND c.relkind IN ('r', 'p')
       ) AS co_qcvn`
  );
  const thamChieuNguoiDung = kiemTraBangCha.rows?.[0]?.co_nguoi_dung
    ? 'nguoi_dung(ma_nguoi_dung)'
    : 'users(id)';
  const thamChieuLuat = kiemTraBangCha.rows?.[0]?.co_luat ? 'luat(ma_luat)' : 'laws(id)';
  const thamChieuQcvn = kiemTraBangCha.rows?.[0]?.co_qcvn ? 'quy_chuan_qcvn(ma_qcvn)' : 'qcvns(id)';

  await db.query(`
    CREATE TABLE IF NOT EXISTS thong_bao_phap_ly (
      ma_tbpl SERIAL PRIMARY KEY,
      khoa_chong_trung VARCHAR(180) NOT NULL UNIQUE,
      loai_thay_doi VARCHAR(40) NOT NULL,
      trang_thai_xac_minh VARCHAR(30) NOT NULL DEFAULT 'da_xac_minh',
      doi_tuong_nhan VARCHAR(20) NOT NULL DEFAULT 'tat_ca',
      tieu_de VARCHAR(300) NOT NULL,
      mo_ta_ngan TEXT NOT NULL,
      noi_dung_chi_tiet TEXT,
      ma_luat VARCHAR(120) NULL REFERENCES ${thamChieuLuat} ON DELETE SET NULL,
      ma_qcvn VARCHAR(120) NULL REFERENCES ${thamChieuQcvn} ON DELETE SET NULL,
      so_hieu_van_ban VARCHAR(120) NULL,
      ten_van_ban_lien_quan VARCHAR(350) NULL,
      lien_ket_van_ban_goc TEXT NULL,
      su_kien_nguon VARCHAR(60) NULL,
      ma_bam_noi_dung VARCHAR(64) NULL,
      phat_hien_luc TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      cong_bo_luc TIMESTAMP NULL,
      nguoi_tao INTEGER NULL REFERENCES ${thamChieuNguoiDung} ON DELETE SET NULL,
      tao_luc TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_thong_bao_phap_ly_doi_tuong_thoi_gian
      ON thong_bao_phap_ly (doi_tuong_nhan, phat_hien_luc DESC, ma_tbpl DESC);

    CREATE INDEX IF NOT EXISTS idx_thong_bao_phap_ly_ma_luat
      ON thong_bao_phap_ly (ma_luat);

    CREATE TABLE IF NOT EXISTS trang_thai_thong_bao_nguoi_dung (
      ma_tttb SERIAL PRIMARY KEY,
      ma_nguoi_dung INTEGER NOT NULL REFERENCES ${thamChieuNguoiDung} ON DELETE CASCADE,
      ma_tbpl INTEGER NOT NULL REFERENCES thong_bao_phap_ly(ma_tbpl) ON DELETE CASCADE,
      da_doc BOOLEAN NOT NULL DEFAULT FALSE,
      doc_luc TIMESTAMP NULL,
      cap_nhat_luc TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (ma_nguoi_dung, ma_tbpl)
    );

    CREATE INDEX IF NOT EXISTS idx_trang_thai_tb_nguoi_dung_da_doc
      ON trang_thai_thong_bao_nguoi_dung (ma_nguoi_dung, da_doc, ma_tbpl);
  `);
}

module.exports = { ensureThongBaoPhapLySchema };
