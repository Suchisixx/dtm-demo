// Chi tiết và hành động kiểm duyệt cho từng thực thể: văn bản pháp luật, ngưỡng phân loại, QCVN.

const {
  defaultDb,
  parseJsonSafe,
  formatDateOnly,
  toDbPublicationStatus,
} = require('../repository-shared');
const { invalidateRuleCache } = require('../rule-cache');
const {
  toVietnameseModerationStatus,
  getVietnameseStatusLabel,
  inferIssuingAgency,
  ensureModerationSchema,
  recordRuleVersionSnapshot,
} = require('./moderation-helpers');

function normalizeLawModerationRow(row) {
  if (!row) return null;
  const rawVerification =
    row.verification_status ||
    row.trang_thai_kiem_duyet ||
    (row.status === 'het_hieu_luc' ? 'het_hieu_luc' : 'da_xac_minh');
  const statusVi = toVietnameseModerationStatus(rawVerification, 'da_xac_minh');
  const detectionSource =
    row.detection_source || row.nguon_phat_hien || (row.last_crawled_mod ? 'crawler' : 'he_thong');
  const issuingAgency =
    row.issuing_agency || row.co_quan_ban_hanh || inferIssuingAgency(row.so, row.type, row.ten);
  const issuedDate =
    formatDateOnly(row.issued_date || row.ngay_ban_hanh || row.sort_date) ||
    (row.year ? `${row.year}-01-01` : null);
  const effectiveDate =
    formatDateOnly(row.effective_date || row.ngay_hieu_luc) || row.hieuluc || null;
  const detectedAt =
    row.detected_at || row.phat_hien_luc || row.last_crawled_mod || row.updated_at || null;
  const dieuKhoang = parseJsonSafe(row.dieu_khoang, []);

  return {
    id: row.id,
    ten: row.ten,
    so: row.so,
    type: row.type,
    year: row.year,
    issuing_agency: issuingAgency,
    issued_date: issuedDate,
    effective_date: effectiveDate,
    hieuluc: row.hieuluc || effectiveDate || 'Đang có hiệu lực',
    status: row.status || 'con_hieu_luc',
    detection_source: detectionSource,
    detection_source_label:
      detectionSource === 'crawler'
        ? 'Trình thu thập tự động'
        : detectionSource === 'thu_cong'
          ? 'Thêm thủ công'
          : 'Cơ sở dữ liệu hệ thống',
    detected_at: detectedAt,
    verification_status: statusVi,
    verification_status_label: getVietnameseStatusLabel(statusVi),
    reviewed_by: row.reviewed_by || row.nguoi_duyet || null,
    reviewed_at: row.reviewed_at || row.duyet_luc || null,
    review_note: row.review_note || row.ghi_chu_duyet || null,
    review_checklist: parseJsonSafe(row.review_checklist || row.danh_sach_kiem_tra, {}),
    mo_ta: row.mo_ta || '',
    note: row.note || '',
    link: row.link || '',
    dieu_khoang: Array.isArray(dieuKhoang) ? dieuKhoang : [],
    provisions_count: Array.isArray(dieuKhoang) ? dieuKhoang.length : 0,
    last_crawled_mod: row.last_crawled_mod || null,
    updated_at: row.updated_at || null,
  };
}

/**
 * 3.1. Danh sách văn bản pháp luật phục vụ kiểm duyệt
 */
async function listLawsForModeration({
  verificationStatus = null,
  detectionSource = null,
  type = null,
  dateFrom = null,
  dateTo = null,
  search = null,
  db = defaultDb,
} = {}) {
  await ensureModerationSchema(db);
  const res = await db.query(
    "SELECT * FROM laws ORDER BY COALESCE(sort_date, '') DESC, year DESC, id ASC"
  );
  let items = (res.rows || []).map(normalizeLawModerationRow);

  if (verificationStatus && verificationStatus !== 'tat_ca' && verificationStatus !== 'ALL') {
    const targetStatus = toVietnameseModerationStatus(verificationStatus);
    items = items.filter((item) => item.verification_status === targetStatus);
  }
  if (detectionSource && detectionSource !== 'tat_ca' && detectionSource !== 'ALL') {
    items = items.filter((item) => item.detection_source === detectionSource);
  }
  if (type && type !== 'tat_ca' && type !== 'ALL') {
    items = items.filter((item) => item.type === type);
  }
  if (dateFrom) {
    const fromStr = String(dateFrom).slice(0, 10);
    items = items.filter(
      (item) => !item.issued_date || String(item.issued_date).slice(0, 10) >= fromStr
    );
  }
  if (dateTo) {
    const toStr = String(dateTo).slice(0, 10);
    items = items.filter(
      (item) => !item.issued_date || String(item.issued_date).slice(0, 10) <= toStr
    );
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    items = items.filter(
      (item) =>
        String(item.ten || '')
          .toLowerCase()
          .includes(q) ||
        String(item.so || '')
          .toLowerCase()
          .includes(q) ||
        String(item.id || '')
          .toLowerCase()
          .includes(q) ||
        String(item.issuing_agency || '')
          .toLowerCase()
          .includes(q) ||
        String(item.mo_ta || '')
          .toLowerCase()
          .includes(q)
    );
  }

  return items;
}

