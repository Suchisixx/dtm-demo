<script setup>
// Phân hệ Bảng điều khiển & Thống kê: tổng hợp chỉ số dự án, mẫu quan trắc và lịch nhắc hạn tuân thủ.
import { ref, computed, onMounted, onUnmounted, onActivated, onDeactivated, watch } from 'vue';
import { API, REMINDER_ALERT_META, reminderComplete } from '../utils/constants.js';
import {
  apiFetch,
  cachedGetJson,
  abortPendingRequest,
  DATA_INVALIDATED_EVENT,
} from '../services/apiClient.js';
import { logger } from '../utils/logger.js';
import { normalizeString } from '../utils/string-helpers.js';
import DashboardKpiGrid from './dashboard/DashboardKpiGrid.vue';
import DashboardDistributionsAndLoad from './dashboard/DashboardDistributionsAndLoad.vue';
import DashboardRemindersCard from './dashboard/DashboardRemindersCard.vue';
import DashboardProjectHealthTable from './dashboard/DashboardProjectHealthTable.vue';

defineOptions({ name: 'DashboardTab' });

const props = defineProps({
  currentUser: {
    type: Object,
    default: null,
  },
  legalBasis: {
    type: Object,
    default: () => ({}),
  },
});

const emit = defineEmits(['view-project', 'view-qcvn-sample', 'navigate']);

const loading = ref(true);
const errorMsg = ref('');
const selectedStaffId = ref('all');

const stats = ref({
  kpis: {
    totalProjects: 0,
    highRiskProjects: 0,
    gisMappedProjects: 0,
    monitoredProjects: 0,
    avgChecklistPercent: 0,
    completedChecklistProjects: 0,
    totalSamples: 0,
    linkedSamples: 0,
    passSamples: 0,
    warnSamples: 0,
    failSamples: 0,
    incompleteSamples: 0,
    needsReviewSamples: 0,
    needsReviewProjects: 0,
    unverifiedProjects: 0,
    complianceRate: 100,
    totalLaws: 0,
    validLaws: 0,
    amendedLaws: 0,
    quaHanCount: 0,
    sapDenHanCount: 0,
    trongHanCount: 0,
    daHoanThanhCount: 0,
  },
  distributions: {
    byGroup: { 'Nhóm I': 0, 'Nhóm II': 0, 'Nhóm III': 0, 'Nhóm IV': 0, 'Cần rà soát': 0 },
    byDossier: { DTM: 0, GPMT: 0, DKMT: 0 },
    byAuthority: { cap_bo: 0, cap_so: 0, cap_xa: 0, cap_huyen: 0, chua_xac_dinh: 0 },
    byQcvnType: [],
    topIndustries: [],
    topProvinces: [],
  },
  environmentalLoad: {
    totalWastewater: 0,
    totalAirEmission: 0,
    projectsWithWastewater: 0,
    projectsWithAirEmission: 0,
    sensitiveCounts: {
      rung: 0,
      lua: 0,
      bg: 0,
      kcn: 0,
      ctnh: 0,
      morongdt: 0,
      phanky: 0,
      dtcong: 0,
    },
  },
  alertSamples: [],
  upcomingDeadlines: [],
  reminderSummary: { tong_so: 0, qua_han: 0, sap_den_han: 0, trong_han: 0, da_hoan_thanh: 0 },
  projectHealthList: [],
  staffList: [],
});

const scanningDeadlines = ref(false);
const completingDeadlineId = ref(null);
const deadlineActionMsg = ref('');

const healthFilter = ref('all');
const searchQuery = ref('');
const currentPage = ref(1);
const pageSize = ref(10);

watch(pageSize, () => {
  currentPage.value = 1;
});

let hasLoadedOnce = false;
let isActiveTab = true;
let isDirty = false;

