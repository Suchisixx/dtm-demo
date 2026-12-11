// Tiện ích chuẩn hóa trạng thái kiểm duyệt, khởi tạo lược đồ và ghi vết phiên bản quy tắc.

const { defaultDb, isVietnamesePhysicalSchema } = require('../repository-shared');

const VIETNAMESE_STATUS_LABELS = {
  cho_duyet: 'Chờ kiểm duyệt',
  can_xac_minh_phap_ly: 'Cần xác minh pháp lý',
  da_xac_minh: 'Đã phê duyệt',
  da_duyet: 'Đã phê duyệt',
  da_ap_dung: 'Đã áp dụng',
  tu_choi: 'Từ chối',
  can_bo_sung: 'Cần bổ sung thông tin',
  het_hieu_luc: 'Ngừng áp dụng / Hết hiệu lực',
  lich_su: 'Ngừng áp dụng / Lịch sử',
  ban_nhap: 'Bản nháp',
  da_cong_bo: 'Đã công bố',
  con_hieu_luc: 'Đang có hiệu lực',
  da_sua_doi: 'Đã sửa đổi',
  dang_mo: 'Đang chờ xử lý',
  da_xu_ly: 'Đã xử lý',
  bo_qua: 'Đã bỏ qua',
};

// Chuẩn hóa mọi mã trạng thái (cả tiếng Việt lẫn mã cũ trong DB) về mã tiếng Việt thống nhất
function toVietnameseModerationStatus(raw, fallback = 'can_xac_minh_phap_ly') {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const val = String(raw).trim().toLowerCase();
  if (
    val === 'cho_duyet' ||
    val === 'pending_review' ||
    val === 'extracted' ||
    val === 'da_trich_xuat' ||
    val === 'pending_verification' ||
    val === 'cho_xac_minh'
  ) {
    return 'cho_duyet';
  }
  if (
    val === 'can_xac_minh_phap_ly' ||
    val === 'needs_legal_verification' ||
    val === 'needs_review' ||
    val === 'can_ra_soat'
  ) {
    return 'can_xac_minh_phap_ly';
  }
  if (
    val === 'da_xac_minh' ||
    val === 'verified' ||
    val === 'da_duyet' ||
    val === 'approved' ||
    val === 'da_ap_dung' ||
    val === 'applied'
  ) {
    return 'da_xac_minh';
  }
  if (val === 'tu_choi' || val === 'rejected') {
    return 'tu_choi';
  }
  if (val === 'can_bo_sung' || val === 'need_more_info') {
    return 'can_bo_sung';
  }
  if (
    val === 'het_hieu_luc' ||
    val === 'expired' ||
    val === 'lich_su' ||
    val === 'historical' ||
    val === 'superseded'
  ) {
    return 'het_hieu_luc';
  }
  if (val === 'ban_nhap' || val === 'draft') {
    return 'ban_nhap';
  }
  return val;
}

function getVietnameseStatusLabel(code) {
  const norm = toVietnameseModerationStatus(code, 'cho_duyet');
  return VIETNAMESE_STATUS_LABELS[norm] || VIETNAMESE_STATUS_LABELS[code] || 'Chờ kiểm duyệt';
}

function inferIssuingAgency(so = '', type = '', ten = '') {
  const s = String(so || '').toUpperCase();
  const t = String(type || '').toLowerCase();
  const title = String(ten || '').toLowerCase();
  if (s.includes('QH') || t === 'luat') return 'Quốc hội';
  if (s.includes('NĐ-CP') || s.includes('ND-CP') || s.includes('NQ-CP') || t === 'nd')
    return 'Chính phủ';
  if (s.includes('BNNMT') || title.includes('nông nghiệp và môi trường'))
    return 'Bộ Nông nghiệp và Môi trường';
  if (s.includes('BTNMT') || t === 'tt' || t === 'qcvn' || t === 'vbhn')
    return 'Bộ Tài nguyên và Môi trường';
  if (s.includes('QĐ-TTG') || s.includes('QD-TTG')) return 'Thủ tướng Chính phủ';
  return 'Cơ quan nhà nước có thẩm quyền';
}