/**
 * 3.1. Xem chi tiết một văn bản pháp luật kèm lịch sử kiểm duyệt & quy tắc liên quan
 */
async function getLawModerationDetail(lawId, { db = defaultDb } = {}) {
  await ensureModerationSchema(db);
  const cleanId = String(lawId || '').trim();
  if (!cleanId) throw new Error('LAW_ID_REQUIRED');

  const lawRes = await db.query('SELECT * FROM laws WHERE id = $1', [cleanId]);
  if (!lawRes.rows || lawRes.rowCount === 0) throw new Error('LAW_NOT_FOUND');
  const law = normalizeLawModerationRow(lawRes.rows[0]);

  const [historyRes, impactsRes, candidatesRes, thresholdsRes] = await Promise.all([
    db
      .query(
        `SELECT h.*, u.username AS actor_username, u.full_name AS actor_name
       FROM law_update_history h
       LEFT JOIN users u ON h.updated_by = u.id
       WHERE h.law_id = $1
       ORDER BY h.updated_at DESC, h.id DESC`,
        [cleanId]
      )
      .catch(() => ({ rows: [] })),
    db
      .query(`SELECT * FROM law_rule_impacts WHERE law_id = $1 ORDER BY created_at DESC, id DESC`, [
        cleanId,
      ])
      .catch(() => ({ rows: [] })),
    db
      .query(`SELECT * FROM rule_candidates WHERE law_id = $1 ORDER BY created_at DESC, id DESC`, [
        cleanId,
      ])
      .catch(() => ({ rows: [] })),
    db
      .query(
        `SELECT ct.id, ct.industry_code, COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name,
              ct.project_group, ct.legal_doc_required, ct.tq, ct.legal_ref, ct.verification_status
       FROM classification_thresholds ct
       LEFT JOIN industries ind ON ct.industry_code = ind.code
       WHERE ct.law_id = $1 OR ct.legal_ref ILIKE $2
       ORDER BY ct.industry_code, ct.tier_order ASC
       LIMIT 50`,
        [cleanId, `%${law.so || cleanId}%`]
      )
      .catch(() => ({ rows: [] })),
  ]);

  return {
    law,
    history: historyRes.rows || [],
    impacts: (impactsRes.rows || []).map((r) => ({
      ...r,
      status: toVietnameseModerationStatus(r.status, r.status),
    })),
    candidates: (candidatesRes.rows || []).map((r) => ({
      ...r,
      status: toVietnameseModerationStatus(r.status, 'cho_duyet'),
      proposed_data: parseJsonSafe(r.proposed_data, {}),
    })),
    relatedThresholds: (thresholdsRes.rows || []).map((r) => ({
      ...r,
      verification_status: toVietnameseModerationStatus(
        r.verification_status,
        'can_xac_minh_phap_ly'
      ),
    })),
  };
}

/**
 * 3.1. Kiểm duyệt văn bản pháp luật (Phê duyệt / Từ chối / Cần bổ sung thông tin / Ngừng áp dụng)
 * Lưu ý quan trọng: Phê duyệt văn bản KHÔNG tự động ghi đè các quy tắc phân loại hiện hành.
 */
