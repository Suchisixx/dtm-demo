<script setup>
// Khung ứng dụng chính: quản lý phiên đăng nhập, điều hướng phân hệ và thông tin chuẩn pháp lý hiện hành.

// Khai báo thư viện, thành phần con và hằng số.
import { ref, computed, onMounted, onUnmounted, watch, defineAsyncComponent, h } from 'vue';
import { PAGES, PRIVATE_PAGES, DEFAULT_PAGE, API } from './utils/constants.js';
import { logger } from './utils/logger.js';
import {
  apiFetch,
  cachedGetJson,
  setApiCacheUserScope,
  clearApiCache,
  AUTH_EXPIRED_EVENT,
} from './services/apiClient.js';
import AuthModal from './components/AuthModal.vue';

const KEEP_ALIVE_TABS = ['LawsTab', 'DashboardTab', 'ClassifyTab', 'QCVNTab', 'MapTab'];

const TAB_LOADERS = {
  laws: () => import('./components/LawsTab.vue'),
  classify: () => import('./components/ClassifyTab.vue'),
  qcvn: () => import('./components/QCVNTab.vue'),
  admin: () => import('./components/AdminTab.vue'),
  map: () => import('./components/MapTab.vue'),
  dashboard: () => import('./components/DashboardTab.vue'),
  guide: () => import('./components/GuideTab.vue'),
  notifications: () => import('./components/ThongBaoPhapLyTab.vue'),
};

const asyncTabRetryKey = ref(0);

const TabLoadingState = {
  name: 'TabLoadingState',
  render() {
    return h(
      'div',
      {
        class: 'card',
        style:
          'padding: 36px 24px; text-align: center; color: var(--text2); display: flex; flex-direction: column; align-items: center; gap: 10px;',
      },
      [
        h('i', { class: 'ti ti-loader-2', style: 'font-size: 24px; color: var(--accent);' }),
        h('span', { style: 'font-size: 14px; font-weight: 500;' }, 'Đang tải…'),
      ]
    );
  },
};

const TabErrorState = {
  name: 'TabErrorState',
  render() {
    return h(
      'div',
      {
        class: 'card',
        style:
          'padding: 36px 24px; text-align: center; color: var(--red); display: flex; flex-direction: column; align-items: center; gap: 12px;',
      },
      [
        h('i', { class: 'ti ti-alert-triangle', style: 'font-size: 26px;' }),
        h(
          'span',
          { style: 'font-size: 14px;' },
          'Không thể tải phân hệ này. Vui lòng kiểm tra kết nối mạng và thử lại.'
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'btn-primary btn-sm',
            onClick: () => {
              asyncTabRetryKey.value += 1;
            },
          },
          'Thử lại'
        ),
      ]
    );
  },
};

const createAsyncTab = (loader) =>
  defineAsyncComponent({
    loader,
    loadingComponent: TabLoadingState,
    errorComponent: TabErrorState,
    delay: 150,
  });

const LawsTab = createAsyncTab(TAB_LOADERS.laws);
const ClassifyTab = createAsyncTab(TAB_LOADERS.classify);
const QCVNTab = createAsyncTab(TAB_LOADERS.qcvn);
const AdminTab = createAsyncTab(TAB_LOADERS.admin);
const MapTab = createAsyncTab(TAB_LOADERS.map);
const DashboardTab = createAsyncTab(TAB_LOADERS.dashboard);
const GuideTab = createAsyncTab(TAB_LOADERS.guide);
const ThongBaoPhapLyTab = createAsyncTab(TAB_LOADERS.notifications);

const prefetchedTabs = new Set();
const prefetchTab = (page) => {
  const loader = TAB_LOADERS[page];
  if (!loader || prefetchedTabs.has(page)) return;
  prefetchedTabs.add(page);
  loader().catch(() => {
    prefetchedTabs.delete(page);
  });
};