let moderationSchemaReady = false;

/**
 * Migration an toàn, không xóa dữ liệu cũ:
 * Bổ sung các cột kiểm duyệt cho bảng vật lý `luat` (hoặc `laws` trong môi trường test giả lập)
 * và cập nhật khung nhìn `laws` tương ứng.
 */
async function ensureModerationSchema(db = defaultDb) {
  if (moderationSchemaReady) return;
  try {
    const isVi = await isVietnamesePhysicalSchema(db);
    if (isVi) {
      await db.query(`
        ALTER TABLE public.luat
          ADD COLUMN IF NOT EXISTS co_quan_ban_hanh TEXT,
          ADD COLUMN IF NOT EXISTS ngay_ban_hanh DATE,
          ADD COLUMN IF NOT EXISTS ngay_hieu_luc DATE,
          ADD COLUMN IF NOT EXISTS nguon_phat_hien TEXT DEFAULT 'he_thong',
          ADD COLUMN IF NOT EXISTS phat_hien_luc TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          ADD COLUMN IF NOT EXISTS trang_thai_kiem_duyet TEXT DEFAULT 'da_xac_minh',
          ADD COLUMN IF NOT EXISTS nguoi_duyet TEXT,
          ADD COLUMN IF NOT EXISTS duyet_luc TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS ghi_chu_duyet TEXT,
          ADD COLUMN IF NOT EXISTS danh_sach_kiem_tra JSONB DEFAULT '{}'::jsonb;
      `);

      await db
        .query(
          `
        ALTER TABLE public.nguong_phan_loai
          ADD COLUMN IF NOT EXISTS danh_sach_kiem_tra JSONB DEFAULT '{}'::jsonb;
      `
        )
        .catch(() => {});

      await db
        .query(
          `
        ALTER TABLE public.quy_chuan_qcvn
          ADD COLUMN IF NOT EXISTS danh_sach_kiem_tra JSONB DEFAULT '{}'::jsonb;
      `
        )
        .catch(() => {});

      await db
        .query(
          `
        ALTER TABLE public.de_xuat_quy_tac
          ADD COLUMN IF NOT EXISTS danh_sach_kiem_tra JSONB DEFAULT '{}'::jsonb;
      `
        )
        .catch(() => {});

      await db.query(`
        CREATE OR REPLACE VIEW public.laws AS
        SELECT
          t.ma_luat AS id,
          t.loai AS type,
          t.nam AS year,
          t.ngay_sap_xep AS sort_date,
          t.so_hieu AS so,
          t.ten_van_ban AS ten,
          t.hieu_luc AS hieuluc,
          t.trang_thai AS status,
          t.mo_ta AS mo_ta,
          t.dieu_khoan AS dieu_khoang,
          t.ghi_chu AS note,
          t.lien_ket AS link,
          t.crawler_cap_nhat_luc AS last_crawled_mod,
          t.cap_nhat_luc AS updated_at,
          t.co_quan_ban_hanh AS issuing_agency,
          t.ngay_ban_hanh AS issued_date,
          t.ngay_hieu_luc AS effective_date,
          t.nguon_phat_hien AS detection_source,
          t.phat_hien_luc AS detected_at,
          t.trang_thai_kiem_duyet AS verification_status,
          t.nguoi_duyet AS reviewed_by,
          t.duyet_luc AS reviewed_at,
          t.ghi_chu_duyet AS review_note,
          t.danh_sach_kiem_tra AS review_checklist
        FROM public.luat t;
      `);

      await db
        .query(
          `
        CREATE OR REPLACE VIEW public.classification_thresholds AS
        SELECT
          t.ma_npl AS id, t.ma_nganh AS industry_code, t.gia_tri_toi_thieu AS min_value,
          t.gia_tri_toi_da AS max_value, t.don_vi AS unit, t.nhom_du_an AS project_group,
          t.ho_so_phap_ly AS legal_doc_required, t.ma_plpl AS appendix_id,
          t.cong_doan AS process_stage, t.toan_tu AS operator, t.quy_mo_cong_suat AS capacity_scale,
          t.tham_quyen AS tq, t.tham_quyen_lich_su AS historical_tq, t.phu_luc AS phu_luc,
          t.can_cu_phap_ly AS legal_ref, t.ma_luat AS law_id, t.hieu_luc_tu AS effective_from,
          t.hieu_luc_den AS effective_to, t.trang_thai_xac_minh AS verification_status,
          t.trang_thai_cong_bo AS publication_status, t.thu_tu_nguong AS tier_order,
          t.phien_ban_quy_tac AS rule_version, t.nguon_tham_chieu AS source_ref,
          t.nguoi_duyet AS approved_by, t.duyet_luc AS approved_at,
          t.la_phien_ban_hieu_luc AS is_active_version, t.het_hieu_luc_luc AS superseded_at,
          t.cap_nhat_luc AS updated_at, t.danh_sach_kiem_tra AS review_checklist
        FROM public.nguong_phan_loai t;
      `
        )
        .catch(() => {});

      await db
        .query(
          `
        CREATE OR REPLACE VIEW public.qcvns AS
        SELECT
          t.ma_qcvn AS id, t.ten_quy_chuan AS ten, t.pham_vi_ap_dung AS ap_dung,
          t.tham_so AS tham_so, t.ma_tieu_chuan AS standard_code,
          t.phien_ban_tieu_chuan AS standard_version, t.trang_thai AS status,
          t.loai_nguon AS source_type, t.ma_cot AS column_code,
          t.khoang_luu_luong AS flow_range, t.hieu_luc_tu AS effective_from,
          t.hieu_luc_den AS effective_to, t.bat_buoc_tu AS mandatory_for_all_from,
          t.thay_the AS replaces, t.quy_tac_chuyen_tiep AS transition_rules,
          t.trang_thai_xac_minh AS verification_status, t.trang_thai_cong_bo AS publication_status,
          t.tai_lieu_nguon AS source_document, t.phien_ban_quy_tac AS rule_version,
          t.nguoi_xac_minh AS verified_by, t.xac_minh_luc AS verified_at,
          t.cong_bo_luc AS published_at, t.cap_nhat_luc AS updated_at,
          t.danh_sach_kiem_tra AS review_checklist
        FROM public.quy_chuan_qcvn t;
      `
        )
        .catch(() => {});

      await db
        .query(
          `
        CREATE OR REPLACE VIEW public.rule_candidates AS
        SELECT
          t.ma_dxqt AS id, t.ma_luat AS law_id, t.ten_van_ban AS law_title,
          t.loai_doi_tuong AS target_type, t.ma_doi_tuong AS target_code,
          t.tieu_de AS title, t.du_lieu_de_xuat AS proposed_data,
          t.tom_tat_thay_doi AS diff_summary, t.do_tin_cay_trich_xuat AS extraction_confidence,
          t.trich_doan_nguon AS source_excerpt, t.trang_thai AS status,
          t.ma_nguoi_duyet AS reviewed_by, t.duyet_luc AS reviewed_at,
          t.ghi_chu_duyet AS review_note, t.tao_luc AS created_at,
          t.cap_nhat_luc AS updated_at, t.danh_sach_kiem_tra AS review_checklist
        FROM public.de_xuat_quy_tac t;
      `
        )
        .catch(() => {});

      // Chuẩn hóa dữ liệu cũ chưa có trạng thái kiểm duyệt hoặc nguồn phát hiện
      await db.query(`
        UPDATE public.luat
        SET trang_thai_kiem_duyet = CASE
              WHEN trang_thai IN ('het_hieu_luc', 'expired') THEN 'het_hieu_luc'
              ELSE COALESCE(NULLIF(trang_thai_kiem_duyet, ''), 'da_xac_minh')
            END,
            nguon_phat_hien = CASE
              WHEN crawler_cap_nhat_luc IS NOT NULL AND (nguon_phat_hien IS NULL OR nguon_phat_hien = 'he_thong') THEN 'crawler'
              ELSE COALESCE(NULLIF(nguon_phat_hien, ''), 'he_thong')
            END,
            ngay_ban_hanh = COALESCE(ngay_ban_hanh, CASE WHEN ngay_sap_xep ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN ngay_sap_xep::date ELSE NULL END)
        WHERE trang_thai_kiem_duyet IS NULL OR co_quan_ban_hanh IS NULL OR nguon_phat_hien IS NULL;
      `);
    } else {
      await db
        .query(
          `
        ALTER TABLE laws
          ADD COLUMN IF NOT EXISTS issuing_agency TEXT,
          ADD COLUMN IF NOT EXISTS issued_date DATE,
          ADD COLUMN IF NOT EXISTS effective_date DATE,
          ADD COLUMN IF NOT EXISTS detection_source TEXT DEFAULT 'he_thong',
          ADD COLUMN IF NOT EXISTS detected_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'da_xac_minh',
          ADD COLUMN IF NOT EXISTS reviewed_by TEXT,
          ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS review_note TEXT;
      `
        )
        .catch(() => {});
    }

    // Đảm bảo bảng phien_ban_quy_tac / rule_versions tồn tại để lưu lịch sử phiên bản quy tắc
    if (!isVi) {
      await db
        .query(
          `
        CREATE TABLE IF NOT EXISTS rule_versions (
          id SERIAL PRIMARY KEY,
          rule_id INTEGER,
          version VARCHAR(50),
          expression JSONB,
          changed_by INTEGER,
          changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          change_reason TEXT
        );
      `
        )
        .catch(() => {});
    }
    moderationSchemaReady = true;
  } catch {
    // Trong môi trường giả lập DB đơn giản không hỗ trợ DDL đầy đủ thì bỏ qua lỗi DDL
  }
}

