// Tổng hợp hàng đợi kiểm duyệt, lưu checklist xác minh và truy vấn lịch sử kiểm duyệt.

const { defaultDb, parseJsonSafe, formatDateOnly } = require('../repository-shared');
const { invalidateRuleCache } = require('../rule-cache');
const {
  toVietnameseModerationStatus,
  getVietnameseStatusLabel,
  ensureModerationSchema,
} = require('./moderation-helpers');
const { listLawsForModeration } = require('./moderation-entity-actions');

async function getModerationOverview({ db = defaultDb } = {}) {
  await ensureModerationSchema(db);
  const [laws, thrRes, qcvnRes, candRes, impRes] = await Promise.all([
    listLawsForModeration({ db }),
    db.query(
      `SELECT ct.id, ct.industry_code, COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name,
              ct.project_group, ct.legal_doc_required, ct.tq, ct.legal_ref, ct.effective_from, ct.verification_status, ct.updated_at
       FROM classification_thresholds ct
       LEFT JOIN industries ind ON ct.industry_code = ind.code`
    ),
    db.query(
      'SELECT id, ten, source_type, standard_code, effective_from, verification_status, source_document, updated_at FROM qcvns'
    ),
    db
      .query('SELECT * FROM rule_candidates ORDER BY created_at DESC, id DESC LIMIT 100')
      .catch(() => ({ rows: [] })),
    db
      .query('SELECT * FROM law_rule_impacts ORDER BY created_at DESC, id DESC LIMIT 100')
      .catch(() => ({ rows: [] })),
  ]);

  const thresholds = (thrRes.rows || []).map((r) => ({
    ...r,
    verification_status: toVietnameseModerationStatus(
      r.verification_status,
      'can_xac_minh_phap_ly'
    ),
  }));
  const qcvns = (qcvnRes.rows || []).map((q) => ({
    ...q,
    verification_status: toVietnameseModerationStatus(
      q.verification_status,
      'can_xac_minh_phap_ly'
    ),
  }));
  const candidates = (candRes.rows || []).map((c) => ({
    ...c,
    status: toVietnameseModerationStatus(c.status, 'cho_duyet'),
  }));
  const impacts = (impRes.rows || []).map((i) => ({
    ...i,
    status:
      String(i.status || '').toLowerCase() === 'open' || i.status === 'dang_mo'
        ? 'dang_mo'
        : 'da_xu_ly',
  }));

  const pendingStatuses = ['cho_duyet', 'can_bo_sung', 'can_xac_minh_phap_ly'];
  const pendingLaws = laws.filter((l) => pendingStatuses.includes(l.verification_status));
  const pendingThresholds = thresholds.filter((t) =>
    pendingStatuses.includes(t.verification_status)
  );
  const pendingRuleCands = candidates.filter(
    (c) => c.target_type !== 'QCVN' && ['cho_duyet', 'can_bo_sung'].includes(c.status)
  );
  const pendingQcvns = qcvns.filter((q) => pendingStatuses.includes(q.verification_status));
  const pendingQcvnCands = candidates.filter(
    (c) => c.target_type === 'QCVN' && ['cho_duyet', 'can_bo_sung'].includes(c.status)
  );

  const pendingLawsCount = pendingLaws.length;
  const unverifiedRulesCount = pendingThresholds.length + pendingRuleCands.length;
  const unverifiedQcvnsCount = pendingQcvns.length + pendingQcvnCands.length;
  const totalPendingCount = pendingLawsCount + unverifiedRulesCount + unverifiedQcvnsCount;

  const approvedLawsCount = laws.filter((l) => l.verification_status === 'da_xac_minh').length;
  const approvedRulesCount =
    thresholds.filter((t) => t.verification_status === 'da_xac_minh').length +
    candidates.filter((c) => c.target_type !== 'QCVN' && c.status === 'da_xac_minh').length;
  const approvedQcvnsCount =
    qcvns.filter((q) => q.verification_status === 'da_xac_minh').length +
    candidates.filter((c) => c.target_type === 'QCVN' && c.status === 'da_xac_minh').length;
  const approvedTotalCount = approvedLawsCount + approvedRulesCount + approvedQcvnsCount;

  const rejectedLawsCount = laws.filter((l) => l.verification_status === 'tu_choi').length;
  const rejectedRulesCount =
    thresholds.filter((t) => t.verification_status === 'tu_choi').length +
    candidates.filter((c) => c.target_type !== 'QCVN' && c.status === 'tu_choi').length;
  const rejectedQcvnsCount =
    qcvns.filter((q) => q.verification_status === 'tu_choi').length +
    candidates.filter((c) => c.target_type === 'QCVN' && c.status === 'tu_choi').length;
  const rejectedTotalCount = rejectedLawsCount + rejectedRulesCount + rejectedQcvnsCount;

  // Hàng đợi công việc cần xử lý (KHÔNG trộn bản ghi đã phê duyệt hoặc đã từ chối)
  const queueItems = [
    ...pendingLaws.map((l) => ({
      uid: `van_ban:${l.id}`,
      loai_du_lieu: 'van_ban',
      loai_du_lieu_label: 'Văn bản pháp luật',
      sub_type: 'law',
      ma: l.id,
      so_hieu: l.so,
      tieu_de: l.ten || l.so,
      nguon: l.detection_source || 'he_thong',
      nguon_label: l.detection_source_label,
      nguoi_de_xuat:
        l.detection_source === 'crawler'
          ? 'Trình thu thập dữ liệu tự động'
          : l.reviewed_by || 'Quản trị viên',
      thoi_gian: l.detected_at || l.updated_at || l.issued_date,
      ngay_ban_hanh: l.issued_date || null,
      ngay_hieu_luc: l.effective_date || null,
      trang_thai: l.verification_status,
      trang_thai_label: l.verification_status_label,
    })),
    ...pendingRuleCands.map((c) => {
      const pData = parseJsonSafe(c.proposed_data, {});
      return {
        uid: `de_xuat:${c.id}`,
        loai_du_lieu: 'quy_tac',
        loai_du_lieu_label: 'Đề xuất quy tắc phân loại',
        sub_type: 'candidate',
        ma: String(c.id),
        so_hieu: c.target_code,
        tieu_de: c.title || `Đề xuất quy tắc #${c.id} (${c.target_code})`,
        nguon: c.law_id && c.law_id !== 'cap_nhat_thu_cong' ? 'crawler' : 'thu_cong',
        nguon_label:
          c.law_id && c.law_id !== 'cap_nhat_thu_cong' ? 'Đồng bộ văn bản' : 'Đề xuất thủ công',
        nguoi_de_xuat: pData.nguoi_de_xuat || 'Hệ thống / Quản trị viên',
        thoi_gian: c.created_at || c.updated_at,
        ngay_ban_hanh: null,
        ngay_hieu_luc: pData.effective_from || pData.effectiveFrom || null,
        trang_thai: c.status,
        trang_thai_label: getVietnameseStatusLabel(c.status),
      };
    }),
    ...pendingThresholds.map((t) => ({
      uid: `quy_tac:${t.id}`,
      loai_du_lieu: 'quy_tac',
      loai_du_lieu_label: 'Quy tắc phân loại',
      sub_type: 'threshold',
      ma: String(t.id),
      so_hieu: `#${t.id}`,
      tieu_de: `${t.industry_name || t.industry_code}, ${t.project_group} (${t.legal_doc_required})`,
      nguon: 'he_thong',
      nguon_label: 'Danh mục hệ thống',
      nguoi_de_xuat: 'Danh mục quy tắc',
      thoi_gian: t.updated_at,
      ngay_ban_hanh: null,
      ngay_hieu_luc: formatDateOnly(t.effective_from),
      trang_thai: t.verification_status,
      trang_thai_label: getVietnameseStatusLabel(t.verification_status),
    })),
    ...pendingQcvnCands.map((c) => {
      const pData = parseJsonSafe(c.proposed_data, {});
      return {
        uid: `de_xuat:${c.id}`,
        loai_du_lieu: 'qcvn',
        loai_du_lieu_label: 'Đề xuất QCVN',
        sub_type: 'candidate',
        ma: String(c.id),
        so_hieu: c.target_code,
        tieu_de: c.title || `Đề xuất QCVN #${c.id} (${c.target_code})`,
        nguon: c.law_id && c.law_id !== 'cap_nhat_thu_cong' ? 'crawler' : 'thu_cong',
        nguon_label:
          c.law_id && c.law_id !== 'cap_nhat_thu_cong' ? 'Đồng bộ văn bản' : 'Đề xuất thủ công',
        nguoi_de_xuat: pData.nguoi_de_xuat || 'Hệ thống / Quản trị viên',
        thoi_gian: c.created_at || c.updated_at,
        ngay_ban_hanh: null,
        ngay_hieu_luc: pData.effective_from || pData.effectiveFrom || null,
        trang_thai: c.status,
        trang_thai_label: getVietnameseStatusLabel(c.status),
      };
    }),
    ...pendingQcvns.map((q) => ({
      uid: `qcvn:${q.id}`,
      loai_du_lieu: 'qcvn',
      loai_du_lieu_label: 'Quy chuẩn QCVN',
      sub_type: 'qcvn',
      ma: q.id,
      so_hieu: q.standard_code || q.id,
      tieu_de: q.ten || q.id,
      nguon: 'he_thong',
      nguon_label: 'Danh mục hệ thống',
      nguoi_de_xuat: 'Danh mục QCVN',
      thoi_gian: q.updated_at,
      ngay_ban_hanh: null,
      ngay_hieu_luc: formatDateOnly(q.effective_from),
      trang_thai: q.verification_status,
      trang_thai_label: getVietnameseStatusLabel(q.verification_status),
    })),
  ].sort((a, b) => new Date(b.thoi_gian || 0).getTime() - new Date(a.thoi_gian || 0).getTime());

  const recentActionRequired = queueItems.slice(0, 12);

  return {
    lastUpdatedAt: new Date().toISOString(),
    stats: {
      totalPendingCount,
      pendingLawsCount,
      unverifiedRulesCount,
      unverifiedQcvnsCount,
      approvedTotalCount,
      rejectedTotalCount,
      openImpactsCount: impacts.filter((i) => i.status === 'dang_mo').length,
      pending: {
        total: totalPendingCount,
        van_ban: pendingLawsCount,
        quy_tac: unverifiedRulesCount,
        qcvn: unverifiedQcvnsCount,
      },
      approved: {
        total: approvedTotalCount,
        van_ban: approvedLawsCount,
        quy_tac: approvedRulesCount,
        qcvn: approvedQcvnsCount,
      },
      rejected: {
        total: rejectedTotalCount,
        van_ban: rejectedLawsCount,
        quy_tac: rejectedRulesCount,
        qcvn: rejectedQcvnsCount,
      },
    },
    queueItems,
    recentActionRequired,
  };
}

