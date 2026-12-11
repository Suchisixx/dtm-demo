// Kiểm tra đầu vào và 3 bước suy diễn độc lập (Nhóm dự án, Thủ tục môi trường, Thẩm quyền).

const { toCanonicalProcessStage } = require('../repository-shared');
const {
  INDUSTRY_META,
  IND_DB,
  SENSITIVE_AREAS,
  LAW_CHANGE_WARNINGS,
} = require('../../fixtures/classification-catalog');
const {
  resolveIndustryCode,
  getAvailableProcessStages,
  isValidDateString,
  findIndustryTierDetailed,
  findIndustryTier,
  formatAuditTextForUser,
} = require('../classification-rule-helpers');

function formatCapacityScaleLabel(scale) {
  const normalized = String(scale || '')
    .trim()
    .toUpperCase();
  if (normalized === 'LARGE' || normalized === 'LON') return 'Lớn';
  if (normalized === 'MEDIUM' || normalized === 'TRUNG_BINH') return 'Trung bình';
  if (normalized === 'SMALL' || normalized === 'NHO') return 'Nhỏ';
  return scale || null;
}

const RULE_SCHEMA_VERSION = '2026.2-audit';
const TWO_TIER_GOV_EFFECTIVE_DATE = '2025-07-01';

/**
 * Kiểm tra tính đầy đủ và hợp lệ của đầu vào trước khi chạy 3 bước đánh giá (chặn an toàn khi thiếu dữ liệu).
 */