const PAGE_META = {
  dashboard: { title: 'Bảng điều khiển & Thống kê', group: 'Tổng quan' },
  laws: { title: 'Thư viện văn bản pháp lý', group: 'Tra cứu' },
  notifications: { title: 'Thông báo cập nhật pháp lý', group: 'Tra cứu' },
  classify: { title: 'Phân loại & Xác định hồ sơ', group: 'Nghiệp vụ' },
  qcvn: { title: 'Đối chiếu quy chuẩn QCVN', group: 'Nghiệp vụ' },
  map: { title: 'Bản đồ GIS dự án', group: 'Không gian' },
  guide: { title: 'Tài liệu hướng dẫn sử dụng', group: 'Nghiệp vụ' },
  admin: { title: 'Quản trị hệ thống', group: 'Hệ thống' },
};

const getPageFromUrl = () => {
  const pathname = window.location.pathname.replace(/^\/+/, '').split('/')[0].trim();
  const hash = window.location.hash.replace('#', '').replace('/', '').trim();
  const validPages = PAGES;

  if (validPages.includes(pathname)) return pathname;
  if (validPages.includes(hash)) return hash;
  return DEFAULT_PAGE;
};

// Trạng thái giao diện.
const currentUser = ref(null);
const showLogin = ref(false);
const sidebarCollapsed = ref(false);
const mobileMenuOpen = ref(false);
const activePage = ref(getPageFromUrl());
const pendingTargetPage = ref(null);
const pendingAdminSubpage = ref('');
const pendingProjectId = ref(null);
const pendingSampleId = ref(null);
const pendingLawId = ref(null);
const urgentReminderCount = ref(0);
const soThongBaoChuaDoc = ref(0);
const legalBasis = ref({
  ndVbhnSo: '49/VBHN-BNNMT',
  ttVbhnSo: '55/VBHN-BNNMT',
  latestVbhnSo: '55/VBHN-BNNMT',
  badgeText: 'Chuẩn pháp lý: NĐ 48/2026 • 49/VBHN-BNNMT & 55/VBHN-BNNMT',
  classificationSubText: 'Căn cứ Nghị định 08/2022/NĐ-CP (49/VBHN-BNNMT) & 55/VBHN-BNNMT',
  dashboardSubText:
    'Theo Điều 28 Luật BVMT 2020, NĐ 08/2022 (NĐ 48/2026 • 49/VBHN-BNNMT & 55/VBHN-BNNMT)',
  footerText:
    'Dữ liệu đồng bộ theo chuỗi Nghị định 08/2022/NĐ-CP, NĐ 48/2026/NĐ-CP (49/VBHN-BNNMT & 55/VBHN-BNNMT)',
  noticeText:
    'Nghị định 08/2022/NĐ-CP và Thông tư 02/2022/TT-BTNMT hiện được áp dụng đồng thời với chuỗi sửa đổi, bổ sung tại Nghị định 05/2025/NĐ-CP, Nghị định 48/2026/NĐ-CP, Nghị định 110/2026/NĐ-CP cùng các Văn bản hợp nhất hiện hành trong CSDL: 49/VBHN-BNNMT (hợp nhất Nghị định) và 55/VBHN-BNNMT (hợp nhất Thông tư).',
});

// Giá trị giao diện được tính từ trạng thái.
const currentPageTitle = computed(() => {
  return PAGE_META[activePage.value]?.title || 'ETC LegalHub';
});

const userInitials = computed(() => {
  if (!currentUser.value?.fullName) return 'U';
  const parts = currentUser.value.fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
});