async function reviewLawRecord(
  db,
  {
    lawId,
    decision,
    reviewNote = null,
    reviewedByUserId = null,
    reviewedByName = 'admin',
    metadataPatch = null,
  } = {}
) {
  await ensureModerationSchema(db);
  const cleanId = String(lawId || '').trim();
  if (!cleanId) throw new Error('LAW_ID_REQUIRED');

  const existingRes = await db.query('SELECT * FROM laws WHERE id = $1', [cleanId]);
  if (!existingRes.rows || existingRes.rowCount === 0) throw new Error('LAW_NOT_FOUND');
  const beforeLaw = normalizeLawModerationRow(existingRes.rows[0]);

  const normDecision = toVietnameseModerationStatus(decision, '');
  if (
    !['da_xac_minh', 'tu_choi', 'can_bo_sung', 'het_hieu_luc', 'cho_duyet'].includes(normDecision)
  ) {
    throw new Error('INVALID_REVIEW_DECISION');
  }

  const cleanNote = String(reviewNote || '').trim();
  if ((normDecision === 'tu_choi' || normDecision === 'can_bo_sung') && !cleanNote) {
    throw new Error('REVIEW_REASON_REQUIRED');
  }

  const nextStatus =
    normDecision === 'het_hieu_luc'
      ? 'het_hieu_luc'
      : metadataPatch?.status || existingRes.rows[0].status || 'con_hieu_luc';
  const nextHieuluc =
    normDecision === 'het_hieu_luc'
      ? 'Hết hiệu lực'
      : metadataPatch?.hieuluc || existingRes.rows[0].hieuluc || 'Đang có hiệu lực';

  const patchTen =
    metadataPatch?.ten !== undefined ? String(metadataPatch.ten).trim() : existingRes.rows[0].ten;
  const patchSo =
    metadataPatch?.so !== undefined ? String(metadataPatch.so).trim() : existingRes.rows[0].so;
  const patchType =
    metadataPatch?.type !== undefined
      ? String(metadataPatch.type).trim()
      : existingRes.rows[0].type;
  const patchAgency =
    metadataPatch?.issuing_agency !== undefined
      ? String(metadataPatch.issuing_agency).trim()
      : existingRes.rows[0].issuing_agency || inferIssuingAgency(patchSo, patchType, patchTen);
  const patchIssuedDate =
    metadataPatch?.issued_date !== undefined
      ? formatDateOnly(metadataPatch.issued_date)
      : formatDateOnly(existingRes.rows[0].issued_date || existingRes.rows[0].sort_date);
  const patchEffectiveDate =
    metadataPatch?.effective_date !== undefined
      ? formatDateOnly(metadataPatch.effective_date)
      : formatDateOnly(existingRes.rows[0].effective_date);
  const patchLink =
    metadataPatch?.link !== undefined ? metadataPatch.link : existingRes.rows[0].link;
  const patchMoTa =
    metadataPatch?.mo_ta !== undefined ? metadataPatch.mo_ta : existingRes.rows[0].mo_ta;
  const patchNote =
    metadataPatch?.note !== undefined ? metadataPatch.note : existingRes.rows[0].note;

  const updRes = await db.query(
    `UPDATE laws
     SET ten = $1,
         so = $2,
         type = $3,
         status = $4,
         hieuluc = $5,
         issuing_agency = $6,
         issued_date = $7,
         effective_date = $8,
         link = $9,
         mo_ta = $10,
         note = $11,
         verification_status = $12,
         reviewed_by = $13,
         reviewed_at = CURRENT_TIMESTAMP,
         review_note = $14
     WHERE id = $15
     RETURNING *`,
    [
      patchTen,
      patchSo,
      patchType,
      nextStatus,
      nextHieuluc,
      patchAgency,
      patchIssuedDate,
      patchEffectiveDate,
      patchLink,
      patchMoTa,
      patchNote,
      normDecision,
      String(reviewedByName),
      cleanNote || null,
      cleanId,
    ]
  );

  const afterLaw = normalizeLawModerationRow(updRes.rows[0]);

  const actionDesc = `[Kiểm duyệt văn bản: ${getVietnameseStatusLabel(normDecision)}] ${afterLaw.so || afterLaw.id}${cleanNote ? `, Lý do/Ghi chú: ${cleanNote}` : ''}`;
  await db
    .query(
      `INSERT INTO law_update_history (law_id, action, updated_by, description)
     VALUES ($1, $2, $3, $4)`,
      [cleanId, `kiem_duyet_${normDecision}`, reviewedByUserId, actionDesc]
    )
    .catch(() => {});

  return {
    before: beforeLaw,
    after: afterLaw,
  };
}

/**
 * 3.2. Xem chi tiết một quy tắc phân loại kèm lịch sử phiên bản (`phien_ban_quy_tac`) & đề xuất thay đổi
 */
