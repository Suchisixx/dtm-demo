<script setup>
// Phân hệ Đối chiếu quy chuẩn QCVN: chọn quy chuẩn, nhập/dán nhanh số liệu quan trắc, đánh giá và lưu mẫu.
import {
  ref,
  computed,
  onMounted,
  onUnmounted,
  onActivated,
  onDeactivated,
  watch,
  nextTick,
} from 'vue';
import { SUB_TYPES, selectApplicableQcvn, evaluateQcvnSample } from '@shared/qcvn-db.js';
import { API } from '../utils/constants.js';
import {
  apiFetch,
  cachedGetJson,
  abortPendingRequest,
  DATA_INVALIDATED_EVENT,
} from '../services/apiClient.js';

defineOptions({ name: 'QCVNTab' });
import { logger } from '../utils/logger.js';
import { removeAccents } from '../utils/string-helpers.js';
import { MAP_KEYWORDS } from '../utils/qcvn-keywords.js';
import {
  getQcvnOverallStatusMeta,
  getQcvnCatalogChipText,
  getRuleSourceLabel,
  formatReasonForEndUser,
  QCVN_REASON_LABELS,
} from '../utils/legalLabels.js';
import {
  validateRequired,
  validateNumber,
  parseApiErrorResponse,
  scrollToFirstError,
} from '../utils/formValidation.js';
import LegalDetailModal from './LegalDetailModal.vue';

const props = defineProps({
  loadSampleId: { type: Number, default: null },
});
const emit = defineEmits(['sample-loaded']);

// Trạng thái giao diện
const qcvnFormRef = ref(null);
const qcvnFieldErrors = ref({});
const pasteFeedback = ref(null);
const isSavingSample = ref(false);
const deletingSampleId = ref(null);

const clearQcvnError = (key) => {
  if (qcvnFieldErrors.value[key]) {
    qcvnFieldErrors.value = { ...qcvnFieldErrors.value, [key]: '' };
  }
};

const selectedType = ref('nuoc_mat');
const selectedSubType = ref('qcvn08_a');
const runtimeQcvnData = ref({});
const qcvnRuleSource = ref('LOADING');
const qcvnCatalogError = ref('');
const sampleName = ref('');
const pasteArea = ref('');
const sampleId = ref(null);
const qcvnDetailOpen = ref(false);
const measuredValues = ref({});
const receivingWaterConfirmed = ref(false);
const flowRate = ref(null);
const receivingWaterClass = ref('');
const isExistingFacility = ref(false);
const isUrbanArea = ref(false);
const evaluationDate = ref(new Date().toISOString().slice(0, 10));
const samplingPeriods = ref({ _default: '' });
const showPermitLimits = ref(false);
const customPermitLimits = ref({});
const showSamplesDrawer = ref(false);
const showQuickPaste = ref(false);

const effectivePermitLimits = computed(() => {
  const base =
    linkedProject.value?.form_data?.permitLimits &&
    typeof linkedProject.value.form_data.permitLimits === 'object'
      ? { ...linkedProject.value.form_data.permitLimits }
      : {};
  for (const [key, rawVal] of Object.entries(customPermitLimits.value || {})) {
    if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
    const num = Number(rawVal);
    if (!Number.isNaN(num) && num >= 0) {
      base[key] = { max: num };
    }
  }
  return Object.keys(base).length > 0 ? base : null;
});

const serverSelection = ref(null);
const serverEvaluation = ref(null);
const isSelectingQcvn = ref(false);
const isEvaluatingServer = ref(false);
const selectionMismatchWarning = ref('');
const showQcvnNotice = ref(false);
const actionFeedback = ref(null);
let evaluateServerTimer = null;

const loadedSamples = ref([]);
const currentPage = ref(1);
const totalPages = ref(1);
const unsavedChanges = ref(false);

// Liên kết dự án
const linkedProject = ref(null);
const projectSearchQuery = ref('');
const projectSearchResults = ref([]);
const projectSearchTimeout = ref(null);
const showProjectDropdown = ref(false);
const projectSearchRef = ref(null);
const autoMatchMessage = ref('');
const isAutoMatching = ref(false);

const resolveParamKeyForActiveQcvn = (candidateKey) => {
  const params = currentQcvn.value?.tham_so || [];
  const keySet = new Set(params.filter((p) => !p.nhom && p.key).map((p) => p.key));
  if (keySet.size === 0) return candidateKey;
  if (keySet.has(candidateKey)) return candidateKey;
  if (candidateKey === 'NO2N' && keySet.has('NO2')) return 'NO2';
  if (candidateKey === 'Cr_tong' && keySet.has('Cr')) return 'Cr';
  if (candidateKey === 'Sulfide' && keySet.has('S')) return 'S';
  return candidateKey;
};

const matchKey = (nameStr) => {
  const norm = removeAccents(nameStr.toLowerCase().trim());
  if (MAP_KEYWORDS[norm]) return resolveParamKeyForActiveQcvn(MAP_KEYWORDS[norm]);
  for (const [kw, key] of Object.entries(MAP_KEYWORDS)) {
    if (norm.includes(kw)) return resolveParamKeyForActiveQcvn(key);
  }
  return null;
};

const parsePastedText = (text) => {
  const lines = text.split('\n');
  const results = {};
  lines.forEach((line) => {
    const parts = line.split(/\s*[:=,\t]\s*|\s{2,}/);
    if (parts.length >= 2) {
      let nameStr = parts[0].trim();
      let valStr = parts[1].trim();
      nameStr = nameStr.replace(/^\d+[\.\/\)\-]\s*/, ''); // Loại bỏ số thứ tự đầu dòng

      let val = parseFloat(valStr.replace(',', '.'));
      if (isNaN(val)) {
        for (let i = 1; i < parts.length; i++) {
          const testVal = parseFloat(parts[i].trim().replace(',', '.'));
          if (!isNaN(testVal)) {
            val = testVal;
            break;
          }
        }
      }
      if (!isNaN(val)) {
        const matchedKey = matchKey(nameStr);
        if (matchedKey) results[matchedKey] = val;
      }
    } else {
      const match = line.match(
        /([a-zA-Z0-9\s_đĐàÀảẢãÃáÁạẠằẰằẲẳẴẵắẮặẶèÈẻẺẽẼéÉẹẸềỀểỂễỄếẾệỆìÌỉỈĩĨíÍịỊòÒỏỎõÕóÓọỌồỒổỔỗỖốỐộỘờỜởỞỡỠớỚợỢùÙủỦũŨúÚụỤừỪửỬữỮứỨựỰỳỲỷỶỹỸýÝỵỴ\-\+₅₄]+?)\s+([\d\.,]+)(?:\s|$)/
      );
      if (match) {
        let nameStr = match[1].trim();
        nameStr = nameStr.replace(/^\d+[\.\/\)\-]\s*/, '');
        const val = parseFloat(match[2].replace(',', '.'));
        if (!isNaN(val)) {
          const matchedKey = matchKey(nameStr);
          if (matchedKey) results[matchedKey] = val;
        }
      }
    }
  });
  return results;
};

const sampleLimit = ref(10);
const fetchSamples = async (page = 1, { forceRefresh = false } = {}) => {
  try {
    const { data } = await cachedGetJson(
      `${API.QCVN_SAMPLES}?page=${page}&limit=${sampleLimit.value}`,
      {
        abortKey: 'qcvn-samples-list',
        forceRefresh,
        onBackgroundUpdate: (fresh) => {
          if (fresh?.data) {
            loadedSamples.value = fresh.data.samples || [];
            totalPages.value = fresh.data.pagination?.totalPages || 1;
          }
        },
      }
    );
    loadedSamples.value = data.samples || [];
    totalPages.value = data.pagination?.totalPages || 1;
    currentPage.value = page;
    isSamplesDirty = false;
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.status === 401)) return;
    logger.error('Lỗi khi fetch samples:', err);
  }
};

// Phân trang bảng thông số quy chuẩn
const paramPageSize = ref(20); // Tùy chọn: 10, 20, 50, hoặc 999 (Tất cả)
const paramCurrentPage = ref(1);

const totalParamPages = computed(() => {
  if (paramPageSize.value >= 999) return 1;
  return Math.max(1, Math.ceil(evaluatedParams.value.length / paramPageSize.value));
});

const paginatedParams = computed(() => {
  if (paramPageSize.value >= 999) return evaluatedParams.value;
  const start = (paramCurrentPage.value - 1) * paramPageSize.value;
  return evaluatedParams.value.slice(start, start + paramPageSize.value);
});

watch([selectedType, selectedSubType, paramPageSize], () => {
  paramCurrentPage.value = 1;
});

const fetchQcvnCatalog = async ({ forceRefresh = false } = {}) => {
  try {
    const { data: dbData, ruleSource: headerSource } = await cachedGetJson(
      API.QCVNS || '/api/qcvns',
      {
        forceRefresh,
      }
    );
    if (dbData && typeof dbData === 'object' && Object.keys(dbData).length > 0) {
      runtimeQcvnData.value = dbData;
      qcvnRuleSource.value = headerSource || 'DATABASE';
      qcvnCatalogError.value = '';
      isQcvnDirty = false;
      const validOpts = getSubTypesForSource(selectedType.value);
      if (validOpts.length > 0 && !validOpts.some((opt) => opt.value === selectedSubType.value)) {
        selectedSubType.value = validOpts[0].value;
      }
      return;
    }
    runtimeQcvnData.value = {};
    qcvnRuleSource.value = 'FALLBACK_UNVERIFIED';
    qcvnCatalogError.value = 'Không thể tải danh mục quy chuẩn QCVN từ cơ sở dữ liệu.';
  } catch (err) {
    logger.error('Lỗi đồng bộ danh mục QCVN từ API:', err);
    runtimeQcvnData.value = {};
    qcvnRuleSource.value = 'FALLBACK_UNVERIFIED';
    qcvnCatalogError.value =
      err?.payload?.error ||
      err?.message ||
      'Không thể tải danh mục quy chuẩn QCVN từ cơ sở dữ liệu.';
  }
};

const getSubTypesForSource = (sourceType) => {
  const dbCatalog = runtimeQcvnData.value || {};
  const dbKeys = Object.keys(dbCatalog).filter((id) => dbCatalog[id]?.sourceType === sourceType);
  if (dbKeys.length > 0) {
    const orderMap = new Map((SUB_TYPES[sourceType] || []).map((item, idx) => [item.value, idx]));
    return dbKeys
      .sort((a, b) => (orderMap.get(a) ?? 999) - (orderMap.get(b) ?? 999) || a.localeCompare(b))
      .map((id) => ({
        value: id,
        text: dbCatalog[id]?.ten || id,
      }));
  }
  return SUB_TYPES[sourceType] || [];
};

const availableSubTypes = computed(() => getSubTypesForSource(selectedType.value));

const currentQcvn = computed(() => {
  return runtimeQcvnData.value[selectedSubType.value] || null;
});

const needsReceivingConfirmation = computed(() => {
  return ['nuoc_mat', 'nuoc_thai_cn', 'nuoc_thai_sh'].includes(selectedType.value);
});