// API và điều hướng phân hệ.
const fetchActiveLegalBasis = async () => {
  try {
    const { data } = await cachedGetJson(API.LAWS_ACTIVE_BASIS, {
      abortKey: 'app-active-legal-basis',
    });
    if (data && data.badgeText) {
      legalBasis.value = { ...legalBasis.value, ...data };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    logger.error('Lỗi tải thông tin chuẩn pháp lý hiện hành:', err);
  }
};

const fetchUrgentReminderCount = async ({ forceRefresh = false } = {}) => {
  if (!currentUser.value) {
    urgentReminderCount.value = 0;
    return;
  }
  try {
    const { data } = await cachedGetJson(API.REMINDERS, {
      abortKey: 'app-urgent-reminders',
      forceRefresh,
      onBackgroundUpdate: (fresh) => {
        const s = fresh?.data?.summary || {};
        urgentReminderCount.value = (s.qua_han || 0) + (s.sap_den_han || 0);
      },
    });
    const s = data?.summary || {};
    urgentReminderCount.value = (s.qua_han || 0) + (s.sap_den_han || 0);
  } catch {
    // Không chặn giao diện nếu tuyến API nhắc hạn chưa sẵn sàng
  }
};

const taiSoThongBaoChuaDoc = async () => {
  if (!currentUser.value) {
    soThongBaoChuaDoc.value = 0;
    return;
  }
  try {
    const phanHoi = await apiFetch(API.THONG_BAO_CHUA_DOC);
    if (phanHoi.ok) {
      const duLieu = await phanHoi.json();
      soThongBaoChuaDoc.value = Math.max(0, Number(duLieu?.soLuongChuaDoc) || 0);
    }
  } catch {
    // Không chặn giao diện nếu API thông báo chưa sẵn sàng
  }
};

const sessionEpoch = ref(1);
const sessionCacheKey = computed(() => `${currentUser.value?.id ?? 'guest'}:${sessionEpoch.value}`);

const checkAuth = async () => {
  try {
    const res = await apiFetch(API.AUTH_ME);
    if (res.ok) {
      const data = await res.json();
      if (data.loggedIn) {
        setApiCacheUserScope(data.user);
        currentUser.value = data.user;
      } else {
        setApiCacheUserScope(null);
        currentUser.value = null;
      }
    }
  } catch (err) {
    logger.error('Lỗi kiểm tra phiên đăng nhập:', err);
  }

  const initialPage = getPageFromUrl();
  if (initialPage === 'admin') {
    if (!currentUser.value || currentUser.value.role !== 'admin') {
      activePage.value = DEFAULT_PAGE;
      window.history.replaceState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    } else {
      activePage.value = 'admin';
    }
  } else if (initialPage === 'guide') {
    if (!currentUser.value) {
      activePage.value = DEFAULT_PAGE;
      window.history.replaceState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    } else {
      activePage.value = 'guide';
    }
  } else if (PRIVATE_PAGES.includes(initialPage)) {
    if (!currentUser.value) {
      pendingTargetPage.value = initialPage;
      showLogin.value = true;
      activePage.value = DEFAULT_PAGE;
      window.history.replaceState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    } else {
      activePage.value = initialPage;
    }
  } else {
    activePage.value = initialPage;
  }
};

const toggleSidebar = () => {
  sidebarCollapsed.value = !sidebarCollapsed.value;
  setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
  }, 220);
};

const handleLoginSuccess = (user) => {
  setApiCacheUserScope(user);
  sessionEpoch.value += 1;
  currentUser.value = user;
  authNotice.value = '';
  showLogin.value = false;
  if (pendingTargetPage.value) {
    if (pendingTargetPage.value === 'admin' && user.role !== 'admin') {
      activePage.value = DEFAULT_PAGE;
      window.history.pushState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    } else {
      activePage.value = pendingTargetPage.value;
      window.history.pushState(
        { page: pendingTargetPage.value },
        '',
        `/${pendingTargetPage.value}`
      );
    }
    pendingTargetPage.value = null;
  }
};

const isLoggingOut = ref(false);
const authNotice = ref('');

const handleLogout = async () => {
  if (isLoggingOut.value) return;
  if (!confirm('Bạn có chắc chắn muốn đăng xuất không?')) return;
  isLoggingOut.value = true;
  authNotice.value = '';
  try {
    const res = await apiFetch(API.AUTH_LOGOUT, { method: 'POST' });
    if (res.ok) {
      clearApiCache();
      setApiCacheUserScope(null);
      sessionEpoch.value += 1;
      currentUser.value = null;
      activePage.value = DEFAULT_PAGE;
      window.history.pushState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    } else {
      authNotice.value = 'Không thể đăng xuất lúc này. Vui lòng thử lại.';
    }
  } catch (err) {
    logger.error('Lỗi đăng xuất:', err);
    authNotice.value = 'Mất kết nối máy chủ khi đăng xuất.';
  } finally {
    isLoggingOut.value = false;
  }
};

