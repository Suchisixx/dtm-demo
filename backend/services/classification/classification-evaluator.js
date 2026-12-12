// Tổng hợp kết quả phân loại, giải trình căn cứ pháp lý, checklist và ngữ cảnh không gian đồng bộ.

const { calculateImpactRadius, analyzeSpatialContext } = require('../spatial-gis-service');
const { toCanonicalProcessStage } = require('../repository-shared');
const {
  IND_DB,
  CHECKLIST,
  LAW_REFS,
  THOI_HAN,
  HS_INFO,
} = require('../../fixtures/classification-catalog');
const {
  getAvailableProcessStages,
  formatAuditTextForUser,
  matchesThreshold,
} = require('../classification-rule-helpers');
const { resolveLegalConflicts } = require('../legal-conflict-service');
const {
  RULE_SCHEMA_VERSION,
  TWO_TIER_GOV_EFFECTIVE_DATE,
  formatCapacityScaleLabel,
  validateClassificationInput,
  determineProjectGroup,
  determineEnvironmentalObligations,
  determineCompetentAuthority,
  getLawChangeWarnings,
} = require('./classification-steps');

function inferTierDocType(tier = {}) {
  if (tier.docType) return tier.docType;
  const ref = String(tier.ref || tier.lawId || '').toUpperCase();
  if (ref.includes('VBHN')) return 'vbhn';
  if (ref.includes('LUẬT') || ref.includes('LUAT') || ref.includes('QH')) return 'luat';
  if (ref.includes('NĐ') || ref.includes('ND-CP') || ref.includes('NGHỊ ĐỊNH')) return 'nghi_dinh';
  if (ref.includes('TT') || ref.includes('THÔNG TƯ')) return 'thong_tu';
  if (ref.includes('QCVN')) return 'qcvn';
  return 'khac';
}

function buildAdvisoryConflictResolution(industryObj, capacity, processStage, evalDate, formData) {
  const tierList =
    processStage && industryObj?.processRules?.[processStage]
      ? industryObj.processRules[processStage]
      : Array.isArray(industryObj?.t)
        ? industryObj.t
        : [];
  const matchingTiers = tierList.filter((t) =>
    matchesThreshold(capacity, t.min, t.operator || '>=')
  );
  if (matchingTiers.length === 0) return null;

  const candidates = matchingTiers.map((t, idx) => ({
    id: t.id || `tier-${idx}`,
    lawId: t.lawId || t.ref || `tier-${idx}`,
    docType: inferTierDocType(t),
    baseDocType: t.baseDocType || null,
    baseLawRef: t.ref || '',
    issuedDate: t.issuedDate || t.effectiveFrom || null,
    effectiveFrom: t.effectiveFrom || null,
    effectiveTo: t.effectiveTo || null,
    isSpecialized: Boolean(t.isSpecialized),
    isTransitional: Boolean(t.isTransitional),
    tierOrder: t.tierOrder ?? 0,
    sourceRef: t.ref || '',
  }));

  const resolved = resolveLegalConflicts(candidates, {
    evaluationDate: evalDate,
    isTransitionalContext: Boolean(formData?.isExistingFacility),
  });
  const firstResolution = resolved.resolutionSteps.find((s) => s.step === 'PRIORITY_RESOLUTION');
  return {
    conflictDetected: resolved.conflictDetected,
    activeCount: resolved.activeCount,
    winnerRuleId: resolved.winner?.id || null,
    winnerLawId: resolved.winner?.lawId || null,
    decidingCriterion: firstResolution?.decidingCriterion || null,
    explanation: resolved.explanation,
    excluded: resolved.excluded.map((e) => ({
      id: e.rule?.id || null,
      lawId: e.rule?.lawId || null,
      reasonCode: e.reasonCode,
      decidingCriterion: e.decidingCriterion || null,
      explanation: e.explanation,
    })),
  };
}