async function getThresholdModerationDetail(id, { db = defaultDb } = {}) {
  await ensureModerationSchema(db);
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_RULE_ID');

  const res = await db.query(
    `SELECT ct.*, COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name,
            ind.verification_status AS industry_verification_status,
            ind.source_document AS industry_source_document
     FROM classification_thresholds ct
     LEFT JOIN industries ind ON ct.industry_code = ind.code
     WHERE ct.id = $1`,
    [numericId]
  );
  if (!res.rows || res.rowCount === 0) throw new Error('RULE_NOT_FOUND');
  const row = res.rows[0];
  const statusVi = toVietnameseModerationStatus(row.verification_status, 'can_xac_minh_phap_ly');

  const [versionsRes, proposalsRes, lawRes] = await Promise.all([
    db
      .query(
        `SELECT rv.*, u.username AS actor_username, u.full_name AS actor_name
       FROM rule_versions rv
       LEFT JOIN users u ON rv.changed_by = u.id
       WHERE rv.rule_id = $1
       ORDER BY rv.changed_at DESC, rv.id DESC`,
        [numericId]
      )
      .catch(() => ({ rows: [] })),
    db
      .query(
        `SELECT * FROM rule_candidates
       WHERE target_code = $1 OR target_code = $2
       ORDER BY created_at DESC, id DESC`,
        [String(numericId), String(row.industry_code)]
      )
      .catch(() => ({ rows: [] })),
    row.law_id
      ? db
          .query('SELECT id, so, ten, status, hieuluc, link FROM laws WHERE id = $1', [row.law_id])
          .catch(() => ({ rows: [] }))
      : Promise.resolve({ rows: [] }),
  ]);

  return {
    rule: {
      ...row,
      industry_name: row.industry_name || row.industry_code,
      min_value: parseFloat(row.min_value),
      max_value:
        row.max_value !== null && row.max_value !== undefined ? parseFloat(row.max_value) : null,
      effective_from: formatDateOnly(row.effective_from),
      effective_to: formatDateOnly(row.effective_to),
      verification_status: statusVi,
      verification_status_label: getVietnameseStatusLabel(statusVi),
      publication_status: toDbPublicationStatus(row.publication_status || 'da_cong_bo'),
      review_checklist: parseJsonSafe(row.review_checklist || row.danh_sach_kiem_tra, {}),
    },
    relatedLaw: lawRes.rows?.[0] || null,
    versions: (versionsRes.rows || []).map((v) => ({
      ...v,
      expression: parseJsonSafe(v.expression, {}),
    })),
    proposals: (proposalsRes.rows || []).map((p) => ({
      ...p,
      status: toVietnameseModerationStatus(p.status, 'cho_duyet'),
      status_label: getVietnameseStatusLabel(p.status),
      proposed_data: parseJsonSafe(p.proposed_data, {}),
      diff_summary: parseJsonSafe(p.diff_summary, {}),
    })),
  };
}

/**
 * 3.2 & 3.3. Tạo đề xuất thay đổi quy tắc phân loại hoặc QCVN (`de_xuat_quy_tac` / `rule_candidates`)
 * Giữ nguyên quy tắc đang có hiệu lực (`da_xac_minh`) cho đến khi đề xuất được phê duyệt!
 */
