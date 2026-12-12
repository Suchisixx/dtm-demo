// Kho lưu trữ quản trị danh mục quy tắc và chỉnh sửa/xác minh từng bậc ngưỡng phân loại.

const {
  defaultDb,
  parseJsonSafe,
  formatDateOnly,
  toDbVerificationStatus,
  toCanonicalVerificationStatus,
  toCanonicalPublicationStatus,
  toCanonicalQcvnStatus,
} = require('../repository-shared');
const { invalidateRuleCache } = require('../rule-cache');

async function getRuleManagementCatalog({ db = defaultDb } = {}) {
  const [indRes, thrRes, qcvnRes] = await Promise.all([
    db.query(
      `SELECT code, name, display_name, unit, verification_status, publication_status,
              rule_version, source_document, verified_by, verified_at, updated_at
       FROM industries
       ORDER BY code`
    ),
    db.query(
      `SELECT id, industry_code, process_stage, min_value, max_value, operator,
              project_group, legal_doc_required, tq, historical_tq,
              effective_from, effective_to, verification_status, publication_status,
              rule_version, legal_ref, source_ref, approved_by, approved_at, is_active_version
       FROM classification_thresholds
       ORDER BY industry_code, COALESCE(process_stage, ''), tier_order ASC, min_value DESC`
    ),
    db.query(
      `SELECT id, ten, ap_dung, tham_so, standard_code, standard_version, status, source_type,
              column_code, flow_range, effective_from, effective_to, mandatory_for_all_from,
              verification_status, publication_status, source_document, rule_version,
              verified_by, verified_at, updated_at
       FROM qcvns
       ORDER BY id`
    ),
  ]);

  const industries = (indRes.rows || []).map((r) => ({
    ...r,
    verification_status: toCanonicalVerificationStatus(r.verification_status),
    publication_status: toCanonicalPublicationStatus(r.publication_status),
    thresholds: (thrRes.rows || [])
      .filter((t) => t.industry_code === r.code)
      .map((t) => ({
        ...t,
        verification_status: toCanonicalVerificationStatus(t.verification_status),
        publication_status: toCanonicalPublicationStatus(t.publication_status),
        effective_from: formatDateOnly(t.effective_from),
        effective_to: formatDateOnly(t.effective_to),
      })),
  }));

  const qcvns = (qcvnRes.rows || []).map((q) => ({
    ...q,
    status: q.status ? toCanonicalQcvnStatus(q.status) : null,
    verification_status: toCanonicalVerificationStatus(q.verification_status),
    publication_status: toCanonicalPublicationStatus(q.publication_status),
    tham_so: parseJsonSafe(q.tham_so, []),
    effective_from: formatDateOnly(q.effective_from),
    effective_to: formatDateOnly(q.effective_to),
    mandatory_for_all_from: formatDateOnly(q.mandatory_for_all_from),
  }));

  return {
    industries,
    qcvns,
    summary: {
      industriesTotal: industries.length,
      industriesVerified: industries.filter((i) => i.verification_status === 'VERIFIED').length,
      qcvnsTotal: qcvns.length,
      qcvnsVerified: qcvns.filter((q) => q.verification_status === 'VERIFIED').length,
    },
  };
}

/**
 * Lấy danh sách ngưỡng phân loại cho giao diện quản trị quy tắc tinh gọn.
 * Hỗ trợ lọc theo trạng thái: ALL, DRAFT, NEEDS_REVIEW (NEEDS_LEGAL_VERIFICATION), VERIFIED.
 */
async function listThresholdRules({ status = null, db = defaultDb } = {}) {
  let query = `
    SELECT ct.id, ct.industry_code,
           COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name,
           ct.process_stage, ct.min_value, ct.max_value, ct.operator, ct.unit,
           ct.project_group, ct.legal_doc_required, ct.tq, ct.historical_tq,
           ct.phu_luc, ct.legal_ref, ct.law_id, ct.effective_from, ct.effective_to,
           ct.verification_status, ct.publication_status, ct.approved_by, ct.approved_at,
           ct.tier_order, ct.rule_version, ct.updated_at
    FROM classification_thresholds ct
    LEFT JOIN industries ind ON ct.industry_code = ind.code
  `;
  const params = [];
  if (status && status !== 'ALL') {
    const canonical =
      status === 'NEEDS_REVIEW'
        ? 'NEEDS_LEGAL_VERIFICATION'
        : toCanonicalVerificationStatus(status);
    const viStatus = toDbVerificationStatus(canonical);
    params.push(canonical, viStatus);
    query += ` WHERE ct.verification_status IN ($1, $2)`;
  }
  query += ` ORDER BY ct.industry_code, COALESCE(ct.process_stage, ''), ct.tier_order ASC, ct.min_value DESC`;

  const res = await db.query(query, params);
  return (res.rows || []).map((r) => ({
    ...r,
    verification_status: toCanonicalVerificationStatus(r.verification_status),
    publication_status: toCanonicalPublicationStatus(r.publication_status),
    min_value: parseFloat(r.min_value),
    max_value: r.max_value !== null && r.max_value !== undefined ? parseFloat(r.max_value) : null,
    effective_from: formatDateOnly(r.effective_from),
    effective_to: formatDateOnly(r.effective_to),
  }));
}

/**
 * Cập nhật nội dung một ngưỡng phân loại.
 * Bất biến quan trọng:
 * - Nếu asDraft=true: chuyển về DRAFT.
 * - Nếu sửa quy tắc VERIFIED: tự hạ về NEEDS_LEGAL_VERIFICATION, xóa approved_by/approved_at để bắt buộc thẩm định lại.
 */
