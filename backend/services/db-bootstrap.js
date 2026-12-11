// Dịch vụ khởi tạo và đồng bộ an toàn lược đồ cơ sở dữ liệu, danh mục quy tắc nền, điều khoản pháp lý và ràng buộc toàn vẹn khi khởi động máy chủ.
// Bảo toàn dữ liệu: không TRUNCATE, không ghi đè các bản ghi đã được Quản trị viên xác minh (da_xac_minh / VERIFIED).

const defaultDb = require('../config/db');
const logger = require('../utils/logger');
const { migrateVietnameseSchema } = require('./vietnamese-schema');
const {
  ensureClassificationSchema,
  ensureQcvnSchema,
  ensureSensitiveVerificationSchema,
  ensureGisSchema,
  ensureCrawlerSyncSchema,
  seedClassificationCatalog,
  seedQcvnCatalog,
  seedGisLayers,
  invalidateRuleCache,
} = require('./rule-repository');

async function ensureBaseTables(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      reset_token_hash VARCHAR(255) NULL,
      reset_token_expires TIMESTAMP NULL,
      full_name VARCHAR(100) NOT NULL,
      role VARCHAR(20) DEFAULT 'staff',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      form_data JSONB NOT NULL,
      checklist_state JSONB NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await db.query(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS latitude NUMERIC,
      ADD COLUMN IF NOT EXISTS longitude NUMERIC,
      ADD COLUMN IF NOT EXISTS dia_chi_hien_thi TEXT,
      ADD COLUMN IF NOT EXISTS quan_huyen TEXT,
      ADD COLUMN IF NOT EXISTS phuong_xa TEXT,
      ADD COLUMN IF NOT EXISTS classification_result JSONB;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS laws (
      id VARCHAR(100) PRIMARY KEY,
      type VARCHAR(50) NOT NULL,
      year INTEGER NOT NULL,
      sort_date VARCHAR(50),
      so VARCHAR(255) NOT NULL,
      ten TEXT NOT NULL,
      hieuluc VARCHAR(255),
      status VARCHAR(50),
      mo_ta TEXT,
      dieu_khoang JSONB DEFAULT '[]'::jsonb,
      note TEXT,
      link TEXT
    );
  `);

  await db.query(`ALTER TABLE laws ADD COLUMN IF NOT EXISTS last_crawled_mod VARCHAR(100) NULL;`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS rules (
      id VARCHAR(100) PRIMARY KEY,
      rule_name VARCHAR(255) NOT NULL,
      rule_type VARCHAR(50),
      expression TEXT NOT NULL,
      is_active BOOLEAN DEFAULT TRUE,
      version INTEGER DEFAULT 1
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS rule_versions (
      id SERIAL PRIMARY KEY,
      rule_id VARCHAR(100) REFERENCES rules(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      expression TEXT NOT NULL,
      changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      change_reason TEXT
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS law_update_history (
      id SERIAL PRIMARY KEY,
      law_id VARCHAR(100),
      action VARCHAR(50) NOT NULL,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      description TEXT
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key VARCHAR(100) PRIMARY KEY,
      value TEXT NOT NULL
    );
    INSERT INTO system_settings (key, value)
    VALUES ('auto_crawl_enabled', 'false')
    ON CONFLICT (key) DO UPDATE SET value = 'false';
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS query_logs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      query_type VARCHAR(50) NOT NULL,
      input_params JSONB NOT NULL,
      output_result JSONB NOT NULL,
      queried_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action VARCHAR(100) NOT NULL,
      ip_address VARCHAR(50),
      user_agent TEXT,
      payload JSONB,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function ensureComplianceReminderSchema(db) {
  const existing = await db.query(
    `SELECT
       EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'nghia_vu_tuan_thu' AND c.relkind IN ('r', 'p')
       ) AS has_vn,
       EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'compliance_obligations' AND c.relkind IN ('r', 'p')
       ) AS has_en`
  );
  if (existing.rows?.[0]?.has_vn || existing.rows?.[0]?.has_en) {
    return;
  }

  const hasVnParents = await db.query(
    `SELECT EXISTS (
       SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'du_an' AND c.relkind IN ('r', 'p')
     ) AS has_du_an`
  );
  const projectRef = hasVnParents.rows?.[0]?.has_du_an ? 'du_an(ma_du_an)' : 'projects(id)';
  const userRef = hasVnParents.rows?.[0]?.has_du_an ? 'nguoi_dung(ma_nguoi_dung)' : 'users(id)';

  await db.query(`
    CREATE TABLE IF NOT EXISTS compliance_obligations (
      id SERIAL PRIMARY KEY,
      project_id INTEGER NOT NULL REFERENCES ${projectRef} ON DELETE CASCADE,
      user_id INTEGER REFERENCES ${userRef} ON DELETE SET NULL,
      obligation_code VARCHAR(60) NOT NULL DEFAULT 'tuy_chinh',
      title VARCHAR(255) NOT NULL,
      legal_basis VARCHAR(255),
      recurrence VARCHAR(30) NOT NULL DEFAULT 'mot_lan',
      due_date DATE NOT NULL,
      warning_days INTEGER NOT NULL DEFAULT 30,
      status VARCHAR(30) NOT NULL DEFAULT 'chua_hoan_thanh',
      completed_at TIMESTAMP NULL,
      completed_by INTEGER REFERENCES ${userRef} ON DELETE SET NULL,
      completion_note TEXT NULL,
      last_alert_level VARCHAR(30) NULL,
      last_alerted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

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

async function promoteBaselineCatalogOnce(db) {
  const flagKey = 'baseline_catalog_verified_v1';
  const existingFlag = await db.query('SELECT value FROM system_settings WHERE key = $1', [
    flagKey,
  ]);
  if (existingFlag.rowCount > 0 && existingFlag.rows[0].value === 'true') {
    return;
  }

  await db.query(
    `UPDATE industries
     SET verification_status = 'da_xac_minh',
         verified_by = COALESCE(verified_by, 'Hệ thống (Danh mục chuẩn)'),
         verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP),
         updated_at = CURRENT_TIMESTAMP
     WHERE publication_status IN ('PUBLISHED', 'da_cong_bo')
       AND verification_status IN ('NEEDS_LEGAL_VERIFICATION', 'can_xac_minh_phap_ly')`
  );

  await db.query(
    `UPDATE classification_thresholds
     SET verification_status = 'da_xac_minh',
         approved_by = COALESCE(approved_by, 'Hệ thống (Danh mục chuẩn)'),
         approved_at = COALESCE(approved_at, CURRENT_TIMESTAMP),
         updated_at = CURRENT_TIMESTAMP
     WHERE publication_status IN ('PUBLISHED', 'da_cong_bo')
       AND verification_status IN ('NEEDS_LEGAL_VERIFICATION', 'can_xac_minh_phap_ly')`
  );

  await db.query(
    `UPDATE qcvns
     SET verification_status = 'da_xac_minh',
         verified_by = COALESCE(verified_by, 'Hệ thống (Danh mục chuẩn)'),
         verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP),
         updated_at = CURRENT_TIMESTAMP
     WHERE publication_status IN ('PUBLISHED', 'da_cong_bo')
       AND verification_status IN ('NEEDS_LEGAL_VERIFICATION', 'can_xac_minh_phap_ly')`
  );

  await db.query(
    `INSERT INTO system_settings (key, value)
     VALUES ($1, 'true')
     ON CONFLICT (key) DO UPDATE SET value = 'true'`,
    [flagKey]
  );
}

/**
 * Chuyển đổi 1 lần toàn bộ giá trị chuỗi tiếng Anh cũ trong DB sang tiếng Việt (an toàn khi chạy lặp).
 */
async function migrateEnglishValuesToVietnameseOnce(db) {
  const flagKey = 'db_vietnamese_values_v1';
  const existingFlag = await db.query('SELECT value FROM system_settings WHERE key = $1', [
    flagKey,
  ]);
  if (existingFlag.rowCount > 0 && existingFlag.rows[0].value === 'true') {
    return;
  }

  await db.query(`
    UPDATE industries
    SET verification_status = CASE verification_status
          WHEN 'VERIFIED' THEN 'da_xac_minh'
          WHEN 'NEEDS_LEGAL_VERIFICATION' THEN 'can_xac_minh_phap_ly'
          WHEN 'PENDING_VERIFICATION' THEN 'cho_xac_minh'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE verification_status
        END,
        publication_status = CASE publication_status
          WHEN 'PUBLISHED' THEN 'da_cong_bo'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'PENDING_REVIEW' THEN 'cho_duyet'
          WHEN 'EXTRACTED' THEN 'da_trich_xuat'
          WHEN 'RAW' THEN 'tho'
          WHEN 'REJECTED' THEN 'tu_choi'
          WHEN 'ARCHIVED' THEN 'luu_tru'
          ELSE publication_status
        END,
        risk_level = CASE risk_level
          WHEN 'high' THEN 'cao'
          WHEN 'HIGH' THEN 'cao'
          WHEN 'medium' THEN 'trung_binh'
          WHEN 'MEDIUM' THEN 'trung_binh'
          WHEN 'low' THEN 'thap'
          WHEN 'LOW' THEN 'thap'
          ELSE risk_level
        END,
        verified_by = CASE WHEN verified_by = 'system-catalog-baseline' THEN 'Hệ thống (Danh mục chuẩn)' ELSE verified_by END
    WHERE verification_status IN ('VERIFIED', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_VERIFICATION', 'DRAFT', 'REJECTED')
       OR publication_status IN ('PUBLISHED', 'DRAFT', 'PENDING_REVIEW', 'EXTRACTED', 'RAW', 'REJECTED', 'ARCHIVED')
       OR risk_level IN ('high', 'HIGH', 'medium', 'MEDIUM', 'low', 'LOW')
       OR verified_by = 'system-catalog-baseline'
  `);

  await db.query(`
    UPDATE classification_thresholds
    SET verification_status = CASE verification_status
          WHEN 'VERIFIED' THEN 'da_xac_minh'
          WHEN 'NEEDS_LEGAL_VERIFICATION' THEN 'can_xac_minh_phap_ly'
          WHEN 'PENDING_VERIFICATION' THEN 'cho_xac_minh'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE verification_status
        END,
        publication_status = CASE publication_status
          WHEN 'PUBLISHED' THEN 'da_cong_bo'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'PENDING_REVIEW' THEN 'cho_duyet'
          WHEN 'EXTRACTED' THEN 'da_trich_xuat'
          WHEN 'RAW' THEN 'tho'
          WHEN 'REJECTED' THEN 'tu_choi'
          WHEN 'ARCHIVED' THEN 'luu_tru'
          ELSE publication_status
        END,
        capacity_scale = CASE capacity_scale
          WHEN 'LARGE' THEN 'lon'
          WHEN 'MEDIUM' THEN 'trung_binh'
          WHEN 'SMALL' THEN 'nho'
          ELSE capacity_scale
        END,
        approved_by = CASE WHEN approved_by = 'system-catalog-baseline' THEN 'Hệ thống (Danh mục chuẩn)' ELSE approved_by END
    WHERE verification_status IN ('VERIFIED', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_VERIFICATION', 'DRAFT', 'REJECTED')
       OR publication_status IN ('PUBLISHED', 'DRAFT', 'PENDING_REVIEW', 'EXTRACTED', 'RAW', 'REJECTED', 'ARCHIVED')
       OR capacity_scale IN ('LARGE', 'MEDIUM', 'SMALL')
       OR approved_by = 'system-catalog-baseline'
  `);

  await db.query(`
    UPDATE qcvns
    SET verification_status = CASE verification_status
          WHEN 'VERIFIED' THEN 'da_xac_minh'
          WHEN 'NEEDS_LEGAL_VERIFICATION' THEN 'can_xac_minh_phap_ly'
          WHEN 'PENDING_VERIFICATION' THEN 'cho_xac_minh'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE verification_status
        END,
        publication_status = CASE publication_status
          WHEN 'PUBLISHED' THEN 'da_cong_bo'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'PENDING_REVIEW' THEN 'cho_duyet'
          WHEN 'EXTRACTED' THEN 'da_trich_xuat'
          WHEN 'RAW' THEN 'tho'
          WHEN 'REJECTED' THEN 'tu_choi'
          WHEN 'ARCHIVED' THEN 'luu_tru'
          ELSE publication_status
        END,
        status = CASE status
          WHEN 'current' THEN 'hien_hanh'
          WHEN 'superseded' THEN 'het_hieu_luc'
          WHEN 'historical' THEN 'lich_su'
          WHEN 'transitional' THEN 'chuyen_tiep'
          ELSE status
        END,
        flow_range = CASE flow_range
          WHEN 'F1 (<=50 m3/ngay)' THEN 'F1 (<= 50 m³/ngày)'
          WHEN 'F2 (50-2000 m3/ngay)' THEN 'F2 (50 - 2000 m³/ngày)'
          WHEN 'F3 (>=2000 m3/ngay)' THEN 'F3 (>= 2000 m³/ngày)'
          ELSE flow_range
        END,
        verified_by = CASE WHEN verified_by = 'system-catalog-baseline' THEN 'Hệ thống (Danh mục chuẩn)' ELSE verified_by END
    WHERE verification_status IN ('VERIFIED', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_VERIFICATION', 'DRAFT', 'REJECTED')
       OR publication_status IN ('PUBLISHED', 'DRAFT', 'PENDING_REVIEW', 'EXTRACTED', 'RAW', 'REJECTED', 'ARCHIVED')
       OR status IN ('current', 'superseded', 'historical', 'transitional')
       OR flow_range IN ('F1 (<=50 m3/ngay)', 'F2 (50-2000 m3/ngay)', 'F3 (>=2000 m3/ngay)')
       OR verified_by = 'system-catalog-baseline'
  `);

  await db.query(`
    UPDATE qcvn_samples
    SET overall_status = CASE overall_status
          WHEN 'PASS' THEN 'dat'
          WHEN 'PASS_WITH_WARNING' THEN 'dat_canh_bao'
          WHEN 'FAIL' THEN 'vuot'
          WHEN 'INCOMPLETE' THEN 'chua_du_thong_so'
          WHEN 'PERIOD_MISMATCH' THEN 'sai_chu_ky'
          WHEN 'NEEDS_REVIEW' THEN 'can_ra_soat'
          ELSE overall_status
        END,
        evaluated_verification_status = CASE evaluated_verification_status
          WHEN 'VERIFIED' THEN 'da_xac_minh'
          WHEN 'NEEDS_LEGAL_VERIFICATION' THEN 'can_xac_minh_phap_ly'
          WHEN 'PENDING_VERIFICATION' THEN 'cho_xac_minh'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE evaluated_verification_status
        END
    WHERE overall_status IN ('PASS', 'PASS_WITH_WARNING', 'FAIL', 'INCOMPLETE', 'PERIOD_MISMATCH', 'NEEDS_REVIEW')
       OR evaluated_verification_status IN ('VERIFIED', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_VERIFICATION', 'DRAFT', 'REJECTED')
  `);

  await db.query(`
    UPDATE gis_layers
    SET layer_type = CASE layer_type
          WHEN 'INDUSTRIAL_PARK' THEN 'khu_cong_nghiep'
          WHEN 'SENSITIVE_ZONE' THEN 'vung_nhay_cam'
          ELSE layer_type
        END,
        verification_status = CASE verification_status
          WHEN 'VERIFIED' THEN 'da_xac_minh'
          WHEN 'NEEDS_LEGAL_VERIFICATION' THEN 'can_xac_minh_phap_ly'
          WHEN 'PENDING_VERIFICATION' THEN 'cho_xac_minh'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE verification_status
        END,
        publication_status = CASE publication_status
          WHEN 'PUBLISHED' THEN 'da_cong_bo'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'PENDING_REVIEW' THEN 'cho_duyet'
          WHEN 'EXTRACTED' THEN 'da_trich_xuat'
          WHEN 'RAW' THEN 'tho'
          WHEN 'REJECTED' THEN 'tu_choi'
          WHEN 'ARCHIVED' THEN 'luu_tru'
          ELSE publication_status
        END
    WHERE layer_type IN ('INDUSTRIAL_PARK', 'SENSITIVE_ZONE')
       OR verification_status IN ('VERIFIED', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_VERIFICATION', 'DRAFT', 'REJECTED')
       OR publication_status IN ('PUBLISHED', 'DRAFT', 'PENDING_REVIEW', 'EXTRACTED', 'RAW', 'REJECTED', 'ARCHIVED')
  `);

  await db.query(`
    UPDATE project_sensitive_verifications
    SET verification_status = CASE verification_status
          WHEN 'VERIFIED' THEN 'da_xac_minh'
          WHEN 'NEEDS_LEGAL_VERIFICATION' THEN 'can_xac_minh_phap_ly'
          WHEN 'PENDING_VERIFICATION' THEN 'cho_xac_minh'
          WHEN 'NOT_REQUIRED' THEN 'khong_yeu_cau'
          WHEN 'DRAFT' THEN 'ban_nhap'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE verification_status
        END
    WHERE verification_status IN ('VERIFIED', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_VERIFICATION', 'NOT_REQUIRED', 'DRAFT', 'REJECTED')
  `);

  await db.query(`
    UPDATE law_rule_impacts
    SET severity = CASE severity
          WHEN 'HIGH' THEN 'cao'
          WHEN 'MEDIUM' THEN 'trung_binh'
          WHEN 'LOW' THEN 'thap'
          ELSE severity
        END,
        status = CASE status
          WHEN 'OPEN' THEN 'dang_mo'
          WHEN 'RESOLVED' THEN 'da_xu_ly'
          WHEN 'IGNORED' THEN 'bo_qua'
          ELSE status
        END
    WHERE severity IN ('HIGH', 'MEDIUM', 'LOW')
       OR status IN ('OPEN', 'RESOLVED', 'IGNORED')
  `);

  await db.query(`
    UPDATE rule_candidates
    SET extraction_confidence = CASE extraction_confidence
          WHEN 'HIGH' THEN 'cao'
          WHEN 'MEDIUM' THEN 'trung_binh'
          WHEN 'LOW' THEN 'thap'
          ELSE extraction_confidence
        END,
        status = CASE status
          WHEN 'PENDING_REVIEW' THEN 'cho_duyet'
          WHEN 'EXTRACTED' THEN 'da_trich_xuat'
          WHEN 'APPROVED' THEN 'da_duyet'
          WHEN 'REJECTED' THEN 'tu_choi'
          ELSE status
        END
    WHERE extraction_confidence IN ('HIGH', 'MEDIUM', 'LOW')
       OR status IN ('PENDING_REVIEW', 'EXTRACTED', 'APPROVED', 'REJECTED')
  `);

  await db.query(
    `INSERT INTO system_settings (key, value)
     VALUES ($1, 'true')
     ON CONFLICT (key) DO UPDATE SET value = 'true'`,
    [flagKey]
  );
}

async function sanitizeLawTextFieldsInDb(db) {
  const {
    normalizeLawTitle,
    normalizeLawNote,
    normalizeLawDescription,
    normalizeLawProvisions,
  } = require('./repository-shared');
  const res = await db.query('SELECT id, ten, note, mo_ta, dieu_khoang FROM laws');
  for (const row of res.rows || []) {
    const cleanTen = normalizeLawTitle(row.ten);
    const cleanNote = normalizeLawNote(row.note);
    const cleanMoTa = normalizeLawDescription(row.mo_ta);
    const parsedProvisions = Array.isArray(row.dieu_khoang)
      ? row.dieu_khoang
      : typeof row.dieu_khoang === 'string'
        ? JSON.parse(row.dieu_khoang)
        : [];
    const cleanProvisions = normalizeLawProvisions(parsedProvisions);
    if (
      (row.ten || null) !== cleanTen ||
      (row.note || null) !== cleanNote ||
      (row.mo_ta || null) !== cleanMoTa ||
      JSON.stringify(parsedProvisions) !== JSON.stringify(cleanProvisions)
    ) {
      await db.query(
        'UPDATE laws SET ten = $1, note = $2, mo_ta = $3, dieu_khoang = $4 WHERE id = $5',
        [cleanTen, cleanNote, cleanMoTa, JSON.stringify(cleanProvisions || []), row.id]
      );
    }
  }
}

async function migrateQcvn40Official2025InDb(
  db,
  { qcvnData = {}, ruleVersion = '2026.6-tt06-2025' } = {}
) {
  const targetVersion = ruleVersion || '2026.6-tt06-2025';
  const legacyF1Ids = ['qcvn40_a_f1', 'qcvn40_b_f1', 'qcvn40_c_f1'];
  let archivedCount = 0;
  let updatedCount = 0;

  // Chuyển 3 bảng F1 cũ sang trạng thái lưu trữ để không còn xuất hiện ở runtime nhưng giữ nguyên khóa ngoại mẫu lịch sử
  const archiveRes = await db.query(
    `UPDATE qcvns
     SET publication_status = 'luu_tru',
         status = 'het_hieu_luc',
         rule_version = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ANY($1::text[])
       AND publication_status <> 'luu_tru'`,
    [legacyF1Ids, targetVersion]
  );
  archivedCount = archiveRes.rowCount || 0;

  const officialIds = [
    'qcvn40_a_low',
    'qcvn40_a_high',
    'qcvn40_b_low',
    'qcvn40_b_high',
    'qcvn40_c_low',
    'qcvn40_c_high',
  ];

  for (const id of officialIds) {
    const qcvn = qcvnData[id];
    if (!qcvn) continue;
    const existingRes = await db.query('SELECT id, rule_version FROM qcvns WHERE id = $1', [id]);
    if (existingRes.rowCount === 0) continue;
    if (existingRes.rows[0].rule_version === targetVersion) continue;

    const flowRange = id.endsWith('_high') ? 'F > 2.000 m³/ngày' : 'F <= 2.000 m³/ngày';
    await db.query(
      `UPDATE qcvns
       SET ten = $1,
           ap_dung = $2,
           tham_so = $3::jsonb,
           flow_range = $4,
           source_document = $5,
           rule_version = $6,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7`,
      [
        qcvn.ten,
        qcvn.ap_dung || null,
        JSON.stringify(qcvn.tham_so || []),
        flowRange,
        qcvn.ap_dung || null,
        targetVersion,
        id,
      ]
    );
    updatedCount++;
  }

  if (archivedCount > 0 || updatedCount > 0) {
    logger.info(
      `Đã đồng bộ QCVN 40:2025/BTNMT (Thông tư 06/2025) trực tiếp trong PostgreSQL: cập nhật ${updatedCount} bảng, lưu trữ ${archivedCount} bảng F1 cũ.`
    );
  }
  return { archivedCount, updatedCount };
}

async function sanitizeQcvnTextFieldsInDb(db) {
  const {
    stripInternalVerificationTags,
    sanitizeQcvnThamSo,
    parseJsonSafe,
  } = require('./repository-shared');
  const res = await db.query('SELECT id, ten, ap_dung, source_document, tham_so FROM qcvns');
  for (const row of res.rows || []) {
    const cleanTen = stripInternalVerificationTags(row.ten);
    const cleanApDung = row.ap_dung ? stripInternalVerificationTags(row.ap_dung) : row.ap_dung;
    const cleanSourceDoc = row.source_document
      ? stripInternalVerificationTags(row.source_document)
      : row.source_document;
    const parsedThamSo = parseJsonSafe(row.tham_so, []);
    const cleanThamSo = sanitizeQcvnThamSo(parsedThamSo);
    if (
      (row.ten || null) !== (cleanTen || null) ||
      (row.ap_dung || null) !== (cleanApDung || null) ||
      (row.source_document || null) !== (cleanSourceDoc || null) ||
      JSON.stringify(parsedThamSo) !== JSON.stringify(cleanThamSo)
    ) {
      await db.query(
        'UPDATE qcvns SET ten = $1, ap_dung = $2, source_document = $3, tham_so = $4::jsonb WHERE id = $5',
        [cleanTen, cleanApDung, cleanSourceDoc, JSON.stringify(cleanThamSo || []), row.id]
      );
    }
  }
}

async function ensureDatabaseConstraintsAndIndexes(db) {
  const schemaCheck = await db.query(
    `SELECT EXISTS (
       SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'nguong_phan_loai' AND c.relkind IN ('r', 'p')
     ) AS has_vi_tables`
  );
  if (schemaCheck.rows?.[0]?.has_vi_tables !== true) {
    return { applied: false };
  }

  // 1. Chuyển đổi giá trị PASS_WITH_WARNING còn sót sang mã tiếng Việt chuẩn dat_canh_bao
  await db.query(`
    UPDATE mau_quan_trac_qcvn
    SET trang_thai_danh_gia = 'dat_canh_bao'
    WHERE trang_thai_danh_gia = 'PASS_WITH_WARNING'
  `);

  // 2. Cho phép de_xuat_quy_tac.ma_luat nhận NULL đối với đề xuất thủ công không gắn mã văn bản
  await db
    .query(`ALTER TABLE public.de_xuat_quy_tac ALTER COLUMN ma_luat DROP NOT NULL`)
    .catch(() => {});

  // 3. Làm sạch an toàn tham chiếu mồ côi (nếu có trong dữ liệu thử nghiệm cũ) trước khi gắn khóa ngoại
  await db.query(`
    UPDATE nguong_phan_loai
    SET ma_luat = NULL
    WHERE ma_luat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM luat WHERE ma_luat = nguong_phan_loai.ma_luat)
  `);
  await db.query(`
    UPDATE de_xuat_quy_tac
    SET ma_luat = NULL
    WHERE ma_luat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM luat WHERE ma_luat = de_xuat_quy_tac.ma_luat)
  `);
  await db.query(`
    DELETE FROM anh_huong_quy_tac_van_ban
    WHERE ma_luat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM luat WHERE ma_luat = anh_huong_quy_tac_van_ban.ma_luat)
  `);

  const addConstraintSafe = async (tableName, constraintName, definitionSql) => {
    const existsRes = await db.query(
      `SELECT 1 FROM pg_constraint c
       JOIN pg_class t ON t.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'public' AND t.relname = $1 AND c.conname = $2`,
      [tableName, constraintName]
    );
    if (existsRes.rowCount === 0) {
      await db.query(
        `ALTER TABLE public.${tableName} ADD CONSTRAINT ${constraintName} ${definitionSql}`
      );
    }
  };

  // 4. Bổ sung 4 khóa ngoại (FOREIGN KEY) còn thiếu
  await addConstraintSafe(
    'nguong_phan_loai',
    'fk_nguong_phan_loai_luat',
    'FOREIGN KEY (ma_luat) REFERENCES public.luat(ma_luat) ON DELETE SET NULL'
  );
  await addConstraintSafe(
    'anh_huong_quy_tac_van_ban',
    'fk_anh_huong_quy_tac_luat',
    'FOREIGN KEY (ma_luat) REFERENCES public.luat(ma_luat) ON DELETE CASCADE'
  );
  await addConstraintSafe(
    'de_xuat_quy_tac',
    'fk_de_xuat_quy_tac_luat',
    'FOREIGN KEY (ma_luat) REFERENCES public.luat(ma_luat) ON DELETE CASCADE'
  );

  const orphanSampleCheck = await db.query(`
    SELECT COUNT(*)::int AS c
    FROM mau_quan_trac_qcvn
    WHERE ma_qcvn IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM quy_chuan_qcvn WHERE ma_qcvn = mau_quan_trac_qcvn.ma_qcvn)
  `);
  if ((orphanSampleCheck.rows?.[0]?.c ?? 0) === 0) {
    await addConstraintSafe(
      'mau_quan_trac_qcvn',
      'fk_mau_quan_trac_qcvn_ma',
      'FOREIGN KEY (ma_qcvn) REFERENCES public.quy_chuan_qcvn(ma_qcvn) ON DELETE RESTRICT'
    );
  }

  // 5. Bổ sung 10 ràng buộc miền giá trị (CHECK) bảo vệ toàn vẹn dữ liệu ở tầng bảng
  const checkSpecs = [
    ['nguoi_dung', 'chk_nguoi_dung_vai_tro', `CHECK (vai_tro IN ('admin', 'staff'))`],
    [
      'du_an',
      'chk_du_an_toa_do',
      `CHECK ((vi_do IS NULL OR (vi_do >= -90 AND vi_do <= 90)) AND (kinh_do IS NULL OR (kinh_do >= -180 AND kinh_do <= 180)))`,
    ],
    [
      'lop_ban_do',
      'chk_lop_ban_do_toa_do_ban_kinh',
      `CHECK (vi_do >= -90 AND vi_do <= 90 AND kinh_do >= -180 AND kinh_do <= 180 AND ban_kinh_km > 0)`,
    ],
    [
      'nguong_phan_loai',
      'chk_nguong_phan_loai_khoang_gia_tri',
      `CHECK (gia_tri_toi_da IS NULL OR gia_tri_toi_da >= gia_tri_toi_thieu)`,
    ],
    [
      'nguong_phan_loai',
      'chk_nguong_phan_loai_toan_tu',
      `CHECK (toan_tu IN ('>', '>=', '<', '<=', '='))`,
    ],
    [
      'nguong_phan_loai',
      'chk_nguong_phan_loai_hieu_luc',
      `CHECK (hieu_luc_den IS NULL OR hieu_luc_tu IS NULL OR hieu_luc_den >= hieu_luc_tu)`,
    ],
    [
      'quy_chuan_qcvn',
      'chk_quy_chuan_qcvn_hieu_luc',
      `CHECK (hieu_luc_den IS NULL OR hieu_luc_tu IS NULL OR hieu_luc_den >= hieu_luc_tu)`,
    ],
    ['nghia_vu_tuan_thu', 'chk_nghia_vu_so_ngay_nhac', `CHECK (so_ngay_nhac_truoc >= 0)`],
    ['quy_tac', 'chk_quy_tac_phien_ban_so_duong', `CHECK (phien_ban >= 1)`],
    ['phien_ban_quy_tac', 'chk_phien_ban_quy_tac_so_duong', `CHECK (phien_ban >= 1)`],
  ];
  for (const [tableName, constraintName, checkSql] of checkSpecs) {
    await addConstraintSafe(tableName, constraintName, checkSql);
  }

  // 6. Dọn tên chỉ mục cũ bị ngược hậu tố và tạo 12 chỉ mục B-Tree tối ưu hiệu năng truy vấn
  await db
    .query(
      `
    DROP INDEX IF EXISTS public.idx_nguong_phan_loai_luat_ma;
    DROP INDEX IF EXISTS public.idx_mau_quan_trac_loai_con;
    DROP INDEX IF EXISTS public.idx_mau_quan_trac_qcvn_du_an_ma;
  `
    )
    .catch(() => {});

  const indexStatements = [
    `CREATE INDEX IF NOT EXISTS idx_du_an_nguoi_dung_tao_luc ON public.du_an (ma_nguoi_dung, tao_luc DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_nguong_phan_loai_tra_cuu ON public.nguong_phan_loai (ma_nganh, trang_thai_cong_bo, la_phien_ban_hieu_luc)`,
    `CREATE INDEX IF NOT EXISTS idx_nguong_phan_loai_ma_luat ON public.nguong_phan_loai (ma_luat)`,
    `CREATE INDEX IF NOT EXISTS idx_luat_loai_trang_thai ON public.luat (loai, trang_thai)`,
    `CREATE INDEX IF NOT EXISTS idx_quy_chuan_qcvn_tra_cuu ON public.quy_chuan_qcvn (ma_tieu_chuan, trang_thai_cong_bo, trang_thai)`,
    `CREATE INDEX IF NOT EXISTS idx_mau_quan_trac_ma_du_an ON public.mau_quan_trac_qcvn (ma_du_an)`,
    `CREATE INDEX IF NOT EXISTS idx_mau_quan_trac_nguoi_dung ON public.mau_quan_trac_qcvn (ma_nguoi_dung, tao_luc DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_mau_quan_trac_ma_qcvn ON public.mau_quan_trac_qcvn (ma_qcvn)`,
    `CREATE INDEX IF NOT EXISTS idx_nghia_vu_du_an_han_nop ON public.nghia_vu_tuan_thu (ma_du_an, trang_thai, han_nop)`,
    `CREATE INDEX IF NOT EXISTS idx_anh_huong_trang_thai_luat ON public.anh_huong_quy_tac_van_ban (trang_thai, ma_luat)`,
    `CREATE INDEX IF NOT EXISTS idx_de_xuat_trang_thai_luat ON public.de_xuat_quy_tac (trang_thai, ma_luat)`,
    `CREATE INDEX IF NOT EXISTS idx_nhat_ky_kiem_toan_tao_luc ON public.nhat_ky_kiem_toan (tao_luc DESC, ma_nguoi_dung)`,
  ];
  for (const sql of indexStatements) {
    await db.query(sql);
  }

  return { applied: true };
}

async function loadQcvnSeedModule() {
  try {
    return require('../../frontend/src/data/qcvn-db.js');
  } catch (err) {
    const path = require('path');
    const { pathToFileURL } = require('url');
    const targetUrl = pathToFileURL(
      path.join(__dirname, '../../frontend/src/data/qcvn-db.js')
    ).href;
    return import(targetUrl);
  }
}

/**
 * Kiểm tra, đồng bộ lược đồ tiếng Việt, ràng buộc toàn vẹn và nạp danh mục nền an toàn khi khởi động máy chủ.
 * Tự động bổ sung cột/bảng mới, chuẩn hóa mã trạng thái tiếng Việt, làm giàu điều khoản văn bản và không ghi đè các bản ghi đã xác minh.
 */
async function ensureRuntimeDatabaseReady({ db = defaultDb, seedIfMissing = true } = {}) {
  try {
    const schemaState = await db.query(
      `SELECT EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'nguoi_dung' AND c.relkind IN ('r', 'p')
       ) AS vietnamese_schema,
       EXISTS (
         SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relname = 'users' AND c.relkind IN ('r', 'p')
       ) AS legacy_schema`
    );
    const isVietnameseSchema = schemaState.rows?.[0]?.vietnamese_schema === true;
    const hasLegacySchema = schemaState.rows?.[0]?.legacy_schema === true;

    if (hasLegacySchema && !isVietnameseSchema) {
      throw new Error(
        'Yêu cầu chuyển đổi sang lược đồ tiếng Việt: vui lòng sao lưu cơ sở dữ liệu rồi chạy backend/scripts/migrate-vietnamese-schema.js'
      );
    }

    if (!isVietnameseSchema) {
      await ensureBaseTables(db);
      await ensureQcvnSchema(db);
      await ensureClassificationSchema(db);
      await ensureSensitiveVerificationSchema(db);
      await ensureGisSchema(db);
      await ensureCrawlerSyncSchema(db);
      await ensureComplianceReminderSchema(db);
      await ensureThongBaoPhapLySchema(db);

      // Chạy migration sau khi khởi tạo tự động cũ đã bổ sung các bảng thực thi.
      const tableKeys = Object.keys(require('./vietnamese-schema').TABLES);
      const physicalTables = await db.query(
        `SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
           AND c.relname = ANY($1::text[])`,
        [tableKeys]
      );
      if (!hasLegacySchema && physicalTables.rows?.[0]?.count === tableKeys.length) {
        await migrateVietnameseSchema(db);
        await ensureGisSchema(db);
      }
    } else {
      // Đảm bảo bảng mới (nếu có) được tạo trước khi đồng bộ lược đồ/khung nhìn tiếng Việt.
      await ensureGisSchema(db);
      await ensureComplianceReminderSchema(db);
      await ensureThongBaoPhapLySchema(db);
      // Đảm bảo các tên SQL tương thích vẫn tồn tại ở ranh giới API/tầng truy cập dữ liệu.
      await migrateVietnameseSchema(db);
    }

    if (!seedIfMissing) {
      return { ok: true };
    }

    const { IND_DB, INDUSTRY_META, RULE_SCHEMA_VERSION } = require('./classification-service');
    const { VIETNAM_SENSITIVE_ZONES, VIETNAM_INDUSTRIAL_PARKS } = require('./spatial-gis-service');
    const { QCVN_DATA, QCVN_SCHEMA_VERSION } = await loadQcvnSeedModule();

    const qcvnStats = await seedQcvnCatalog(db, {
      qcvnData: QCVN_DATA || {},
      ruleVersion: QCVN_SCHEMA_VERSION || '2026.6-tt06-2025',
      force: false,
      defaultVerified: true,
    });

    await migrateQcvn40Official2025InDb(db, {
      qcvnData: QCVN_DATA || {},
      ruleVersion: QCVN_SCHEMA_VERSION || '2026.6-tt06-2025',
    });

    const classStats = await seedClassificationCatalog(db, {
      indDb: IND_DB || {},
      industryMeta: INDUSTRY_META || {},
      ruleVersion: RULE_SCHEMA_VERSION || '2026.2-audit',
      force: false,
      defaultVerified: true,
    });

    const gisStats = await seedGisLayers(db, {
      sensitiveZones: VIETNAM_SENSITIVE_ZONES || [],
      industrialParks: VIETNAM_INDUSTRIAL_PARKS || [],
      force: false,
    });

    const { ensureModerationSchema } = require('./moderation-repository');
    const { ensureLawClausesEnriched } = require('./law-clauses-enrichment');
    await ensureModerationSchema(db);
    await promoteBaselineCatalogOnce(db);
    await migrateEnglishValuesToVietnameseOnce(db);
    await sanitizeLawTextFieldsInDb(db);
    await ensureLawClausesEnriched(db);
    await sanitizeQcvnTextFieldsInDb(db);
    await ensureDatabaseConstraintsAndIndexes(db);
    invalidateRuleCache();

    if (
      qcvnStats.inserted > 0 ||
      qcvnStats.enriched > 0 ||
      classStats.industriesInserted > 0 ||
      classStats.industriesEnriched > 0 ||
      classStats.thresholdsInserted > 0 ||
      gisStats.inserted > 0
    ) {
      logger.info(
        `DB runtime bootstrap đã bổ sung an toàn: QCVN(+${qcvnStats.inserted}/bổ sung ${qcvnStats.enriched}), Ngành(+${classStats.industriesInserted}/bổ sung ${classStats.industriesEnriched}/ngưỡng +${classStats.thresholdsInserted}), GIS(+${gisStats.inserted}).`
      );
    } else {
      logger.info('Cơ sở dữ liệu và danh mục quy tắc đã sẵn sàng.');
    }

    return { ok: true, qcvnStats, classStats, gisStats };
  } catch (error) {
    logger.error(
      'Không thể tự động kiểm tra/nâng cấp schema DB lúc khởi động (hệ thống chuyển chế độ an toàn):',
      error.message
    );
    return { ok: false, error: error.message };
  }
}

module.exports = {
  ensureRuntimeDatabaseReady,
  ensureComplianceReminderSchema,
  ensureThongBaoPhapLySchema,
  ensureDatabaseConstraintsAndIndexes,
  migrateQcvn40Official2025InDb,
  ensureLawClausesEnriched: require('./law-clauses-enrichment').ensureLawClausesEnriched,
};