/**
 * Mục 9: Lưu trạng thái Checklist xác minh thật vào PostgreSQL (không lưu giả ở frontend).
 * Chỉ hỗ trợ rà soát, KHÔNG tự động thay đổi trạng thái phê duyệt pháp lý.
 */
async function saveModerationChecklist(
  db,
  { targetType, targetId, checklist = {}, updatedBy = null, updatedByName = 'admin' } = {}
) {
  await ensureModerationSchema(db);
  const typeNorm = String(targetType || '')
    .toLowerCase()
    .trim();
  const cleanId = String(targetId || '').trim();
  if (!cleanId) throw new Error('TARGET_ID_REQUIRED');

  const safeChecklist = {};
  if (checklist && typeof checklist === 'object') {
    for (const [k, v] of Object.entries(checklist)) {
      if (typeof k === 'string' && k.length <= 80) {
        safeChecklist[k] = Boolean(v);
      }
    }
  }
  const payload = {
    items: safeChecklist,
    updated_by: updatedByName,
    updated_by_id: updatedBy,
    updated_at: new Date().toISOString(),
  };

  let res;
  if (typeNorm === 'van_ban' || typeNorm === 'law') {
    res = await db.query(
      `UPDATE laws SET review_checklist = $1::jsonb WHERE id = $2 RETURNING id, review_checklist`,
      [JSON.stringify(payload), cleanId]
    );
  } else if (typeNorm === 'quy_tac' || typeNorm === 'threshold') {
    const numId = Number(cleanId);
    if (!Number.isInteger(numId) || numId <= 0) throw new Error('INVALID_RULE_ID');
    res = await db.query(
      `UPDATE classification_thresholds SET review_checklist = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, review_checklist`,
      [JSON.stringify(payload), numId]
    );
  } else if (typeNorm === 'qcvn') {
    res = await db.query(
      `UPDATE qcvns SET review_checklist = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, review_checklist`,
      [JSON.stringify(payload), cleanId]
    );
  } else if (typeNorm === 'de_xuat' || typeNorm === 'candidate') {
    const numId = Number(cleanId);
    if (!Number.isInteger(numId) || numId <= 0) throw new Error('INVALID_CANDIDATE_ID');
    res = await db.query(
      `UPDATE rule_candidates SET review_checklist = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING id, review_checklist`,
      [JSON.stringify(payload), numId]
    );
  } else {
    throw new Error('INVALID_TARGET_TYPE');
  }

  if (!res.rows || res.rowCount === 0) throw new Error('RECORD_NOT_FOUND');
  if (typeNorm === 'quy_tac' || typeNorm === 'threshold' || typeNorm === 'qcvn') {
    invalidateRuleCache();
  }
  return {
    targetType: typeNorm,
    targetId: cleanId,
    review_checklist: parseJsonSafe(res.rows[0].review_checklist, payload),
  };
}