async function createModerationProposal(
  db,
  {
    targetType = 'nguong_phan_loai',
    targetId = null,
    targetCode = null,
    lawId = null,
    lawTitle = null,
    title = '',
    proposedData = {},
    sourceExcerpt = '',
    reason = '',
    createdByUserId: _createdByUserId = null,
    createdByName = 'admin',
  } = {}
) {
  await ensureModerationSchema(db);
  const normType = String(targetType || '').toLowerCase();
  const isQcvn = normType === 'qcvn' || normType === 'quy_chuan_qcvn';
  const dbTargetType = isQcvn ? 'QCVN' : 'CLASSIFICATION_THRESHOLD';

  let beforeSnapshot = null;
  let resolvedTargetCode = String(targetCode || targetId || '').trim();
  let resolvedLawId = String(lawId || proposedData.law_id || 'cap_nhat_thu_cong').trim();
  let resolvedTitle = String(title || '').trim();

  if (!isQcvn && targetId) {
    const thrRes = await db.query(
      `SELECT ct.*, COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name
       FROM classification_thresholds ct
       LEFT JOIN industries ind ON ct.industry_code = ind.code
       WHERE ct.id = $1`,
      [Number(targetId)]
    );
    if (!thrRes.rows || thrRes.rowCount === 0) throw new Error('RULE_NOT_FOUND');
    beforeSnapshot = thrRes.rows[0];
    resolvedTargetCode = beforeSnapshot.industry_code;
    resolvedLawId = String(
      lawId || proposedData.law_id || beforeSnapshot.law_id || 'vbhn_49_2026'
    ).trim();
    if (!resolvedTitle) {
      resolvedTitle = `Đề xuất điều chỉnh quy tắc #${beforeSnapshot.id}: Ngành ${beforeSnapshot.industry_name}`;
    }
  } else if (isQcvn && resolvedTargetCode) {
    const qRes = await db.query('SELECT * FROM qcvns WHERE id = $1', [resolvedTargetCode]);
    if (qRes.rows && qRes.rowCount > 0) {
      beforeSnapshot = {
        ...qRes.rows[0],
        tham_so: parseJsonSafe(qRes.rows[0].tham_so, []),
      };
      if (!resolvedTitle) {
        resolvedTitle = `Đề xuất cập nhật quy chuẩn ${beforeSnapshot.id}: ${beforeSnapshot.ten}`;
      }
    }
  }

  if (!resolvedTargetCode) throw new Error('TARGET_CODE_REQUIRED');
  if (!resolvedTitle) resolvedTitle = `Đề xuất cập nhật ${resolvedTargetCode}`;

  if (resolvedLawId) {
    try {
      const lawCheck = await db.query('SELECT id FROM laws WHERE id = $1 LIMIT 1', [resolvedLawId]);
      if (!lawCheck.rows || lawCheck.rowCount === 0) {
        const fallbackLaw = await db.query(
          "SELECT id FROM laws WHERE id IN ('vbhn_49_2026', 'nd_08_2022', 'luat_bvmt_2020') ORDER BY id DESC LIMIT 1"
        );
        resolvedLawId = fallbackLaw.rows?.[0]?.id || null;
      }
    } catch {
      // Bỏ qua trong môi trường giả lập không có bảng laws đầy đủ
    }
  }

  const enrichedProposedData = {
    ...proposedData,
    ...(targetId && !isQcvn
      ? { thresholdId: Number(targetId), supersedeThresholdId: Number(targetId) }
      : {}),
    nguoi_de_xuat: createdByName,
    ly_do_de_xuat: reason,
  };

  const diffSummary = {
    truoc_thay_doi: beforeSnapshot,
    sau_thay_doi: enrichedProposedData,
    nguoi_tao: createdByName,
    ly_do: reason,
    tao_luc: new Date().toISOString(),
  };

  const insRes = await db.query(
    `INSERT INTO rule_candidates (
       law_id, law_title, target_type, target_code, title,
       proposed_data, diff_summary, extraction_confidence, source_excerpt,
       status, review_note, created_at, updated_at
     ) VALUES (
       $1, $2, $3, $4, $5,
       $6::jsonb, $7::jsonb, 'cao', $8,
       'cho_duyet', $9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
     )
     RETURNING *`,
    [
      resolvedLawId,
      lawTitle ||
        proposedData.legal_ref ||
        proposedData.sourceDocument ||
        'Đề xuất kiểm duyệt quản trị viên',
      dbTargetType,
      resolvedTargetCode,
      resolvedTitle,
      JSON.stringify(enrichedProposedData),
      JSON.stringify(diffSummary),
      sourceExcerpt || proposedData.legal_ref || proposedData.sourceDocument || reason || null,
      reason || null,
    ]
  );

  const row = insRes.rows[0];
  return {
    ...row,
    status: toVietnameseModerationStatus(row.status, 'cho_duyet'),
    status_label: getVietnameseStatusLabel(row.status),
    proposed_data: parseJsonSafe(row.proposed_data, {}),
    diff_summary: parseJsonSafe(row.diff_summary, {}),
  };
}

/**
 * 3.2. Kiểm duyệt trực tiếp một quy tắc phân loại (`nguong_phan_loai` / `classification_thresholds`)
 * Hỗ trợ:
 *   - Phê duyệt (`da_xac_minh`): Bắt buộc căn cứ pháp lý (`legalRef`) & ngày bắt đầu hiệu lực (`effectiveFrom`), lưu bản chụp trạng thái vào `phien_ban_quy_tac`.
 *   - Từ chối (`tu_choi`): Bắt buộc lý do (`reviewNote`), chuyển `publication_status = 'tu_choi'` để loại khỏi tập quy tắc thực thi.
 *   - Yêu cầu bổ sung thông tin (`can_bo_sung`): Bắt buộc lý do (`reviewNote`).
 *   - Đánh dấu cần xác minh (`can_xac_minh_phap_ly`) hoặc đưa về chờ duyệt (`cho_duyet`).
 */