function validateClassificationInput(formData = {}, catalog = IND_DB) {
  const { resolvedCode, aliasedFrom } = resolveIndustryCode(formData.nganh);
  const industry = resolvedCode ? catalog?.[resolvedCode] : null;

  const hasCustomEvalDate =
    formData.evaluationDate !== undefined &&
    formData.evaluationDate !== null &&
    formData.evaluationDate !== '';
  const evalDate = hasCustomEvalDate
    ? String(formData.evaluationDate).trim()
    : new Date().toISOString().slice(0, 10);
  if (!isValidDateString(evalDate)) {
    return {
      valid: false,
      errorCode: 'INVALID_EVALUATION_DATE',
      resolvedCode,
      aliasedFrom,
      evaluationDate: evalDate,
      message: `Ngày đánh giá / nộp hồ sơ "${formData.evaluationDate}" không đúng định dạng YYYY-MM-DD.`,
    };
  }

  if (!resolvedCode || !industry) {
    return {
      valid: false,
      errorCode: 'UNKNOWN_INDUSTRY',
      resolvedCode,
      aliasedFrom,
      evaluationDate: evalDate,
      message: `Mã ngành nghề "${formData.nganh || '(trống)'}" không tồn tại trong danh mục quy tắc hợp lệ. Hệ thống không gán Nhóm IV/ĐKMT mặc định.`,
    };
  }

  const hasProcessRules = Boolean(
    industry.processRules && Object.keys(industry.processRules).length > 0
  );
  if (hasProcessRules) {
    const availableProcessStages = getAvailableProcessStages(resolvedCode, industry);
    const canonicalProcessStage = formData.processStage
      ? toCanonicalProcessStage(formData.processStage) || formData.processStage
      : null;
    if (!canonicalProcessStage) {
      return {
        valid: false,
        errorCode: 'MISSING_PROCESS_STAGE',
        resolvedCode,
        aliasedFrom,
        evaluationDate: evalDate,
        availableProcessStages,
        message: `Ngành "${INDUSTRY_META[resolvedCode]?.name || resolvedCode}" bắt buộc phải chọn công đoạn / loại nhiên liệu trước khi phân loại.`,
      };
    }
    if (
      !Array.isArray(industry.processRules[canonicalProcessStage]) ||
      industry.processRules[canonicalProcessStage].length === 0
    ) {
      return {
        valid: false,
        errorCode: 'INVALID_PROCESS_STAGE',
        resolvedCode,
        aliasedFrom,
        evaluationDate: evalDate,
        availableProcessStages,
        message: `Công đoạn "${formData.processStage}" không hợp lệ hoặc chưa có quy tắc hoạt động cho ngành "${resolvedCode}".`,
      };
    }
  } else {
    const activeTiers = Array.isArray(industry.t) ? industry.t : [];
    if (activeTiers.length === 0) {
      return {
        valid: false,
        errorCode: 'NO_ACTIVE_RULES',
        resolvedCode,
        aliasedFrom,
        evaluationDate: evalDate,
        message: `Ngành "${resolvedCode}" hiện chưa có ngưỡng quy tắc đã ban hành/hiệu lực trong cơ sở dữ liệu (chỉ có bản nháp hoặc chưa cấu hình).`,
      };
    }
  }

  const rawCap =
    formData.capacity !== undefined && formData.capacity !== null && formData.capacity !== ''
      ? formData.capacity
      : formData.cap;
  const numericCap =
    rawCap === undefined || rawCap === null || rawCap === '' ? NaN : Number(rawCap);
  if (Number.isNaN(numericCap) || !Number.isFinite(numericCap) || numericCap < 0) {
    return {
      valid: false,
      errorCode: 'INVALID_CAPACITY',
      resolvedCode,
      aliasedFrom,
      evaluationDate: evalDate,
      message:
        'Quy mô / công suất thiết kế không hợp lệ (bắt buộc là số >= 0). Hệ thống không tự động chọn bậc công suất thay thế.',
    };
  }

  const canonicalProcessStage = formData.processStage
    ? toCanonicalProcessStage(formData.processStage) || formData.processStage
    : null;
  const tierResult = findIndustryTierDetailed(
    resolvedCode,
    numericCap,
    canonicalProcessStage,
    catalog,
    evalDate
  );
  if (!tierResult.tier) {
    const isDateMiss = tierResult.reason === 'NO_ACTIVE_RULE_FOR_DATE';
    return {
      valid: false,
      errorCode: tierResult.reason || 'NO_MATCHING_TIER',
      resolvedCode,
      aliasedFrom,
      evaluationDate: evalDate,
      message: isDateMiss
        ? `Không có quy tắc/ngưỡng phân loại nào đang có hiệu lực tại ngày đánh giá ${evalDate} cho ngành "${resolvedCode}". Hệ thống không tự động dùng quy tắc của thời kỳ khác.`
        : `Không tìm thấy bậc ngưỡng phù hợp cho công suất ${numericCap} tại ngày ${evalDate} trong CSDL.`,
    };
  }

  return {
    valid: true,
    resolvedCode,
    aliasedFrom,
    numericCap,
    evaluationDate: evalDate,
    tier: tierResult.tier,
    industry,
  };
}

/**
 * BƯỚC 1 ĐỘC LẬP (A01): Xác định Nhóm dự án (projectGroup: Nhóm I, II, III, IV)
 * Không suy ngược từ loại hồ sơ và cấp cơ quan.
 */