const fetchDashboardStats = async ({ silent = false, forceRefresh = false } = {}) => {
  const showSpinner = !silent && !hasLoadedOnce;
  if (showSpinner) {
    loading.value = true;
  }
  if (!silent) {
    errorMsg.value = '';
  }
  try {
    let url = API.DASHBOARD_STATS;
    if (props.currentUser?.role === 'admin' && selectedStaffId.value !== 'all') {
      url += `?user_id=${encodeURIComponent(selectedStaffId.value)}`;
    }
    const { data } = await cachedGetJson(url, {
      abortKey: 'dashboard-stats',
      forceRefresh,
      onBackgroundUpdate: (fresh) => {
        if (fresh?.data) {
          stats.value = fresh.data;
          hasLoadedOnce = true;
        }
      },
    });
    stats.value = data;
    hasLoadedOnce = true;
    isDirty = false;
    if (!silent) {
      currentPage.value = 1;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    logger.error('Lỗi tải Dashboard:', err);
    if (!silent || !hasLoadedOnce) {
      errorMsg.value = err.message || 'Đã xảy ra lỗi khi tải bảng điều khiển.';
    }
  } finally {
    if (showSpinner) {
      loading.value = false;
    }
  }
};

const handleSilentRefresh = (evt) => {
  const targetPage = evt?.detail?.activePage;
  if (targetPage && targetPage !== 'dashboard') return;
  if (isActiveTab) {
    fetchDashboardStats({ silent: true });
  }
};

const handleDataInvalidated = (evt) => {
  const groups = evt?.detail?.groups || [];
  const relevant = groups.some((g) =>
    ['dashboard', 'projects', 'qcvn-samples', 'reminders', 'laws'].includes(g)
  );
  if (!relevant) return;
  if (isActiveTab) {
    fetchDashboardStats({ silent: true, forceRefresh: true });
  } else {
    isDirty = true;
  }
};

onMounted(() => {
  isActiveTab = true;
  fetchDashboardStats();
  window.addEventListener('app:silent-refresh', handleSilentRefresh);
  window.addEventListener(DATA_INVALIDATED_EVENT, handleDataInvalidated);
});

onActivated(() => {
  isActiveTab = true;
  if (isDirty) {
    fetchDashboardStats({ silent: true, forceRefresh: true });
  } else if (hasLoadedOnce) {
    fetchDashboardStats({ silent: true });
  }
});

onDeactivated(() => {
  isActiveTab = false;
  abortPendingRequest('dashboard-stats');
});

onUnmounted(() => {
  isActiveTab = false;
  abortPendingRequest('dashboard-stats');
  window.removeEventListener('app:silent-refresh', handleSilentRefresh);
  window.removeEventListener(DATA_INVALIDATED_EVENT, handleDataInvalidated);
});

const GROUP_META = [
  { key: 'Nhóm I', label: 'Nhóm I (Nguy cơ cao)', color: '#D65B5B', bg: '#FDF0F0' },
  { key: 'Nhóm II', label: 'Nhóm II (Nguy cơ TB)', color: '#D99A38', bg: '#FCF6EC' },
  { key: 'Nhóm III', label: 'Nhóm III (Ít nguy cơ)', color: '#5681A5', bg: '#EFF4F8' },
  { key: 'Nhóm IV', label: 'Nhóm IV (Không nguy cơ)', color: '#286B4F', bg: '#EAF3ED' },
];

const donutSegments = computed(() => {
  const total = stats.value.kpis.totalProjects || 0;
  const circumference = 2 * Math.PI * 56;
  let accumulatedPercent = 0;

  return GROUP_META.map((g) => {
    const count = stats.value.distributions.byGroup?.[g.key] || 0;
    const pct = total > 0 ? (count / total) * 100 : 0;
    const dashArray = `${(pct / 100) * circumference} ${circumference}`;
    const dashOffset = -((accumulatedPercent / 100) * circumference);
    accumulatedPercent += pct;
    return {
      ...g,
      count,
      percent: Math.round(pct),
      dashArray,
      dashOffset,
    };
  });
});

const DOSSIER_META = [
  {
    key: 'DTM',
    label: 'Đánh giá tác động MT (ĐTM)',
    desc: 'Điều 30 Luật BVMT',
    color: '#D65B5B',
    bg: '#FDF0F0',
  },
  {
    key: 'GPMT',
    label: 'Giấy phép môi trường (GPMT)',
    desc: 'Điều 39 Luật BVMT',
    color: '#D99A38',
    bg: '#FCF6EC',
  },
  {
    key: 'DKMT',
    label: 'Đăng ký môi trường (ĐKMT)',
    desc: 'Điều 49 Luật BVMT',
    color: '#286B4F',
    bg: '#EAF3ED',
  },
];

const AUTHORITY_META = [
  { key: 'cap_bo', label: 'Bộ NN&MT (Cấp Bộ)', icon: 'ti-building-bank' },
  { key: 'cap_so', label: 'UBND Cấp Tỉnh / Sở NN&MT', icon: 'ti-building-community' },
  { key: 'cap_xa', label: 'UBND Cấp Xã / Phường', icon: 'ti-building' },
  { key: 'cap_huyen', label: 'UBND Cấp Huyện (Lịch sử trước 01/07/2025)', icon: 'ti-history' },
  { key: 'chua_xac_dinh', label: 'Chưa xác định thẩm quyền', icon: 'ti-help-circle' },
];

const SENSITIVE_META = [
  { key: 'kcn', label: 'Nằm trong KCN / KCX', icon: 'ti-building-factory-2' },
  { key: 'ctnh', label: 'Xử lý chất thải nguy hại', icon: 'ti-biohazard' },
  { key: 'rung', label: 'Đất rừng tự nhiên / đặc dụng', icon: 'ti-trees' },
  { key: 'lua', label: 'Chuyển đất lúa ≥ 2 vụ', icon: 'ti-plant-2' },
  { key: 'bg', label: 'Di sản / Bảo tồn / Biên giới', icon: 'ti-shield-pin' },
  { key: 'morongdt', label: 'Mở rộng / nâng công suất', icon: 'ti-trending-up' },
  { key: 'phanky', label: 'Phân kỳ đầu tư', icon: 'ti-calendar-stats' },
  { key: 'dtcong', label: 'Dự án đầu tư công', icon: 'ti-briefcase' },
];

const filterCounts = computed(() => {
  const list = stats.value.projectHealthList || [];
  return {
    all: list.length,
    alert: list.filter(
      (p) => p.latest_sample_status === 'vuot_nguong' || p.latest_sample_status === 'canh_bao'
    ).length,
    deadline: list.filter(
      (p) =>
        p.han_tuan_thu_gan_nhat &&
        ['qua_han', 'sap_den_han'].includes(p.han_tuan_thu_gan_nhat.muc_canh_bao)
    ).length,
    incomplete: list.filter((p) => p.checklist_percent < 100).length,
    unmonitored: list.filter((p) => p.sample_count === 0).length,
  };
});

const filteredProjects = computed(() => {
  let list = stats.value.projectHealthList || [];

  if (healthFilter.value === 'alert') {
    list = list.filter(
      (p) => p.latest_sample_status === 'vuot_nguong' || p.latest_sample_status === 'canh_bao'
    );
  } else if (healthFilter.value === 'deadline') {
    list = list.filter(
      (p) =>
        p.han_tuan_thu_gan_nhat &&
        ['qua_han', 'sap_den_han'].includes(p.han_tuan_thu_gan_nhat.muc_canh_bao)
    );
  } else if (healthFilter.value === 'incomplete') {
    list = list.filter((p) => p.checklist_percent < 100);
  } else if (healthFilter.value === 'unmonitored') {
    list = list.filter((p) => p.sample_count === 0);
  }

  if (searchQuery.value.trim()) {
    const q = normalizeString(searchQuery.value);
    list = list.filter(
      (p) =>
        normalizeString(p.name).includes(q) ||
        normalizeString(p.tinh).includes(q) ||
        normalizeString(p.nganh_label).includes(q) ||
        normalizeString(p.user_name).includes(q)
    );
  }

  return list;
});

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredProjects.value.length / pageSize.value))
);

