// Bộ giải quyết xung đột quy định pháp luật và chồng lấn thời gian hiệu lực kèm giải trình chi tiết.

const { createConflictConfig } = require('./conflict-config');

function normalizeDateOnly(value) {
  if (!value) return null;
  const s = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const parsed = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s) {
    return null;
  }
  return s;
}

/**
 * Kiểm tra quy tắc có đang còn hiệu lực tại `evaluationDate` hay không.
 * Khoảng hiệu lực đóng hai đầu: [effectiveFrom, effectiveTo].
 */
function isRuleEffectiveOnDate(rule = {}, evaluationDate = null) {
  const target = normalizeDateOnly(evaluationDate);
  if (!target) {
    return { effective: true, reason: 'NO_EVALUATION_DATE_FILTER' };
  }

  const from = normalizeDateOnly(rule.effectiveFrom);
  const to = normalizeDateOnly(rule.effectiveTo);

  if (from && target < from) {
    return {
      effective: false,
      reason: 'NOT_YET_EFFECTIVE',
      detail: `Chưa đến ngày hiệu lực (${from} > ${target})`,
    };
  }
  if (to && target > to) {
    return {
      effective: false,
      reason: 'EXPIRED',
      detail: `Đã hết hiệu lực (${to} < ${target})`,
    };
  }
  return { effective: true, reason: 'EFFECTIVE_ON_DATE' };
}

function resolveEffectiveDocType(rule = {}) {
  const rawType = String(rule.docType || rule.loai || 'khac')
    .trim()
    .toLowerCase();
  // Văn bản hợp nhất (vbhn) kế thừa thứ bậc pháp lý của văn bản gốc được hợp nhất
  if (rawType === 'vbhn' || rule.isConsolidated) {
    if (rule.baseDocType) {
      return String(rule.baseDocType).trim().toLowerCase();
    }
    if (rule.consolidatedFromDocType) {
      return String(rule.consolidatedFromDocType).trim().toLowerCase();
    }
    const refText =
      `${rule.baseLawRef || ''} ${rule.sourceRef || ''} ${rule.lawId || ''}`.toUpperCase();
    if (refText.includes('NĐ-CP') || refText.includes('ND-CP') || refText.includes('NGHỊ ĐỊNH')) {
      return 'nghi_dinh';
    }
    if (
      refText.includes('TT-BTNMT') ||
      refText.includes('TT-BNNMT') ||
      refText.includes('THÔNG TƯ')
    ) {
      return 'thong_tu';
    }
    return 'khac';
  }
  return rawType;
}

function getHierarchyScore(rule, hierarchyMap) {
  const key = resolveEffectiveDocType(rule);
  return hierarchyMap[key] ?? hierarchyMap.khac ?? 0;
}

function getCriterionScore(criterion, rule, context, config) {
  switch (criterion) {
    case 'transitionalClause': {
      if (!context.isTransitionalContext) return 0;
      return rule.isTransitional ? 1 : 0;
    }
    case 'hierarchyRank':
      return getHierarchyScore(rule, config.hierarchyRank);
    case 'specializedScope':
      return rule.isSpecialized ? 1 : 0;
    case 'newerIssuedDate': {
      // Ưu tiên ngày ban hành (`issuedDate`), dự phòng `effectiveFrom`
      const dateStr = normalizeDateOnly(rule.issuedDate) || normalizeDateOnly(rule.effectiveFrom);
      return dateStr ? Number(dateStr.replace(/-/g, '')) : 0;
    }
    case 'deterministicOrder': {
      return -(Number(rule.tierOrder) || 0);
    }
    default:
      return 0;
  }
}

function describeCriterionWin(criterion, winner, loser, context, config) {
  switch (criterion) {
    case 'transitionalClause':
      return `Áp dụng điều khoản chuyển tiếp (${winner.lawId || winner.id}) cho cơ sở hiện hữu thay cho quy định thông thường (${loser.lawId || loser.id}).`;
    case 'hierarchyRank': {
      const wRank = getHierarchyScore(winner, config.hierarchyRank);
      const lRank = getHierarchyScore(loser, config.hierarchyRank);
      const wType = resolveEffectiveDocType(winner);
      const lType = resolveEffectiveDocType(loser);
      return `Văn bản cấp cao hơn thắng (${wType} bậc ${wRank} > ${lType} bậc ${lRank}).`;
    }
    case 'specializedScope':
      return `Quy định chuyên ngành (${winner.lawId || winner.id}) được ưu tiên hơn quy định chung (${loser.lawId || loser.id}).`;
    case 'newerIssuedDate': {
      const wDate = normalizeDateOnly(winner.issuedDate) || normalizeDateOnly(winner.effectiveFrom);
      const lDate = normalizeDateOnly(loser.issuedDate) || normalizeDateOnly(loser.effectiveFrom);
      return `Văn bản ban hành/hiệu lực sau thắng (${wDate} > ${lDate}).`;
    }
    case 'deterministicOrder':
      return `Ưu tiên theo thứ tự cấu hình tất định (${winner.id || winner.lawId}).`;
    default:
      return `Thắng theo tiêu chí ${criterion}.`;
  }
}