function determineProjectGroup(formData = {}, options = {}) {
  const catalog = options.catalog || IND_DB;
  const serverSensitiveVerification = options.serverSensitiveVerification || null;
  const {
    nganh,
    capacity,
    cap,
    processStage = null,
    evaluationDate = null,
    rung = false,
    lua = false,
    bg = false,
    bao_ton = false,
    di_san = false,
    ven_bien = false,
    nguon_nc = false,
    dat_ngap = false,
    sensitiveCriteriaVerified = false,
    sensitiveDetails = null,
  } = formData;

  const { resolvedCode } = resolveIndustryCode(nganh);
  const rawCap =
    capacity !== undefined && capacity !== null && capacity !== '' ? capacity : (cap ?? 0);
  const actualCap = parseFloat(rawCap);
  const flags = { rung, lua, bg, bao_ton, di_san, ven_bien, nguon_nc, dat_ngap };

  const tier = findIndustryTier(
    resolvedCode,
    actualCap,
    processStage,
    catalog,
    evaluationDate || null
  );
  if (!tier) {
    return {
      invalid: true,
      projectGroup: null,
      capacityScale: null,
      tier: null,
      phuluc: null,
      ref: null,
      verificationStatus: 'NEEDS_LEGAL_VERIFICATION',
      sensitiveVerificationStatus: 'UNVERIFIED',
      nangNhom: [],
      cauNhom: [],
    };
  }

  let projectGroup =
    tier.projectGroup ||
    (tier.hs === 'DTM' && tier.tq === 'cap_bo'
      ? 'Nhóm I'
      : tier.hs === 'DTM'
        ? 'Nhóm II'
        : tier.hs === 'GPMT'
          ? 'Nhóm III'
          : 'Nhóm IV');
  let phuluc = tier.phu_luc || '—';
  let ref = tier.ref || 'Luật BVMT 2020';
  let verificationStatus =
    tier.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'NEEDS_LEGAL_VERIFICATION';
  const nangNhom = [];
  const cauNhom = [];

  // A08 & Hạng mục 6: KHÔNG tin sensitiveCriteriaVerified / sensitiveDetails thô từ client.
  // Chỉ nâng nhóm hợp thức khi có bản ghi xác minh phía server đã duyệt VERIFIED kèm verified_by != null.
  const activeSensitiveAreas = SENSITIVE_AREAS.filter((a) => !!flags[a.key]);
  const nonBorderAreas = activeSensitiveAreas.filter((a) => a.key !== 'bg');

  const hasClientSensitiveClaim = Boolean(
    sensitiveCriteriaVerified ||
    (sensitiveDetails &&
      (sensitiveDetails.insideCoreProtectedZone === true ||
        Number(sensitiveDetails.paddyConversionAreaHa) > 0 ||
        Number(sensitiveDetails.forestConversionAreaHa) > 0 ||
        sensitiveDetails.verifiedByAuthority === true))
  );

  const serverVerifStatus = serverSensitiveVerification
    ? String(serverSensitiveVerification.verification_status || '').toUpperCase()
    : null;
  const serverDetails =
    serverSensitiveVerification && typeof serverSensitiveVerification.declared_details === 'object'
      ? serverSensitiveVerification.declared_details
      : {};
  const hasServerVerifiedLegalCondition = Boolean(
    serverSensitiveVerification &&
    serverVerifStatus === 'VERIFIED' &&
    serverSensitiveVerification.verified_by != null &&
    (Boolean(serverSensitiveVerification.evidence_ref) ||
      serverDetails.insideCoreProtectedZone === true ||
      Number(serverDetails.paddyConversionAreaHa) >= 10 ||
      Number(serverDetails.forestConversionAreaHa) >= 50)
  );

  let sensitiveVerificationStatus = 'NOT_REQUIRED';

  if (
    activeSensitiveAreas.length > 0 ||
    hasClientSensitiveClaim ||
    (serverSensitiveVerification && serverVerifStatus !== 'NOT_REQUIRED')
  ) {
    if (
      hasServerVerifiedLegalCondition &&
      (nonBorderAreas.length > 0 ||
        serverDetails.insideCoreProtectedZone === true ||
        Number(serverDetails.paddyConversionAreaHa) >= 10 ||
        Number(serverDetails.forestConversionAreaHa) >= 50)
    ) {
      sensitiveVerificationStatus = 'VERIFIED';
      const previousGroup = projectGroup;
      if (
        tier.capacityScale === 'LARGE' ||
        tier.capacityScale === 'MEDIUM' ||
        projectGroup === 'Nhóm I' ||
        projectGroup === 'Nhóm II'
      ) {
        projectGroup = 'Nhóm I';
        phuluc = 'Khoản 3, Điều 28 Luật BVMT 2020 & Phụ lục III VBHN 49/2026';
      } else {
        projectGroup = 'Nhóm II';
        phuluc = 'Khoản 4, Điều 28 Luật BVMT 2020 & Phụ lục IV VBHN 49/2026';
      }
      ref = 'Điều 25 & Điều 28, Luật BVMT 2020';
      const areasForNote =
        nonBorderAreas.length > 0
          ? nonBorderAreas
          : [
              {
                label: 'Yếu tố nhạy cảm môi trường (điều kiện định lượng)',
                ref: serverSensitiveVerification.evidence_ref || 'Hồ sơ thẩm định server',
              },
            ];
      areasForNote.forEach((area) => {
        nangNhom.push({
          icon: '⚠️',
          text: `${area.label} (đã xác minh phía server bởi cán bộ thẩm định #${serverSensitiveVerification.verified_by}) → nâng từ ${previousGroup} lên ${projectGroup}`,
          ref: area.ref,
        });
      });
    } else if (serverVerifStatus === 'REJECTED') {
      sensitiveVerificationStatus = 'REJECTED';
      verificationStatus = 'NEEDS_LEGAL_VERIFICATION';
      cauNhom.push({
        icon: '⛔',
        type: 'warn',
        text: `Hồ sơ xác minh vùng nhạy cảm đã bị TỪ CHỐI thẩm định (${serverSensitiveVerification.verification_note || 'Không đạt điều kiện nâng nhóm'}). Giữ nguyên nhóm cơ sở theo công suất ngành.`,
        ref: 'Điều 25 & Điều 28, Luật BVMT 2020',
      });
    } else {
      sensitiveVerificationStatus =
        serverVerifStatus === 'PENDING_VERIFICATION' ||
        hasClientSensitiveClaim ||
        nonBorderAreas.length > 0
          ? 'PENDING_SERVER_VERIFICATION'
          : 'UNVERIFIED';
      verificationStatus = 'NEEDS_LEGAL_VERIFICATION';
      if (activeSensitiveAreas.length > 0) {
        activeSensitiveAreas.forEach((area) => {
          cauNhom.push({
            icon: area.key === 'bg' ? 'ℹ️' : '⚠️',
            type: area.key === 'bg' ? 'info' : 'warn',
            text: `${area.label}: ${area.requiresLegalCriteria} Chưa có xác minh hợp lệ từ quản trị viên, hệ thống chưa tự động nâng lên Nhóm I.`,
            ref: area.ref,
          });
        });
      }
      if (hasClientSensitiveClaim) {
        cauNhom.push({
          icon: '🔒',
          type: 'warn',
          text: 'Thông tin vùng nhạy cảm / diện tích chuyển đổi do người dùng khai báo hiện mới ở mức ghi nhận ban đầu, chưa có hiệu lực nâng nhóm chính thức cho đến khi quản trị viên xác minh hợp lệ.',
          ref: 'Điều 25 NĐ 08/2022/NĐ-CP',
        });
      }
    }
  }

  // Ghi chú kiểm toán ngành nghề (lọc bỏ tiền tố tài liệu kỹ thuật trước khi trả về UI)
  const indEntry = catalog?.[resolvedCode];
  if (indEntry?.auditNote && verificationStatus !== 'VERIFIED') {
    cauNhom.push({
      icon: '🔍',
      type: 'warn',
      text: formatAuditTextForUser(indEntry.auditNote),
      ref: 'VBHN 49/VBHN-BNNMT',
    });
  }

  return {
    projectGroup,
    capacityScale: tier.capacityScale || 'SMALL',
    tier,
    phuluc,
    ref,
    verificationStatus,
    sensitiveVerificationStatus,
    nangNhom,
    cauNhom,
  };
}