async function reviewThresholdRuleRecord(
  db,
  {
    id,
    decision,
    legalRef = null,
    sourceRef = null,
    effectiveFrom = null,
    effectiveTo = null,
    reviewNote = null,
    patch = null,
    reviewedByUserId = null,
    reviewedByName = 'admin',
  } = {}
) {
  await ensureModerationSchema(db);
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_RULE_ID');

  const existingRes = await db.query('SELECT * FROM classification_thresholds WHERE id = $1', [
    numericId,
  ]);
  if (!existingRes.rows || existingRes.rowCount === 0) throw new Error('RULE_NOT_FOUND');
  const before = existingRes.rows[0];

  const normDecision = toVietnameseModerationStatus(decision, '');
  if (
    !['da_xac_minh', 'tu_choi', 'can_bo_sung', 'can_xac_minh_phap_ly', 'cho_duyet'].includes(
      normDecision
    )
  ) {
    throw new Error('INVALID_REVIEW_DECISION');
  }

  const cleanNote = String(reviewNote || '').trim();
  if ((normDecision === 'tu_choi' || normDecision === 'can_bo_sung') && !cleanNote) {
    throw new Error('REVIEW_REASON_REQUIRED');
  }

  const finalLegalRef = String(legalRef ?? patch?.legal_ref ?? before.legal_ref ?? '').trim();
  const finalSourceRef = String(
    sourceRef ?? patch?.source_ref ?? before.source_ref ?? finalLegalRef
  ).trim();
  const finalEffectiveFrom = formatDateOnly(
    effectiveFrom ?? patch?.effective_from ?? before.effective_from
  );
  const finalEffectiveTo = formatDateOnly(
    effectiveTo ?? patch?.effective_to ?? before.effective_to
  );

  if (normDecision === 'da_xac_minh' && (!finalLegalRef || !finalEffectiveFrom)) {
    throw new Error('LEGAL_REF_AND_EFFECTIVE_DATE_REQUIRED');
  }

  const nextMin =
    patch?.min_value !== undefined ? parseFloat(patch.min_value) : parseFloat(before.min_value);
  const nextMax =
    patch?.max_value !== undefined
      ? patch.max_value === null || patch.max_value === ''
        ? null
        : parseFloat(patch.max_value)
      : before.max_value !== null && before.max_value !== undefined
        ? parseFloat(before.max_value)
        : null;
  const nextOperator = patch?.operator !== undefined ? patch.operator : before.operator || '>=';
  const nextUnit = patch?.unit !== undefined ? patch.unit : before.unit;
  const nextGroup = patch?.project_group !== undefined ? patch.project_group : before.project_group;
  const nextDoc =
    patch?.legal_doc_required !== undefined ? patch.legal_doc_required : before.legal_doc_required;
  const nextTq = patch?.tq !== undefined ? patch.tq : before.tq;
  const nextStage = patch?.process_stage !== undefined ? patch.process_stage : before.process_stage;
  const nextPhuLuc = patch?.phu_luc !== undefined ? patch.phu_luc : before.phu_luc;
  const nextLawId = patch?.law_id !== undefined ? patch.law_id : before.law_id;

  const nextPublicationStatus =
    normDecision === 'da_xac_minh'
      ? 'da_cong_bo'
      : normDecision === 'tu_choi'
        ? 'tu_choi'
        : toDbPublicationStatus(before.publication_status || 'da_cong_bo');

  const nextVersion = `v${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${normDecision}`;

  const updRes = await db.query(
    `UPDATE classification_thresholds
     SET min_value = $1,
         max_value = $2,
         operator = $3,
         unit = $4,
         project_group = $5,
         legal_doc_required = $6,
         tq = $7,
         process_stage = $8,
         phu_luc = $9,
         legal_ref = $10,
         source_ref = $11,
         law_id = $12,
         effective_from = $13,
         effective_to = $14,
         verification_status = $15,
         publication_status = $16,
         rule_version = $17,
         approved_by = $18,
         approved_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $19
     RETURNING *`,
    [
      nextMin,
      nextMax,
      nextOperator,
      nextUnit,
      nextGroup,
      nextDoc,
      nextTq,
      nextStage,
      nextPhuLuc,
      finalLegalRef || null,
      finalSourceRef || null,
      nextLawId || null,
      finalEffectiveFrom || null,
      finalEffectiveTo || null,
      normDecision,
      nextPublicationStatus,
      nextVersion,
      String(reviewedByName),
      numericId,
    ]
  );

  const after = updRes.rows[0];
  invalidateRuleCache();

  await recordRuleVersionSnapshot(db, {
    ruleId: numericId,
    version: nextVersion,
    targetType: 'nguong_phan_loai',
    targetCode: `${after.industry_code}#${numericId}`,
    beforeData: before,
    afterData: after,
    changedBy: reviewedByUserId,
    changedByName: reviewedByName,
    legalBasis: finalLegalRef,
    effectiveFrom: finalEffectiveFrom,
    effectiveTo: finalEffectiveTo,
    changeReason:
      `[${getVietnameseStatusLabel(normDecision)}] ${cleanNote || finalLegalRef || ''}`.trim(),
  });

  return {
    before,
    after: {
      ...after,
      min_value: parseFloat(after.min_value),
      max_value:
        after.max_value !== null && after.max_value !== undefined
          ? parseFloat(after.max_value)
          : null,
      effective_from: formatDateOnly(after.effective_from),
      effective_to: formatDateOnly(after.effective_to),
      verification_status: normDecision,
      verification_status_label: getVietnameseStatusLabel(normDecision),
    },
  };
}