function evaluateClassification(formData = {}, options = {}) {
  const catalog = options.catalog || IND_DB;
  const ruleSource = options.ruleSource || 'FALLBACK_UNVERIFIED';
  const fallbackReason = options.fallbackReason || null;

  const {
    nt = 0,
    kt = 0,
    phanky = false,
    morongdt = false,
    ctnh = false,
    dtcong = false,
    epr = false,
    evaluationDate = new Date().toISOString().slice(0, 10),
  } = formData;

  const validation = validateClassificationInput(formData, catalog);
  if (!validation.valid) {
    return {
      projectGroup: null,
      nhom: null,
      hs: null,
      tq: null,
      coQuan: null,
      phuluc: null,
      ref: null,
      ref_law_id: null,
      thoiHan: null,
      conclusionStatus: 'NEEDS_REVIEW',
      verificationStatus: 'NEEDS_LEGAL_VERIFICATION',
      isOfficialConclusion: false,
      canExportOfficialReport: false,
      isPreliminary: false,
      officialConclusion: null,
      preliminary: null,
      errorCode: validation.errorCode,
      errorMessage: validation.message,
      availableProcessStages: validation.availableProcessStages || null,
      unverifiedReasons: [validation.message],
      environmentalObligations: [],
      obligationDetails: [],
      competentAuthority: {
        competentPerson: null,
        competentAgency: null,
        receivingAgency: null,
        processingUnit: null,
        legalBasis: [],
        effectiveFrom: null,
        effectiveTo: null,
        verificationStatus: 'NEEDS_LEGAL_VERIFICATION',
      },
      ruleSource,
      fallbackReason,
      ruleVersion: RULE_SCHEMA_VERSION,
      appliedRuleVersion: RULE_SCHEMA_VERSION,
      appliedEffectiveFrom: null,
      appliedEffectiveTo: null,
      isHistoricalEvaluation: Boolean(
        validation.evaluationDate && validation.evaluationDate < TWO_TIER_GOV_EFFECTIVE_DATE
      ),
      sensitiveVerificationStatus: 'NOT_REQUIRED',
      evaluationDate: validation.evaluationDate || evaluationDate,
      hi: null,
      cl: { bat_buoc: [], bo_sung: [] },
      lr: [],
      nangNhom: [],
      cauNhom: [{ icon: '⚠️', type: 'warn', text: validation.message, ref: '' }],
      infoExtra: [],
      luyTien: [],
      industryNote: catalog?.[validation.resolvedCode]?.note || null,
    };
  }

  const evalDate = validation.evaluationDate || evaluationDate;
  const resolvedNganh = validation.resolvedCode;
  const normalizedFormData = {
    ...formData,
    nganh: resolvedNganh,
    processStage: formData.processStage
      ? toCanonicalProcessStage(formData.processStage) || formData.processStage
      : null,
    capacity: validation.numericCap,
    evaluationDate: evalDate,
  };

  const actualNt = parseFloat(nt || 0);
  const actualKt = parseFloat(kt || 0);

  // 1. Bước 1: Xác định Nhóm dự án (projectGroup)
  const groupResult = determineProjectGroup(normalizedFormData, {
    catalog,
    serverSensitiveVerification: options.serverSensitiveVerification || null,
  });

  // 2. Bước 2: Xác định Nghĩa vụ / Thủ tục môi trường (environmentalObligations)
  const obligationsResult = determineEnvironmentalObligations(normalizedFormData, groupResult);

  // 3. Bước 3: Xác định Thẩm quyền và Cơ quan chuyên môn (competentAuthority)
  const authorityResult = determineCompetentAuthority(
    normalizedFormData,
    groupResult,
    obligationsResult
  );

  const hs = obligationsResult.primaryProcedure;
  const tq = authorityResult.tq;
  const nhom = groupResult.projectGroup;
  const phuluc = groupResult.phuluc;
  const ref = groupResult.ref;
  const coQuan = authorityResult.coQuan;

  const nangNhom = [...groupResult.nangNhom];
  const cauNhom = [...groupResult.cauNhom];
  const infoExtra = [];
  const luyTien = [];

  if (validation.aliasedFrom) {
    infoExtra.push({
      icon: 'ℹ️',
      type: 'info',
      text: `Mã ngành cũ "${validation.aliasedFrom}" đã được ánh xạ sang "${resolvedNganh}".`,
      ref: '',
    });
  }

  obligationsResult.obligationNotes.forEach((note) => {
    if (note.type === 'warn') {
      cauNhom.push(note);
    } else {
      infoExtra.push(note);
    }
  });

  if (dtcong && hs === 'DTM' && tq === 'cap_bo') {
    infoExtra.push({
      icon: '🏛️',
      type: 'info',
      text: 'Dự án đầu tư công: cần kiểm tra điều kiện phân cấp/phân quyền thẩm định ĐTM cho UBND cấp tỉnh theo NĐ 48/2026 và Nghị quyết phân quyền hiện hành.',
      ref: 'NĐ 48/2026, Điều 7',
    });
  }

  if (phanky && hs === 'DTM') {
    infoExtra.push({
      icon: '📅',
      type: 'info',
      text: 'Dự án phân kỳ đầu tư: kiểm tra điều kiện lập báo cáo ĐTM theo phân kỳ đầu tư và nguyên tắc kế thừa/thay thế theo quy định hiện hành.',
      ref: 'NĐ 48/2026 (VBHN 49/2026)',
    });
  }

  if (morongdt) {
    if (actualNt >= 50 || actualKt >= 20000) {
      cauNhom.push({
        icon: '⚠️',
        type: 'warn',
        text: `Dự án mở rộng/cải tạo hoặc thay đổi công nghệ xử lý chất thải (nước thải ${actualNt} m³/ngày, khí thải ${actualKt} m³/giờ): cần đối chiếu quy định về thay đổi quy mô, công suất, công nghệ làm tăng tác động xấu đến môi trường để xác định nghĩa vụ lập lại ĐTM hoặc cấp đổi/điều chỉnh GPMT.`,
        ref: 'Điều 37 & Điều 44 Luật BVMT 2020; NĐ 48/2026',
      });
    } else {
      infoExtra.push({
        icon: '📌',
        type: 'info',
        text: 'Dự án cải tạo, mở rộng, nâng công suất: cần đối chiếu với Quyết định phê duyệt ĐTM hoặc GPMT đã cấp để xác định nghĩa vụ lập lại ĐTM, cấp mới/điều chỉnh GPMT hay đăng ký môi trường.',
        ref: 'Điều 27 NĐ 08/2022 (VBHN 49/2026)',
      });
    }
  }

  // A10: Sửa cảnh báo CTNH theo đúng Điều 83 Luật BVMT 2020 (bỏ cơ chế đăng ký sổ chủ nguồn thải CTNH cũ)
  if (ctnh) {
    cauNhom.push({
      icon: '☣️',
      type: 'warn',
      text: 'Có phát sinh chất thải nguy hại (CTNH): Chủ dự án, cơ sở phải thực hiện khai báo khối lượng, loại CTNH trong hồ sơ đề nghị cấp GPMT hoặc nội dung ĐKMT; phân loại, thu gom, lưu giữ riêng và chuyển giao CTNH cho đơn vị có Giấy phép môi trường phù hợp kèm chứng từ CTNH (không còn thủ tục cấp Sổ đăng ký chủ nguồn thải CTNH riêng).',
      ref: 'Điều 83 Luật BVMT 2020; Điều 71 NĐ 08/2022; TT 02/2022 (sửa đổi bởi TT 09/2026)',
    });
  }

  if (epr) {
    cauNhom.push({
      icon: '♻️',
      type: 'warn',
      text: 'Sản phẩm, bao bì thuộc danh mục EPR: Nhà sản xuất, nhập khẩu phải thực hiện trách nhiệm tái chế hoặc đóng góp tài chính hỗ trợ tái chế theo quy định.',
      ref: 'Điều 54, 55 Luật BVMT 2020 & Nghị định hướng dẫn EPR',
      law_id: 'nd_110_2026',
    });
  }

  const lawWarnings = getLawChangeWarnings(resolvedNganh);
  lawWarnings.forEach((w) => {
    luyTien.push({ icon: w.icon, text: w.text, ref: w.ref, law_id: w.law_id });
  });

  const industryObj = catalog?.[resolvedNganh] || {};
  const industryNote = industryObj.note || null;
  const thoiHan = THOI_HAN[`${hs}_${tq}`] || 'Theo quy định pháp luật hiện hành';

  let refLawId = 'luat_bvmt_2020';
  if (ref) {
    if (ref.includes('48/2026')) refLawId = 'nd_48_2026';
    else if (ref.includes('49/2026') || ref.includes('VBHN')) refLawId = 'vbhn_49_2026';
    else if (ref.includes('05/2025')) refLawId = 'nd_05_2025';
    else if (ref.includes('08/2022')) refLawId = 'nd_08_2022';
    else if (ref.includes('110/2026')) refLawId = 'nd_110_2026';
    else if (ref.includes('BVMT')) refLawId = 'luat_bvmt_2020';
  }

  const impactRadiusMeters = calculateImpactRadius(nhom, actualNt, actualKt);
  let spatialAnalysis =
    options.spatialAnalysisOverride !== undefined ? options.spatialAnalysisOverride : null;
  if (
    spatialAnalysis === null &&
    formData.latitude !== undefined &&
    formData.longitude !== undefined &&
    formData.latitude !== '' &&
    formData.longitude !== ''
  ) {
    spatialAnalysis = analyzeSpatialContext(
      formData.latitude,
      formData.longitude,
      options.gisLayers
        ? {
            sensitiveZones: options.gisLayers.sensitiveZones,
            industrialParks: options.gisLayers.industrialParks,
            gisSource: options.gisLayers.gisSource || 'DATABASE',
          }
        : {}
    );
  }

  // Tổng hợp gate pháp lý & nguồn dữ liệu
  const isFromDb = ruleSource === 'DATABASE';
  const unverifiedReasons = [];
  if (!isFromDb) {
    unverifiedReasons.push(
      'Chưa tải được danh mục quy định từ cơ sở dữ liệu; hệ thống đang dùng dữ liệu dự phòng và chỉ hiển thị kết quả ở mức tham khảo.'
    );
  }
  if (industryObj.verificationStatus !== 'VERIFIED') {
    const cleanIndNote = formatAuditTextForUser(industryObj.auditNote);
    unverifiedReasons.push(
      cleanIndNote || `Ngành nghề này đang chờ chuyên viên pháp lý đối chiếu và xác minh chi tiết.`
    );
  }
  if (groupResult.verificationStatus !== 'VERIFIED') {
    unverifiedReasons.push(
      'Ngưỡng phân loại theo công suất / công đoạn / yếu tố nhạy cảm hiện chưa hoàn tất bước xác minh pháp lý.'
    );
  }
  if (
    groupResult.sensitiveVerificationStatus &&
    ['PENDING_SERVER_VERIFICATION', 'UNVERIFIED'].includes(groupResult.sensitiveVerificationStatus)
  ) {
    unverifiedReasons.push(
      'Khai báo vùng nhạy cảm / tiêu chí nâng nhóm chưa có quyết định xác minh hợp lệ từ quản trị viên.'
    );
  }
  if (authorityResult.competentAuthority.verificationStatus !== 'VERIFIED') {
    unverifiedReasons.push(
      authorityResult.missingHistoricalAuthority
        ? `Chưa có cấu hình thẩm quyền lịch sử đã được xác minh cho giai đoạn trước ngày ${TWO_TIER_GOV_EFFECTIVE_DATE}.`
        : 'Thẩm quyền tiếp nhận/thẩm định cần chuyên viên pháp lý kiểm tra thêm các điều kiện phân cấp hoặc ngoại lệ.'
    );
  }

  const overallVerificationStatus =
    isFromDb &&
    industryObj.verificationStatus === 'VERIFIED' &&
    groupResult.verificationStatus === 'VERIFIED' &&
    authorityResult.competentAuthority.verificationStatus === 'VERIFIED'
      ? 'VERIFIED'
      : 'NEEDS_LEGAL_VERIFICATION';

  const conclusionStatus = !isFromDb
    ? 'NEEDS_REVIEW'
    : overallVerificationStatus === 'VERIFIED'
      ? 'VERIFIED'
      : 'NEEDS_LEGAL_VERIFICATION';

  const isOfficialConclusion = conclusionStatus === 'VERIFIED';
  const canExportOfficialReport = isOfficialConclusion;
  const isPreliminary = !isOfficialConclusion;

  const appliedRuleVersion =
    groupResult.tier?.ruleVersion || industryObj.ruleVersion || RULE_SCHEMA_VERSION;
  const appliedEffectiveFrom = groupResult.tier?.effectiveFrom || null;
  const appliedEffectiveTo = groupResult.tier?.effectiveTo || null;
  const isHistoricalEvaluation = Boolean(evalDate && evalDate < TWO_TIER_GOV_EFFECTIVE_DATE);

  const appliedTier = groupResult.tier || {};
  const unitText = appliedTier.unit || industryObj.unit || '';
  const processStageVal = formData.processStage
    ? toCanonicalProcessStage(formData.processStage) || formData.processStage
    : null;
  const stageOption = processStageVal
    ? getAvailableProcessStages(resolvedNganh, industryObj).find((s) => s.key === processStageVal)
    : null;
  const processStageLabel = stageOption?.label || processStageVal || null;
  const capacityScaleCode = groupResult.capacityScale || appliedTier.capacityScale || null;
  const capacityScaleLabel = formatCapacityScaleLabel(capacityScaleCode);
  const minVal = appliedTier.min ?? null;
  const maxVal = appliedTier.maxValue ?? null;
  let thresholdText = 'Không giới hạn ngưỡng định lượng';
  if (minVal !== null && maxVal !== null) {
    thresholdText =
      `Từ ${Number(minVal).toLocaleString('vi-VN')} đến dưới ${Number(maxVal).toLocaleString('vi-VN')} ${unitText}`.trim();
  } else if (minVal !== null && Number(minVal) > 0) {
    thresholdText = `Từ ${Number(minVal).toLocaleString('vi-VN')} ${unitText} trở lên`.trim();
  } else if (maxVal !== null) {
    thresholdText = `Dưới ${Number(maxVal).toLocaleString('vi-VN')} ${unitText}`.trim();
  } else if (minVal === 0) {
    thresholdText = `Mọi quy mô${unitText ? ` (${unitText})` : ''}`;
  }

  const rawLegalRefs = [
    phuluc && phuluc !== '—' ? phuluc : null,
    ref || null,
    ...(obligationsResult.obligationDetails || []).flatMap((d) => d.legalBasis || []),
    ...(authorityResult.competentAuthority?.legalBasis || []),
    ...nangNhom.map((n) => n.ref).filter(Boolean),
  ].filter(Boolean);
  const legalRefs = Array.from(new Set(rawLegalRefs.map((s) => String(s).trim()).filter(Boolean)));
  const procLabel = HS_INFO[hs]?.label || hs || 'Chưa xác định';
  const capFormatted = `${Number(validation.numericCap).toLocaleString('vi-VN')}${unitText ? ` ${unitText}` : ''}`;

  const classificationRationale = {
    industryCode: resolvedNganh,
    industryName: industryObj.name || resolvedNganh,
    processStage: processStageVal,
    processStageLabel,
    inputCapacity: validation.numericCap,
    unit: unitText,
    matchedMin: minVal,
    matchedMax: maxVal,
    thresholdText,
    capacityScale: capacityScaleCode,
    capacityScaleLabel,
    projectGroup: isFromDb ? nhom : null,
    procedureCode: isFromDb ? hs : null,
    procedureLabel: isFromDb ? procLabel : null,
    authorityLabel: isFromDb ? coQuan : null,
    adjustments: nangNhom.map((n) => `${n.text}${n.ref ? ` (${n.ref})` : ''}`),
    legalRefs,
    summaryText: `Ngành "${industryObj.name || resolvedNganh}" · Quy mô ${capFormatted} (${thresholdText}) → ${nhom || 'Chưa xác định'} · ${procLabel}`,
  };

  const preliminary = {
    projectGroup: nhom,
    nhom,
    hs,
    tq,
    coQuan,
    phuluc,
    ref,
    processStage: formData.processStage || null,
    environmentalObligations: obligationsResult.environmentalObligations,
    obligationDetails: obligationsResult.obligationDetails,
    competentAuthority: authorityResult.competentAuthority,
  };

  const officialConclusion = isOfficialConclusion ? { ...preliminary } : null;
  const conflictResolution = buildAdvisoryConflictResolution(
    industryObj,
    validation.numericCap,
    normalizedFormData.processStage,
    evalDate,
    normalizedFormData
  );

  return {
    // Trạng thái & Cổng kiểm soát kết luận pháp lý
    conclusionStatus,
    verificationStatus: overallVerificationStatus,
    sensitiveVerificationStatus: groupResult.sensitiveVerificationStatus || 'NOT_REQUIRED',
    isOfficialConclusion,
    canExportOfficialReport,
    isPreliminary,
    officialConclusion,
    preliminary,
    unverifiedReasons,
    ruleSource,
    fallbackReason,
    ruleVersion: appliedRuleVersion,
    appliedRuleVersion,
    appliedEffectiveFrom,
    appliedEffectiveTo,
    isHistoricalEvaluation,
    evaluationDate: evalDate,
    retrievedAt: new Date().toISOString(),
    gisSource: spatialAnalysis?.gisSource || null,

    // Các trường cấu trúc sau kiểm toán pháp lý
    projectGroup: isFromDb ? nhom : null,
    environmentalObligations: obligationsResult.environmentalObligations,
    obligationDetails: obligationsResult.obligationDetails,
    competentAuthority: authorityResult.competentAuthority,

    // Các trường hiển thị tương thích giao diện; đánh dấu sơ bộ nếu chưa xác minh và ẩn khi dùng dữ liệu ngoại tuyến
    hs: isFromDb ? hs : null,
    tq: isFromDb ? tq : null,
    phuluc,
    ref,
    ref_law_id: refLawId,
    nhom: isFromDb ? nhom : null,
    coQuan: isFromDb ? coQuan : null,
    thoiHan,
    impactRadiusMeters,
    spatialAnalysis,
    hi: isFromDb
      ? HS_INFO[hs] || { icon: '📋', label: 'Hồ sơ môi trường', class: 'chip-gpmt', bg: '#EEF8F3' }
      : null,
    cl: CHECKLIST[hs] || { bat_buoc: [], bo_sung: [] },
    lr: LAW_REFS[hs] || [],
    nangNhom,
    cauNhom,
    infoExtra,
    luyTien,
    industryNote,
    classificationRationale,
    conflictResolution,
  };
}

/**
 * Thực thi phân loại bằng danh mục thực thi từ PostgreSQL (tuyến API chính thức).
 */

module.exports = {
  evaluateClassification,
};