/**
 * BƯỚC 2 ĐỘC LẬP (A01): Xác định Nghĩa vụ / Thủ tục Môi trường (DTM, GPMT, DKMT, EXEMPT_DKMT)
 * Không làm thay đổi projectGroup đã xác định ở Bước 1.
 * Đã loại bỏ:
 * - A05 (tự nâng ĐTM khi nt >= 1.000 m³/ngày)
 * - A06 (tự nâng GPMT/ĐTM khi kt >= 20.000 / 200.000 m³/giờ)
 * - A07 (tự chuyển ĐTM sang GPMT chỉ vì kcn = true)
 */
function determineEnvironmentalObligations(formData = {}, groupResult) {
  const {
    nganh,
    nt = 0,
    kt = 0,
    ctnh = false,
    kcn = false,
    exemptDkmtVerified = false,
    noWasteGenerated = false,
  } = formData;

  const actualNt = parseFloat(nt || 0);
  const actualKt = parseFloat(kt || 0);
  const hasWaste =
    !noWasteGenerated &&
    (actualNt > 0 || actualKt > 0 || Boolean(ctnh) || groupResult.tier.hs !== 'DKMT');

  const projectGroup = groupResult.projectGroup;
  const obligations = [];
  const obligationNotes = [];
  let primaryProcedure = groupResult.tier.hs || 'GPMT';

  if (projectGroup === 'Nhóm I') {
    primaryProcedure = 'DTM';
    obligations.push({
      type: 'DTM',
      required: true,
      legalBasis: ['Khoản 1, Điều 30, Luật BVMT 2020'],
    });
    if (hasWaste) {
      obligations.push({
        type: 'GPMT',
        required: true,
        legalBasis: ['Khoản 1, Điều 39, Luật BVMT 2020'],
      });
    }
  } else if (projectGroup === 'Nhóm II') {
    // Dự án Nhóm II thuộc điểm c, d, đ, e khoản 1 Điều 30 phải lập ĐTM
    const requiresDtm = groupResult.tier.hs === 'DTM' || groupResult.nangNhom.length > 0;
    if (requiresDtm) {
      primaryProcedure = 'DTM';
      obligations.push({
        type: 'DTM',
        required: true,
        legalBasis: ['Khoản 1, Điều 30, Luật BVMT 2020'],
      });
    } else {
      primaryProcedure = hasWaste ? 'GPMT' : 'DKMT';
    }

    if (hasWaste) {
      obligations.push({
        type: 'GPMT',
        required: true,
        legalBasis: ['Khoản 1, Điều 39, Luật BVMT 2020'],
      });
    } else if (!requiresDtm) {
      obligations.push({
        type: 'DKMT',
        required: true,
        legalBasis: ['Khoản 1, Điều 49, Luật BVMT 2020'],
      });
    }
  } else if (projectGroup === 'Nhóm III') {
    if (hasWaste) {
      primaryProcedure = 'GPMT';
      obligations.push({
        type: 'GPMT',
        required: true,
        legalBasis: ['Khoản 1, Điều 39, Luật BVMT 2020'],
      });
    } else {
      primaryProcedure = 'DKMT';
      obligations.push({
        type: 'DKMT',
        required: true,
        legalBasis: ['Khoản 1, Điều 49, Luật BVMT 2020'],
      });
    }
  } else {
    // Nhóm IV
    primaryProcedure = 'DKMT';
    if (exemptDkmtVerified) {
      obligations.push({
        type: 'EXEMPT_DKMT',
        required: false,
        legalBasis: ['Khoản 2, Điều 49, Luật BVMT 2020; Điều 32 NĐ 08/2022'],
      });
    } else {
      obligations.push({
        type: 'DKMT',
        required: true,
        legalBasis: ['Khoản 1, Điều 49, Luật BVMT 2020'],
      });
    }
  }

  if (actualNt >= 1000) {
    obligationNotes.push({
      icon: '💧',
      type: 'info',
      text: `Lưu lượng nước thải ${actualNt.toLocaleString('vi-VN')} m³/ngày: Hệ thống không tự động nâng lên ĐTM chỉ từ lưu lượng nước thải. Cần đối chiếu xem dự án có thuộc loại hình HTXLNT tập trung hoặc ngưỡng công suất riêng tại Phụ lục III, IV VBHN 49/2026 và kiểm tra nghĩa vụ quan trắc nước thải tự động, liên tục.`,
      ref: 'Điều 97 NĐ 08/2022 (VBHN 49/2026)',
    });
  }

  if (actualKt >= 20000) {
    obligationNotes.push({
      icon: '🌫️',
      type: 'info',
      text: `Lưu lượng khí thải ${actualKt.toLocaleString('vi-VN')} m³/giờ: Hệ thống không tự động nâng nhóm/thủ tục ĐTM chỉ theo lưu lượng khí thải chung. Cần đối chiếu quy chuẩn khí thải công nghiệp QCVN 19:2024/BTNMT và danh mục nguồn khí thải lưu lượng lớn phải quan trắc tự động/định kỳ.`,
      ref: 'Điều 98 NĐ 08/2022 (VBHN 49/2026) & QCVN 19:2024/BTNMT',
    });
  }

  if (kcn) {
    obligationNotes.push({
      icon: '🏭',
      type: 'warn',
      text: 'Dự án nằm trong KCN: Hệ thống không tự động miễn ĐTM hoặc hạ nhóm dự án chỉ dựa vào cờ KCN. Cần kiểm tra Quyết định phê duyệt ĐTM của hạ tầng KCN, sự phù hợp phân khu ngành nghề, công suất tiếp nhận của HTXLNT tập trung và văn bản thỏa thuận đấu nối nước thải.',
      ref: 'Điều 30 & Điều 39, Luật BVMT 2020',
    });
  }

  // Khu đô thị
  if (nganh === 'do_thi') {
    obligationNotes.push({
      icon: '🏙️',
      type: 'info',
      text: 'Đối với dự án Khu đô thị, khu dân cư: Diện tích đất xác định quy mô nhóm dự án; nghĩa vụ cấp GPMT hay ĐKMT phải căn cứ vào việc dự án có phát sinh nước thải, khí thải phải xử lý theo Điều 39 Luật BVMT 2020 hay không.',
      ref: 'Điều 39 & Điều 49, Luật BVMT 2020',
    });
  }

  return {
    primaryProcedure,
    environmentalObligations: obligations.map((o) => o.type),
    obligationDetails: obligations,
    obligationNotes,
  };
}