async function updateThresholdRule(
  id,
  patch = {},
  { asDraft = false, user: _user = null, db = defaultDb } = {}
) {
  const existingRes = await db.query('SELECT * FROM classification_thresholds WHERE id = $1', [id]);
  if (!existingRes || existingRes.rowCount === 0) {
    throw new Error('RULE_NOT_FOUND');
  }
  const existing = existingRes.rows[0];

  const minValue =
    patch.min_value !== undefined ? parseFloat(patch.min_value) : parseFloat(existing.min_value);
  const maxValue =
    patch.max_value !== undefined
      ? patch.max_value === null || patch.max_value === ''
        ? null
        : parseFloat(patch.max_value)
      : existing.max_value !== null && existing.max_value !== undefined
        ? parseFloat(existing.max_value)
        : null;
  const operator = patch.operator !== undefined ? patch.operator : existing.operator || '>=';
  const unit = patch.unit !== undefined ? patch.unit : existing.unit;
  const projectGroup =
    patch.project_group !== undefined ? patch.project_group : existing.project_group;
  const legalDocRequired =
    patch.legal_doc_required !== undefined ? patch.legal_doc_required : existing.legal_doc_required;
  const tq = patch.tq !== undefined ? patch.tq : existing.tq;
  const processStage =
    patch.process_stage !== undefined ? patch.process_stage : existing.process_stage;
  const phuLuc = patch.phu_luc !== undefined ? patch.phu_luc : existing.phu_luc;
  const legalRef = patch.legal_ref !== undefined ? patch.legal_ref : existing.legal_ref;
  const effectiveFrom =
    patch.effective_from !== undefined ? patch.effective_from : existing.effective_from;
  const effectiveTo = patch.effective_to !== undefined ? patch.effective_to : existing.effective_to;

  const currentCanonical = toCanonicalVerificationStatus(existing.verification_status);
  let newCanonicalStatus = currentCanonical;
  let approvedBy = existing.approved_by;
  let approvedAt = existing.approved_at;

  if (asDraft) {
    newCanonicalStatus = 'DRAFT';
    approvedBy = null;
    approvedAt = null;
  } else {
    // Sửa quy tắc đã VERIFIED -> tự động thu hồi xác minh và chuyển về NEEDS_LEGAL_VERIFICATION
    if (currentCanonical === 'VERIFIED') {
      newCanonicalStatus = 'NEEDS_LEGAL_VERIFICATION';
      approvedBy = null;
      approvedAt = null;
    } else if (currentCanonical === 'DRAFT') {
      newCanonicalStatus = 'NEEDS_LEGAL_VERIFICATION';
    }
  }

  const updateRes = await db.query(
    `UPDATE classification_thresholds
     SET min_value = $1, max_value = $2, operator = $3, unit = $4,
         project_group = $5, legal_doc_required = $6, tq = $7, process_stage = $8,
         phu_luc = $9, legal_ref = $10, effective_from = $11, effective_to = $12,
         verification_status = $13, approved_by = $14, approved_at = $15,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $16
     RETURNING *`,
    [
      minValue,
      maxValue,
      operator,
      unit,
      projectGroup,
      legalDocRequired,
      tq,
      processStage,
      phuLuc,
      legalRef,
      effectiveFrom || null,
      effectiveTo || null,
      toDbVerificationStatus(newCanonicalStatus),
      approvedBy,
      approvedAt,
      id,
    ]
  );

  const row = updateRes.rows[0];
  invalidateRuleCache();
  return row
    ? {
        ...row,
        verification_status: toCanonicalVerificationStatus(row.verification_status),
        publication_status: toCanonicalPublicationStatus(row.publication_status),
      }
    : row;
}

/**
 * Xác minh và phê duyệt ngưỡng phân loại (chuyển sang VERIFIED).
 * Bắt buộc phải có căn cứ pháp lý (legal_ref) và ngày bắt đầu hiệu lực (effective_from).
 */
async function verifyThresholdRule(
  id,
  { verifiedBy, legalRef = null, effectiveFrom = null, db = defaultDb } = {}
) {
  const existingRes = await db.query('SELECT * FROM classification_thresholds WHERE id = $1', [id]);
  if (!existingRes || existingRes.rowCount === 0) {
    throw new Error('RULE_NOT_FOUND');
  }
  const existing = existingRes.rows[0];

  const finalLegalRef =
    legalRef !== null && legalRef !== undefined
      ? String(legalRef).trim()
      : (existing.legal_ref || '').trim();
  const finalEffectiveFrom =
    effectiveFrom !== null && effectiveFrom !== undefined
      ? String(effectiveFrom).trim()
      : (formatDateOnly(existing.effective_from) || '').trim();

  if (!finalLegalRef || !finalEffectiveFrom) {
    throw new Error('LEGAL_REF_AND_EFFECTIVE_DATE_REQUIRED');
  }

  const updateRes = await db.query(
    `UPDATE classification_thresholds
     SET verification_status = 'da_xac_minh',
         publication_status = 'da_cong_bo',
         approved_by = $1,
         approved_at = CURRENT_TIMESTAMP,
         legal_ref = $2,
         effective_from = $3,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [verifiedBy || 'admin', finalLegalRef, finalEffectiveFrom, id]
  );

  const row = updateRes.rows[0];
  invalidateRuleCache();
  return row
    ? {
        ...row,
        verification_status: toCanonicalVerificationStatus(row.verification_status),
        publication_status: toCanonicalPublicationStatus(row.publication_status),
      }
    : row;
}

module.exports = {
  getRuleManagementCatalog,
  listThresholdRules,
  updateThresholdRule,
  verifyThresholdRule,
};