const handlePageChange = (page, subpage = null) => {
  mobileMenuOpen.value = false;
  if (page === 'admin' && subpage) {
    pendingAdminSubpage.value = subpage;
  }
  if (page === 'admin') {
    if (!currentUser.value || currentUser.value.role !== 'admin') {
      pendingTargetPage.value = 'admin';
      showLogin.value = true;
      return;
    }
  } else if (PRIVATE_PAGES.includes(page)) {
    if (!currentUser.value) {
      pendingTargetPage.value = page;
      showLogin.value = true;
      return;
    }
  }
  activePage.value = page;
  window.history.pushState({ page }, '', `/${page}`);
};

const handleViewProject = (projectId) => {
  pendingProjectId.value = projectId;
  activePage.value = 'classify';
  window.history.pushState({ page: 'classify' }, '', '/classify');
};

const handleViewQcvnSample = (sampleId) => {
  pendingSampleId.value = sampleId;
  activePage.value = 'qcvn';
  window.history.pushState({ page: 'qcvn' }, '', '/qcvn');
};

const handleViewLaw = (lawId) => {
  pendingLawId.value = lawId;
  activePage.value = 'laws';
  window.history.pushState({ page: 'laws' }, '', '/laws');
};

// Theo dõi trạng thái và khởi tạo ứng dụng.
watch(currentUser, (newUser, oldUser) => {
  if ((newUser?.id ?? null) !== (oldUser?.id ?? null)) {
    setApiCacheUserScope(newUser);
  }
  if (!newUser) {
    urgentReminderCount.value = 0;
    soThongBaoChuaDoc.value = 0;
    if (PRIVATE_PAGES.includes(activePage.value) || activePage.value === 'admin') {
      activePage.value = DEFAULT_PAGE;
      window.history.pushState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    }
  } else {
    fetchUrgentReminderCount();
    taiSoThongBaoChuaDoc();
  }
});

const handleAuthExpired = () => {
  const wasLoggedIn = Boolean(currentUser.value);
  clearApiCache();
  setApiCacheUserScope(null);
  sessionEpoch.value += 1;
  currentUser.value = null;
  urgentReminderCount.value = 0;
  soThongBaoChuaDoc.value = 0;
  if (wasLoggedIn || !showLogin.value) {
    authNotice.value = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.';
    showLogin.value = true;
  }
};

const handlePopState = () => {
  const page = getPageFromUrl();
  if (
    (page === 'admin' && (!currentUser.value || currentUser.value.role !== 'admin')) ||
    (PRIVATE_PAGES.includes(page) && !currentUser.value)
  ) {
    activePage.value = DEFAULT_PAGE;
    window.history.replaceState({ page: DEFAULT_PAGE }, '', `/${DEFAULT_PAGE}`);
    return;
  }
  activePage.value = page;
};

const SILENT_REFRESH_MIN_INTERVAL_MS = 60 * 1000; // 60 giây
const REMINDER_POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 phút
let lastBackgroundRefreshAt = Date.now();
let reminderPollTimer = null;

const handleVisibilityChange = () => {
  if (document.visibilityState !== 'visible') return;
  const now = Date.now();
  if (now - lastBackgroundRefreshAt < SILENT_REFRESH_MIN_INTERVAL_MS) return;
  lastBackgroundRefreshAt = now;

  // Chỉ làm mới ngầm phân tầng:
  // - Pháp lý (active-basis) dùng cache TTL 10 phút nên không refetch thừa
  // - Nhắc hạn làm mới khi đã đăng nhập
  // - Chỉ báo làm mới cho phân hệ đang hiển thị (không gọi đồng loạt API các tab ẩn)
  fetchActiveLegalBasis();
  if (currentUser.value) {
    fetchUrgentReminderCount({ forceRefresh: true });
    taiSoThongBaoChuaDoc();
  }
  window.dispatchEvent(
    new CustomEvent('app:silent-refresh', { detail: { activePage: activePage.value } })
  );
};