/**
 * 3.3. Xem chi tiết một quy chuẩn QCVN kèm bảng đầy đủ thông số môi trường (`tham_so`) và lịch sử kiểm duyệt
 */
async function getQcvnModerationDetail(qcvnId, { db = defaultDb } = {}) {
  await ensureModerationSchema(db);
  const cleanId = String(qcvnId || '').trim();
  if (!cleanId) throw new Error('QCVN_ID_REQUIRED');

  const res = await db.query('SELECT * FROM qcvns WHERE id = $1', [cleanId]);
  if (!res.rows || res.rowCount === 0) throw new Error('QCVN_NOT_FOUND');
  const row = res.rows[0];
  const statusVi = toVietnameseModerationStatus(row.verification_status, 'can_xac_minh_phap_ly');
  const thamSo = parseJsonSafe(row.tham_so, []);

  const [proposalsRes, versionsRes] = await Promise.all([
    db
      .query(
        `SELECT * FROM rule_candidates WHERE target_code = $1 ORDER BY created_at DESC, id DESC`,
        [cleanId]
      )
      .catch(() => ({ rows: [] })),
    db
      .query(
        `SELECT rv.*, u.username AS actor_username, u.full_name AS actor_name
       FROM rule_versions rv
       LEFT JOIN users u ON rv.changed_by = u.id
       WHERE rv.change_reason ILIKE $1
       ORDER BY rv.changed_at DESC, rv.id DESC
       LIMIT 30`,
        [`%${cleanId}%`]
      )
      .catch(() => ({ rows: [] })),
  ]);

  return {
    qcvn: {
      ...row,
      tham_so: Array.isArray(thamSo) ? thamSo : [],
      parameter_count: Array.isArray(thamSo)
        ? thamSo.filter((p) => p && (p.ten || p.key || p.chi_tieu)).length
        : 0,
      effective_from: formatDateOnly(row.effective_from),
      effective_to: formatDateOnly(row.effective_to),
      mandatory_for_all_from: formatDateOnly(row.mandatory_for_all_from),
      verification_status: statusVi,
      verification_status_label: getVietnameseStatusLabel(statusVi),
      review_checklist: parseJsonSafe(row.review_checklist || row.danh_sach_kiem_tra, {}),
      replaces: parseJsonSafe(row.replaces, null),
      transition_rules: parseJsonSafe(row.transition_rules, null),
    },
    proposals: (proposalsRes.rows || []).map((p) => ({
      ...p,
      status: toVietnameseModerationStatus(p.status, 'cho_duyet'),
      status_label: getVietnameseStatusLabel(p.status),
      proposed_data: parseJsonSafe(p.proposed_data, {}),
      diff_summary: parseJsonSafe(p.diff_summary, {}),
    })),
    versions: (versionsRes.rows || []).map((v) => ({
      ...v,
      expression: parseJsonSafe(v.expression, {}),
    })),
  };
}

/**
 * 3.3. Kiểm duyệt hoặc cập nhật bản ghi QCVN (Phê duyệt / Từ chối / Cần bổ sung / Cần xác minh / Chỉnh sửa thông số)
 */
