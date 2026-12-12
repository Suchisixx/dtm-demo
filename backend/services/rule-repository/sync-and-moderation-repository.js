// Kho lưu trữ cảnh báo tác động văn bản, đề xuất quy tắc từ crawler và xác minh/công bố QCVN/ngành.

const {
  defaultDb,
  isVietnamesePhysicalSchema,
  parseJsonSafe,
  formatDateOnly,
  slugifyId,
  toDbPublicationStatus,
  toDbScale,
  toDbImpactStatus,
  toCanonicalImpactStatus,
  toDbCandidateStatus,
  toCanonicalCandidateStatus,
  toCanonicalSeverity,
} = require('../repository-shared');
const { invalidateRuleCache } = require('../rule-cache');
const moderationRepository = require('../moderation-repository');
const { inferQcvnMetadata } = require('./catalog-repository');

/**
 * Khởi tạo bảng cảnh báo tác động (law_rule_impacts) và đề xuất quy tắc (rule_candidates) cho cơ chế đồng bộ Crawler.
 */
async function ensureCrawlerSyncSchema(client) {
  if (await isVietnamesePhysicalSchema(client)) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS law_rule_impacts (
      id SERIAL PRIMARY KEY,
      law_id VARCHAR(100) NOT NULL,
      law_title TEXT,
      event_action VARCHAR(50) NOT NULL,
      target_type VARCHAR(40) NOT NULL,
      target_id VARCHAR(150) NOT NULL,
      target_label TEXT,
      severity VARCHAR(20) NOT NULL DEFAULT 'HIGH',
      impact_reason TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      resolved_at TIMESTAMP,
      resolution_note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS rule_candidates (
      id SERIAL PRIMARY KEY,
      law_id VARCHAR(100) NOT NULL,
      law_title TEXT,
      target_type VARCHAR(40) NOT NULL,
      target_code VARCHAR(150) NOT NULL,
      title TEXT,
      proposed_data JSONB NOT NULL DEFAULT '{}'::jsonb,
      diff_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
      extraction_confidence VARCHAR(30) DEFAULT 'LOW',
      source_excerpt TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMP,
      review_note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function listLawRuleImpacts({ status = null, limit = 100, db = defaultDb } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  let res;
  if (status) {
    const canonical = toCanonicalImpactStatus(status);
    const viStatus = toDbImpactStatus(canonical);
    res = await db.query(
      `SELECT * FROM law_rule_impacts WHERE status IN ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`,
      [canonical, viStatus, safeLimit]
    );
  } else {
    res = await db.query(
      `SELECT * FROM law_rule_impacts ORDER BY CASE WHEN status IN ('OPEN', 'dang_mo') THEN 0 ELSE 1 END, created_at DESC, id DESC LIMIT $1`,
      [safeLimit]
    );
  }
  return res.rows.map((row) => ({
    ...row,
    status: toCanonicalImpactStatus(row.status),
    severity: toCanonicalSeverity(row.severity),
  }));
}

async function resolveLawRuleImpact(
  client,
  { impactId, resolvedBy, resolutionNote = null, status = 'da_xu_ly' } = {}
) {
  const numericId = Number(impactId);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_IMPACT_ID');
  const canonicalStatus = ['RESOLVED', 'IGNORED', 'OPEN'].includes(toCanonicalImpactStatus(status))
    ? toCanonicalImpactStatus(status)
    : 'RESOLVED';
  const nextStatus = toDbImpactStatus(canonicalStatus);

  const res = await client.query(
    `UPDATE law_rule_impacts
     SET status = $1::varchar,
         resolved_by = $2,
         resolved_at = CASE WHEN $1::text IN ('OPEN', 'dang_mo') THEN NULL ELSE CURRENT_TIMESTAMP END,
         resolution_note = COALESCE($3, resolution_note),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [nextStatus, resolvedBy || null, resolutionNote, numericId]
  );
  if (res.rowCount === 0) throw new Error('IMPACT_NOT_FOUND');
  return {
    ...res.rows[0],
    status: toCanonicalImpactStatus(res.rows[0].status),
    severity: toCanonicalSeverity(res.rows[0].severity),
  };
}

async function listRuleCandidates({ status = null, limit = 100, db = defaultDb } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  let res;
  if (status) {
    const canonical = toCanonicalCandidateStatus(status);
    const viStatus = toDbCandidateStatus(canonical);
    res = await db.query(
      `SELECT * FROM rule_candidates WHERE status IN ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`,
      [canonical, viStatus, safeLimit]
    );
  } else {
    res = await db.query(
      `SELECT * FROM rule_candidates ORDER BY CASE WHEN status IN ('PENDING_REVIEW','EXTRACTED','cho_duyet','da_trich_xuat') THEN 0 ELSE 1 END, created_at DESC, id DESC LIMIT $1`,
      [safeLimit]
    );
  }
  return res.rows.map((row) => ({
    ...row,
    status: toCanonicalCandidateStatus(row.status),
    extraction_confidence: toCanonicalSeverity(row.extraction_confidence),
    proposed_data: parseJsonSafe(row.proposed_data, {}),
    diff_summary: parseJsonSafe(row.diff_summary, {}),
  }));
}

function validateQcvnParameters(thamSo) {
  if (!Array.isArray(thamSo) || thamSo.length === 0) {
    throw new Error('QCVN_PARAMETERS_REQUIRED');
  }
  const normalized = [];
  let paramCount = 0;

  for (const p of thamSo) {
    if (!p || typeof p !== 'object') throw new Error('QCVN_PARAMETER_INVALID');
    if (
      p.nhom &&
      !p.ten &&
      !p.chi_tieu &&
      !p.key &&
      p.gioi_han === undefined &&
      p.max === undefined &&
      p.min === undefined
    ) {
      normalized.push({ nhom: String(p.nhom).trim() });
      continue;
    }

    const name = String(p.ten || p.chi_tieu || p.key || '').trim();
    if (!name) throw new Error('QCVN_PARAMETER_NAME_REQUIRED');

    const item = { ...p };
    const hasMin = item.min !== undefined && item.min !== null && item.min !== '';
    const hasMax = item.max !== undefined && item.max !== null && item.max !== '';
    const hasGioiHan =
      item.gioi_han !== undefined && item.gioi_han !== null && item.gioi_han !== '';

    const numMin = hasMin ? Number(item.min) : undefined;
    const numMax = hasMax ? Number(item.max) : undefined;
    const numGioiHan = hasGioiHan ? Number(item.gioi_han) : undefined;

    if (numMin !== undefined && Number.isNaN(numMin)) throw new Error(`INVALID_PARAM_MIN:${name}`);
    if (numMax !== undefined && Number.isNaN(numMax)) throw new Error(`INVALID_PARAM_MAX:${name}`);
    if (numGioiHan !== undefined && Number.isNaN(numGioiHan))
      throw new Error(`INVALID_PARAM_LIMIT:${name}`);

    const isRange =
      item.loai === 'range' ||
      (numMin !== undefined && numMax !== undefined && numGioiHan === undefined);
    if (isRange) {
      if (numMin === undefined || numMax === undefined) {
        throw new Error(`QCVN_PARAMETER_LIMIT_REQUIRED:${name}`);
      }
      if (numMin > numMax) {
        throw new Error(`QCVN_PARAMETER_RANGE_INVALID:${name}`);
      }
    } else if (numGioiHan === undefined && numMax === undefined && numMin === undefined) {
      throw new Error(`QCVN_PARAMETER_LIMIT_REQUIRED:${name}`);
    }

    const resolvedLoai =
      item.loai ||
      (isRange
        ? 'range'
        : numMin !== undefined && numMax === undefined && numGioiHan === undefined
          ? 'min'
          : 'max');
    const resolvedGioiHan = !isRange
      ? numGioiHan !== undefined
        ? numGioiHan
        : numMax !== undefined
          ? numMax
          : numMin
      : undefined;

    paramCount++;
    normalized.push({
      ...(item.key ? { key: String(item.key).trim() } : { key: slugifyId(name) }),
      ten: name,
      don_vi: String(item.don_vi || item.unit || '').trim(),
      loai: resolvedLoai,
      ...(isRange ? { min: numMin, max: numMax } : { gioi_han: resolvedGioiHan }),
      ...(item.required !== undefined ? { required: Boolean(item.required) } : {}),
      ...(item.averagingPeriod || item.chu_ky
        ? { averagingPeriod: item.averagingPeriod || item.chu_ky }
        : {}),
      ...(item.note || item.ghi_chu ? { note: item.note || item.ghi_chu } : {}),
      ...(item.verificationStatus ? { verificationStatus: item.verificationStatus } : {}),
    });
  }

  if (paramCount === 0) {
    throw new Error('QCVN_PARAMETERS_REQUIRED');
  }
  return normalized;
}

async function verifyAndPublishQcvn(client, payload = {}) {
  const {
    id,
    ten,
    apDung,
    thamSo,
    sourceType,
    columnCode,
    flowRange,
    effectiveFrom,
    effectiveTo,
    mandatoryForAllFrom,
    replaces,
    transitionRules,
    status,
    sourceDocument,
    verifiedBy,
    publicationStatus = 'da_cong_bo',
    ruleVersion = '2026.2-verified',
    standardCode,
    standardVersion,
  } = payload;

  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('QCVN_ID_REQUIRED');
  const cleanSourceDoc = String(sourceDocument || '').trim();
  if (!cleanSourceDoc) throw new Error('SOURCE_DOCUMENT_REQUIRED');
  if (!verifiedBy) throw new Error('VERIFIED_BY_REQUIRED');

  const existingRes = await client.query('SELECT * FROM qcvns WHERE id = $1', [cleanId]);
  const existing = existingRes.rows[0] || null;
  const resolvedThamSo = validateQcvnParameters(
    thamSo !== undefined ? thamSo : parseJsonSafe(existing?.tham_so, [])
  );

  const resolvedTen = String(ten || existing?.ten || '').trim();
  if (!resolvedTen) throw new Error('QCVN_NAME_REQUIRED');

  const inferred = inferQcvnMetadata(cleanId, {
    ten: resolvedTen,
    sourceType: sourceType || existing?.source_type,
    columnCode: columnCode || existing?.column_code,
    flowRange: flowRange || existing?.flow_range,
    standardCode: standardCode || existing?.standard_code,
    standardVersion: standardVersion || existing?.standard_version,
  });

  const params = [
    cleanId,
    resolvedTen,
    apDung !== undefined ? apDung : existing?.ap_dung || null,
    JSON.stringify(resolvedThamSo),
    standardCode || existing?.standard_code || inferred.standardCode,
    standardVersion || existing?.standard_version || inferred.standardVersion,
    status || existing?.status || inferred.status,
    sourceType || existing?.source_type || inferred.sourceType,
    columnCode !== undefined ? columnCode : existing?.column_code || inferred.columnCode,
    flowRange !== undefined ? flowRange : existing?.flow_range || inferred.flowRange,
    formatDateOnly(effectiveFrom) ||
      formatDateOnly(existing?.effective_from) ||
      inferred.effectiveFrom,
    formatDateOnly(effectiveTo) || formatDateOnly(existing?.effective_to) || inferred.effectiveTo,
    formatDateOnly(mandatoryForAllFrom) ||
      formatDateOnly(existing?.mandatory_for_all_from) ||
      inferred.mandatoryForAllFrom,
    replaces
      ? JSON.stringify(replaces)
      : existing?.replaces
        ? JSON.stringify(parseJsonSafe(existing.replaces, null))
        : null,
    transitionRules
      ? JSON.stringify(transitionRules)
      : existing?.transition_rules
        ? JSON.stringify(parseJsonSafe(existing.transition_rules, null))
        : null,
    cleanSourceDoc,
    ruleVersion,
    String(verifiedBy),
    toDbPublicationStatus(publicationStatus || 'PUBLISHED'),
  ];

  if (!existing) {
    const ins = await client.query(
      `INSERT INTO qcvns (
         id, ten, ap_dung, tham_so, standard_code, standard_version, status, source_type,
         column_code, flow_range, effective_from, effective_to, mandatory_for_all_from,
         replaces, transition_rules, verification_status, publication_status, source_document,
         rule_version, verified_by, verified_at, published_at, updated_at
       ) VALUES (
         $1, $2, $3, $4::jsonb, $5, $6, $7, $8,
         $9, $10, $11, $12, $13,
         $14::jsonb, $15::jsonb, 'da_xac_minh', $19, $16,
         $17, $18, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
       )
       RETURNING *`,
      params
    );
    invalidateRuleCache();
    return ins.rows[0];
  }

  const upd = await client.query(
    `UPDATE qcvns
     SET ten = $2,
         ap_dung = $3,
         tham_so = $4::jsonb,
         standard_code = $5,
         standard_version = $6,
         status = $7,
         source_type = $8,
         column_code = $9,
         flow_range = $10,
         effective_from = $11,
         effective_to = $12,
         mandatory_for_all_from = $13,
         replaces = $14::jsonb,
         transition_rules = $15::jsonb,
         verification_status = 'da_xac_minh',
         publication_status = $19,
         source_document = $16,
         rule_version = $17,
         verified_by = $18,
         verified_at = CURRENT_TIMESTAMP,
         published_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    params
  );
  invalidateRuleCache();
  return upd.rows[0];
}

async function upsertTransitionalQcvn(client, payload = {}) {
  const cleanId = String(payload.id || '').trim();
  if (!/^qcvn(40_2011|14_2008)_[a-z0-9_]+$/i.test(cleanId)) {
    throw new Error('INVALID_TRANSITIONAL_QCVN_ID');
  }
  const sourceType =
    payload.sourceType || (cleanId.startsWith('qcvn40_2011') ? 'nuoc_thai_cn' : 'nuoc_thai_sh');
  const standardCode =
    payload.standardCode ||
    (cleanId.startsWith('qcvn40_2011') ? 'QCVN 40:2011/BTNMT' : 'QCVN 14:2008/BTNMT');
  const standardVersion =
    payload.standardVersion || (cleanId.startsWith('qcvn40_2011') ? '2011' : '2008');

  return verifyAndPublishQcvn(client, {
    ...payload,
    id: cleanId,
    sourceType,
    standardCode,
    standardVersion,
    status: payload.status || 'TRANSITIONAL',
  });
}

async function verifyAndPublishIndustryRules(
  client,
  {
    code,
    sourceDocument,
    verifiedBy,
    legalRef = null,
    note = null,
    thresholds = null,
    ruleVersion = '2026.2-verified',
  } = {}
) {
  const cleanCode = String(code || '').trim();
  if (!cleanCode) throw new Error('INDUSTRY_CODE_REQUIRED');
  const cleanSourceDoc = String(sourceDocument || '').trim();
  if (!cleanSourceDoc) throw new Error('SOURCE_DOCUMENT_REQUIRED');
  if (!verifiedBy) throw new Error('VERIFIED_BY_REQUIRED');

  const indRes = await client.query('SELECT code FROM industries WHERE code = $1', [cleanCode]);
  if (indRes.rowCount === 0) throw new Error('INDUSTRY_NOT_FOUND');

  if (Array.isArray(thresholds) && thresholds.length > 0) {
    for (const item of thresholds) {
      if (item.id) {
        await client.query(
          `UPDATE classification_thresholds
           SET project_group = COALESCE($1, project_group),
               legal_doc_required = COALESCE($2, legal_doc_required),
               tq = COALESCE($3, tq),
               historical_tq = COALESCE($4, historical_tq),
               effective_from = COALESCE($5, effective_from),
               effective_to = COALESCE($6, effective_to),
               legal_ref = COALESCE($7, legal_ref),
               source_ref = $8,
               verification_status = 'da_xac_minh',
               publication_status = 'da_cong_bo',
               approved_by = $9,
               approved_at = CURRENT_TIMESTAMP,
               rule_version = $10,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $11 AND industry_code = $12`,
          [
            item.projectGroup || null,
            item.hs || null,
            item.tq || null,
            item.historicalTq || null,
            formatDateOnly(item.effectiveFrom),
            formatDateOnly(item.effectiveTo),
            item.ref || legalRef || null,
            cleanSourceDoc,
            String(verifiedBy),
            ruleVersion,
            Number(item.id),
            cleanCode,
          ]
        );
      }
    }
  }

  await client.query(
    `UPDATE classification_thresholds
     SET verification_status = 'da_xac_minh',
         publication_status = 'da_cong_bo',
         legal_ref = COALESCE($1, legal_ref),
         source_ref = $2,
         approved_by = $3,
         approved_at = CURRENT_TIMESTAMP,
         rule_version = $4,
         updated_at = CURRENT_TIMESTAMP
     WHERE industry_code = $5
       AND COALESCE(publication_status, 'da_cong_bo') NOT IN ('ARCHIVED', 'luu_tru')`,
    [legalRef, cleanSourceDoc, String(verifiedBy), ruleVersion, cleanCode]
  );

  const updInd = await client.query(
    `UPDATE industries
     SET verification_status = 'da_xac_minh',
         publication_status = 'da_cong_bo',
         note = COALESCE($1, note),
         source_document = $2,
         verified_by = $3,
         verified_at = CURRENT_TIMESTAMP,
         rule_version = $4,
         updated_at = CURRENT_TIMESTAMP
     WHERE code = $5
     RETURNING *`,
    [note, cleanSourceDoc, String(verifiedBy), ruleVersion, cleanCode]
  );

  invalidateRuleCache();
  return updInd.rows[0];
}

async function approveRuleCandidate(
  client,
  {
    candidateId,
    reviewedBy,
    reviewedByName = 'admin',
    reviewNote = null,
    sourceDocument = null,
    overrideProposedData = null,
  } = {}
) {
  const numericId = Number(candidateId);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_CANDIDATE_ID');

  const candRes = await client.query('SELECT * FROM rule_candidates WHERE id = $1', [numericId]);
  if (candRes.rowCount === 0) throw new Error('CANDIDATE_NOT_FOUND');

  const cand = candRes.rows[0];
  if (
    !['PENDING_REVIEW', 'EXTRACTED', 'NEED_MORE_INFO'].includes(
      toCanonicalCandidateStatus(cand.status)
    )
  ) {
    throw new Error(`CANDIDATE_ALREADY_PROCESSED:${cand.status}`);
  }

  const proposed = {
    ...parseJsonSafe(cand.proposed_data, {}),
    ...(overrideProposedData && typeof overrideProposedData === 'object'
      ? overrideProposedData
      : {}),
  };

  const resolvedSourceDoc = String(sourceDocument || proposed.sourceDocument || '').trim();
  if (!resolvedSourceDoc) throw new Error('SOURCE_DOCUMENT_REQUIRED');

  const targetType = String(cand.target_type || '').toUpperCase();
  let appliedRecord = null;

  if (targetType === 'QCVN') {
    appliedRecord = await verifyAndPublishQcvn(client, {
      id: proposed.id || cand.target_code,
      ten: proposed.ten || cand.title,
      apDung: proposed.ap_dung || proposed.apDung,
      thamSo: proposed.tham_so || proposed.thamSo,
      sourceType: proposed.sourceType || proposed.source_type,
      columnCode: proposed.columnCode || proposed.column_code,
      flowRange: proposed.flowRange || proposed.flow_range,
      effectiveFrom: proposed.effectiveFrom || proposed.effective_from,
      effectiveTo: proposed.effectiveTo || proposed.effective_to,
      mandatoryForAllFrom: proposed.mandatoryForAllFrom || proposed.mandatory_for_all_from,
      replaces: proposed.replaces,
      transitionRules: proposed.transitionRules,
      status: proposed.status,
      sourceDocument: resolvedSourceDoc,
      verifiedBy: reviewedByName,
      ruleVersion: proposed.ruleVersion || `2026.2-cand-${numericId}`,
    });
  } else if (targetType === 'CLASSIFICATION_THRESHOLD' || targetType === 'INDUSTRY_TIER') {
    const diffSummary = parseJsonSafe(cand.diff_summary, {});
    const hasMinVal =
      (proposed.min !== undefined && proposed.min !== null && proposed.min !== '') ||
      (proposed.min_value !== undefined &&
        proposed.min_value !== null &&
        proposed.min_value !== '');
    const isReviewAlert =
      Boolean(
        diffSummary.requiresAdminThresholdVerification || Array.isArray(proposed.matchedClauses)
      ) && !hasMinVal;

    if (isReviewAlert) {
      // Đề xuất rà soát văn bản từ trình thu thập tự động: ghi nhận đã đối chiếu mà không tạo ngưỡng giả
      appliedRecord = {
        acknowledgedReviewAlert: true,
        lawId: proposed.lawId || cand.law_id || null,
        sourceDocument: resolvedSourceDoc,
      };
    } else {
      const industryCode = String(
        proposed.industryCode || proposed.industry_code || cand.target_code || ''
      ).trim();
      if (!industryCode) throw new Error('INDUSTRY_CODE_REQUIRED');
      const minVal = Number(proposed.min ?? proposed.min_value);
      if (Number.isNaN(minVal)) throw new Error('INVALID_THRESHOLD_MIN_VALUE');
      const maxVal =
        proposed.max !== undefined && proposed.max !== null ? Number(proposed.max) : null;
      const effFrom = formatDateOnly(proposed.effectiveFrom || proposed.effective_from);
      const effTo = formatDateOnly(proposed.effectiveTo || proposed.effective_to);
      const targetThrId = Number(
        proposed.thresholdId || proposed.supersedeThresholdId || cand.target_code
      );

      if (Number.isInteger(targetThrId) && targetThrId > 0 && proposed.updateExisting !== false) {
        const beforeThrRes = await client.query(
          'SELECT * FROM classification_thresholds WHERE id = $1',
          [targetThrId]
        );
        const beforeThr = beforeThrRes.rows?.[0] || null;
        if (beforeThr) {
          const updThr = await client.query(
            `UPDATE classification_thresholds
           SET process_stage = $1,
               min_value = $2,
               max_value = $3,
               operator = $4,
               unit = $5,
               project_group = $6,
               legal_doc_required = $7,
               tq = $8,
               phu_luc = $9,
               legal_ref = $10,
               law_id = COALESCE($11, law_id),
               effective_from = COALESCE($12, effective_from),
               effective_to = $13,
               verification_status = 'da_xac_minh',
               publication_status = 'da_cong_bo',
               rule_version = $14,
               source_ref = $15,
               approved_by = $16,
               approved_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $17
           RETURNING *`,
            [
              String(
                proposed.processStage ?? proposed.process_stage ?? beforeThr.process_stage ?? ''
              ),
              minVal,
              maxVal,
              proposed.operator || beforeThr.operator || '>=',
              proposed.unit !== undefined ? proposed.unit : beforeThr.unit,
              proposed.projectGroup ||
                proposed.project_group ||
                beforeThr.project_group ||
                'Nhóm III',
              proposed.hs || proposed.legal_doc_required || beforeThr.legal_doc_required || 'GPMT',
              proposed.tq || beforeThr.tq || 'cap_so',
              proposed.phu_luc !== undefined ? proposed.phu_luc : beforeThr.phu_luc,
              proposed.legalRef || proposed.legal_ref || proposed.ref || resolvedSourceDoc,
              cand.law_id || beforeThr.law_id || null,
              effFrom || formatDateOnly(beforeThr.effective_from),
              effTo,
              proposed.ruleVersion || `2026.2-cand-${numericId}`,
              resolvedSourceDoc,
              String(reviewedByName),
              targetThrId,
            ]
          );
          appliedRecord = updThr.rows[0];
          await moderationRepository.recordRuleVersionSnapshot(client, {
            ruleId: targetThrId,
            version: proposed.ruleVersion || `2026.2-cand-${numericId}`,
            targetType: 'nguong_phan_loai',
            targetCode: `${industryCode}#${targetThrId}`,
            beforeData: beforeThr,
            afterData: appliedRecord,
            changedBy: reviewedBy,
            changedByName: reviewedByName,
            legalBasis: resolvedSourceDoc,
            effectiveFrom: effFrom || formatDateOnly(beforeThr.effective_from),
            effectiveTo: effTo,
            changeReason: `[Phê duyệt đề xuất #${numericId}] ${reviewNote || resolvedSourceDoc}`,
          });
        }
      }

      if (!appliedRecord) {
        if (proposed.supersedeThresholdId) {
          await client.query(
            `UPDATE classification_thresholds
           SET effective_to = COALESCE($1, effective_to),
               is_active_version = CASE WHEN $2::boolean THEN FALSE ELSE is_active_version END,
               superseded_at = CURRENT_DATE,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $3`,
            [
              effFrom || null,
              Boolean(proposed.deactivateSuperseded),
              Number(proposed.supersedeThresholdId),
            ]
          );
        }

        const insThr = await client.query(
          `INSERT INTO classification_thresholds (
           industry_code, process_stage, min_value, max_value, operator, unit,
           capacity_scale, project_group, legal_doc_required, tq, historical_tq,
           phu_luc, legal_ref, law_id, effective_from, effective_to,
           verification_status, publication_status, tier_order, rule_version, source_ref, approved_by, approved_at, is_active_version
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16,
           'da_xac_minh', 'da_cong_bo', $17, $18, $19, $20, CURRENT_TIMESTAMP, TRUE
         )
         RETURNING *`,
          [
            industryCode,
            String(proposed.processStage || proposed.process_stage || ''),
            minVal,
            maxVal,
            proposed.operator || '>=',
            proposed.unit || null,
            proposed.capacityScale || proposed.capacity_scale
              ? toDbScale(proposed.capacityScale || proposed.capacity_scale)
              : null,
            proposed.projectGroup || proposed.project_group || 'Nhóm III',
            proposed.hs || proposed.legal_doc_required || 'GPMT',
            proposed.tq || 'cap_so',
            proposed.historicalTq || proposed.historical_tq || null,
            proposed.phu_luc || null,
            proposed.legalRef || proposed.legal_ref || proposed.ref || resolvedSourceDoc,
            cand.law_id || null,
            effFrom,
            effTo,
            Number.isFinite(Number(proposed.tierOrder)) ? Number(proposed.tierOrder) : 0,
            proposed.ruleVersion || `2026.2-cand-${numericId}`,
            resolvedSourceDoc,
            String(reviewedByName),
          ]
        );
        appliedRecord = insThr.rows[0];
      }
    }
  } else {
    throw new Error(`UNSUPPORTED_CANDIDATE_TARGET:${targetType}`);
  }

  const updCand = await client.query(
    `UPDATE rule_candidates
     SET status = 'da_duyet',
         reviewed_by = $1,
         reviewed_at = CURRENT_TIMESTAMP,
         review_note = COALESCE($2, review_note),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $3
     RETURNING *`,
    [reviewedBy || null, reviewNote, numericId]
  );

  invalidateRuleCache();

  return {
    candidate: {
      ...updCand.rows[0],
      status: toCanonicalCandidateStatus(updCand.rows[0].status),
    },
    appliedRecord,
  };
}

async function rejectRuleCandidate(
  client,
  { candidateId, reviewedBy, reviewNote = null, status = 'tu_choi' } = {}
) {
  const numericId = Number(candidateId);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_CANDIDATE_ID');
  const nextStatus =
    status === 'can_bo_sung' || status === 'NEED_MORE_INFO' ? 'can_bo_sung' : 'tu_choi';
  const res = await client.query(
    `UPDATE rule_candidates
     SET status = $1,
         reviewed_by = $2,
         reviewed_at = CURRENT_TIMESTAMP,
         review_note = COALESCE($3, review_note),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [nextStatus, reviewedBy || null, reviewNote, numericId]
  );
  if (res.rowCount === 0) throw new Error('CANDIDATE_NOT_FOUND');
  return {
    ...res.rows[0],
    status: toCanonicalCandidateStatus(res.rows[0].status),
    status_vi: moderationRepository.toVietnameseModerationStatus(res.rows[0].status, nextStatus),
  };
}

module.exports = {
  ensureCrawlerSyncSchema,
  listLawRuleImpacts,
  resolveLawRuleImpact,
  listRuleCandidates,
  validateQcvnParameters,
  verifyAndPublishQcvn,
  upsertTransitionalQcvn,
  verifyAndPublishIndustryRules,
  approveRuleCandidate,
  rejectRuleCandidate,
};