const paginatedProjects = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredProjects.value.slice(start, start + pageSize.value);
});

const setHealthFilter = (f) => {
  healthFilter.value = f;
  currentPage.value = 1;
};

const formatNumber = (num) => {
  if (num === null || num === undefined) return '0';
  return Number(num).toLocaleString('vi-VN');
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('vi-VN');
};

const getGroupColor = (nhom) => {
  if (nhom === 'Nhóm I') return '#D65B5B';
  if (nhom === 'Nhóm II') return '#D99A38';
  if (nhom === 'Nhóm III') return '#5681A5';
  if (nhom === 'Cần rà soát') return '#6B7280';
  return '#286B4F';
};

const getDeadlineBadgeMeta = (level) => {
  return REMINDER_ALERT_META[level] || REMINDER_ALERT_META.trong_han;
};

const runDeadlineScan = async () => {
  scanningDeadlines.value = true;
  deadlineActionMsg.value = '';
  try {
    const res = await apiFetch(API.REMINDERS_SCAN, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không thể quét hạn tuân thủ');
    const s = data.summary || {};
    deadlineActionMsg.value = `Đã quét ${s.tong_quet || 0} nghĩa vụ: ${s.qua_han || 0} quá hạn, ${s.sap_den_han || 0} sắp đến hạn.`;
    await fetchDashboardStats();
  } catch (err) {
    deadlineActionMsg.value = err.message || 'Lỗi khi quét hạn tuân thủ.';
  } finally {
    scanningDeadlines.value = false;
  }
};

const markDeadlineCompleted = async (item) => {
  if (!item?.id) return;
  completingDeadlineId.value = item.id;
  deadlineActionMsg.value = '';
  try {
    const res = await apiFetch(reminderComplete(item.id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tao_ky_tiep_theo: true }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không thể cập nhật trạng thái nghĩa vụ');
    deadlineActionMsg.value = data.message || 'Đã cập nhật trạng thái nghĩa vụ.';
    await fetchDashboardStats();
  } catch (err) {
    deadlineActionMsg.value = err.message || 'Lỗi khi đánh dấu hoàn thành.';
  } finally {
    completingDeadlineId.value = null;
  }
};

const getDashboardSampleBadge = (status) => {
  switch (status) {
    case 'vuot_nguong':
      return { cls: 'expired', label: 'Vượt ngưỡng' };
    case 'canh_bao':
      return { cls: 'amended', label: 'Cảnh báo' };
    case 'dat':
    case 'dat_chuan':
      return { cls: 'valid', label: 'Đạt chuẩn' };
    case 'chua_du_thong_so':
      return { cls: 'neutral', label: 'Thiếu chỉ tiêu' };
    case 'period_mismatch':
      return { cls: 'neutral', label: 'Lệch chu kỳ' };
    case 'can_ra_soat':
    default:
      return { cls: 'neutral', label: 'Cần rà soát' };
  }
};

const printDashboard = () => {
  window.print();
};
</script>

<template>
  <div class="container fade-up">
    <!-- Tiêu đề trang -->
    <div class="page-header">
      <div>
        <div
          style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap"
        >
          <span class="chip chip-info">
            <i
              class="ti"
              :class="currentUser?.role === 'admin' ? 'ti-building-Skyscraper' : 'ti-user'"
            ></i>
            {{
              currentUser?.role === 'admin'
                ? selectedStaffId === 'all'
                  ? 'Toàn hệ thống'
                  : 'Theo chuyên viên'
                : 'Hồ sơ cá nhân'
            }}
          </span>
          <button
            type="button"
            class="chip chip-gray"
            style="cursor: pointer"
            @click="emit('navigate', 'laws')"
          >
            <i class="ti ti-scale"></i>
            <span
              >Kho luật: <strong>{{ stats.kpis.validLaws }}</strong> hiệu lực /
              {{ stats.kpis.totalLaws }} văn bản</span
            >
          </button>
        </div>
        <h2 class="section-head">Trung tâm Điều hành Hồ sơ Môi trường</h2>
        <p class="section-desc">
          Giám sát phân nhóm dự án, tiến độ hoàn thiện hồ sơ pháp lý (ĐTM / GPMT / ĐKMT), tải lượng
          phát thải và tuân thủ quy chuẩn QCVN.
        </p>
      </div>

      <div class="no-print" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
        <div
          v-if="currentUser?.role === 'admin' && stats.staffList?.length > 0"
          style="display: flex; align-items: center; gap: 8px"
        >
          <span
            style="font-size: 12.5px; color: var(--text2); font-weight: 500; white-space: nowrap"
            >Chuyên viên:</span
          >
          <select v-model="selectedStaffId" style="width: 210px" @change="fetchDashboardStats">
            <option value="all">Tất cả nhân sự ({{ stats.staffList.length }})</option>
            <option v-for="u in stats.staffList" :key="u.id" :value="String(u.id)">
              {{ u.full_name }} ({{ u.role === 'admin' ? 'Admin' : 'Staff' }})
            </option>
          </select>
        </div>

        <button
          type="button"
          class="btn-secondary"
          :disabled="loading"
          @click="fetchDashboardStats"
        >
          <i class="ti ti-refresh"></i>
          <span>Làm mới</span>
        </button>
        <button type="button" class="btn-primary" @click="printDashboard">
          <i class="ti ti-printer"></i>
          <span>In báo cáo</span>
        </button>
      </div>
    </div>

    <!-- Trạng thái đang tải hoặc lỗi -->
    <div
      v-if="loading"
      class="card"
      style="text-align: center; padding: 48px 20px; color: var(--text2)"
    >
      <i
        class="ti ti-loader"
        style="font-size: 24px; color: var(--accent); display: block; margin-bottom: 8px"
      ></i>
      <span>Đang tổng hợp dữ liệu dự án và mẫu quan trắc QCVN...</span>
    </div>

    <div
      v-else-if="errorMsg"
      class="card"
      style="
        text-align: center;
        padding: 36px 20px;
        border-color: var(--danger-border);
        background: var(--red-bg);
      "
    >
      <div style="font-size: 14px; font-weight: 600; color: var(--red); margin-bottom: 10px">
        <i class="ti ti-alert-circle"></i> {{ errorMsg }}
      </div>
      <button type="button" class="btn-secondary btn-sm" @click="fetchDashboardStats">
        Thử lại
      </button>
    </div>

    <template v-else>
      <DashboardKpiGrid :stats="stats" :format-number="formatNumber" />

      <DashboardDistributionsAndLoad
        :stats="stats"
        :donut-segments="donutSegments"
        :dossier-meta="DOSSIER_META"
        :authority-meta="AUTHORITY_META"
        :sensitive-meta="SENSITIVE_META"
        :format-number="formatNumber"
        :format-date="formatDate"
        :get-dashboard-sample-badge="getDashboardSampleBadge"
        @view-qcvn-sample="emit('view-qcvn-sample', $event)"
      />

      <DashboardRemindersCard
        :stats="stats"
        :scanning-deadlines="scanningDeadlines"
        :deadline-action-msg="deadlineActionMsg"
        :completing-deadline-id="completingDeadlineId"
        :format-date="formatDate"
        :get-deadline-badge-meta="getDeadlineBadgeMeta"
        @scan-deadlines="runDeadlineScan"
        @complete-deadline="markDeadlineCompleted"
        @view-project="emit('view-project', $event)"
      />

      <DashboardProjectHealthTable
        :filter-counts="filterCounts"
        :health-filter="healthFilter"
        :search-query="searchQuery"
        :paginated-projects="paginatedProjects"
        :filtered-projects="filteredProjects"
        :current-page="currentPage"
        :page-size="pageSize"
        :total-pages="totalPages"
        :get-group-color="getGroupColor"
        :format-number="formatNumber"
        :format-date="formatDate"
        :get-dashboard-sample-badge="getDashboardSampleBadge"
        :get-deadline-badge-meta="getDeadlineBadgeMeta"
        @set-health-filter="setHealthFilter"
        @update:search-query="searchQuery = $event"
        @update:current-page="currentPage = $event"
        @update:page-size="pageSize = $event"
        @view-project="emit('view-project', $event)"
        @view-qcvn-sample="emit('view-qcvn-sample', $event)"
      />
    </template>
  </div>
</template>