/**
 * Lưu một bản chụp phiên bản cũ/mới vào bảng `phien_ban_quy_tac` (`rule_versions`)
 * để không bao giờ mất quy tắc cũ khi chỉnh sửa hoặc phê duyệt đề xuất.
 */
async function recordRuleVersionSnapshot(
  db,
  {
    ruleId = null,
    version = '2026.2',
    targetType = 'quy_tac',
    targetCode = '',
    beforeData = null,
    afterData = null,
    changedBy = null,
    changedByName = 'admin',
    legalBasis = null,
    effectiveFrom = null,
    effectiveTo = null,
    changeReason = '',
  } = {}
) {
  try {
    await ensureModerationSchema(db);
    const numericRuleId =
      Number.isInteger(Number(ruleId)) && Number(ruleId) > 0 ? Number(ruleId) : null;
    const expressionPayload = {
      loai_doi_tuong: targetType,
      ma_doi_tuong: String(targetCode || numericRuleId || ''),
      phien_ban: version,
      nguoi_thuc_hien: changedByName,
      can_cu_phap_ly: legalBasis,
      hieu_luc_tu: effectiveFrom,
      hieu_luc_den: effectiveTo,
      ly_do: changeReason,
      du_lieu_truoc: beforeData,
      du_lieu_sau: afterData,
      ghi_nhan_luc: new Date().toISOString(),
    };

    const res = await db.query(
      `INSERT INTO rule_versions (rule_id, version, expression, changed_by, changed_at, change_reason)
       VALUES ($1, $2, $3::jsonb, $4, CURRENT_TIMESTAMP, $5)
       RETURNING *`,
      [
        numericRuleId,
        String(version || '2026.2').slice(0, 50),
        JSON.stringify(expressionPayload),
        Number.isInteger(Number(changedBy)) ? Number(changedBy) : null,
        changeReason ||
          `Cập nhật phiên bản ${targetType} ${targetCode || numericRuleId || ''}`.trim(),
      ]
    );
    return res.rows?.[0] || null;
  } catch {
    return null;
  }
}

module.exports = {
  VIETNAMESE_STATUS_LABELS,
  toVietnameseModerationStatus,
  getVietnameseStatusLabel,
  inferIssuingAgency,
  ensureModerationSchema,
  recordRuleVersionSnapshot,
};