async function reviewQcvnCatalogRecord(
  db,
  {
    id,
    decision,
    sourceDocument = null,
    effectiveFrom = null,
    effectiveTo = null,
    reviewNote = null,
    patch = null,
    validateQcvnParametersFn = null,
    reviewedByUserId = null,
    reviewedByName = 'admin',
  } = {}
) {
  await ensureModerationSchema(db);
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('QCVN_ID_REQUIRED');

  const existingRes = await db.query('SELECT * FROM qcvns WHERE id = $1', [cleanId]);
  if (!existingRes.rows || existingRes.rowCount === 0) throw new Error('QCVN_NOT_FOUND');
  const before = existingRes.rows[0];

  const normDecision = toVietnameseModerationStatus(decision, '');
  if (
    ![
      'da_xac_minh',
      'tu_choi',
      'can_bo_sung',
      'can_xac_minh_phap_ly',
      'cho_duyet',
      'het_hieu_luc',
    ].includes(normDecision)
  ) {
    throw new Error('INVALID_REVIEW_DECISION');
  }

  const cleanNote = String(reviewNote || '').trim();
  if ((normDecision === 'tu_choi' || normDecision === 'can_bo_sung') && !cleanNote) {
    throw new Error('REVIEW_REASON_REQUIRED');
  }

  const finalSourceDoc = String(
    sourceDocument ?? patch?.source_document ?? before.source_document ?? ''
  ).trim();
  if (normDecision === 'da_xac_minh' && !finalSourceDoc) {
    throw new Error('SOURCE_DOCUMENT_REQUIRED');
  }

  let nextThamSo = parseJsonSafe(before.tham_so, []);
  if (patch?.tham_so !== undefined) {
    nextThamSo =
      typeof validateQcvnParametersFn === 'function'
        ? validateQcvnParametersFn(patch.tham_so)
        : patch.tham_so;
  }

  const nextTen = patch?.ten !== undefined ? String(patch.ten).trim() : before.ten;
  const nextApDung = patch?.ap_dung !== undefined ? patch.ap_dung : before.ap_dung;
  const nextStandardCode =
    patch?.standard_code !== undefined ? patch.standard_code : before.standard_code;
  const nextStandardVersion =
    patch?.standard_version !== undefined ? patch.standard_version : before.standard_version;
  const nextSourceType = patch?.source_type !== undefined ? patch.source_type : before.source_type;
  const nextColumnCode = patch?.column_code !== undefined ? patch.column_code : before.column_code;
  const nextFlowRange = patch?.flow_range !== undefined ? patch.flow_range : before.flow_range;
  const nextEffFrom = formatDateOnly(
    effectiveFrom ?? patch?.effective_from ?? before.effective_from
  );
  const nextEffTo = formatDateOnly(effectiveTo ?? patch?.effective_to ?? before.effective_to);

  const nextPublicationStatus =
    normDecision === 'da_xac_minh'
      ? 'da_cong_bo'
      : normDecision === 'tu_choi'
        ? 'tu_choi'
        : toDbPublicationStatus(before.publication_status || 'da_cong_bo');
  const nextVersion = `v${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${normDecision}`;

  const updRes = await db.query(
    `UPDATE qcvns
     SET ten = $1,
         ap_dung = $2,
         tham_so = $3::jsonb,
         standard_code = $4,
         standard_version = $5,
         source_type = $6,
         column_code = $7,
         flow_range = $8,
         effective_from = $9,
         effective_to = $10,
         source_document = $11,
         verification_status = $12,
         publication_status = $13,
         rule_version = $14,
         verified_by = $15,
         verified_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $16
     RETURNING *`,
    [
      nextTen,
      nextApDung,
      JSON.stringify(nextThamSo),
      nextStandardCode,
      nextStandardVersion,
      nextSourceType,
      nextColumnCode,
      nextFlowRange,
      nextEffFrom,
      nextEffTo,
      finalSourceDoc || null,
      normDecision,
      nextPublicationStatus,
      nextVersion,
      String(reviewedByName),
      cleanId,
    ]
  );

  const after = updRes.rows[0];
  invalidateRuleCache();

  await recordRuleVersionSnapshot(db, {
    ruleId: null,
    version: nextVersion,
    targetType: 'quy_chuan_qcvn',
    targetCode: cleanId,
    beforeData: { ...before, tham_so: parseJsonSafe(before.tham_so, []) },
    afterData: { ...after, tham_so: nextThamSo },
    changedBy: reviewedByUserId,
    changedByName: reviewedByName,
    legalBasis: finalSourceDoc,
    effectiveFrom: nextEffFrom,
    effectiveTo: nextEffTo,
    changeReason:
      `[QCVN ${cleanId} - ${getVietnameseStatusLabel(normDecision)}] ${cleanNote || finalSourceDoc || ''}`.trim(),
  });

  return {
    before,
    after: {
      ...after,
      tham_so: nextThamSo,
      effective_from: formatDateOnly(after.effective_from),
      effective_to: formatDateOnly(after.effective_to),
      verification_status: normDecision,
      verification_status_label: getVietnameseStatusLabel(normDecision),
    },
  };
}

/**
 * 5.1. Tổng quan kiểm duyệt dữ liệu pháp lý (3 nhóm chỉ số KPI Chờ xử lý / Đã phê duyệt / Đã từ chối & hàng đợi công việc cần xử lý)
 */

module.exports = {
  listLawsForModeration,
  getLawModerationDetail,
  reviewLawRecord,
  getThresholdModerationDetail,
  createModerationProposal,
  reviewThresholdRuleRecord,
  getQcvnModerationDetail,
  reviewQcvnCatalogRecord,
};