const activeSamplingPeriods = computed(() => {
  const p = samplingPeriods.value || {};
  return p._default ? { _default: p._default } : {};
});

const buildQcvnSelectionPayload = (projectOverride = null) => {
  const proj = projectOverride || linkedProject.value;
  const parsedFlow =
    flowRate.value === '' || flowRate.value === null || flowRate.value === undefined
      ? null
      : Number(flowRate.value);
  return {
    project_id: proj?.id || null,
    nganh: proj?.nganh || proj?.form_data?.nganh || null,
    sourceType: selectedType.value || null,
    receivingWaterClass: receivingWaterClass.value || null,
    receivingWaterConfirmed: Boolean(receivingWaterConfirmed.value),
    flowRate: parsedFlow !== null && !Number.isNaN(parsedFlow) ? parsedFlow : null,
    isUrbanArea: Boolean(isUrbanArea.value),
    isExistingFacility: Boolean(isExistingFacility.value),
    evaluationDate: evaluationDate.value || new Date().toISOString().slice(0, 10),
  };
};

const formatSelectionNotice = (sel) => {
  if (!sel) return '';
  if (sel.status === 'OK' && sel.qcvnId) {
    const stdName = sel.applicableStandard || sel.qcvnId;
    const verInfo = sel.ruleVersion ? ` (Phiên bản ${sel.ruleVersion})` : '';
    return `Đã xác định quy chuẩn áp dụng: ${stdName}${verInfo}`;
  }
  const friendlyMsg =
    sel.message || QCVN_REASON_LABELS[sel.reason] || 'Chưa đủ điều kiện chọn quy chuẩn tự động.';
  return `⚠ Cần rà soát: ${formatReasonForEndUser(friendlyMsg)}`;
};

const requestServerQcvnSelection = async ({
  projectOverride = null,
  clearSourceType = false,
} = {}) => {
  isSelectingQcvn.value = true;
  try {
    const payload = buildQcvnSelectionPayload(projectOverride);
    if (clearSourceType) {
      payload.sourceType = null;
    }
    const res = await apiFetch(API.QCVN_SELECT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      serverSelection.value = data;
      selectionMismatchWarning.value = '';
      if (data.status === 'OK' && data.qcvnId) {
        isAutoMatching.value = true;
        if (data.sourceType) selectedType.value = data.sourceType;
        selectedSubType.value = data.qcvnId;
        await nextTick();
        isAutoMatching.value = false;
      } else if (data.sourceType && clearSourceType) {
        isAutoMatching.value = true;
        selectedType.value = data.sourceType;
        const validOpts = getSubTypesForSource(data.sourceType);
        if (!validOpts.some((opt) => opt.value === selectedSubType.value)) {
          selectedSubType.value = validOpts[0]?.value || '';
        }
        await nextTick();
        isAutoMatching.value = false;
      }
      autoMatchMessage.value = formatSelectionNotice(data);
      return data;
    }
    const errPayload = await res.json().catch(() => ({}));
    serverSelection.value = {
      status: 'NEEDS_REVIEW',
      reason: errPayload.reason || `HTTP_${res.status}`,
      message: errPayload.error || 'Không thể chọn QCVN từ máy chủ.',
      isOfficialConclusion: false,
      ruleSource: 'FALLBACK_UNVERIFIED',
    };
    autoMatchMessage.value = formatSelectionNotice(serverSelection.value);
    return serverSelection.value;
  } catch (err) {
    logger.error('Lỗi gọi POST /api/qcvns/select:', err);
    serverSelection.value = {
      status: 'NEEDS_REVIEW',
      reason: 'SERVER_UNREACHABLE',
      message: 'Không kết nối được API chọn QCVN phía máy chủ, kết luận hạ xuống Cần rà soát.',
      isOfficialConclusion: false,
      ruleSource: 'FALLBACK_UNVERIFIED',
    };
    autoMatchMessage.value = formatSelectionNotice(serverSelection.value);
    return serverSelection.value;
  } finally {
    isSelectingQcvn.value = false;
  }
};

const cleanQcvnDisplayText = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/\s*\[NEEDS_LEGAL_VERIFICATION\]\s*/gi, '')
    .replace(/\s*\[CAN_XAC_MINH_PHAP_LY\]\s*/gi, '')
    .trim();
};

const parseMeasuredNumeric = (rawVal) => {
  if (rawVal === undefined || rawVal === null || rawVal === '') return NaN;
  if (typeof rawVal === 'number') return rawVal;
  const normalized = String(rawVal).trim().replace(/,/g, '.');
  return normalized ? parseFloat(normalized) : NaN;
};

const requestServerQcvnEvaluation = async () => {
  if (!currentQcvn.value) {
    serverEvaluation.value = null;
    return null;
  }
  isEvaluatingServer.value = true;
  try {
    const finalValues = {};
    currentQcvn.value.tham_so.forEach((p) => {
      if (p.nhom) return;
      const val = parseMeasuredNumeric(measuredValues.value[p.key]);
      if (!Number.isNaN(val)) {
        finalValues[p.key] = val;
      }
    });
    const selCtx = buildQcvnSelectionPayload();
    const res = await apiFetch(API.QCVN_EVALUATE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sub_type: selectedSubType.value,
        values: finalValues,
        samplingPeriods: activeSamplingPeriods.value,
        permitLimits: effectivePermitLimits.value,
        ...selCtx,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      serverEvaluation.value = data.evaluation
        ? { ...data.evaluation, qcvnId: selectedSubType.value }
        : null;
      if (data.serverSelection) {
        serverSelection.value = data.serverSelection;
      }
      if (data.evaluation?.reason === 'QCVN_SELECTION_MISMATCH') {
        selectionMismatchWarning.value =
          formatReasonForEndUser(data.evaluation.unverifiedReasons?.[0]) ||
          QCVN_REASON_LABELS.QCVN_SELECTION_MISMATCH;
      } else {
        selectionMismatchWarning.value = '';
      }
      return data.evaluation;
    }
    serverEvaluation.value = null;
    return null;
  } catch (err) {
    logger.warn('Không thể đồng bộ đánh giá QCVN từ server:', err);
    serverEvaluation.value = null;
    return null;
  } finally {
    isEvaluatingServer.value = false;
  }
};

const handleManualEvaluate = async () => {
  const ev = await requestServerQcvnEvaluation();
  if (!ev) {
    actionFeedback.value = {
      type: 'warn',
      message: 'Không thể kết nối máy chủ đối chiếu, đang hiển thị đánh giá tạm tính.',
    };
    return;
  }
  const statusLabel = getQcvnOverallStatusMeta(ev.overallStatus).label;
  if (ev.reason === 'MISSING_RECEIVING_SOURCE') {
    actionFeedback.value = {
      type: 'warn',
      message:
        'Kết quả đang giữ ở "Cần rà soát thêm": vui lòng tick ô "Đã xác nhận nguồn tiếp nhận & Cột áp dụng" để máy chủ mở kết luận chính thức.',
    };
  } else {
    const s = ev.summary || {};
    actionFeedback.value = {
      type: ev.isOfficialConclusion ? 'success' : 'warn',
      message: `Đã đối chiếu trên máy chủ (${currentQcvn.value?.ten || selectedSubType.value}): ${statusLabel} (${s.pass || 0} đạt, ${s.near || 0} cảnh báo, ${s.fail || 0} vượt ngưỡng).`,
    };
  }
};

const handleManualSelectQcvn = async () => {
  const sel = await requestServerQcvnSelection({ clearSourceType: false });
  await requestServerQcvnEvaluation();
  if (!sel) return;
  if (sel.status === 'OK' && sel.qcvnId) {
    const label = runtimeQcvnData.value[sel.qcvnId]?.ten || sel.applicableStandard || sel.qcvnId;
    actionFeedback.value = {
      type: 'success',
      message: `Đã chọn bảng quy chuẩn phù hợp: ${label}.`,
    };
  } else {
    actionFeedback.value = {
      type: 'warn',
      message:
        formatReasonForEndUser(sel.message) ||
        'Chưa đủ điều kiện chọn bảng QCVN tự động, vui lòng kiểm tra Cột, Lưu lượng F và ô xác nhận nguồn tiếp nhận.',
    };
  }
};

const localSampleEvaluation = computed(() => {
  return evaluateQcvnSample({
    qcvnId: selectedSubType.value,
    measuredValues: measuredValues.value,
    samplingPeriods: activeSamplingPeriods.value,
    permitLimits: effectivePermitLimits.value,
    receivingWaterConfirmed: needsReceivingConfirmation.value
      ? receivingWaterConfirmed.value
      : true,
    qcvnDatabase: runtimeQcvnData.value,
    ruleSource: qcvnRuleSource.value === 'LOADING' ? 'DATABASE' : qcvnRuleSource.value,
  });
});

const sampleEvaluation = computed(() => {
  if (!currentQcvn.value) {
    return {
      overallStatus: 'NEEDS_REVIEW',
      conclusionStatus: 'NEEDS_REVIEW',
      preliminaryStatus: null,
      trang_thai_tong_quat: 'can_ra_soat',
      reason: 'UNKNOWN_QCVN',
      isOfficialConclusion: false,
      canExportOfficialReport: false,
      verificationStatus: 'NEEDS_LEGAL_VERIFICATION',
      ruleSource: qcvnRuleSource.value,
      unverifiedReasons: ['Chưa tải được dữ liệu quy chuẩn cho mã đã chọn.'],
      evaluatedParams: [],
      summary: {
        total: 0,
        pass: 0,
        near: 0,
        fail: 0,
        missingRequired: 0,
        periodMismatch: 0,
        invalidPermitLimits: 0,
      },
    };
  }

  if (serverEvaluation.value && serverEvaluation.value.qcvnId === selectedSubType.value) {
    const srvParams = serverEvaluation.value.evaluatedParams;
    const srvSummary = serverEvaluation.value.summary;
    return {
      ...serverEvaluation.value,
      evaluatedParams:
        Array.isArray(srvParams) && srvParams.length > 0
          ? srvParams
          : localSampleEvaluation.value.evaluatedParams,
      summary:
        srvSummary && srvSummary.total > 0 ? srvSummary : localSampleEvaluation.value.summary,
    };
  }

  return localSampleEvaluation.value;
});