onMounted(() => {
  window.addEventListener('popstate', handlePopState);
  window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  reminderPollTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && currentUser.value) {
      fetchUrgentReminderCount();
      taiSoThongBaoChuaDoc();
    }
  }, REMINDER_POLL_INTERVAL_MS);

  const initialPage = getPageFromUrl();
  window.history.replaceState({ page: initialPage }, '', `/${initialPage}`);

  lastBackgroundRefreshAt = Date.now();
  fetchActiveLegalBasis();
  checkAuth();
});

onUnmounted(() => {
  window.removeEventListener('popstate', handlePopState);
  window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  if (reminderPollTimer) {
    clearInterval(reminderPollTimer);
    reminderPollTimer = null;
  }
});
</script>

<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
    <!-- Lớp nền khi mở menu trên màn hình nhỏ -->
    <div
      class="sidebar-backdrop"
      :class="{ show: mobileMenuOpen }"
      @click="mobileMenuOpen = false"
    ></div>

    <!-- Thanh điều hướng bên -->
    <aside
      class="app-sidebar"
      :class="{ collapsed: sidebarCollapsed, 'mobile-open': mobileMenuOpen }"
    >
      <div class="sidebar-brand">
        <img src="/assets/logo/logo-bg.png" alt="ETCL" class="sidebar-logo" />
        <div v-if="!sidebarCollapsed" class="sidebar-brand-text">
          <span class="sidebar-brand-title">ETCL</span>
          <span class="sidebar-brand-sub">Pháp lý & Môi trường</span>
        </div>
      </div>

      <nav class="sidebar-nav">
        <div class="sidebar-group-label">Phân hệ nghiệp vụ</div>

        <a
          href="/dashboard"
          class="sidebar-link"
          :class="{ active: activePage === 'dashboard' }"
          title="Bảng điều khiển &amp; Thống kê"
          @mouseenter="prefetchTab('dashboard')"
          @click.prevent="handlePageChange('dashboard')"
        >
          <i class="ti ti-layout-dashboard"></i>
          <span class="sidebar-link-label">Bảng điều khiển</span>
          <span
            v-if="currentUser && urgentReminderCount > 0 && !sidebarCollapsed"
            style="
              margin-left: auto;
              background: #dc2626;
              color: #ffffff;
              font-size: 10.5px;
              font-weight: 700;
              padding: 1px 6px;
              border-radius: 999px;
              line-height: 1.4;
            "
            :title="`${urgentReminderCount} nghĩa vụ quá hạn hoặc sắp đến hạn`"
          >
            {{ urgentReminderCount }}
          </span>
          <i v-if="!currentUser" class="ti ti-lock sidebar-lock-icon"></i>
        </a>

        <a
          href="/laws"
          class="sidebar-link"
          :class="{ active: activePage === 'laws' }"
          title="Văn bản pháp lý"
          @mouseenter="prefetchTab('laws')"
          @click.prevent="handlePageChange('laws')"
        >
          <i class="ti ti-scale"></i>
          <span class="sidebar-link-label">Văn bản pháp lý</span>
        </a>

        <a
          href="/notifications"
          class="sidebar-link"
          :class="{ active: activePage === 'notifications' }"
          title="Thông báo pháp lý"
          @mouseenter="prefetchTab('notifications')"
          @click.prevent="handlePageChange('notifications')"
        >
          <i class="ti ti-bell"></i>
          <span class="sidebar-link-label">Thông báo pháp lý</span>
          <span
            v-if="currentUser && soThongBaoChuaDoc > 0 && !sidebarCollapsed"
            style="
              margin-left: auto;
              background: var(--accent);
              color: #ffffff;
              font-size: 10.5px;
              font-weight: 700;
              padding: 1px 6px;
              border-radius: 999px;
              line-height: 1.4;
            "
            :title="`${soThongBaoChuaDoc} thông báo chưa đọc`"
          >
            {{ soThongBaoChuaDoc }}
          </span>
          <i v-if="!currentUser" class="ti ti-lock sidebar-lock-icon"></i>
        </a>

        <a
          href="/classify"
          class="sidebar-link"
          :class="{ active: activePage === 'classify' }"
          title="Phân loại dự án"
          @mouseenter="prefetchTab('classify')"
          @click.prevent="handlePageChange('classify')"
        >
          <i class="ti ti-file-analytics"></i>
          <span class="sidebar-link-label">Phân loại dự án</span>
          <i v-if="!currentUser" class="ti ti-lock sidebar-lock-icon"></i>
        </a>

        <a
          href="/qcvn"
          class="sidebar-link"
          :class="{ active: activePage === 'qcvn' }"
          title="So sánh QCVN"
          @mouseenter="prefetchTab('qcvn')"
          @click.prevent="handlePageChange('qcvn')"
        >
          <i class="ti ti-flask-2"></i>
          <span class="sidebar-link-label">So sánh QCVN</span>
          <i v-if="!currentUser" class="ti ti-lock sidebar-lock-icon"></i>
        </a>

        <a
          href="/map"
          class="sidebar-link"
          :class="{ active: activePage === 'map' }"
          title="Bản đồ dự án"
          @mouseenter="prefetchTab('map')"
          @click.prevent="handlePageChange('map')"
        >
          <i class="ti ti-map-2"></i>
          <span class="sidebar-link-label">Bản đồ dự án</span>
          <i v-if="!currentUser" class="ti ti-lock sidebar-lock-icon"></i>
        </a>

        <a
          v-if="currentUser"
          href="/guide"
          class="sidebar-link"
          :class="{ active: activePage === 'guide' }"
          title="Tài liệu hướng dẫn sử dụng"
          @mouseenter="prefetchTab('guide')"
          @click.prevent="handlePageChange('guide')"
        >
          <i class="ti ti-book-2"></i>
          <span class="sidebar-link-label">Tài liệu hướng dẫn</span>
        </a>

        <template v-if="currentUser && currentUser.role === 'admin'">
          <div class="sidebar-group-label" style="margin-top: 12px">Quản trị</div>
          <a
            href="/admin"
            class="sidebar-link"
            :class="{ active: activePage === 'admin' }"
            title="Quản trị hệ thống"
            @mouseenter="prefetchTab('admin')"
            @click.prevent="handlePageChange('admin')"
          >
            <i class="ti ti-settings"></i>
            <span class="sidebar-link-label">Quản trị hệ thống</span>
          </a>
        </template>
      </nav>

      <div class="sidebar-footer">
        <button
          type="button"
          class="sidebar-collapse-btn"
          :title="sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'"
          @click="toggleSidebar"
        >
          <i
            class="ti"
            :class="
              sidebarCollapsed ? 'ti-layout-sidebar-left-expand' : 'ti-layout-sidebar-left-collapse'
            "
            style="font-size: 18px"
          ></i>
          <span v-if="!sidebarCollapsed">Thu gọn menu</span>
        </button>
      </div>
    </aside>

    <!-- Vùng hiển thị chính -->
    <div class="app-main">
      <!-- Thanh tiêu đề trên -->
      <header class="app-topbar">
        <div class="topbar-left">
          <button
            type="button"
            class="mobile-menu-btn"
            aria-label="Menu"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <i class="ti ti-menu-2"></i>
          </button>
          <div class="topbar-breadcrumb">
            <span class="breadcrumb-root">ETCL</span>
            <i class="ti ti-chevron-right breadcrumb-sep"></i>
            <span class="breadcrumb-current">{{ currentPageTitle }}</span>
          </div>
        </div>

        <div class="topbar-right">
          <div class="legal-version-pill">
            <i class="ti ti-shield-check"></i>
            <span>{{ legalBasis.badgeText }}</span>
          </div>

          <div class="user-profile-bar">
            <template v-if="currentUser">
              <div class="user-avatar">{{ userInitials }}</div>
              <div class="user-info-text">
                <span class="user-info-name">{{ currentUser.fullName }}</span>
                <span class="user-info-role">{{
                  currentUser.role === 'admin' ? 'Quản trị viên' : 'Chuyên viên'
                }}</span>
              </div>
              <button
                type="button"
                class="btn-ghost btn-sm"
                style="margin-left: 4px"
                :disabled="isLoggingOut"
                title="Đăng xuất"
                @click="handleLogout"
              >
                <i class="ti ti-logout"></i>
                <span>{{ isLoggingOut ? 'Đang thoát...' : 'Đăng xuất' }}</span>
              </button>
            </template>
            <button v-else type="button" class="btn-primary btn-sm" @click="showLogin = true">
              <i class="ti ti-login"></i>
              <span>Đăng nhập</span>
            </button>
          </div>
        </div>
        <div v-if="authNotice" class="field-error" style="margin-top: 4px">{{ authNotice }}</div>
      </header>

      <!-- Nội dung chính (KeepAlive có chọn lọc theo phiên đăng nhập) -->
      <main :key="asyncTabRetryKey" class="app-content">
        <KeepAlive :include="KEEP_ALIVE_TABS" :max="5">
          <LawsTab
            v-if="activePage === 'laws'"
            :key="`${sessionCacheKey}:laws`"
            :load-law-id="pendingLawId"
            :legal-basis="legalBasis"
            @law-loaded="pendingLawId = null"
          />
          <ThongBaoPhapLyTab
            v-else-if="activePage === 'notifications' && currentUser"
            :key="`${sessionCacheKey}:notifications`"
            :current-user="currentUser"
            @cap-nhat-chua-doc="soThongBaoChuaDoc = $event"
            @view-law="handleViewLaw"
          />
          <DashboardTab
            v-else-if="activePage === 'dashboard'"
            :key="`${sessionCacheKey}:dashboard`"
            :current-user="currentUser"
            :legal-basis="legalBasis"
            @view-project="handleViewProject"
            @view-qcvn-sample="handleViewQcvnSample"
            @navigate="handlePageChange"
          />
          <ClassifyTab
            v-else-if="activePage === 'classify'"
            :key="`${sessionCacheKey}:classify`"
            :current-user="currentUser"
            :legal-basis="legalBasis"
            :load-project-id="pendingProjectId"
            @project-loaded="pendingProjectId = null"
            @view-qcvn-sample="handleViewQcvnSample"
            @view-law="handleViewLaw"
          />
          <QCVNTab
            v-else-if="activePage === 'qcvn'"
            :key="`${sessionCacheKey}:qcvn`"
            :load-sample-id="pendingSampleId"
            @sample-loaded="pendingSampleId = null"
          />
          <MapTab
            v-else-if="activePage === 'map' && currentUser"
            :key="`${sessionCacheKey}:map`"
            @view-project="handleViewProject"
          />
          <GuideTab
            v-else-if="activePage === 'guide' && currentUser"
            :key="`${sessionCacheKey}:guide`"
            :current-user="currentUser"
            @navigate="handlePageChange"
          />
          <AdminTab
            v-else-if="activePage === 'admin' && currentUser && currentUser.role === 'admin'"
            :key="`${sessionCacheKey}:admin`"
            :current-user="currentUser"
            :initial-subpage="pendingAdminSubpage"
            @subpage-applied="pendingAdminSubpage = ''"
          />
          <LawsTab
            v-else
            :key="`${sessionCacheKey}:laws`"
            :load-law-id="pendingLawId"
            :legal-basis="legalBasis"
            @law-loaded="pendingLawId = null"
          />
        </KeepAlive>
      </main>

      <!-- Chân trang -->
      <footer class="app-footer">
        <span
          >&copy; 2026 ETC Environmental Consulting Hub. Hệ thống quản trị hồ sơ & đối chiếu quy
          chuẩn môi trường.</span
        >
        <span>{{ legalBasis.footerText }}</span>
      </footer>
    </div>

    <!-- Hộp thoại xác thực -->
    <AuthModal v-if="showLogin" @login-success="handleLoginSuccess" @close="showLogin = false" />
  </div>
</template>