/**
 * BƯỚC 3 ĐỘC LẬP (A01, A02, A03, A04, A11, T07, T08):
 * Xác định Cơ quan / Người có thẩm quyền, Cơ quan tiếp nhận và Đơn vị chuyên môn thẩm định.
 */
function determineCompetentAuthority(formData = {}, groupResult, obligationsResult) {
  const {
    tinh = '',
    xa = '',
    dtcong = false,
    delegatedToKcnBoard = false,
    publicInvestmentDecentralized = false,
    ministryDefenseOrPolice = false,
    evaluationDate = new Date().toISOString().slice(0, 10),
  } = formData;

  const isHistoricalBeforeTwoTier = Boolean(
    evaluationDate && evaluationDate < TWO_TIER_GOV_EFFECTIVE_DATE
  );
  const hs = obligationsResult.primaryProcedure;
  const projectGroup = groupResult.projectGroup;
  let tierTq = groupResult.tier.tq || 'cap_so';

  // T08: Nếu ngày đánh giá trước 01/07/2025 và rule có historicalTq là cap_huyen
  if (isHistoricalBeforeTwoTier && groupResult.tier.historicalTq) {
    tierTq = groupResult.tier.historicalTq;
  }

  // A02: Sau 01/07/2025, tuyệt đối không trả về cap_huyen
  if (!isHistoricalBeforeTwoTier && tierTq === 'cap_huyen') {
    tierTq = hs === 'DKMT' ? 'cap_xa' : 'cap_so';
  }

  // Đảm bảo ĐKMT hiện hành thuộc UBND cấp xã (trừ lịch sử trước 01/07/2025)
  if (hs === 'DKMT' && !isHistoricalBeforeTwoTier) {
    tierTq = 'cap_xa';
  }

  // Xác định cấp thẩm quyền theo nhóm dự án và thủ tục
  if (hs === 'DTM' || hs === 'GPMT') {
    if (projectGroup === 'Nhóm I' && !publicInvestmentDecentralized) {
      tierTq = 'cap_bo';
    } else if (
      projectGroup === 'Nhóm II' &&
      groupResult.tier.tq === 'cap_bo' &&
      !publicInvestmentDecentralized
    ) {
      tierTq = 'cap_bo';
    } else if (tierTq !== 'cap_bo' && !isHistoricalBeforeTwoTier) {
      tierTq = 'cap_so';
    }
  }

  // T07: Xử lý trường hợp phân quyền / ủy quyền hợp pháp
  const ministryName = isHistoricalBeforeTwoTier
    ? 'Bộ Tài nguyên và Môi trường'
    : 'Bộ Nông nghiệp và Môi trường';
  const deptName = isHistoricalBeforeTwoTier
    ? 'Sở Tài nguyên và Môi trường'
    : 'Sở Nông nghiệp và Môi trường';

  let competentPerson = '';
  let competentAgency = '';
  let receivingAgency = '';
  let processingUnit = '';
  let legalBasis = [];
  let coQuanLabel = '';

  if (ministryDefenseOrPolice) {
    competentPerson = 'Bộ trưởng Bộ Quốc phòng / Bộ trưởng Bộ Công an';
    competentAgency = 'Bộ Quốc phòng / Bộ Công an';
    receivingAgency = 'Cơ quan chuyên môn về bảo vệ môi trường thuộc Bộ Quốc phòng / Bộ Công an';
    processingUnit = 'Cơ quan chuyên môn về bảo vệ môi trường thuộc Bộ Quốc phòng / Bộ Công an';
    legalBasis = ['Khoản 2, Điều 35 & Khoản 2, Điều 41, Luật BVMT 2020'];
    coQuanLabel = competentAgency;
  } else if (delegatedToKcnBoard && tierTq === 'cap_so') {
    competentPerson = tinh
      ? `Trưởng Ban Quản lý các KCN/KKT ${tinh} (theo phân cấp/ủy quyền của UBND cấp tỉnh)`
      : 'Trưởng Ban Quản lý các KCN/KKT cấp tỉnh (theo phân cấp/ủy quyền của UBND cấp tỉnh)';
    competentAgency = tinh ? `Ban Quản lý các KCN/KKT ${tinh}` : 'Ban Quản lý các KCN/KKT cấp tỉnh';
    receivingAgency = `Bộ phận Một cửa, ${competentAgency}`;
    processingUnit = `Phòng Quản lý Tài nguyên và Môi trường, ${competentAgency}`;
    legalBasis = ['Điều 35, Điều 41 Luật BVMT 2020 & Văn bản phân cấp/ủy quyền của UBND cấp tỉnh'];
    coQuanLabel = `${competentAgency} (theo ủy quyền/phân cấp)`;
  } else if (tierTq === 'cap_bo') {
    competentPerson = `Bộ trưởng ${ministryName}`;
    competentAgency = ministryName;
    receivingAgency = `Bộ phận Một cửa, ${ministryName}`;
    processingUnit = `Cơ quan chuyên môn về BVMT thuộc ${ministryName}`;
    legalBasis =
      hs === 'DTM' ? ['Khoản 1, Điều 35, Luật BVMT 2020'] : ['Khoản 1, Điều 41, Luật BVMT 2020'];
    coQuanLabel = ministryName;
  } else if (tierTq === 'cap_so') {
    competentPerson = tinh
      ? `Chủ tịch UBND ${tinh} / UBND ${tinh}`
      : 'Chủ tịch UBND cấp tỉnh / UBND cấp tỉnh';
    competentAgency = tinh ? `UBND ${tinh}` : 'UBND cấp tỉnh';
    receivingAgency = tinh
      ? `Trung tâm Phục vụ hành chính công ${tinh} (${deptName} ${tinh})`
      : `Trung tâm Phục vụ hành chính công cấp tỉnh (${deptName})`;
    processingUnit = tinh ? `${deptName} ${tinh}` : `${deptName} cấp tỉnh`;
    legalBasis =
      hs === 'DTM'
        ? ['Khoản 3, Điều 35, Luật BVMT 2020', 'VBHN 49/VBHN-BNNMT']
        : [
            'Điều 41, Luật BVMT 2020 (áp dụng mô hình chính quyền địa phương 02 cấp)',
            'VBHN 49/VBHN-BNNMT',
          ];
    coQuanLabel = tinh
      ? `UBND ${tinh} (Thẩm định: ${deptName})`
      : `UBND cấp tỉnh (Thẩm định: ${deptName})`;
  } else if (tierTq === 'cap_xa') {
    const communeText = xa
      ? `${xa}${tinh ? ', ' + tinh : ''}`
      : tinh
        ? `cấp xã tại ${tinh}`
        : 'cấp xã';
    competentPerson = `Chủ tịch UBND ${communeText}`;
    competentAgency = `UBND ${communeText}`;
    receivingAgency = `Bộ phận Tiếp nhận và Trả kết quả UBND ${communeText}`;
    processingUnit = `Công chức chuyên môn Địa chính - Nông nghiệp - Xây dựng và Môi trường ${communeText}`;
    legalBasis = ['Điều 49, Luật BVMT 2020'];
    coQuanLabel = `UBND ${communeText}`;
  } else {
    // Lịch sử trước 01/07/2025: cap_huyen
    competentPerson = 'Chủ tịch UBND cấp huyện / UBND cấp huyện';
    competentAgency = 'UBND cấp huyện (Thẩm quyền lịch sử trước 01/07/2025)';
    receivingAgency = 'Bộ phận Một cửa UBND cấp huyện';
    processingUnit = 'Phòng Tài nguyên và Môi trường cấp huyện';
    legalBasis = ['Khoản 4, Điều 41 Luật BVMT 2020 (trước 01/07/2025)'];
    coQuanLabel = competentAgency;
  }

  const isUpstreamVerified = groupResult?.verificationStatus === 'VERIFIED';
  const missingHistoricalAuthority = isHistoricalBeforeTwoTier && !groupResult?.tier?.historicalTq;

  return {
    tq: tierTq,
    coQuan: coQuanLabel,
    missingHistoricalAuthority,
    competentAuthority: {
      competentPerson,
      competentAgency,
      receivingAgency,
      processingUnit,
      legalBasis,
      effectiveFrom: isHistoricalBeforeTwoTier ? '2022-01-01' : TWO_TIER_GOV_EFFECTIVE_DATE,
      effectiveTo: isHistoricalBeforeTwoTier ? '2025-06-30' : null,
      verificationStatus:
        isUpstreamVerified &&
        !missingHistoricalAuthority &&
        !dtcong &&
        !delegatedToKcnBoard &&
        hs !== 'GPMT'
          ? 'VERIFIED'
          : 'NEEDS_LEGAL_VERIFICATION',
    },
  };
}

function getLawChangeWarnings(projectType) {
  return LAW_CHANGE_WARNINGS.filter(
    (w) => w.applies_to === 'global' || w.applies_to === projectType
  );
}

module.exports = {
  RULE_SCHEMA_VERSION,
  TWO_TIER_GOV_EFFECTIVE_DATE,
  formatCapacityScaleLabel,
  validateClassificationInput,
  determineProjectGroup,
  determineEnvironmentalObligations,
  determineCompetentAuthority,
  getLawChangeWarnings,
};