const evaluatedParams = computed(() => {
  if (!currentQcvn.value || !Array.isArray(currentQcvn.value.tham_so)) return [];

  const rawEvaluated =
    Array.isArray(sampleEvaluation.value.evaluatedParams) &&
    sampleEvaluation.value.evaluatedParams.length > 0
      ? sampleEvaluation.value.evaluatedParams
      : localSampleEvaluation.value.evaluatedParams;
  const evalMap = new Map();
  if (Array.isArray(rawEvaluated) && rawEvaluated.length > 0) {
    rawEvaluated.forEach((item) => {
      if (!item.nhom && item.key) evalMap.set(item.key, item);
    });
  }

  return currentQcvn.value.tham_so.map((p) => {
    if (p.nhom) {
      return {
        ...p,
        nhom: cleanQcvnDisplayText(p.nhom),
      };
    }

    const evalItem = evalMap.get(p.key);
    const rawVal = measuredValues.value
      ? measuredValues.value[p.key] !== undefined
        ? measuredValues.value[p.key]
        : p.key === 'Cr_tong'
          ? measuredValues.value.Cr3
          : undefined
      : undefined;
    const val = parseMeasuredNumeric(rawVal);

    let status = 'empty';
    let label = '—';
    let ratio = null;
    let fillWidth = 0;
    let fillColor = '#2E7D50';

    if (evalItem && evalItem.value !== undefined) {
      status = evalItem.status || 'empty';
      if (p.loai === 'min' && p.gioi_han > 0) {
        ratio = evalItem.value / p.gioi_han;
      } else if (p.loai !== 'range' && p.gioi_han > 0) {
        ratio = evalItem.value / p.gioi_han;
      } else if (p.loai !== 'range' && p.gioi_han === 0) {
        ratio = evalItem.value > 0 ? Infinity : 0;
      }

      if (status === 'period_mismatch') {
        label = '⚠ Sai chu kỳ đo';
        fillColor = '#D4860A';
      } else if (status === 'can_ra_soat') {
        label = '⚠ Cần rà soát GPMT';
        fillColor = '#D4860A';
      } else if (status === 'fail') {
        if (evalItem.permitCompliant === false) {
          label = `✗ Vượt GPMT (${evalItem.permitLimit})`;
        } else if (p.note === 'Không phát hiện' || p.gioi_han === 0) {
          label = '✗ Phát hiện';
        } else if (p.loai === 'min') {
          label = '✗ Thấp hơn ngưỡng';
        } else {
          label = ratio && Number.isFinite(ratio) ? `✗ Vượt ${ratio.toFixed(2)}x` : '✗ Vượt ngưỡng';
        }
        fillColor = '#C0392B';
      } else if (status === 'near') {
        label = ratio ? `⚠ ${Math.round(ratio * 100)}% ngưỡng` : '⚠ Gần giới hạn';
        fillColor = '#D4860A';
      } else if (status === 'pass') {
        if (p.note === 'Không phát hiện' || p.gioi_han === 0) {
          label = '✓ KPH (Không phát hiện)';
        } else {
          label = ratio !== null ? `✓ Đạt (${Math.round(ratio * 100)}%)` : '✓ Đạt';
        }
        fillColor = '#2E7D50';
      }

      if (ratio !== null && typeof ratio === 'number' && !Number.isNaN(ratio)) {
        fillWidth =
          p.loai === 'min'
            ? Math.min(Math.max(ratio * 50, 0), 100)
            : Math.min(Math.max(ratio * 100, 0), 100);
      } else if (p.loai === 'range' && p.max > p.min) {
        const pct = ((evalItem.value - p.min) / (p.max - p.min)) * 100;
        fillWidth = Math.min(Math.max(pct, 0), 100);
      }
    }

    return {
      ...p,
      value: Number.isNaN(val) ? undefined : val,
      status,
      label,
      ratio,
      fillWidth,
      fillColor,
      permitLimit: evalItem?.permitLimit ?? null,
      permitCompliant: evalItem?.permitCompliant ?? null,
      qcvnCompliant: evalItem?.qcvnCompliant ?? null,
      permitNote: evalItem?.permitNote || null,
      periodMismatchNote: evalItem?.periodMismatchNote || null,
    };
  });
});

const summary = computed(() => {
  return (
    sampleEvaluation.value.summary ||
    localSampleEvaluation.value.summary || {
      total: 0,
      pass: 0,
      near: 0,
      fail: 0,
      missingRequired: 0,
      periodMismatch: 0,
      invalidPermitLimits: 0,
    }
  );
});

const handleQuickPaste = () => {
  pasteFeedback.value = null;
  if (!pasteArea.value.trim()) {
    pasteFeedback.value = {
      type: 'error',
      message: 'Vui lòng dán nội dung bảng số liệu vào ô văn bản trước.',
    };
    return;
  }

  const parsedValues = parsePastedText(pasteArea.value);
  let matchedCount = 0;

  if (currentQcvn.value) {
    currentQcvn.value.tham_so.forEach((p) => {
      if (p.nhom) return;
      if (parsedValues[p.key] !== undefined) {
        measuredValues.value[p.key] = parsedValues[p.key];
        matchedCount++;
      }
    });
  }

  if (matchedCount > 0) {
    unsavedChanges.value = true;
    pasteFeedback.value = {
      type: 'success',
      message: `Đã nhận diện và điền tự động ${matchedCount} thông số thành công.`,
    };
  } else {
    pasteFeedback.value = {
      type: 'error',
      message:
        'Không nhận diện được thông số nào. Vui lòng kiểm tra lại định dạng bảng số liệu dán vào.',
    };
  }
};

const clearValues = () => {
  measuredValues.value = {};
  pasteArea.value = '';
  sampleName.value = '';
  sampleId.value = null;
  receivingWaterConfirmed.value = false;
  flowRate.value = null;
  receivingWaterClass.value = '';
  isExistingFacility.value = false;
  isUrbanArea.value = false;
  evaluationDate.value = new Date().toISOString().slice(0, 10);
  samplingPeriods.value = { _default: '' };
  serverSelection.value = null;
  serverEvaluation.value = null;
  selectionMismatchWarning.value = '';
  actionFeedback.value = null;
  unsavedChanges.value = false;
  linkedProject.value = null;
  projectSearchQuery.value = '';
  autoMatchMessage.value = '';
};