function compareRulesByConfig(a, b, context, config) {
  for (const criterion of config.priorityOrder) {
    const scoreA = getCriterionScore(criterion, a, context, config);
    const scoreB = getCriterionScore(criterion, b, context, config);
    if (scoreA !== scoreB) {
      return {
        diff: scoreB - scoreA,
        decidingCriterion: criterion,
      };
    }
  }
  const idA = String(a.id || a.lawId || '');
  const idB = String(b.id || b.lawId || '');
  return {
    diff: idA.localeCompare(idB),
    decidingCriterion: 'idTieBreaker',
  };
}

/**
 * Giải quyết xung đột giữa nhiều quy tắc/văn bản cùng khớp tại một thời điểm đánh giá.
 * Trả về quy tắc thắng cuộc cùng danh sách quy tắc bị loại và giải trình từng bước.
 */
function resolveLegalConflicts(candidates = [], options = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  const config = createConflictConfig(options.priorityConfig || {});
  const evaluationDate = normalizeDateOnly(options.evaluationDate);
  const context = {
    evaluationDate,
    isTransitionalContext: Boolean(options.isTransitionalContext),
  };

  const activeCandidates = [];
  const excluded = [];
  const resolutionSteps = [];

  // Bước 1: Lọc các quy tắc đang còn hiệu lực tại ngày đánh giá
  for (const rule of list) {
    const effCheck = isRuleEffectiveOnDate(rule, evaluationDate);
    if (!effCheck.effective) {
      excluded.push({
        rule,
        reasonCode: effCheck.reason,
        explanation: effCheck.detail,
      });
      resolutionSteps.push({
        step: 'EFFECTIVE_WINDOW_FILTER',
        ruleId: rule.id || rule.lawId || null,
        outcome: 'EXCLUDED',
        reason: effCheck.detail,
      });
    } else {
      activeCandidates.push(rule);
    }
  }

  if (activeCandidates.length === 0) {
    return {
      winner: null,
      conflictDetected: false,
      activeCount: 0,
      excluded,
      resolutionSteps,
      explanation:
        list.length === 0
          ? 'Không có quy tắc đầu vào nào để đối chiếu.'
          : `Tất cả ${list.length} quy tắc đều nằm ngoài khoảng hiệu lực tại ngày ${evaluationDate || 'đánh giá'}.`,
    };
  }

  if (activeCandidates.length === 1) {
    const only = activeCandidates[0];
    resolutionSteps.push({
      step: 'SINGLE_ACTIVE_RULE',
      ruleId: only.id || only.lawId || null,
      outcome: 'SELECTED',
      reason: 'Chỉ có 1 quy tắc đang có hiệu lực tại thời điểm đánh giá.',
    });
    return {
      winner: only,
      conflictDetected: false,
      activeCount: 1,
      excluded,
      resolutionSteps,
      explanation: `Áp dụng ${only.lawId || only.id} (duy nhất còn hiệu lực tại ngày ${evaluationDate || 'đánh giá'}).`,
    };
  }

  // Bước 2: Sắp xếp các quy tắc đang hiệu lực theo chuỗi tiêu chí ưu tiên cấu hình
  const sorted = [...activeCandidates].sort(
    (a, b) => compareRulesByConfig(a, b, context, config).diff
  );
  const winner = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const loser = sorted[i];
    const cmp = compareRulesByConfig(winner, loser, context, config);
    const reasonText =
      cmp.decidingCriterion === 'idTieBreaker'
        ? `Đồng mức ưu tiên trên mọi tiêu chí; chọn tất định theo mã (${winner.id || winner.lawId}).`
        : describeCriterionWin(cmp.decidingCriterion, winner, loser, context, config);

    excluded.push({
      rule: loser,
      reasonCode: `OVERRIDDEN_BY_${String(cmp.decidingCriterion).toUpperCase()}`,
      decidingCriterion: cmp.decidingCriterion,
      explanation: reasonText,
    });
    resolutionSteps.push({
      step: 'PRIORITY_RESOLUTION',
      winnerId: winner.id || winner.lawId || null,
      loserId: loser.id || loser.lawId || null,
      decidingCriterion: cmp.decidingCriterion,
      reason: reasonText,
    });
  }

  return {
    winner,
    conflictDetected: true,
    activeCount: activeCandidates.length,
    excluded,
    resolutionSteps,
    explanation: `Phát hiện ${activeCandidates.length} quy định chồng lấn hiệu lực; chọn ${winner.lawId || winner.id}. ${resolutionSteps
      .filter((s) => s.step === 'PRIORITY_RESOLUTION')
      .map((s) => s.reason)
      .join(' ')}`,
  };
}

module.exports = {
  normalizeDateOnly,
  isRuleEffectiveOnDate,
  resolveLegalConflicts,
};