/**
 * Mục 5: Danh sách Lịch sử kiểm duyệt (Đã phê duyệt, Đã từ chối, Đã yêu cầu bổ sung, Hết hiệu lực & thay đổi phiên bản)
 */
async function listModerationHistory({
  targetType = null,
  status = null,
  actor = null,
  dateFrom = null,
  dateTo = null,
  search = null,
  db = defaultDb,
} = {}) {
  await ensureModerationSchema(db);
  const [laws, thrRes, qcvnRes, candRes, versionRes] = await Promise.all([
    listLawsForModeration({ db }),
    db.query(
      `SELECT ct.id, ct.industry_code, COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name,
              ct.project_group, ct.legal_doc_required, ct.tq, ct.legal_ref, ct.effective_from, ct.effective_to,
              ct.verification_status, ct.approved_by, ct.approved_at, ct.updated_at, ct.rule_version
       FROM classification_thresholds ct
       LEFT JOIN industries ind ON ct.industry_code = ind.code`
    ),
    db.query(
      `SELECT id, ten, standard_code, source_type, source_document, effective_from, effective_to,
              verification_status, verified_by, verified_at, updated_at, rule_version
       FROM qcvns`
    ),
    db
      .query(
        `SELECT rc.*, u.username AS reviewer_username, u.full_name AS reviewer_name
       FROM rule_candidates rc
       LEFT JOIN users u ON rc.reviewed_by = u.id
       ORDER BY COALESCE(rc.reviewed_at, rc.updated_at, rc.created_at) DESC
       LIMIT 200`
      )
      .catch(() => ({ rows: [] })),
    db
      .query(
        `SELECT rv.*, u.username AS actor_username, u.full_name AS actor_name
       FROM rule_versions rv
       LEFT JOIN users u ON rv.changed_by = u.id
       ORDER BY rv.changed_at DESC, rv.id DESC
       LIMIT 100`
      )
      .catch(() => ({ rows: [] })),
  ]);

  const historyStatuses = new Set(['da_xac_minh', 'tu_choi', 'can_bo_sung', 'het_hieu_luc']);
  const items = [];

  for (const l of laws) {
    if (!historyStatuses.has(l.verification_status)) continue;
    items.push({
      uid: `hist-van_ban-${l.id}`,
      loai_du_lieu: 'van_ban',
      loai_du_lieu_label: 'Văn bản pháp luật',
      sub_type: 'law',
      ma: l.id,
      so_hieu: l.so,
      tieu_de: l.ten || l.so,
      co_quan: l.issuing_agency,
      can_cu: l.so,
      hieu_luc: l.effective_date || l.hieuluc || '—',
      trang_thai: l.verification_status,
      trang_thai_label: l.verification_status_label,
      nguoi_thuc_hien: l.reviewed_by || 'Hệ thống / Quản trị viên',
      thoi_gian: l.reviewed_at || l.updated_at || l.issued_date,
      ghi_chu: l.review_note || '',
    });
  }

  for (const t of thrRes.rows || []) {
    const st = toVietnameseModerationStatus(t.verification_status, 'can_xac_minh_phap_ly');
    if (!historyStatuses.has(st)) continue;
    items.push({
      uid: `hist-quy_tac-${t.id}`,
      loai_du_lieu: 'quy_tac',
      loai_du_lieu_label: 'Quy tắc phân loại',
      sub_type: 'threshold',
      ma: String(t.id),
      so_hieu: `#${t.id}`,
      tieu_de: `${t.industry_name || t.industry_code}, ${t.project_group} (${t.legal_doc_required})`,
      can_cu: t.legal_ref || '—',
      hieu_luc: formatDateOnly(t.effective_from) || '—',
      trang_thai: st,
      trang_thai_label: getVietnameseStatusLabel(st),
      nguoi_thuc_hien: t.approved_by || 'Hệ thống / Quản trị viên',
      thoi_gian: t.approved_at || t.updated_at,
      ghi_chu: t.rule_version ? `Phiên bản ${t.rule_version}` : '',
    });
  }

  for (const q of qcvnRes.rows || []) {
    const st = toVietnameseModerationStatus(q.verification_status, 'can_xac_minh_phap_ly');
    if (!historyStatuses.has(st)) continue;
    items.push({
      uid: `hist-qcvn-${q.id}`,
      loai_du_lieu: 'qcvn',
      loai_du_lieu_label: 'Quy chuẩn QCVN',
      sub_type: 'qcvn',
      ma: q.id,
      so_hieu: q.standard_code || q.id,
      tieu_de: q.ten || q.id,
      can_cu: q.source_document || '—',
      hieu_luc: formatDateOnly(q.effective_from) || '—',
      trang_thai: st,
      trang_thai_label: getVietnameseStatusLabel(st),
      nguoi_thuc_hien: q.verified_by || 'Hệ thống / Quản trị viên',
      thoi_gian: q.verified_at || q.updated_at,
      ghi_chu: q.rule_version ? `Phiên bản ${q.rule_version}` : '',
    });
  }

  for (const c of candRes.rows || []) {
    const st = toVietnameseModerationStatus(c.status, 'cho_duyet');
    if (!historyStatuses.has(st)) continue;
    items.push({
      uid: `hist-de_xuat-${c.id}`,
      loai_du_lieu: c.target_type === 'QCVN' ? 'qcvn' : 'quy_tac',
      loai_du_lieu_label: c.target_type === 'QCVN' ? 'Đề xuất QCVN' : 'Đề xuất quy tắc',
      sub_type: 'candidate',
      ma: String(c.id),
      so_hieu: `ĐX-#${c.id}`,
      tieu_de: c.title || `${c.target_code}`,
      can_cu: c.source_excerpt || c.law_title || '—',
      hieu_luc: '—',
      trang_thai: st,
      trang_thai_label: getVietnameseStatusLabel(st),
      nguoi_thuc_hien: c.reviewer_name || c.reviewer_username || 'Quản trị viên',
      thoi_gian: c.reviewed_at || c.updated_at || c.created_at,
      ghi_chu: c.review_note || '',
    });
  }

  const versions = (versionRes.rows || []).map((v) => {
    const expr = parseJsonSafe(v.expression, {});
    return {
      id: v.id,
      rule_id: v.rule_id,
      version: v.version,
      target_type: expr.loai_doi_tuong || 'nguong_phan_loai',
      target_code: expr.ma_doi_tuong || (v.rule_id ? `#${v.rule_id}` : '—'),
      actor: v.actor_name || v.actor_username || expr.nguoi_thuc_hien || 'Quản trị viên',
      changed_at: v.changed_at,
      change_reason: v.change_reason || expr.ly_do || '',
      legal_basis: expr.can_cu_phap_ly || '',
    };
  });

  let filtered = items;
  if (targetType && targetType !== 'tat_ca' && targetType !== 'ALL') {
    filtered = filtered.filter((i) => i.loai_du_lieu === targetType);
  }
  if (status && status !== 'tat_ca' && status !== 'ALL') {
    const targetSt = toVietnameseModerationStatus(status);
    filtered = filtered.filter((i) => i.trang_thai === targetSt);
  }
  if (actor && String(actor).trim()) {
    const a = String(actor).trim().toLowerCase();
    filtered = filtered.filter((i) =>
      String(i.nguoi_thuc_hien || '')
        .toLowerCase()
        .includes(a)
    );
  }
  if (dateFrom) {
    const df = String(dateFrom).slice(0, 10);
    filtered = filtered.filter((i) => !i.thoi_gian || String(i.thoi_gian).slice(0, 10) >= df);
  }
  if (dateTo) {
    const dt = String(dateTo).slice(0, 10);
    filtered = filtered.filter((i) => !i.thoi_gian || String(i.thoi_gian).slice(0, 10) <= dt);
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    filtered = filtered.filter(
      (i) =>
        String(i.tieu_de || '')
          .toLowerCase()
          .includes(q) ||
        String(i.so_hieu || '')
          .toLowerCase()
          .includes(q) ||
        String(i.can_cu || '')
          .toLowerCase()
          .includes(q) ||
        String(i.ghi_chu || '')
          .toLowerCase()
          .includes(q) ||
        String(i.nguoi_thuc_hien || '')
          .toLowerCase()
          .includes(q)
    );
  }

  filtered.sort(
    (a, b) => new Date(b.thoi_gian || 0).getTime() - new Date(a.thoi_gian || 0).getTime()
  );

  return {
    items: filtered,
    versions,
    total: filtered.length,
  };
}

module.exports = {
  getModerationOverview,
  saveModerationChecklist,
  listModerationHistory,
};