// === Liên kết dự án ===
const searchProjects = (query) => {
  clearTimeout(projectSearchTimeout.value);
  if (!query || query.length < 2) {
    projectSearchResults.value = [];
    showProjectDropdown.value = false;
    return;
  }
  projectSearchTimeout.value = setTimeout(async () => {
    try {
      const res = await apiFetch(`${API.PROJECTS_SEARCH}?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        projectSearchResults.value = await res.json();
        showProjectDropdown.value = projectSearchResults.value.length > 0;
      }
    } catch (err) {
      logger.error('Lỗi tìm kiếm dự án:', err);
    }
  }, 300);
};

const autoMatchQcvnFromProject = async (project) => {
  if (!project) return;
  const nganhCode = project.nganh || project.form_data?.nganh || '';
  const ntVal = Number(project.nt || project.form_data?.nt || 0);
  const receivingCol = project.form_data?.receivingWaterClass || '';
  const confirmedReceiving = Boolean(project.form_data?.receivingWaterConfirmed && receivingCol);
  const isExisting = Boolean(project.form_data?.isExistingFacility || project.form_data?.morongdt);

  isAutoMatching.value = true;
  flowRate.value = ntVal > 0 ? ntVal : null;
  receivingWaterClass.value = receivingCol;
  receivingWaterConfirmed.value = confirmedReceiving;
  isExistingFacility.value = isExisting;
  isUrbanArea.value = nganhCode === 'do_thi';
  await nextTick();
  isAutoMatching.value = false;

  await requestServerQcvnSelection({ projectOverride: project, clearSourceType: true });
  await requestServerQcvnEvaluation();
};

const selectLinkedProject = (project) => {
  linkedProject.value = project;
  projectSearchQuery.value = '';
  projectSearchResults.value = [];
  showProjectDropdown.value = false;
  unsavedChanges.value = true;
  autoMatchQcvnFromProject(project);
};

const unlinkProject = () => {
  linkedProject.value = null;
  autoMatchMessage.value = '';
  serverSelection.value = null;
  serverEvaluation.value = null;
  selectionMismatchWarning.value = '';
  unsavedChanges.value = true;
};

const saveSample = async () => {
  if (isSavingSample.value) return;
  const errs = {};
  const nameErr = validateRequired(sampleName.value, 'tên mẫu / vị trí lấy mẫu');
  if (nameErr) errs.sampleName = nameErr;

  if (selectedType.value === 'nuoc_thai_cn' && flowRate.value !== null && flowRate.value !== '') {
    const flowErr = validateNumber(flowRate.value, { min: 0.0001, label: 'Lưu lượng xả thải F' });
    if (flowErr) errs.flowRate = 'Lưu lượng xả thải F phải là số dương (> 0).';
  }

  let hasNegativeValue = false;
  if (currentQcvn.value) {
    currentQcvn.value.tham_so.forEach((p) => {
      if (p.nhom) return;
      const val = parseMeasuredNumeric(measuredValues.value[p.key]);
      if (!Number.isNaN(val) && val < 0) hasNegativeValue = true;
    });
  }
  if (hasNegativeValue) {
    errs.measuredValues = 'Giá trị kết quả đo không được nhỏ hơn 0.';
  }

  qcvnFieldErrors.value = errs;
  if (Object.keys(errs).length > 0) {
    actionFeedback.value = {
      type: 'warn',
      message: errs.sampleName || errs.flowRate || errs.measuredValues,
    };
    await nextTick();
    scrollToFirstError(qcvnFormRef.value);
    return;
  }

  const finalValues = {};
  if (currentQcvn.value) {
    currentQcvn.value.tham_so.forEach((p) => {
      if (p.nhom) return;
      const val = parseMeasuredNumeric(measuredValues.value[p.key]);
      if (!Number.isNaN(val)) {
        finalValues[p.key] = val;
      }
    });
  }

  const selCtx = buildQcvnSelectionPayload();
  const payload = {
    id: sampleId.value,
    name: sampleName.value.trim(),
    type: selectedType.value,
    sub_type: selectedSubType.value,
    values: finalValues,
    project_id: linkedProject.value?.id || null,
    samplingPeriods: activeSamplingPeriods.value,
    permitLimits: effectivePermitLimits.value,
    receivingWaterConfirmed: selCtx.receivingWaterConfirmed,
    flowRate: selCtx.flowRate,
    receivingWaterClass: selCtx.receivingWaterClass,
    isExistingFacility: selCtx.isExistingFacility,
    isUrbanArea: selCtx.isUrbanArea,
    evaluationDate: selCtx.evaluationDate,
  };

  isSavingSample.value = true;
  try {
    const res = await apiFetch(API.QCVN_SAMPLES, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const data = await res.json();
      const srvEval = data.evaluation;
      if (srvEval) serverEvaluation.value = srvEval;
      if (data.serverSelection) serverSelection.value = data.serverSelection;
      if (srvEval?.reason === 'QCVN_SELECTION_MISMATCH') {
        selectionMismatchWarning.value =
          formatReasonForEndUser(srvEval.unverifiedReasons?.[0]) ||
          QCVN_REASON_LABELS.QCVN_SELECTION_MISMATCH;
      } else {
        selectionMismatchWarning.value = '';
      }
      const statusSuffix =
        srvEval && !srvEval.isOfficialConclusion
          ? ` (Trạng thái hồ sơ: ${getQcvnOverallStatusMeta(srvEval.overallStatus).label})`
          : '';
      actionFeedback.value = {
        type: 'success',
        message: (data.message || 'Lưu mẫu kết quả quan trắc thành công!') + statusSuffix,
      };
      unsavedChanges.value = false;
      sampleId.value = data.sample.id;
      fetchSamples(currentPage.value);
    } else {
      const parsed = await parseApiErrorResponse(
        res,
        'Đã xảy ra lỗi khi lưu mẫu kết quả quan trắc!'
      );
      if (parsed.fieldErrors.name) {
        qcvnFieldErrors.value = { ...qcvnFieldErrors.value, sampleName: parsed.fieldErrors.name };
      }
      actionFeedback.value = { type: 'warn', message: parsed.message };
    }
  } catch (err) {
    logger.error('Lỗi lưu mẫu:', err);
    actionFeedback.value = {
      type: 'warn',
      message: 'Không thể kết nối máy chủ để lưu mẫu quan trắc.',
    };
  } finally {
    isSavingSample.value = false;
  }
};

const selectSample = async (sample) => {
  if (
    unsavedChanges.value &&
    !confirm('Bạn có thay đổi chưa lưu. Có chắc chắn muốn mở mẫu này và ghi đè dữ liệu hiện tại?')
  ) {
    return;
  }

  isAutoMatching.value = true;
  sampleId.value = sample.id;
  sampleName.value = sample.name;
  selectedType.value = sample.type;
  selectedSubType.value = sample.sub_type;
  const rawSampleValues = sample.values && typeof sample.values === 'object' ? sample.values : {};
  const normalizedSampleValues = {};
  for (const [k, v] of Object.entries(rawSampleValues)) {
    const parsed = parseMeasuredNumeric(v);
    normalizedSampleValues[k] = Number.isNaN(parsed) ? v : parsed;
  }
  measuredValues.value = normalizedSampleValues;
  const details = sample.evaluation_details || {};
  const fd = sample.project_form_data || {};
  receivingWaterConfirmed.value = Boolean(
    details.receivingWaterConfirmed ?? fd.receivingWaterConfirmed
  );
  flowRate.value = details.serverSelectionContext?.flowRate ?? (fd.nt ? Number(fd.nt) : null);
  const inferredColMatch = String(sample.sub_type || '').match(/_([abc])(?:_|$)/i);
  receivingWaterClass.value =
    details.serverSelectionContext?.receivingWaterClass ||
    fd.receivingWaterClass ||
    (inferredColMatch ? inferredColMatch[1].toUpperCase() : '');
  isExistingFacility.value = Boolean(
    details.serverSelectionContext?.isExistingFacility ?? fd.isExistingFacility
  );
  isUrbanArea.value = Boolean(details.serverSelectionContext?.isUrbanArea);
  evaluationDate.value = details.evaluationDate || new Date().toISOString().slice(0, 10);
  serverSelection.value = details.serverSelection || null;
  serverEvaluation.value = details.overallStatus
    ? { ...details, qcvnId: sample.sub_type, trang_thai_tong_quat: sample.trang_thai_tong_quat }
    : null;
  selectionMismatchWarning.value =
    details.reason === 'QCVN_SELECTION_MISMATCH'
      ? formatReasonForEndUser(details.unverifiedReasons?.[0]) ||
        QCVN_REASON_LABELS.QCVN_SELECTION_MISMATCH
      : '';
  samplingPeriods.value =
    details.samplingPeriods && details.samplingPeriods._default
      ? { _default: details.samplingPeriods._default }
      : { _default: '' };

  // Khôi phục liên kết dự án
  if (sample.project_id && sample.project_name) {
    const cr = sample.project_classification_result || {};
    linkedProject.value = {
      id: sample.project_id,
      ten_du_an: sample.project_name,
      loai_ho_so: cr.hs || sample.loai_ho_so || '—',
      nhom_du_an: cr.nhom || sample.nhom_du_an || '—',
      tinh_thanh: fd.tinh || sample.tinh_thanh || '',
      dia_chi_hien_thi: sample.project_dia_chi || sample.dia_chi_hien_thi || fd.tinh || '',
    };
  } else {
    linkedProject.value = null;
  }

  await nextTick();
  isAutoMatching.value = false;
  unsavedChanges.value = false;
  await requestServerQcvnEvaluation();
};

const handleDeleteSample = async (id) => {
  if (deletingSampleId.value) return;
  if (!confirm('Bạn có chắc chắn muốn xóa kết quả mẫu này?')) return;
  deletingSampleId.value = id;
  try {
    const res = await apiFetch(`${API.QCVN_SAMPLES}/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (sampleId.value === id) {
        clearValues();
      }
      fetchSamples(currentPage.value);
      actionFeedback.value = { type: 'success', message: 'Đã xóa mẫu quan trắc thành công.' };
    } else {
      const parsed = await parseApiErrorResponse(res, 'Không thể xóa mẫu quan trắc.');
      actionFeedback.value = { type: 'warn', message: parsed.message };
    }
  } catch (err) {
    logger.error('Lỗi xóa mẫu:', err);
    actionFeedback.value = { type: 'warn', message: 'Mất kết nối máy chủ khi xóa mẫu quan trắc.' };
  } finally {
    deletingSampleId.value = null;
  }
};

const exportTxt = () => {
  if (!currentQcvn.value) return;
  if (!sampleEvaluation.value.canExportOfficialReport) {
    actionFeedback.value = {
      type: 'warn',
      message: `Không thể xuất báo cáo kết luận chính thức ở trạng thái ${getQcvnOverallStatusMeta(sampleEvaluation.value.overallStatus).label}. Vui lòng bổ sung đầy đủ chỉ tiêu/nguồn tiếp nhận hoặc hoàn tất xác minh pháp lý trước.`,
    };
    return;
  }
  const now = new Date().toLocaleString('vi-VN');
  let lines = [
    '═══════════════════════════════════════════════════════',
    `KẾT QUẢ SO SÁNH QCVN (${getQcvnOverallStatusMeta(sampleEvaluation.value.overallStatus).label.toUpperCase()})`,
    `Ngày: ${now}`,
    `Tên mẫu / Vị trí: ${sampleName.value || 'Mẫu không rõ tên'}`,
    `QCVN áp dụng: ${currentQcvn.value.ten}`,
    `Mục đích: ${cleanQcvnDisplayText(currentQcvn.value.ap_dung)}`,
    `Nguồn quy chuẩn: ${getRuleSourceLabel(sampleEvaluation.value.ruleSource)} | Phiên bản: ${sampleEvaluation.value.ruleVersion || '—'}`,
    ...(linkedProject.value
      ? [
          `Dự án liên kết: ${linkedProject.value.ten_du_an}`,
          ...(linkedProject.value.loai_ho_so
            ? [
                `Loại hồ sơ: ${linkedProject.value.loai_ho_so}, ${linkedProject.value.nhom_du_an || ''}`,
              ]
            : []),
          ...(linkedProject.value.dia_chi_hien_thi || linkedProject.value.tinh_thanh
            ? [`Địa chỉ: ${linkedProject.value.dia_chi_hien_thi || linkedProject.value.tinh_thanh}`]
            : []),
        ]
      : []),
    '═══════════════════════════════════════════════════════',
    '',
  ];

  evaluatedParams.value.forEach((p) => {
    if (p.nhom) {
      lines.push(`\n── ${p.nhom} ──`);
      return;
    }
    const val =
      p.value !== undefined && p.value !== null && !isNaN(p.value) ? p.value.toString() : '—';
    const limitStr =
      p.loai === 'range'
        ? `${p.min}–${p.max}`
        : p.loai === 'min'
          ? `≥${p.gioi_han}`
          : p.note || `≤${p.gioi_han}`;
    const resultText =
      p.status === 'fail'
        ? 'VƯỢT NGƯỠNG'
        : p.status === 'near'
          ? 'CẢNH BÁO'
          : p.status === 'pass'
            ? 'ĐẠT'
            : p.status === 'period_mismatch'
              ? 'SAI CHU KỲ ĐO'
              : p.status === 'can_ra_soat'
                ? 'CẦN RÀ SOÁT'
                : '—';
    lines.push(
      `${p.ten.padEnd(30)} ${p.don_vi.padEnd(12)} Giới hạn: ${limitStr.padEnd(12)} Kết quả: ${val.padEnd(10)} → ${resultText}`
    );
  });
  lines.push('\n═══════════════════════════════════════════════════════');
  lines.push('Lưu ý: Kết quả mang tính tham khảo. Đối chiếu với văn bản QCVN gốc.');

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `so_sanh_qcvn_${selectedSubType.value}_${Date.now()}.txt`;
  a.click();
};

const exportPDF = () => {
  if (!sampleEvaluation.value.canExportOfficialReport) {
    actionFeedback.value = {
      type: 'warn',
      message: `Đã khóa xuất PDF kết luận chính thức ở trạng thái: ${getQcvnOverallStatusMeta(sampleEvaluation.value.overallStatus).label}. Vui lòng bổ sung đầy đủ dữ liệu và sử dụng bộ QCVN đã xác minh pháp lý.`,
    };
    return;
  }
  window.print();
};

// Đặt lại loại con khi người dùng đổi loại chính
watch(selectedType, (newType) => {
  if (isAutoMatching.value) return;
  const list = getSubTypesForSource(newType);
  if (list.length > 0) {
    selectedSubType.value = list[0].value;
  }
  measuredValues.value = {};
  receivingWaterConfirmed.value = false;
  receivingWaterClass.value = '';
  serverSelection.value = null;
  serverEvaluation.value = null;
  selectionMismatchWarning.value = '';
  actionFeedback.value = null;
  unsavedChanges.value = false;
});

// Đồng bộ ngược Cột (A/B/C) ở hàng dưới khi người dùng chọn trực tiếp bảng QCVN ở hàng trên
watch(selectedSubType, (newSub) => {
  if (isAutoMatching.value) return;
  const m = String(newSub || '').match(/_([abc])(?:_|$)/i);
  if (m && needsReceivingConfirmation.value) {
    receivingWaterClass.value = m[1].toUpperCase();
  }
});

watch(
  [
    flowRate,
    receivingWaterClass,
    receivingWaterConfirmed,
    isExistingFacility,
    isUrbanArea,
    evaluationDate,
  ],
  () => {
    if (isAutoMatching.value || isSelectingQcvn.value) return;
    clearTimeout(evaluateServerTimer);
    evaluateServerTimer = setTimeout(async () => {
      if (
        ['nuoc_thai_cn', 'nuoc_thai_sh', 'nuoc_mat', 'khi_thai_cn'].includes(selectedType.value) &&
        (receivingWaterClass.value ||
          flowRate.value !== null ||
          isExistingFacility.value ||
          receivingWaterConfirmed.value)
      ) {
        await requestServerQcvnSelection({ clearSourceType: false });
      }
      await requestServerQcvnEvaluation();
    }, 350);
  }
);

watch(
  [selectedSubType, measuredValues, samplingPeriods],
  () => {
    unsavedChanges.value = true;
    if (isAutoMatching.value || isSelectingQcvn.value) return;
    clearTimeout(evaluateServerTimer);
    evaluateServerTimer = setTimeout(() => {
      requestServerQcvnEvaluation();
    }, 350);
  },
  { deep: true }
);

watch(
  measuredValues,
  () => {
    unsavedChanges.value = true;
  },
  { deep: true }
);

let isActiveTab = true;
let isSamplesDirty = false;
let isQcvnDirty = false;
let clickListenerAttached = false;

const handleClickOutside = (e) => {
  if (projectSearchRef.value && !projectSearchRef.value.contains(e.target)) {
    showProjectDropdown.value = false;
  }
};

const handleDataInvalidated = (evt) => {
  const groups = evt?.detail?.groups || [];
  if (groups.includes('qcvn-samples')) {
    if (isActiveTab) fetchSamples(currentPage.value, { forceRefresh: true });
    else isSamplesDirty = true;
  }
  if (groups.includes('qcvns')) {
    if (isActiveTab) fetchQcvnCatalog({ forceRefresh: true });
    else isQcvnDirty = true;
  }
};

onMounted(() => {
  isActiveTab = true;
  fetchQcvnCatalog();
  fetchSamples();
  if (!clickListenerAttached) {
    document.addEventListener('click', handleClickOutside);
    clickListenerAttached = true;
  }
  window.addEventListener(DATA_INVALIDATED_EVENT, handleDataInvalidated);
});

onActivated(() => {
  isActiveTab = true;
  if (!clickListenerAttached) {
    document.addEventListener('click', handleClickOutside);
    clickListenerAttached = true;
  }
  if (isQcvnDirty) {
    fetchQcvnCatalog({ forceRefresh: true });
  }
  if (isSamplesDirty) {
    fetchSamples(currentPage.value, { forceRefresh: true });
  }
});

onDeactivated(() => {
  isActiveTab = false;
  if (clickListenerAttached) {
    document.removeEventListener('click', handleClickOutside);
    clickListenerAttached = false;
  }
  abortPendingRequest('qcvn-samples-list');
  showProjectDropdown.value = false;
});

onUnmounted(() => {
  isActiveTab = false;
  if (clickListenerAttached) {
    document.removeEventListener('click', handleClickOutside);
    clickListenerAttached = false;
  }
  abortPendingRequest('qcvn-samples-list');
  window.removeEventListener(DATA_INVALIDATED_EVENT, handleDataInvalidated);
});

// Nhận yêu cầu mở một mẫu cụ thể từ Bảng điều khiển hoặc màn hình Phân loại dự án
watch(
  () => props.loadSampleId,
  async (newId) => {
    if (newId) {
      try {
        const res = await apiFetch(`${API.QCVN_SAMPLE_BY_ID}/${newId}`);
        if (res.ok) {
          const data = await res.json();
          if (data.sample) {
            selectSample(data.sample);
            // Nếu JOIN trả về thông tin dự án, khôi phục đầy đủ
            if (data.sample.project_id && data.sample.project_name) {
              const cr = data.sample.project_classification_result || {};
              const fd = data.sample.project_form_data || {};
              linkedProject.value = {
                id: data.sample.project_id,
                ten_du_an: data.sample.project_name,
                loai_ho_so: cr.hs || '—',
                nhom_du_an: cr.nhom || '—',
                tinh_thanh: fd.tinh || '',
                dia_chi_hien_thi: data.sample.project_dia_chi || fd.tinh || '',
              };
            }
          }
        }
      } catch (err) {
        logger.error('Lỗi tải mẫu:', err);
      }
      emit('sample-loaded');
    }
  },
  { immediate: true }
);
</script>

<template>
  <div id="qcvn" class="page container fade-up">
    <!-- Tiêu đề chỉ hiển thị khi in -->
    <div v-if="currentQcvn" class="print-only-header">
      <div
        style="text-align: center; margin-bottom: 24px; font-family: 'Be Vietnam Pro', sans-serif"
      >
        <h2 style="font-size: 22px; font-weight: 700; color: #286b4f; margin-bottom: 4px">
          ETCL: BÁO CÁO QUAN TRẮC MÔI TRƯỜNG
        </h2>
        <h3
          style="
            font-size: 15px;
            font-weight: 600;
            color: #192a21;
            margin-bottom: 16px;
            text-transform: uppercase;
          "
        >
          BẢNG ĐỐI CHIẾU KẾT QUẢ QUAN TRẮC VỚI QUY CHUẨN KỸ THUẬT QUỐC GIA (QCVN)
        </h3>
        <table
          style="
            width: 100%;
            border-collapse: collapse;
            text-align: left;
            font-size: 13px;
            margin-bottom: 20px;
          "
        >
          <tbody>
            <tr>
              <th style="width: 150px; padding: 4px 0; color: #526158">Tên mẫu / Vị trí:</th>
              <td style="padding: 4px 0; font-weight: 600; color: #192a21">
                {{ sampleName || 'Mẫu không rõ tên' }}
              </td>
            </tr>
            <tr>
              <th style="padding: 4px 0; color: #526158">Quy chuẩn đối chiếu:</th>
              <td style="padding: 4px 0; font-weight: 600; color: #192a21">
                {{ currentQcvn.ten }}
              </td>
            </tr>
            <tr>
              <th style="padding: 4px 0; color: #526158">Áp dụng cho:</th>
              <td style="padding: 4px 0; color: #192a21">
                {{ cleanQcvnDisplayText(currentQcvn.ap_dung) }}
              </td>
            </tr>
            <tr v-if="linkedProject">
              <th style="padding: 4px 0; color: #526158">Dự án liên kết:</th>
              <td style="padding: 4px 0; font-weight: 600; color: #192a21">
                {{ linkedProject.ten_du_an }}
              </td>
            </tr>
            <tr v-if="linkedProject && linkedProject.loai_ho_so">
              <th style="padding: 4px 0; color: #526158">Loại hồ sơ / Nhóm:</th>
              <td style="padding: 4px 0; color: #192a21">
                {{ linkedProject.loai_ho_so }}, {{ linkedProject.nhom_du_an || '' }}
              </td>
            </tr>
            <tr
              v-if="linkedProject && (linkedProject.tinh_thanh || linkedProject.dia_chi_hien_thi)"
            >
              <th style="padding: 4px 0; color: #526158">Địa chỉ dự án:</th>
              <td style="padding: 4px 0; color: #192a21">
                {{ linkedProject.dia_chi_hien_thi || linkedProject.tinh_thanh }}
              </td>
            </tr>
            <tr>
              <th style="padding: 4px 0; color: #526158">Thời gian xuất báo cáo:</th>
              <td style="padding: 4px 0; color: #192a21">
                {{ new Date().toLocaleString('vi-VN') }}
              </td>
            </tr>
          </tbody>
        </table>
        <hr style="border: 0; border-top: 1px solid #e5ebe6; margin-bottom: 20px" />
      </div>
    </div>

    <!-- Tiêu đề trang -->
    <div class="page-header no-print">
      <div>
        <h2 class="section-head">Đối chiếu Kết quả Quan trắc với QCVN</h2>
        <p class="section-desc">
          Nhập số liệu đo đạc hoặc dán nhanh bảng kết quả phân tích phòng thí nghiệm để tự động đánh
          giá mức độ tuân thủ quy chuẩn kỹ thuật quốc gia.
        </p>
      </div>
    </div>

    <!-- Lưu ý và thông tin chuyển tiếp có thể thu gọn -->
    <div
      class="notice-banner no-print"
      style="
        background: #f8faf9;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        padding: 10px 14px;
        margin-bottom: 14px;
      "
    >
      <div
        style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
          gap: 10px;
        "
      >
        <div
          style="display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text)"
        >
          <i class="ti ti-shield-check" style="color: var(--accent); font-size: 16px"></i>
          <strong>Lưu ý pháp lý &amp; Quy chuẩn áp dụng</strong>
        </div>
        <button
          type="button"
          class="btn-ghost btn-sm"
          style="
            padding: 2px 8px;
            font-size: 11.5px;
            color: var(--text2);
            display: inline-flex;
            align-items: center;
            gap: 4px;
          "
          @click="showQcvnNotice = !showQcvnNotice"
        >
          <span>{{ showQcvnNotice ? 'Thu gọn ▴' : 'Coi mục lưu ý ▾' }}</span>
        </button>
      </div>
      <div
        v-show="showQcvnNotice"
        style="
          font-size: 12.5px;
          color: var(--text2);
          line-height: 1.55;
          padding-top: 8px;
          border-top: 1px dashed var(--border);
          margin-top: 4px;
        "
      >
        <div style="margin-bottom: 5px">
          <strong>Lộ trình áp dụng quy chuẩn mới:</strong> Hệ thống áp dụng
          <strong>QCVN 40:2025/BTNMT</strong> (Nước thải công nghiệp),
          <strong>QCVN 14:2025/BTNMT</strong> (Nước thải sinh hoạt) và
          <strong>QCVN 05:2023/BTNMT</strong> (Không khí xung quanh).
        </div>
        <div>
          <strong>Lưu ý pháp lý:</strong> Kết quả chỉ hỗ trợ đối chiếu kỹ thuật theo dữ liệu đã cấu
          hình trong hệ thống; không thay thế kết quả phân tích phòng thí nghiệm được công nhận hoặc
          kết luận của cơ quan nhà nước có thẩm quyền.
        </div>
      </div>
    </div>

    <!-- Thanh chọn mẫu ở đầu vùng làm việc -->
    <div class="workspace-bar no-print">
      <div class="workspace-bar-left">
        <span style="font-size: 12.5px; color: var(--text3); font-weight: 500"
          >Mẫu đang kiểm tra:</span
        >
        <div class="workspace-current-badge" :class="{ 'is-saved': !!sampleId }">
          <i class="ti" :class="sampleId ? 'ti-flask-2' : 'ti-plus'"></i>
          <span>{{ sampleId ? sampleName || 'Mẫu đã lưu' : 'Mẫu mới (chưa lưu)' }}</span>
        </div>
        <span v-if="linkedProject" class="chip chip-info">
          <i class="ti ti-link"></i> {{ linkedProject.ten_du_an }}
        </span>
      </div>

      <div class="workspace-bar-actions">
        <button
          type="button"
          class="btn-secondary btn-sm"
          @click="showQuickPaste = !showQuickPaste"
        >
          <i class="ti ti-clipboard-text"></i>
          <span>{{ showQuickPaste ? 'Ẩn khung dán nhanh' : 'Dán nhanh từ Excel / Lab' }}</span>
        </button>
        <button type="button" class="btn-secondary btn-sm" @click="clearValues">
          <i class="ti ti-plus"></i>
          <span>Tạo mẫu mới</span>
        </button>
        <button type="button" class="btn-primary btn-sm" @click="showSamplesDrawer = true">
          <i class="ti ti-folders"></i>
          <span>Mẫu đã lưu ({{ loadedSamples.length }})</span>
        </button>
      </div>
    </div>

    <!-- Khung nhập nhanh có thể thu gọn -->
    <div
      v-if="showQuickPaste"
      class="card no-print fade-up"
      style="background: var(--surface); border-color: var(--accent)"
    >
      <div
        style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        "
      >
        <div class="card-title" style="font-size: 13.5px">
          <i class="ti ti-clipboard-data"></i>
          <span>Dán nhanh bảng số liệu từ Phòng thí nghiệm (Excel / Word / PDF)</span>
        </div>
        <button
          type="button"
          class="drawer-close-btn"
          style="width: 26px; height: 26px"
          @click="showQuickPaste = false"
        >
          <i class="ti ti-x"></i>
        </button>
      </div>
      <div style="font-size: 12px; color: var(--text3); margin-bottom: 8px">
        Sao chép các dòng thông số kèm kết quả (VD: <code>pH: 7.2</code>, <code>BOD5 18 mg/l</code>,
        <code>TSS: 24</code>) vào ô bên dưới để tự động điền bảng.
      </div>
      <textarea
        v-model="pasteArea"
        :class="{ 'is-invalid': pasteFeedback?.type === 'error' }"
        rows="3"
        placeholder="Ví dụ:&#13;pH: 7.2&#13;BOD5: 12 mg/l&#13;TSS: 15&#13;Asen: 0.008 mg/l"
        style="font-family: monospace; font-size: 13px; background: var(--bg)"
        @input="pasteFeedback = null"
      ></textarea>
      <div
        v-if="pasteFeedback"
        class="form-status-banner"
        :class="
          pasteFeedback.type === 'error'
            ? 'form-status-banner--error'
            : 'form-status-banner--success'
        "
        style="margin-top: 8px"
      >
        <span>{{ pasteFeedback.message }}</span>
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px">
        <button
          type="button"
          class="btn-secondary btn-sm"
          @click="
            pasteArea = '';
            pasteFeedback = null;
          "
        >
          Xóa ô dán
        </button>
        <button type="button" class="btn-primary btn-sm" @click="handleQuickPaste">
          <i class="ti ti-bolt"></i>
          <span>Tự động nhận diện &amp; điền bảng</span>
        </button>
      </div>
    </div>

    <!-- Thẻ cấu hình và liên kết dự án -->
    <div ref="qcvnFormRef" class="card no-print" style="padding: 18px 22px; margin-bottom: 16px">
      <!-- Hàng 1: liên kết dự án -->
      <div
        style="margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid var(--border)"
      >
        <label
          class="form-label"
          style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px"
        >
          <i class="ti ti-link" style="color: var(--accent)"></i>
          <span>Liên kết với hồ sơ dự án (tùy chọn)</span>
        </label>
        <div
          v-if="linkedProject"
          style="
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 10px 14px;
            background: var(--accent2);
            border: 1px solid var(--success-border);
            border-radius: var(--radius);
          "
        >
          <div style="flex: 1; min-width: 0">
            <div style="font-weight: 600; font-size: 13.5px; color: var(--accent)">
              {{ linkedProject.ten_du_an }}
            </div>
            <div
              v-if="linkedProject.loai_ho_so"
              style="font-size: 12px; color: var(--text2); margin-top: 2px"
            >
              {{ linkedProject.loai_ho_so }} · {{ linkedProject.nhom_du_an || '' }} ·
              {{ linkedProject.tinh_thanh || linkedProject.dia_chi_hien_thi || '' }}
            </div>
            <div
              v-if="autoMatchMessage"
              style="
                font-size: 11.5px;
                color: var(--accent);
                font-weight: 500;
                margin-top: 4px;
                display: flex;
                align-items: center;
                gap: 4px;
              "
            >
              <i class="ti ti-link"></i> {{ autoMatchMessage }}
            </div>
          </div>
          <button
            type="button"
            class="btn-secondary btn-sm"
            title="Gỡ liên kết dự án"
            @click="unlinkProject"
          >
            <i class="ti ti-unlink"></i>
            <span>Gỡ liên kết</span>
          </button>
        </div>
        <div v-else ref="projectSearchRef" style="position: relative">
          <i
            class="ti ti-search"
            style="
              position: absolute;
              left: 12px;
              top: 50%;
              transform: translateY(-50%);
              color: var(--text3);
            "
          ></i>
          <input
            v-model="projectSearchQuery"
            type="text"
            placeholder="Nhập tên dự án đã lưu để gắn mẫu quan trắc này vào hồ sơ..."
            style="padding-left: 34px"
            @input="searchProjects(projectSearchQuery)"
            @focus="projectSearchQuery.length >= 2 && searchProjects(projectSearchQuery)"
          />
          <div
            v-if="showProjectDropdown"
            style="
              position: absolute;
              top: 100%;
              left: 0;
              right: 0;
              background: var(--surface);
              border: 1px solid var(--border);
              border-radius: 0 0 var(--radius) var(--radius);
              box-shadow: var(--shadow-md);
              max-height: 240px;
              overflow-y: auto;
              z-index: 50;
            "
          >
            <div
              v-for="p in projectSearchResults"
              :key="p.id"
              style="
                padding: 10px 14px;
                cursor: pointer;
                border-bottom: 1px solid var(--border);
                font-size: 13px;
              "
              @click="selectLinkedProject(p)"
            >
              <div style="font-weight: 600; color: var(--text)">{{ p.ten_du_an }}</div>
              <div style="font-size: 11.5px; color: var(--text3); margin-top: 2px">
                {{ p.loai_ho_so }} · {{ p.nhom_du_an }} · {{ p.tinh_thanh || p.dia_chi_hien_thi }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Hàng 2: chọn QCVN và thao tác -->
      <div class="qcvn-toolbar">
        <div class="form-group" style="min-width: 230px">
          <label class="form-label">Loại hình quy chuẩn (QCVN)</label>
          <select v-model="selectedType">
            <option value="nuoc_mat">Nước mặt (QCVN 08:2023)</option>
            <option value="nuoc_thai_cn">Nước thải công nghiệp (QCVN 40:2025)</option>
            <option value="nuoc_thai_sh">Nước thải sinh hoạt &amp; đô thị (QCVN 14:2025)</option>
            <option value="khi_thai_cn">Khí thải công nghiệp (QCVN 19:2024)</option>
            <option value="nuoc_duoi_dat">Nước dưới đất (QCVN 09:2023)</option>
            <option value="khong_khi">Không khí xung quanh (QCVN 05:2023)</option>
            <option value="dat">Chất lượng đất (QCVN 03:2023)</option>
          </select>
        </div>

        <div v-show="availableSubTypes.length > 1" class="form-group" style="min-width: 220px">
          <label class="form-label">Cột / Phân vùng tiếp nhận</label>
          <select v-model="selectedSubType">
            <option v-for="item in availableSubTypes" :key="item.value" :value="item.value">
              {{ item.text }}
            </option>
          </select>
        </div>

        <div class="form-group" style="min-width: 190px">
          <label class="form-label">Mã mẫu / Vị trí lấy mẫu *</label>
          <input
            v-model="sampleName"
            type="text"
            :class="{ 'is-invalid': Boolean(qcvnFieldErrors.sampleName) }"
            placeholder="VD: NM-01, NT-01, KK-01..."
            @input="clearQcvnError('sampleName')"
          />
          <div v-if="qcvnFieldErrors.sampleName" class="field-error" data-field-error="true">
            {{ qcvnFieldErrors.sampleName }}
          </div>
        </div>

        <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center">
          <button
            type="button"
            class="btn-secondary"
            :disabled="isEvaluatingServer"
            title="Gửi số liệu đo hiện tại lên máy chủ để đối chiếu và cập nhật kết luận"
            @click="handleManualEvaluate"
          >
            <i class="ti ti-server"></i>
            <span>{{ isEvaluatingServer ? 'Đang đối chiếu...' : 'Đối chiếu quy chuẩn' }}</span>
          </button>
          <button type="button" class="btn-primary" :disabled="isSavingSample" @click="saveSample">
            <i class="ti ti-device-floppy"></i>
            <span>{{ isSavingSample ? 'Đang lưu...' : 'Lưu kết quả mẫu' }}</span>
          </button>
          <button
            type="button"
            class="btn-secondary"
            :disabled="!sampleEvaluation.canExportOfficialReport"
            :style="
              !sampleEvaluation.canExportOfficialReport ? 'opacity:0.5;cursor:not-allowed' : ''
            "
            :title="
              sampleEvaluation.canExportOfficialReport
                ? 'Xuất báo cáo chính thức'
                : 'Đã khóa: mẫu chưa đủ điều kiện kết luận chính thức'
            "
            @click="exportPDF"
          >
            <i class="ti ti-printer"></i>
            <span>Xuất PDF / In</span>
          </button>
          <button
            type="button"
            class="btn-secondary"
            :disabled="!sampleEvaluation.canExportOfficialReport"
            :style="
              !sampleEvaluation.canExportOfficialReport ? 'opacity:0.5;cursor:not-allowed' : ''
            "
            :title="
              sampleEvaluation.canExportOfficialReport
                ? 'Tải file kết luận chính thức'
                : 'Đã khóa: mẫu chưa đủ điều kiện kết luận chính thức'
            "
            @click="exportTxt"
          >
            <i class="ti ti-download"></i>
            <span>Xuất Text</span>
          </button>
          <button
            type="button"
            class="btn-ghost"
            title="Xóa trắng số liệu đang nhập"
            @click="clearValues"
          >
            <i class="ti ti-eraser"></i>
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      <!-- Hàng 3: thông số điều kiện theo đúng quy chuẩn đang chọn -->
      <div
        style="
          display: flex;
          flex-wrap: wrap;
          gap: 14px;
          align-items: center;
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid var(--border);
        "
      >
        <div
          v-if="['nuoc_mat', 'nuoc_thai_cn', 'nuoc_thai_sh', 'khi_thai_cn'].includes(selectedType)"
          style="display: flex; align-items: center; gap: 6px; font-size: 12.5px"
        >
          <label class="form-label" style="margin: 0; white-space: nowrap">Cột / Phân vùng:</label>
          <select
            v-model="receivingWaterClass"
            style="width: 118px; height: 34px; font-size: 12.5px"
          >
            <option value="">Chưa chọn</option>
            <option value="A">{{ selectedType === 'nuoc_mat' ? 'Mức A' : 'Cột A' }}</option>
            <option value="B">{{ selectedType === 'nuoc_mat' ? 'Mức B' : 'Cột B' }}</option>
            <option
              v-if="['nuoc_mat', 'nuoc_thai_cn', 'nuoc_thai_sh'].includes(selectedType)"
              value="C"
            >
              {{ selectedType === 'nuoc_mat' ? 'Mức C' : 'Cột C' }}
            </option>
            <option v-if="selectedType === 'nuoc_mat'" value="D">Mức D</option>
          </select>
        </div>

        <div
          v-if="selectedType === 'nuoc_thai_cn'"
          style="display: flex; align-items: center; gap: 6px; font-size: 12.5px"
          title="F = Lưu lượng nước thải xả ra (m³/ngày đêm). Theo QCVN 40:2025/BTNMT (Thông tư 06/2025/TT-BTNMT) chia 2 ngưỡng: F ≤ 2.000 và F > 2.000 m³/ngày (bãi bỏ hệ số Kq, Kf của QCVN 40:2011 cũ)."
        >
          <label class="form-label" style="margin: 0; white-space: nowrap"
            >Lưu lượng xả thải F (m³/ngày):</label
          >
          <input
            v-model="flowRate"
            type="number"
            min="0"
            step="any"
            placeholder="VD: 120"
            style="width: 105px; height: 34px; font-size: 12.5px"
          />
        </div>

        <label
          v-if="selectedType === 'nuoc_thai_sh'"
          style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; cursor: pointer"
        >
          <input v-model="isUrbanArea" type="checkbox" />
          <span>Khu đô thị</span>
        </label>

        <label
          v-if="['nuoc_thai_cn', 'nuoc_thai_sh', 'khi_thai_cn'].includes(selectedType)"
          style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; cursor: pointer"
          title="Áp dụng lộ trình chuyển tiếp đến 31/12/2031 cho cơ sở đang vận hành trước 2025 (QCVN 40:2011, QCVN 14:2008, QCVN 19:2009)"
        >
          <input v-model="isExistingFacility" type="checkbox" />
          <span>Cơ sở hiện hữu / chuyển tiếp</span>
        </label>

        <label
          v-if="needsReceivingConfirmation"
          style="
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 12.5px;
            font-weight: 600;
            color: var(--text);
            cursor: pointer;
          "
        >
          <input v-model="receivingWaterConfirmed" type="checkbox" />
          <span>Đã xác nhận nguồn tiếp nhận &amp; Cột áp dụng</span>
        </label>

        <div
          v-if="['khong_khi', 'khi_thai_cn'].includes(selectedType)"
          style="display: flex; align-items: center; gap: 8px; font-size: 12.5px"
        >
          <label class="form-label" style="margin: 0; white-space: nowrap"
            >Chu kỳ lấy mẫu / trung bình:</label
          >
          <select
            v-model="samplingPeriods._default"
            style="width: 175px; height: 34px; font-size: 12.5px"
          >
            <option value="">Theo quy định từng chỉ tiêu</option>
            <option value="1 giờ">Trung bình 1 giờ</option>
            <option value="8 giờ">Trung bình 8 giờ</option>
            <option value="24 giờ">Trung bình 24 giờ</option>
            <option value="Năm">Trung bình Năm</option>
          </select>
        </div>

        <button
          v-if="['nuoc_mat', 'nuoc_thai_cn', 'nuoc_thai_sh', 'khi_thai_cn'].includes(selectedType)"
          type="button"
          class="btn-secondary btn-sm"
          :disabled="isSelectingQcvn"
          title="Dựa vào Cột/Mức áp dụng, Lưu lượng xả thải F (nếu có) và chế độ chuyển tiếp để máy chủ tự chọn đúng bảng QCVN"
          @click="handleManualSelectQcvn"
        >
          <i class="ti ti-wand"></i>
          <span>{{
            isSelectingQcvn ? 'Đang chọn bảng...' : 'Gợi ý / Chọn bảng QCVN theo F & Cột'
          }}</span>
        </button>

        <button
          v-if="currentQcvn"
          type="button"
          class="btn-secondary btn-sm"
          title="Xem căn cứ ban hành và bảng ngưỡng thông số quy chuẩn"
          @click="qcvnDetailOpen = true"
        >
          <i class="ti ti-scale"></i>
          <span>Xem chi tiết quy chuẩn</span>
        </button>

        <span
          class="chip"
          :class="qcvnRuleSource === 'DATABASE' ? 'chip-info' : 'chip-gray'"
          style="margin-left: auto; font-size: 11px"
        >
          {{
            getQcvnCatalogChipText({
              ruleSource: qcvnRuleSource,
              lifecycleStatus: currentQcvn?.status,
              verificationStatus: currentQcvn?.verificationStatus,
              ruleVersion: serverSelection?.ruleVersion,
            })
          }}
        </span>
      </div>

      <!-- Phản hồi tức thời khi người dùng bấm nút đối chiếu hoặc chọn bảng QCVN -->
      <div
        v-if="actionFeedback"
        style="
          margin-top: 12px;
          padding: 9px 12px;
          border-radius: var(--radius);
          font-size: 12.5px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          border: 1px solid;
        "
        :style="{
          background: actionFeedback.type === 'success' ? '#ECFDF5' : '#FFFBEB',
          color: actionFeedback.type === 'success' ? '#065F46' : '#92400E',
          borderColor: actionFeedback.type === 'success' ? '#A7F3D0' : '#FCD34D',
        }"
      >
        <span>
          <i
            class="ti"
            :class="actionFeedback.type === 'success' ? 'ti-circle-check' : 'ti-info-circle'"
            style="margin-right: 6px"
          ></i>
          {{ actionFeedback.message }}
        </span>
        <button
          type="button"
          style="
            background: none;
            border: none;
            cursor: pointer;
            color: inherit;
            font-weight: 700;
            padding: 0 4px;
          "
          aria-label="Đóng thông báo"
          @click="actionFeedback = null"
        >
          ×
        </button>
      </div>
    </div>

    <!-- Cảnh báo khi bảng chọn thủ công khác với quy chuẩn phù hợp theo thông số xả thải -->
    <div
      v-if="selectionMismatchWarning"
      class="no-print"
      style="
        margin-bottom: 14px;
        padding: 12px 16px;
        border-radius: var(--radius);
        border: 1px solid var(--danger-border);
        background: var(--red-bg);
        color: var(--red);
        font-size: 12.5px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      "
    >
      <div>
        <strong
          ><i class="ti ti-alert-octagon"></i> Quy chuẩn đang chọn chưa khớp với thông số máy
          chủ:</strong
        >
        {{ formatReasonForEndUser(selectionMismatchWarning) }}
      </div>
      <button
        v-if="serverSelection?.qcvnId"
        type="button"
        class="btn-secondary btn-sm"
        @click="requestServerQcvnSelection({ clearSourceType: false })"
      >
        Đồng bộ theo đề xuất ({{ serverSelection.applicableStandard || serverSelection.qcvnId }})
      </button>
    </div>

    <!-- Thông báo tình trạng kết luận & kiểm tra độ đầy đủ chỉ tiêu -->
    <div
      v-if="qcvnRuleSource === 'FALLBACK_UNVERIFIED' || !sampleEvaluation.isOfficialConclusion"
      class="no-print"
      style="
        margin-bottom: 16px;
        padding: 12px 16px;
        border-radius: var(--radius);
        border: 1px solid #f59e0b;
        background: #fffbeb;
        color: #92400e;
        font-size: 12.5px;
      "
    >
      <div
        style="
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
          font-weight: 700;
        "
      >
        <span>
          <i class="ti ti-alert-triangle"></i>
          Tình trạng đánh giá: {{ getQcvnOverallStatusMeta(sampleEvaluation.overallStatus).label }}
          <template
            v-if="
              sampleEvaluation.preliminaryStatus &&
              sampleEvaluation.preliminaryStatus !== sampleEvaluation.overallStatus
            "
          >
            · Đánh giá kỹ thuật sơ bộ:
            {{ getQcvnOverallStatusMeta(sampleEvaluation.preliminaryStatus).label }}
          </template>
        </span>
        <span style="font-size: 11.5px; font-weight: 600">
          {{
            sampleEvaluation.canExportOfficialReport
              ? 'Đủ điều kiện xuất chính thức'
              : 'Đã khóa xuất kết luận chính thức'
          }}
        </span>
      </div>
      <div v-if="qcvnCatalogError" style="margin-top: 4px; font-weight: 600">
        Chưa tải được danh mục quy chuẩn từ cơ sở dữ liệu, kết quả hiện tại chỉ mang tính tham khảo
        và cần rà soát.
      </div>
      <ul
        v-if="sampleEvaluation.unverifiedReasons && sampleEvaluation.unverifiedReasons.length"
        style="margin: 6px 0 0 18px; padding: 0; line-height: 1.5"
      >
        <li v-for="(reason, idx) in sampleEvaluation.unverifiedReasons" :key="'qr-' + idx">
          {{ formatReasonForEndUser(reason) }}
        </li>
      </ul>
      <div v-if="summary.missingRequired > 0" style="margin-top: 4px">
        • Còn thiếu <strong>{{ summary.missingRequired }}</strong> chỉ tiêu bắt buộc chưa nhập số
        liệu (chưa thể kết luận Đạt).
      </div>
      <div v-if="summary.periodMismatch > 0" style="margin-top: 4px">
        • Phát hiện <strong>{{ summary.periodMismatch }}</strong> chỉ tiêu lệch chu kỳ trung bình
        lấy mẫu (cần kiểm tra và rà soát lại).
      </div>
    </div>

    <!-- Dải chỉ số tổng hợp -->
    <div v-if="summary.total > 0" class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-card-top">
          <span class="kpi-label">Thông số đã nhập</span>
          <div class="kpi-icon"><i class="ti ti-list-numbers"></i></div>
        </div>
        <div class="kpi-value">{{ summary.total }}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card-top">
          <span class="kpi-label">Đạt quy chuẩn</span>
          <div class="kpi-icon"><i class="ti ti-circle-check"></i></div>
        </div>
        <div class="kpi-value" style="color: var(--success)">{{ summary.pass }}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card-top">
          <span class="kpi-label">Cảnh báo (&gt;80% ngưỡng)</span>
          <div class="kpi-icon warn"><i class="ti ti-alert-triangle"></i></div>
        </div>
        <div class="kpi-value" style="color: var(--warn)">{{ summary.near }}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card-top">
          <span class="kpi-label">Vượt ngưỡng QCVN</span>
          <div class="kpi-icon danger"><i class="ti ti-circle-x"></i></div>
        </div>
        <div class="kpi-value" style="color: var(--red)">{{ summary.fail }}</div>
      </div>
    </div>

    <!-- Bảng thông số quan trắc toàn chiều rộng -->
    <div v-if="currentQcvn" class="card" style="padding: 0; overflow: hidden">
      <!-- Thanh công cụ phía trên bảng -->
      <div
        class="no-print"
        style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px 20px;
          background: var(--surface);
          border-bottom: 1px solid var(--border);
          flex-wrap: wrap;
          gap: 12px;
        "
      >
        <div
          style="font-size: 13px; color: var(--text2); display: flex; align-items: center; gap: 8px"
        >
          <i class="ti ti-table" style="color: var(--accent); font-size: 16px"></i>
          <span
            >Danh mục <strong>{{ evaluatedParams.filter((p) => !p.nhom).length }}</strong> chỉ tiêu
            theo <strong>{{ currentQcvn.ten }}</strong></span
          >
          <span v-if="paramPageSize < 999 && totalParamPages > 1" style="color: var(--text3)"
            >(Trang {{ paramCurrentPage }}/{{ totalParamPages }})</span
          >
        </div>
        <div
          style="
            display: flex;
            align-items: center;
            gap: 12px;
            font-size: 12.5px;
            color: var(--text2);
            flex-wrap: wrap;
          "
        >
          <label
            style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 500"
          >
            <input v-model="showPermitLimits" type="checkbox" />
            <span>Nhập giới hạn GPMT riêng</span>
          </label>
          <span>Hiển thị:</span>
          <select
            v-model.number="paramPageSize"
            style="width: 140px; height: 32px; font-size: 12.5px"
          >
            <option :value="10">10 thông số / trang</option>
            <option :value="20">20 thông số / trang</option>
            <option :value="50">50 thông số / trang</option>
            <option :value="999">Tất cả thông số</option>
          </select>
        </div>
      </div>

      <div id="qv-table-wrap" style="overflow-x: auto">
        <table class="qcvn-table" style="width: 100%; min-width: 780px">
          <thead>
            <tr>
              <th style="width: 28%">Thông số ô nhiễm</th>
              <th style="width: 10%">Đơn vị</th>
              <th style="width: 15%">Giá trị giới hạn</th>
              <th v-if="showPermitLimits" style="width: 13%">Giới hạn GPMT</th>
              <th style="width: 13%">Kết quả đo</th>
              <th style="width: 13%">Kết luận</th>
              <th style="width: 14%">Tỉ lệ so với ngưỡng</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(p, i) in paginatedParams" :key="i">
              <tr v-if="p.nhom">
                <td class="param-group-head" :colspan="showPermitLimits ? 7 : 6">
                  {{ cleanQcvnDisplayText(p.nhom) }}
                </td>
              </tr>

              <tr
                v-else
                :class="{
                  'row-pass': p.status === 'pass',
                  'row-fail': p.status === 'fail',
                  'row-near': p.status === 'near',
                }"
              >
                <td style="font-weight: 500; color: var(--text)">{{ p.ten }}</td>
                <td style="color: var(--text3); font-size: 12.5px">{{ p.don_vi }}</td>
                <td>
                  <span class="limit-val">
                    {{
                      p.loai === 'range'
                        ? `${p.min} – ${p.max}`
                        : p.loai === 'min'
                          ? `≥ ${p.gioi_han}`
                          : p.note || `≤ ${p.gioi_han}`
                    }}
                  </span>
                </td>
                <td v-if="showPermitLimits">
                  <input
                    v-model.number="customPermitLimits[p.key]"
                    type="number"
                    step="any"
                    min="0"
                    :class="{ 'is-invalid': Number(customPermitLimits[p.key]) < 0 }"
                    placeholder="Mặc định"
                    class="no-print"
                  />
                  <span class="print-only">{{
                    customPermitLimits[p.key] !== undefined &&
                    customPermitLimits[p.key] !== null &&
                    customPermitLimits[p.key] !== ''
                      ? customPermitLimits[p.key]
                      : '—'
                  }}</span>
                </td>
                <td>
                  <input
                    v-model.number="measuredValues[p.key]"
                    type="number"
                    step="any"
                    min="0"
                    :class="{ 'is-invalid': Number(measuredValues[p.key]) < 0 }"
                    placeholder="—"
                    class="no-print"
                    @input="clearQcvnError('measuredValues')"
                  />
                  <span class="print-only">{{
                    p.value !== undefined && p.value !== null && !isNaN(p.value) ? p.value : '—'
                  }}</span>
                </td>
                <td>
                  <span v-if="p.status === 'empty'" class="result-empty">
                    {{ p.required !== false ? 'Chưa nhập (Bắt buộc)' : '—' }}
                  </span>
                  <span v-else-if="p.status === 'pass'" class="result-pass">{{
                    p.label || '✓ Đạt'
                  }}</span>
                  <span v-else-if="p.status === 'near'" class="result-near">{{
                    p.label || 'Cảnh báo'
                  }}</span>
                  <span v-else-if="p.status === 'fail'" class="result-fail">{{
                    p.label || '✗ Vượt ngưỡng'
                  }}</span>
                  <span
                    v-else-if="p.status === 'period_mismatch'"
                    class="result-near"
                    :title="p.periodMismatchNote"
                    >{{ p.label || '⚠ Sai chu kỳ đo' }}</span
                  >
                  <span
                    v-else-if="p.status === 'can_ra_soat'"
                    class="result-near"
                    :title="p.permitNote"
                    >{{ p.label || '⚠ Cần rà soát' }}</span
                  >
                </td>
                <td>
                  <div
                    v-if="p.status !== 'empty' && typeof p.ratio === 'number' && !isNaN(p.ratio)"
                    style="display: flex; align-items: center; gap: 8px"
                  >
                    <span class="ratio-bar">
                      <span
                        class="ratio-fill"
                        :style="{ width: p.fillWidth + '%', background: p.fillColor }"
                      ></span>
                    </span>
                    <span style="font-size: 11.5px; color: var(--text2); font-weight: 500">{{
                      Number.isFinite(p.ratio) ? p.ratio.toFixed(2) + 'x' : '∞'
                    }}</span>
                  </div>
                  <div
                    v-else-if="p.status !== 'empty' && p.loai === 'range'"
                    style="display: flex; align-items: center; gap: 8px"
                  >
                    <span class="ratio-bar">
                      <span
                        class="ratio-fill"
                        :style="{ width: p.fillWidth + '%', background: p.fillColor }"
                      ></span>
                    </span>
                    <span style="font-size: 11px; color: var(--text3)"
                      >[{{ p.min }}–{{ p.max }}]</span
                    >
                  </div>
                  <span v-else style="color: var(--text3)">—</span>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- Phân trang phía dưới bảng -->
      <div
        v-if="paramPageSize < 999 && totalParamPages > 1"
        class="no-print"
        style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px 20px;
          border-top: 1px solid var(--border);
          background: var(--surface);
          flex-wrap: wrap;
          gap: 10px;
        "
      >
        <div style="font-size: 12.5px; color: var(--text2)">
          Hiển thị dòng <strong>{{ (paramCurrentPage - 1) * paramPageSize + 1 }}</strong> –
          <strong>{{ Math.min(paramCurrentPage * paramPageSize, evaluatedParams.length) }}</strong>
          / {{ evaluatedParams.length }}
        </div>
        <div style="display: flex; align-items: center; gap: 6px">
          <button
            type="button"
            class="pagination-btn"
            :disabled="paramCurrentPage === 1"
            @click="paramCurrentPage--"
          >
            ‹ Trước
          </button>
          <button
            v-for="pg in totalParamPages"
            :key="pg"
            type="button"
            class="pagination-btn"
            :class="{ active: pg === paramCurrentPage }"
            @click="paramCurrentPage = pg"
          >
            {{ pg }}
          </button>
          <button
            type="button"
            class="pagination-btn"
            :disabled="paramCurrentPage === totalParamPages"
            @click="paramCurrentPage++"
          >
            Sau ›
          </button>
        </div>
      </div>

      <!-- Ghi chú cuối bảng -->
      <div
        style="
          padding: 12px 20px;
          border-top: 1px solid var(--border);
          background: var(--bg);
          font-size: 12px;
          color: var(--text3);
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        "
      >
        <span class="no-print"
          >Nhập giá trị vào cột "Kết quả đo", kết luận đối chiếu được tính toán theo thời gian
          thực.</span
        >
        <span>Áp dụng: {{ cleanQcvnDisplayText(currentQcvn.ap_dung) }}</span>
      </div>
    </div>

    <!-- Ngăn trượt chứa các mẫu đã lưu -->
    <div
      v-if="showSamplesDrawer"
      class="drawer-overlay no-print"
      @click.self="showSamplesDrawer = false"
    >
      <div class="drawer-panel drawer-sm">
        <div class="drawer-header">
          <div class="drawer-title">
            <i class="ti ti-flask-2" style="color: var(--accent)"></i>
            <span>Danh sách Mẫu quan trắc đã lưu</span>
          </div>
          <button type="button" class="drawer-close-btn" @click="showSamplesDrawer = false">
            <i class="ti ti-x"></i>
          </button>
        </div>

        <div class="drawer-body">
          <button
            type="button"
            class="btn-primary"
            style="width: 100%; margin-bottom: 16px"
            @click="
              clearValues();
              showSamplesDrawer = false;
            "
          >
            <i class="ti ti-plus"></i>
            <span>Tạo mẫu quan trắc mới</span>
          </button>

          <div
            v-if="loadedSamples.length === 0"
            style="text-align: center; padding: 36px 16px; color: var(--text3); font-size: 13px"
          >
            Chưa có mẫu quan trắc nào được lưu.
          </div>

          <div v-else style="display: flex; flex-direction: column; gap: 8px">
            <div v-for="s in loadedSamples" :key="s.id" class="project-item">
              <button
                type="button"
                class="project-btn"
                :class="{ active: sampleId === s.id }"
                @click="
                  selectSample(s);
                  showSamplesDrawer = false;
                "
              >
                <div>{{ s.name }}</div>
                <div
                  v-if="s.project_name"
                  style="
                    font-size: 11.5px;
                    color: var(--text3);
                    font-weight: 400;
                    margin-top: 2px;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                  "
                >
                  <i class="ti ti-link"></i>
                  <span>{{ s.project_name }}</span>
                </div>
              </button>
              <button
                type="button"
                class="btn-delete-project"
                title="Xóa mẫu"
                @click="handleDeleteSample(s.id)"
              >
                <i class="ti ti-trash"></i>
              </button>
            </div>
          </div>

          <div
            style="
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-top: 16px;
              font-size: 12px;
              color: var(--text2);
            "
          >
            <span>Số lượng hiển thị:</span>
            <select
              v-model.number="sampleLimit"
              style="width: 100px; height: 30px; font-size: 12px"
              @change="fetchSamples(1)"
            >
              <option :value="10">10 / trang</option>
              <option :value="20">20 / trang</option>
              <option :value="50">50 / trang</option>
            </select>
          </div>

          <div v-if="totalPages > 1" class="pagination-container">
            <button
              type="button"
              class="pagination-btn"
              :disabled="currentPage === 1"
              @click="fetchSamples(currentPage - 1)"
            >
              &lt;
            </button>
            <button
              v-for="page in totalPages"
              :key="page"
              type="button"
              class="pagination-btn"
              :class="{ active: page === currentPage }"
              @click="fetchSamples(page)"
            >
              {{ page }}
            </button>
            <button
              type="button"
              class="pagination-btn"
              :disabled="currentPage === totalPages"
              @click="fetchSamples(currentPage + 1)"
            >
              &gt;
            </button>
          </div>
        </div>
      </div>
    </div>

    <LegalDetailModal
      :open="qcvnDetailOpen"
      mode="qcvn"
      :qcvn="
        currentQcvn
          ? {
              ...currentQcvn,
              id: selectedSubType,
              sourceType: selectedType,
              ruleSource: qcvnRuleSource,
              ruleVersion: serverSelection?.ruleVersion || currentQcvn.ruleVersion,
            }
          : null
      "
      @close="qcvnDetailOpen = false"
    />
  </div>
</template>
