<script setup>
// Phân hệ Quản trị hệ thống: quản lý nhân sự, dự án, văn bản, kiểm duyệt pháp lý, đồng bộ và truy vết.

// 1. Khai báo thư viện, thành phần con và hằng số
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { API, projectSensitiveVerification } from '../utils/constants.js';
import { apiFetch } from '../services/apiClient.js';
import { logger } from '../utils/logger.js';
import { useAdminPagination } from '../composables/useAdminPagination.js';
import {
  SENSITIVE_STATUS_LABELS,
  getAdminStatusLabel,
  getAuditSourceLabel,
  formatAuditDetailsForUser,
} from '../utils/legalLabels.js';
import {
  validateRequired,
  validateSelectRequired,
  validateNumber,
  validateDateIso,
  validateHttpUrl,
  parseApiErrorResponse,
  scrollToFirstError,
} from '../utils/formValidation.js';
import AdminUsersPanel from './admin/AdminUsersPanel.vue';
import AdminProjectsPanel from './admin/AdminProjectsPanel.vue';
import AdminLawsPanel from './admin/AdminLawsPanel.vue';
import AdminCrawlerPanel from './admin/AdminCrawlerPanel.vue';
import AdminRulesModerationPanel from './admin/AdminRulesModerationPanel.vue';
import AdminAuditPanel from './admin/AdminAuditPanel.vue';

defineOptions({ name: 'AdminTab' });

// 2. Thuộc tính đầu vào (Props) và Trạng thái giao diện (Ref)
const props = defineProps({
  currentUser: Object,
  initialSubpage: { type: String, default: '' },
});
const emit = defineEmits(['subpage-applied']);

const adminNotice = ref(null);
const userFormRef = ref(null);
const lawFormRef = ref(null);
const userFieldErrors = ref({});
const userSubmitting = ref(false);
const sensitiveFieldErrors = ref({});
const lawFieldErrors = ref({});
const lawSubmitting = ref(false);
const originalLawProvisions = ref([]);

const showAdminNotice = (message, type = 'success') => {
  adminNotice.value = { message, type };
  setTimeout(() => {
    if (adminNotice.value?.message === message) adminNotice.value = null;
  }, 5500);
};

const currentSubpage = ref('users');

// Danh mục ngành nghề và dữ liệu quản trị cơ bản
const industriesMeta = ref({});
const users = ref([]);
const projects = ref([]);
const laws = ref([]);
const lawSearchQuery = ref('');
const lawFilterType = ref('all');

// Trạng thái hộp thoại thêm/sửa nhân viên
const showUserModal = ref(false);
const isUserEdit = ref(false);
const userModalError = ref('');
const userForm = ref({
  id: '',
  username: '',
  fullName: '',
  password: '',
  role: 'staff',
});

// Trạng thái hộp thoại thêm/sửa văn bản pháp lý
const showLawModal = ref(false);
const isLawEdit = ref(false);
const lawModalError = ref('');
const lawForm = ref({
  id: '',
  type: 'luat',
  year: new Date().getFullYear(),
  sortDate: '',
  so: '',
  status: 'con_hieu_luc',
  ten: '',
  hieuluc: '',
  mo_ta: '',
  dieu_khoang_text: '',
  note: '',
  link: '',
});

// Trạng thái kiểm duyệt dữ liệu pháp lý & công cụ chuyên sâu (QCVN chuyển tiếp, cảnh báo tác động)
const moderationOverview = ref({
  stats: {
    totalPendingCount: 0,
    pendingLawsCount: 0,
    unverifiedRulesCount: 0,
    unverifiedQcvnsCount: 0,
    approvedTotalCount: 0,
    rejectedTotalCount: 0,
    openImpactsCount: 0,
  },
  recentActionRequired: [],
});
const lawImpacts = ref([]);
const impactStatusFilter = ref('dang_mo');
const impactNotes = ref({});
const rulesLoading = ref(false);
const rulesFeedback = ref('');
const rulesFeedbackError = ref('');
const transitionalForm = ref({
  id: 'qcvn40_2011_b',
  ten: '',
  apDung: '',
  columnCode: 'B',
  flowRange: '',
  effectiveFrom: '2011-12-15',
  effectiveTo: '2025-08-31',
  sourceDocument: '',
  thamSoText: '',
});

// Trạng thái hộp thoại xác minh yếu tố nhạy cảm dự án
const showSensitiveModal = ref(false);
const sensitiveModalProject = ref(null);
const sensitiveEvidenceRef = ref('');
const sensitiveNote = ref('');
const sensitiveSubmitting = ref(false);
const sensitiveModalError = ref('');

// Trạng thái đồng bộ dữ liệu pháp lý (Web Crawler)
const crawlHistory = ref([]);
const isCrawling = ref(false);
const crawlerMessage = ref('');
const crawlerStatusType = ref('info');
const lastCrawlStats = ref(null);

// Trạng thái truy vết dữ liệu (nhat_ky_kiem_toan + lich_su_cap_nhat_van_ban)
const auditLogs = ref([]);
const auditLoading = ref(false);
const auditScope = ref('all');
const auditSearch = ref('');
const expandedAuditUid = ref(null);

// 3. Thuộc tính tính toán tự động (Computed) và Phân trang
const pendingImpactsCount = computed(
  () => lawImpacts.value.filter((i) => ['OPEN', 'dang_mo'].includes(i.status)).length
);

const filteredLaws = computed(() => {
  const query = lawSearchQuery.value.toLowerCase().trim();
  return laws.value.filter((l) => {
    if (lawFilterType.value !== 'all' && l.type !== lawFilterType.value) return false;
    if (query) {
      return (
        (l.so && l.so.toLowerCase().includes(query)) ||
        (l.ten && l.ten.toLowerCase().includes(query)) ||
        (l.id && l.id.toLowerCase().includes(query))
      );
    }
    return true;
  });
});

const {
  currentPage: lawCurrentPage,
  pageSize: lawPageSize,
  totalPages: lawTotalPages,
  paginatedItems: paginatedLaws,
} = useAdminPagination(filteredLaws, { resetOn: [lawSearchQuery, lawFilterType] });

const {
  currentPage: projectCurrentPage,
  pageSize: projectPageSize,
  totalPages: projectTotalPages,
  paginatedItems: paginatedProjects,
} = useAdminPagination(projects);

const {
  currentPage: userCurrentPage,
  pageSize: userPageSize,
  totalPages: userTotalPages,
  paginatedItems: paginatedUsers,
} = useAdminPagination(users);

// 4. Các hàm bổ trợ và chuẩn hóa hiển thị
const getLawTypeLabel = (type) => {
  return (
    {
      luat: 'Luật',
      nd: 'Nghị định',
      vbhn: 'VBHN',
      tt: 'Thông tư',
      qcvn: 'QCVN',
    }[type] || type.toUpperCase()
  );
};

const getHistoryActionLabel = (action) => {
  if (action === 'AUTO_CRAWL_CREATE' || action === 'create') return 'Thêm mới';
  if (action === 'AUTO_CRAWL_EXPIRE' || action === 'expire') return 'Hết hiệu lực';
  return 'Cập nhật';
};

const getHistoryActionClass = (action) => {
  if (action === 'AUTO_CRAWL_CREATE' || action === 'create') return 'valid';
  if (action === 'AUTO_CRAWL_EXPIRE' || action === 'expire') return 'expired';
  return 'amended';
};

const getAuditCategoryBadgeClass = (category) => {
  if (category === 'legal') return 'chip-blue';
  if (category === 'projects') return 'chip-green';
  return 'chip-gray';
};

const formatAuditDateTime = (ts) => {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const toggleAuditDetail = (uid) => {
  expandedAuditUid.value = expandedAuditUid.value === uid ? null : uid;
};

// 5. Các hàm gọi API và xử lý thao tác quản trị
const fetchAdminIndustriesMeta = async () => {
  try {
    const res = await apiFetch(API.CLASSIFY_METADATA);
    if (res.ok) {
      const data = await res.json();
      industriesMeta.value = data.industries || {};
    }
  } catch (err) {
    logger.warn('Không tải được danh mục ngành nghề cho trang quản trị:', err);
  }
};

const fetchUsers = async () => {
  try {
    const res = await apiFetch(API.ADMIN_USERS);
    if (res.ok) {
      users.value = await res.json();
    }
  } catch (err) {
    logger.error('Lỗi tải danh sách nhân viên:', err);
  }
};

const fetchAllProjects = async () => {
  try {
    const res = await apiFetch(API.ADMIN_PROJECTS);
    if (res.ok) {
      projects.value = await res.json();
    }
  } catch (err) {
    logger.error('Lỗi tải danh sách dự án:', err);
  }
};

const fetchLaws = async () => {
  try {
    const res = await apiFetch(`${API.LAWS}?includeUnverified=1`);
    if (res.ok) {
      laws.value = await res.json();
    }
  } catch (err) {
    logger.error('Lỗi tải danh sách văn bản:', err);
  }
};

const fetchModerationOverview = async () => {
  try {
    const res = await apiFetch(API.ADMIN_MODERATION_OVERVIEW);
    if (res.ok) {
      moderationOverview.value = await res.json();
    }
  } catch (err) {
    logger.warn('Không tải được tổng quan kiểm duyệt:', err);
  }
};

const fetchRuleVerificationCenter = async () => {
  rulesLoading.value = true;
  rulesFeedbackError.value = '';
  try {
    const [impRes] = await Promise.all([
      apiFetch(
        `${API.ADMIN_RULES_IMPACTS}?status=${encodeURIComponent(impactStatusFilter.value || 'tat_ca')}`
      ),
      fetchModerationOverview(),
    ]);
    if (impRes.ok) {
      const impData = await impRes.json();
      lawImpacts.value = impData.impacts || [];
    }
  } catch (err) {
    rulesFeedbackError.value = err.message || 'Không thể tải dữ liệu cảnh báo tác động quy tắc.';
  } finally {
    rulesLoading.value = false;
  }
};

const resolveImpactAction = async (impactId, status) => {
  rulesFeedback.value = '';
  rulesFeedbackError.value = '';
  try {
    const res = await apiFetch(`${API.ADMIN_RULES_IMPACTS}/${impactId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        resolutionNote: impactNotes.value[impactId] || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      rulesFeedbackError.value = data.error || 'Không thể cập nhật tác động văn bản.';
      return;
    }
    rulesFeedback.value = data.message || 'Đã cập nhật tác động văn bản.';
    await fetchRuleVerificationCenter();
  } catch (err) {
    rulesFeedbackError.value = err.message || 'Lỗi kết nối.';
  }
};

const submitTransitionalQcvn = async () => {
  rulesFeedback.value = '';
  rulesFeedbackError.value = '';
  let parsedParams = null;
  try {
    parsedParams = JSON.parse(transitionalForm.value.thamSoText || '[]');
    if (!Array.isArray(parsedParams) || parsedParams.length === 0) {
      throw new Error('Danh sách thông số JSON phải là mảng không rỗng.');
    }
  } catch (err) {
    rulesFeedbackError.value = `JSON bảng thông số không hợp lệ: ${err.message}`;
    return;
  }
  if (!transitionalForm.value.ten.trim() || !transitionalForm.value.sourceDocument.trim()) {
    rulesFeedbackError.value =
      'Vui lòng nhập đầy đủ Tên QCVN chuyển tiếp và Chứng từ pháp lý ban hành.';
    return;
  }
  try {
    const res = await apiFetch(API.ADMIN_RULES_QCVN_TRANSITIONAL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: transitionalForm.value.id,
        ten: transitionalForm.value.ten.trim(),
        apDung: transitionalForm.value.apDung.trim() || null,
        columnCode: transitionalForm.value.columnCode || null,
        flowRange: transitionalForm.value.flowRange || null,
        effectiveFrom: transitionalForm.value.effectiveFrom || null,
        effectiveTo: transitionalForm.value.effectiveTo || null,
        sourceDocument: transitionalForm.value.sourceDocument.trim(),
        thamSo: parsedParams,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      rulesFeedbackError.value = data.error || 'Không thể lưu bảng QCVN chuyển tiếp.';
      return;
    }
    rulesFeedback.value = data.message || `Đã lưu bảng chuyển tiếp ${transitionalForm.value.id}.`;
    await fetchRuleVerificationCenter();
  } catch (err) {
    rulesFeedbackError.value = err.message || 'Lỗi kết nối.';
  }
};

const fetchCrawlerSettings = async () => {
  try {
    const res = await apiFetch(API.CRAWLER_SETTINGS);
    if (res.ok) {
      const data = await res.json();
      if (data.isRunning) {
        isCrawling.value = true;
      }
    }
  } catch (err) {
    logger.error('Lỗi lấy thiết lập trình thu thập văn bản:', err);
  }
};

const fetchCrawlHistory = async () => {
  try {
    const res = await apiFetch(API.CRAWLER_HISTORY);
    if (res.ok) {
      const data = await res.json();
      crawlHistory.value = data.history;
    }
  } catch (err) {
    logger.error('Lỗi lấy lịch sử đồng bộ văn bản:', err);
  }
};

const triggerCrawlNow = async () => {
  if (isCrawling.value) return;
  if (
    !confirm(
      'Bạn có chắc chắn muốn kích hoạt kiểm tra & đồng bộ dữ liệu pháp lý từ luatmoitruong.vn ngay bây giờ?\nQuá trình này có thể mất từ vài giây đến một phút.'
    )
  )
    return;

  isCrawling.value = true;
  crawlerMessage.value =
    'Hệ thống đang kết nối danh mục nguồn văn bản pháp lý, đối chiếu thời gian cập nhật và kiểm tra hiệu lực văn bản...';
  crawlerStatusType.value = 'info';

  try {
    const res = await apiFetch(API.CRAWLER_RUN, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      crawlerMessage.value = data.message;
      crawlerStatusType.value = 'success';
      lastCrawlStats.value = data.stats || data;
      await fetchCrawlHistory();
      await fetchLaws();
    } else {
      crawlerMessage.value = data.error || 'Quá trình quét cập nhật gặp lỗi.';
      crawlerStatusType.value = 'error';
    }
  } catch (err) {
    crawlerMessage.value = 'Không thể kết nối đến máy chủ.';
    crawlerStatusType.value = 'error';
  } finally {
    isCrawling.value = false;
  }
};

const fetchAuditLogs = async () => {
  auditLoading.value = true;
  try {
    const params = new URLSearchParams({
      scope: auditScope.value || 'all',
      limit: '150',
    });
    if (auditSearch.value.trim()) {
      params.set('search', auditSearch.value.trim());
    }
    const res = await apiFetch(`/api/admin/audit-logs?${params.toString()}`, {
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      auditLogs.value = Array.isArray(data.logs) ? data.logs : [];
    }
  } catch (err) {
    logger.error('Lỗi tải nhật ký truy vết dữ liệu:', err);
  } finally {
    auditLoading.value = false;
  }
};

const switchSubpage = (subpage) => {
  currentSubpage.value = subpage;
  if (subpage === 'users') fetchUsers();
  else if (subpage === 'projects') {
    fetchAdminIndustriesMeta();
    fetchAllProjects();
  } else if (subpage === 'laws') fetchLaws();
  else if (subpage === 'rules') {
    fetchRuleVerificationCenter();
  } else if (subpage === 'crawler') {
    fetchCrawlerSettings();
    fetchCrawlHistory();
  } else if (subpage === 'audit') {
    fetchAuditLogs();
  }
};

// Thao tác quản lý nhân viên
const openAddUserModal = () => {
  isUserEdit.value = false;
  userForm.value = { id: '', username: '', fullName: '', password: '', role: 'staff' };
  userModalError.value = '';
  showUserModal.value = true;
};

const openEditUserModal = (user) => {
  isUserEdit.value = true;
  userForm.value = {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    password: '',
    role: user.role,
  };
  userModalError.value = '';
  showUserModal.value = true;
};

const handleUserSubmit = async () => {
  if (userSubmitting.value) return;
  userModalError.value = '';
  const isEdit = isUserEdit.value;
  const errs = {};
  const uErr = validateRequired(userForm.value.username, 'tên đăng nhập');
  if (uErr) errs.username = uErr;
  else if (userForm.value.username.trim().length < 3)
    errs.username = 'Tên đăng nhập phải có ít nhất 3 ký tự.';

  const fnErr = validateRequired(userForm.value.fullName, 'họ và tên');
  if (fnErr) errs.fullName = fnErr;

  if (!isEdit) {
    const pwErr = validateRequired(userForm.value.password, 'mật khẩu');
    if (pwErr) errs.password = pwErr;
    else if (userForm.value.password.trim().length < 4)
      errs.password = 'Mật khẩu phải có ít nhất 4 ký tự.';
  } else if (
    userForm.value.password &&
    userForm.value.password.trim() !== '' &&
    userForm.value.password.trim().length < 4
  ) {
    errs.password = 'Mật khẩu mới phải có ít nhất 4 ký tự.';
  }

  if (!['staff', 'admin'].includes(userForm.value.role)) {
    errs.role = 'Vui lòng chọn vai trò hợp lệ.';
  }

  userFieldErrors.value = errs;
  if (Object.keys(errs).length > 0) {
    userModalError.value = 'Vui lòng kiểm tra các trường được đánh dấu đỏ.';
    await nextTick();
    scrollToFirstError(userFormRef.value);
    return;
  }

  const url = isEdit ? `/api/admin/users/${userForm.value.id}` : API.ADMIN_USERS;
  const method = isEdit ? 'PUT' : 'POST';
  const payload = {
    username: userForm.value.username.trim(),
    fullName: userForm.value.fullName.trim(),
    role: userForm.value.role,
  };
  if (userForm.value.password && userForm.value.password.trim() !== '') {
    payload.password = userForm.value.password;
  }

  userSubmitting.value = true;
  try {
    const res = await apiFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      showUserModal.value = false;
      userFieldErrors.value = {};
      fetchUsers();
      showAdminNotice(data.message || 'Đã lưu tài khoản thành công.', 'success');
    } else {
      const parsed = await parseApiErrorResponse(res, 'Có lỗi xảy ra khi lưu tài khoản.');
      if (Object.keys(parsed.fieldErrors).length > 0) {
        userFieldErrors.value = { ...userFieldErrors.value, ...parsed.fieldErrors };
        await nextTick();
        scrollToFirstError(userFormRef.value);
      }
      userModalError.value = parsed.message;
    }
  } catch (err) {
    logger.error('Lỗi lưu biểu mẫu nhân viên:', err);
    userModalError.value = 'Không thể kết nối đến máy chủ.';
  } finally {
    userSubmitting.value = false;
  }
};

const handleDeleteUser = async (id, username) => {
  if (props.currentUser && props.currentUser.id === id) {
    showAdminNotice('Bạn không thể tự xóa tài khoản của chính mình.', 'error');
    return;
  }
  if (
    !confirm(
      `Bạn có chắc chắn muốn xóa tài khoản nhân viên "${username}" không?\nHành động này không thể hoàn tác!`
    )
  ) {
    return;
  }

  try {
    const res = await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      fetchUsers();
      showAdminNotice(data.message || 'Đã xóa tài khoản nhân viên.', 'success');
    } else {
      const parsed = await parseApiErrorResponse(res, 'Không thể xóa tài khoản!');
      showAdminNotice(parsed.message, 'error');
    }
  } catch (err) {
    logger.error('Lỗi xóa nhân viên:', err);
    showAdminNotice('Mất kết nối máy chủ khi xóa tài khoản.', 'error');
  }
};

// Thao tác quản lý dự án & xác minh yếu tố nhạy cảm
const getProjectSensitiveMeta = (p) => {
  const raw = String(
    p?.sensitive_verification_status || p?.classification_result?.sensitiveVerificationStatus || ''
  )
    .trim()
    .toLowerCase();
  if (raw === 'da_xac_minh' || raw === 'verified') {
    return { label: SENSITIVE_STATUS_LABELS.VERIFIED, cls: 'valid' };
  }
  if (raw === 'tu_choi' || raw === 'rejected') {
    return { label: SENSITIVE_STATUS_LABELS.REJECTED, cls: 'expired' };
  }
  if (
    raw === 'cho_xac_minh' ||
    raw === 'pending_verification' ||
    raw === 'pending_server_verification' ||
    raw === 'unverified'
  ) {
    return { label: SENSITIVE_STATUS_LABELS.PENDING_VERIFICATION, cls: 'amended' };
  }
  return { label: SENSITIVE_STATUS_LABELS.NOT_REQUIRED, cls: '' };
};

const openSensitiveVerifyModal = (project) => {
  sensitiveModalProject.value = project;
  sensitiveEvidenceRef.value =
    project.sensitive_evidence_ref || project.form_data?.sensitiveDetails?.evidenceRef || '';
  sensitiveNote.value = project.sensitive_verification_note || '';
  sensitiveModalError.value = '';
  showSensitiveModal.value = true;
};

const submitSensitiveVerification = async (status) => {
  if (!sensitiveModalProject.value || sensitiveSubmitting.value) return;
  sensitiveModalError.value = '';
  const errs = {};
  if (status === 'VERIFIED' && !sensitiveEvidenceRef.value.trim()) {
    errs.evidenceRef =
      'Vui lòng nhập số hiệu tài liệu hoặc văn bản chứng cứ trước khi xác minh hợp lệ.';
  }
  if (status === 'REJECTED' && !sensitiveNote.value.trim()) {
    errs.note = 'Vui lòng nhập lý do từ chối xác minh.';
  }
  sensitiveFieldErrors.value = errs;
  if (Object.keys(errs).length > 0) {
    sensitiveModalError.value = errs.evidenceRef || errs.note;
    return;
  }

  sensitiveSubmitting.value = true;
  try {
    const res = await apiFetch(projectSensitiveVerification(sensitiveModalProject.value.id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verificationStatus: status,
        evidenceRef: sensitiveEvidenceRef.value.trim() || null,
        verificationNote: sensitiveNote.value.trim() || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      sensitiveModalError.value =
        data.error || 'Không thể cập nhật trạng thái xác minh yếu tố nhạy cảm!';
      return;
    }
    showSensitiveModal.value = false;
    sensitiveFieldErrors.value = {};
    await fetchAllProjects();
    showAdminNotice(data.message || 'Đã cập nhật kết quả xác minh yếu tố nhạy cảm!', 'success');
  } catch (err) {
    sensitiveModalError.value = err.message || 'Lỗi kết nối máy chủ!';
  } finally {
    sensitiveSubmitting.value = false;
  }
};

const handleDeleteProject = async (id, name) => {
  if (
    !confirm(
      `Bạn có chắc chắn muốn XÓA dự án "${name}" của nhân viên không?\nHành động này không thể hoàn tác!`
    )
  ) {
    return;
  }
  try {
    const res = await apiFetch(`/api/admin/projects/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      fetchAllProjects();
      showAdminNotice(data.message || 'Đã xóa dự án.', 'success');
    } else {
      const parsed = await parseApiErrorResponse(res, 'Lỗi khi xóa dự án!');
      showAdminNotice(parsed.message, 'error');
    }
  } catch (err) {
    logger.error('Lỗi xóa dự án:', err);
    showAdminNotice('Mất kết nối máy chủ khi xóa dự án.', 'error');
  }
};

// Thao tác quản lý văn bản pháp luật
const openAddLawModal = () => {
  isLawEdit.value = false;
  originalLawProvisions.value = [];
  lawFieldErrors.value = {};
  lawForm.value = {
    id: '',
    type: 'luat',
    year: new Date().getFullYear(),
    sortDate: '',
    so: '',
    status: 'con_hieu_luc',
    ten: '',
    hieuluc: '',
    mo_ta: '',
    dieu_khoang_text: '',
    note: '',
    link: '',
  };
  lawModalError.value = '';
  showLawModal.value = true;
};

const openEditLawModal = (law) => {
  isLawEdit.value = true;
  lawFieldErrors.value = {};
  originalLawProvisions.value = Array.isArray(law.dieu_khoang) ? law.dieu_khoang : [];
  lawForm.value = {
    id: law.id,
    type: law.type,
    year: law.year,
    sortDate: law.sortDate || '',
    so: law.so,
    status: law.status || 'con_hieu_luc',
    ten: law.ten,
    hieuluc: law.hieuluc || '',
    mo_ta: law.mo_ta || '',
    dieu_khoang_text: Array.isArray(law.dieu_khoang)
      ? law.dieu_khoang
          .map((d) => (typeof d === 'object' && d.tieu_de ? d.tieu_de : String(d)))
          .join('\n')
      : '',
    note: law.note || '',
    link: law.link || '',
  };
  lawModalError.value = '';
  showLawModal.value = true;
};

const handleLawSubmit = async () => {
  if (lawSubmitting.value) return;
  lawModalError.value = '';
  const isEdit = isLawEdit.value;
  const errs = {};
  if (!isEdit) {
    const idErr = validateRequired(lawForm.value.id, 'mã văn bản');
    if (idErr) errs.id = idErr;
  }
  const typeErr = validateSelectRequired(lawForm.value.type, 'loại văn bản pháp lý');
  if (typeErr) errs.type = typeErr;
  const yearErr = validateNumber(lawForm.value.year, {
    min: 1990,
    max: 2100,
    integer: true,
    required: true,
    label: 'Năm ban hành',
  });
  if (yearErr) errs.year = yearErr;
  const sortDateErr = validateDateIso(lawForm.value.sortDate, {
    required: false,
    label: 'Ngày sắp xếp',
  });
  if (sortDateErr) errs.sortDate = sortDateErr;
  const soErr = validateRequired(lawForm.value.so, 'số hiệu văn bản');
  if (soErr) errs.so = soErr;
  const tenErr = validateRequired(lawForm.value.ten, 'tên văn bản');
  if (tenErr) errs.ten = tenErr;
  const linkErr = validateHttpUrl(lawForm.value.link, {
    required: false,
    label: 'Đường dẫn tài liệu gốc',
  });
  if (linkErr) errs.link = linkErr;

  lawFieldErrors.value = errs;
  if (Object.keys(errs).length > 0) {
    lawModalError.value = 'Vui lòng kiểm tra các trường được đánh dấu đỏ.';
    await nextTick();
    scrollToFirstError(lawFormRef.value);
    return;
  }

  const url = isEdit ? `/api/laws/${lawForm.value.id}` : API.LAWS;
  const method = isEdit ? 'PUT' : 'POST';

  // Bảo toàn nguyên vẹn `noi_dung` của các điều khoản cũ khi chỉnh sửa metadata văn bản
  const origByTitle = new Map();
  for (const orig of originalLawProvisions.value) {
    if (orig && typeof orig === 'object' && orig.tieu_de) {
      origByTitle.set(String(orig.tieu_de).trim(), orig);
    }
  }
  const dieu_khoang = lawForm.value.dieu_khoang_text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line, idx) => {
      const matched = origByTitle.get(line);
      if (matched) return { tieu_de: line, noi_dung: matched.noi_dung || '' };
      const atIdx = originalLawProvisions.value[idx];
      if (isEdit && atIdx && typeof atIdx === 'object' && atIdx.noi_dung) {
        return { tieu_de: line, noi_dung: atIdx.noi_dung };
      }
      return { tieu_de: line, noi_dung: '' };
    });

  const payload = {
    id: lawForm.value.id.trim(),
    type: lawForm.value.type,
    year: parseInt(lawForm.value.year, 10),
    sortDate: lawForm.value.sortDate ? lawForm.value.sortDate.trim() : null,
    so: lawForm.value.so.trim(),
    ten: lawForm.value.ten.trim(),
    hieuluc: lawForm.value.hieuluc ? lawForm.value.hieuluc.trim() : null,
    status: lawForm.value.status,
    mo_ta: lawForm.value.mo_ta ? lawForm.value.mo_ta.trim() : null,
    dieu_khoang,
    note: lawForm.value.note ? lawForm.value.note.trim() : null,
    link: lawForm.value.link ? lawForm.value.link.trim() : null,
  };

  lawSubmitting.value = true;
  try {
    const res = await apiFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      showLawModal.value = false;
      lawFieldErrors.value = {};
      fetchLaws();
      showAdminNotice(data.message || 'Đã lưu văn bản pháp lý thành công.', 'success');
    } else {
      const parsed = await parseApiErrorResponse(res, 'Có lỗi xảy ra khi lưu văn bản.');
      if (Object.keys(parsed.fieldErrors).length > 0) {
        lawFieldErrors.value = { ...lawFieldErrors.value, ...parsed.fieldErrors };
        await nextTick();
        scrollToFirstError(lawFormRef.value);
      }
      lawModalError.value = parsed.message;
    }
  } catch (err) {
    logger.error('Lỗi lưu văn bản:', err);
    lawModalError.value = 'Không thể kết nối đến máy chủ.';
  } finally {
    lawSubmitting.value = false;
  }
};

const handleDeleteLaw = async (id, so) => {
  if (
    !confirm(
      `Bạn có chắc chắn muốn XÓA quy chuẩn/văn bản "${so}" không?\nHành động này sẽ xóa vĩnh viễn dữ liệu trong cơ sở dữ liệu!`
    )
  ) {
    return;
  }
  try {
    const res = await apiFetch(`/api/laws/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      fetchLaws();
      showAdminNotice(data.message || 'Đã xóa văn bản pháp lý.', 'success');
    } else {
      const parsed = await parseApiErrorResponse(res, 'Lỗi khi xóa quy chuẩn!');
      showAdminNotice(parsed.message, 'error');
    }
  } catch (err) {
    logger.error('Lỗi xóa văn bản:', err);
    showAdminNotice('Mất kết nối máy chủ khi xóa văn bản.', 'error');
  }
};

// 6. Theo dõi điều hướng trang con từ bên ngoài và khởi tạo khi gắn kết (onMounted)
watch(
  () => props.initialSubpage,
  (sub) => {
    if (sub && ['users', 'projects', 'laws', 'rules', 'crawler', 'audit'].includes(sub)) {
      switchSubpage(sub);
      emit('subpage-applied');
    }
  }
);

onMounted(() => {
  fetchUsers();
  fetchAdminIndustriesMeta();
  fetchModerationOverview();
  if (
    props.initialSubpage &&
    ['users', 'projects', 'laws', 'rules', 'crawler', 'audit'].includes(props.initialSubpage)
  ) {
    switchSubpage(props.initialSubpage);
    emit('subpage-applied');
  }
});
</script>

<template>
  <div id="admin" class="page container fade-up">
    <!-- Tiêu đề trang -->
    <div class="page-header">
      <div>
        <h2 class="section-head">Bảng Điều khiển Quản trị Hệ thống</h2>
        <p class="section-desc">
          Quản lý phân quyền tài khoản nhân sự, giám sát danh mục dự án toàn hệ thống, cập nhật cơ
          sở dữ liệu văn bản pháp lý và đồng bộ tự động.
        </p>
      </div>
    </div>

    <div
      v-if="adminNotice"
      class="form-status-banner"
      :class="
        adminNotice.type === 'error' ? 'form-status-banner--error' : 'form-status-banner--success'
      "
      style="margin-bottom: 14px"
      role="status"
    >
      <span>{{ adminNotice.message }}</span>
      <button
        type="button"
        style="background: none; border: none; cursor: pointer; color: inherit; font-weight: 700"
        aria-label="Đóng thông báo"
        @click="adminNotice = null"
      >
        ×
      </button>
    </div>

    <!-- Các thẻ điều hướng ngang gọn, vừa khít không thanh kéo -->
    <div class="admin-tabs-bar">
      <button
        type="button"
        class="admin-tab-btn"
        :class="{ active: currentSubpage === 'users' }"
        @click="switchSubpage('users')"
      >
        <i class="ti ti-users"></i>
        <span>Quản lý Nhân viên</span>
      </button>
      <button
        type="button"
        class="admin-tab-btn"
        :class="{ active: currentSubpage === 'projects' }"
        @click="switchSubpage('projects')"
      >
        <i class="ti ti-folders"></i>
        <span>Dự án toàn hệ thống</span>
      </button>
      <button
        type="button"
        class="admin-tab-btn"
        :class="{ active: currentSubpage === 'laws' }"
        @click="switchSubpage('laws')"
      >
        <i class="ti ti-scale"></i>
        <span>Văn bản &amp; Quy chuẩn</span>
      </button>
      <button
        type="button"
        class="admin-tab-btn"
        :class="{ active: currentSubpage === 'rules' }"
        @click="switchSubpage('rules')"
      >
        <i class="ti ti-shield-check"></i>
        <span>Kiểm duyệt dữ liệu pháp lý</span>
      </button>
      <button
        type="button"
        class="admin-tab-btn"
        :class="{ active: currentSubpage === 'crawler' }"
        @click="switchSubpage('crawler')"
      >
        <i class="ti ti-refresh"></i>
        <span>Đồng bộ dữ liệu pháp lý</span>
      </button>
      <button
        type="button"
        class="admin-tab-btn"
        :class="{ active: currentSubpage === 'audit' }"
        @click="switchSubpage('audit')"
      >
        <i class="ti ti-history"></i>
        <span>Truy vết dữ liệu</span>
      </button>
    </div>

    <!-- Vùng nội dung -->
    <div class="admin-content">
      <AdminUsersPanel
        v-if="currentSubpage === 'users'"
        :users="users"
        :paginated-users="paginatedUsers"
        :current-user="currentUser"
        :user-current-page="userCurrentPage"
        :user-page-size="userPageSize"
        :user-total-pages="userTotalPages"
        @add-user="openAddUserModal"
        @edit-user="openEditUserModal"
        @delete-user="handleDeleteUser"
        @update:user-page="userCurrentPage = $event"
        @update:user-page-size="userPageSize = $event"
      />

      <AdminProjectsPanel
        v-if="currentSubpage === 'projects'"
        :projects="projects"
        :paginated-projects="paginatedProjects"
        :industries-meta="industriesMeta"
        :get-project-sensitive-meta="getProjectSensitiveMeta"
        :project-current-page="projectCurrentPage"
        :project-page-size="projectPageSize"
        :project-total-pages="projectTotalPages"
        @verify-sensitive="openSensitiveVerifyModal"
        @delete-project="handleDeleteProject"
        @update:project-page="projectCurrentPage = $event"
        @update:project-page-size="projectPageSize = $event"
      />

      <AdminLawsPanel
        v-if="currentSubpage === 'laws'"
        :laws="laws"
        :filtered-laws="filteredLaws"
        :paginated-laws="paginatedLaws"
        :law-search-query="lawSearchQuery"
        :law-filter-type="lawFilterType"
        :get-law-type-label="getLawTypeLabel"
        :law-current-page="lawCurrentPage"
        :law-page-size="lawPageSize"
        :law-total-pages="lawTotalPages"
        @add-law="openAddLawModal"
        @edit-law="openEditLawModal"
        @delete-law="handleDeleteLaw"
        @update:law-search-query="lawSearchQuery = $event"
        @update:law-filter-type="lawFilterType = $event"
        @update:law-page="lawCurrentPage = $event"
        @update:law-page-size="lawPageSize = $event"
      />

      <AdminCrawlerPanel
        v-if="currentSubpage === 'crawler'"
        :is-crawling="isCrawling"
        :crawler-message="crawlerMessage"
        :crawler-status-type="crawlerStatusType"
        :last-crawl-stats="lastCrawlStats"
        :crawl-history="crawlHistory"
        :get-history-action-class="getHistoryActionClass"
        :get-history-action-label="getHistoryActionLabel"
        @trigger-crawl="triggerCrawlNow"
      />

      <AdminRulesModerationPanel
        v-if="currentSubpage === 'rules'"
        :rules-feedback-error="rulesFeedbackError"
        :rules-feedback="rulesFeedback"
        :law-impacts="lawImpacts"
        :pending-impacts-count="pendingImpactsCount"
        :impact-notes="impactNotes"
        :transitional-form="transitionalForm"
        :get-admin-status-label="getAdminStatusLabel"
        @stats-updated="
          (n) => {
            if (moderationOverview.stats) moderationOverview.stats.totalPendingCount = n;
          }
        "
        @update:impact-note="
          (id, val) => {
            impactNotes[id] = val;
          }
        "
        @resolve-impact="resolveImpactAction"
        @update:transitional-field="
          (key, val) => {
            transitionalForm[key] = val;
          }
        "
        @submit-transitional="submitTransitionalQcvn"
      />

      <AdminAuditPanel
        v-if="currentSubpage === 'audit'"
        :audit-scope="auditScope"
        :audit-search="auditSearch"
        :audit-loading="auditLoading"
        :audit-logs="auditLogs"
        :expanded-audit-uid="expandedAuditUid"
        :format-audit-date-time="formatAuditDateTime"
        :get-audit-category-badge-class="getAuditCategoryBadgeClass"
        :get-audit-source-label="getAuditSourceLabel"
        :format-audit-details-for-user="formatAuditDetailsForUser"
        @update:audit-scope="auditScope = $event"
        @update:audit-search="auditSearch = $event"
        @refresh-audit="fetchAuditLogs"
        @toggle-audit-detail="toggleAuditDetail"
      />
    </div>

    <!-- Hộp thoại thêm/sửa nhân viên -->
    <div v-if="showUserModal" class="modal-overlay" @click.self="showUserModal = false">
      <div class="modal-card fade-up" style="width: 440px">
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 1px solid var(--border);
          "
        >
          <h3 style="font-size: 16px; font-weight: 600; color: var(--text); margin: 0">
            {{
              isUserEdit
                ? `Chỉnh sửa nhân viên: ${userForm.username}`
                : 'Thêm tài khoản nhân viên mới'
            }}
          </h3>
          <button type="button" class="drawer-close-btn" @click="showUserModal = false">
            <i class="ti ti-x"></i>
          </button>
        </div>
        <form id="user-form" ref="userFormRef" novalidate @submit.prevent="handleUserSubmit">
          <div class="form-group">
            <label class="form-label">Tên đăng nhập *</label>
            <input
              v-model="userForm.username"
              type="text"
              :class="{ 'is-invalid': Boolean(userFieldErrors.username) }"
              placeholder="Nhập tên đăng nhập..."
              :disabled="isUserEdit"
              @input="userFieldErrors.username = ''"
            />
            <div v-if="userFieldErrors.username" class="field-error" data-field-error="true">
              {{ userFieldErrors.username }}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Họ và tên *</label>
            <input
              v-model="userForm.fullName"
              type="text"
              :class="{ 'is-invalid': Boolean(userFieldErrors.fullName) }"
              placeholder="Nhập họ và tên đầy đủ..."
              @input="userFieldErrors.fullName = ''"
            />
            <div v-if="userFieldErrors.fullName" class="field-error" data-field-error="true">
              {{ userFieldErrors.fullName }}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Mật khẩu <span v-if="!isUserEdit">*</span></label>
            <input
              v-model="userForm.password"
              type="password"
              :class="{ 'is-invalid': Boolean(userFieldErrors.password) }"
              :placeholder="isUserEdit ? 'Để trống nếu giữ nguyên mật khẩu cũ' : 'Nhập mật khẩu...'"
              @input="userFieldErrors.password = ''"
            />
            <div v-if="userFieldErrors.password" class="field-error" data-field-error="true">
              {{ userFieldErrors.password }}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Vai trò hệ thống *</label>
            <select
              v-model="userForm.role"
              :class="{ 'is-invalid': Boolean(userFieldErrors.role) }"
              @change="userFieldErrors.role = ''"
            >
              <option value="staff">Chuyên viên</option>
              <option value="admin">Quản trị viên</option>
            </select>
            <div v-if="userFieldErrors.role" class="field-error" data-field-error="true">
              {{ userFieldErrors.role }}
            </div>
          </div>
          <div v-if="userModalError" class="form-error-summary" style="margin-bottom: 12px">
            {{ userModalError }}
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px">
            <button
              type="button"
              class="btn-secondary"
              :disabled="userSubmitting"
              @click="showUserModal = false"
            >
              Hủy
            </button>
            <button type="submit" class="btn-primary" :disabled="userSubmitting">
              <i class="ti ti-device-floppy"></i>
              <span>{{ userSubmitting ? 'Đang lưu...' : 'Lưu thông tin' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Hộp thoại xác minh yếu tố nhạy cảm môi trường của dự án -->
    <div
      v-if="showSensitiveModal && sensitiveModalProject"
      class="modal-overlay"
      @click.self="showSensitiveModal = false"
    >
      <div class="modal-card fade-up" style="width: 520px; max-height: 90vh; overflow-y: auto">
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 14px;
            padding-bottom: 12px;
            border-bottom: 1px solid var(--border);
          "
        >
          <h3 style="font-size: 16px; font-weight: 600; color: var(--text); margin: 0">
            Xác minh yếu tố nhạy cảm: {{ sensitiveModalProject.name }}
          </h3>
          <button type="button" class="drawer-close-btn" @click="showSensitiveModal = false">
            <i class="ti ti-x"></i>
          </button>
        </div>

        <div
          style="
            padding: 12px 14px;
            background: var(--bg);
            border: 1px solid var(--border);
            border-radius: var(--radius);
            font-size: 12.5px;
            color: var(--text2);
            margin-bottom: 14px;
            display: flex;
            flex-direction: column;
            gap: 5px;
          "
        >
          <div>
            <strong>Trạng thái hiện tại:</strong>
            {{ getProjectSensitiveMeta(sensitiveModalProject).label }}
          </div>
          <div>
            <strong>Vùng lõi bảo tồn khai báo:</strong>
            {{
              sensitiveModalProject.sensitive_declared_details?.inCoreProtectedZone ||
              sensitiveModalProject.form_data?.sensitiveDetails?.inCoreProtectedZone
                ? 'Có nằm trong vùng lõi / phân khu bảo vệ nghiêm ngặt'
                : 'Không khai báo'
            }}
          </div>
          <div>
            <strong>Diện tích chuyển đổi đất lúa 2 vụ:</strong>
            {{
              sensitiveModalProject.sensitive_declared_details?.riceLandAreaHa ??
              sensitiveModalProject.form_data?.sensitiveDetails?.riceLandAreaHa ??
              0
            }}
            ha · <strong>Đất rừng:</strong>
            {{
              sensitiveModalProject.sensitive_declared_details?.forestLandAreaHa ??
              sensitiveModalProject.form_data?.sensitiveDetails?.forestLandAreaHa ??
              0
            }}
            ha
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Số hiệu tài liệu / văn bản chứng cứ đã thẩm tra</label>
          <input
            v-model="sensitiveEvidenceRef"
            type="text"
            placeholder="VD: Trích lục bản đồ địa chính số 18/TL-TNMT..."
          />
        </div>

        <div class="form-group">
          <label class="form-label">Ghi chú xác minh của Quản trị viên</label>
          <textarea
            v-model="sensitiveNote"
            rows="3"
            placeholder="Nhập nhận xét đối chiếu ranh giới PostGIS và hồ sơ chứng minh..."
          ></textarea>
        </div>

        <div
          v-if="sensitiveModalError"
          style="
            color: var(--red);
            background: var(--red-bg);
            padding: 8px 12px;
            border-radius: var(--radius);
            font-size: 12.5px;
            margin-bottom: 12px;
          "
        >
          {{ sensitiveModalError }}
        </div>

        <div
          style="
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            margin-top: 16px;
            flex-wrap: wrap;
          "
        >
          <button
            type="button"
            class="btn-secondary"
            :disabled="sensitiveSubmitting"
            @click="showSensitiveModal = false"
          >
            Đóng
          </button>
          <button
            type="button"
            class="btn-action-delete"
            :disabled="sensitiveSubmitting"
            @click="submitSensitiveVerification('REJECTED')"
          >
            <i class="ti ti-circle-x"></i>
            <span>Từ chối xác minh</span>
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="sensitiveSubmitting"
            @click="submitSensitiveVerification('VERIFIED')"
          >
            <i class="ti ti-circle-check"></i>
            <span>Xác minh hợp lệ</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Hộp thoại thêm/sửa văn bản pháp lý & quy chuẩn -->
    <div v-if="showLawModal" class="modal-overlay" @click.self="showLawModal = false">
      <div class="modal-card fade-up" style="width: 580px; max-height: 90vh; overflow-y: auto">
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 1px solid var(--border);
          "
        >
          <h3 style="font-size: 16px; font-weight: 600; color: var(--text); margin: 0">
            {{ isLawEdit ? `Cập nhật văn bản: ${lawForm.so}` : 'Thêm văn bản / quy chuẩn mới' }}
          </h3>
          <button type="button" class="drawer-close-btn" @click="showLawModal = false">
            <i class="ti ti-x"></i>
          </button>
        </div>
        <form id="law-form" ref="lawFormRef" novalidate @submit.prevent="handleLawSubmit">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Mã văn bản (ID duy nhất) *</label>
              <input
                v-model="lawForm.id"
                type="text"
                :class="{ 'is-invalid': Boolean(lawFieldErrors.id) }"
                placeholder="VD: luat_bvmt_2020"
                :disabled="isLawEdit"
                @input="lawFieldErrors.id = ''"
              />
              <div v-if="lawFieldErrors.id" class="field-error" data-field-error="true">
                {{ lawFieldErrors.id }}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Loại văn bản *</label>
              <select
                v-model="lawForm.type"
                :class="{ 'is-invalid': Boolean(lawFieldErrors.type) }"
                @change="lawFieldErrors.type = ''"
              >
                <option value="luat">Luật</option>
                <option value="nd">Nghị định</option>
                <option value="vbhn">Văn bản hợp nhất</option>
                <option value="tt">Thông tư</option>
                <option value="qcvn">Quy chuẩn (QCVN)</option>
              </select>
              <div v-if="lawFieldErrors.type" class="field-error" data-field-error="true">
                {{ lawFieldErrors.type }}
              </div>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Năm ban hành *</label>
              <input
                v-model="lawForm.year"
                type="number"
                :class="{ 'is-invalid': Boolean(lawFieldErrors.year) }"
                placeholder="VD: 2026"
                @input="lawFieldErrors.year = ''"
              />
              <div v-if="lawFieldErrors.year" class="field-error" data-field-error="true">
                {{ lawFieldErrors.year }}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Ngày sắp xếp (YYYY-MM-DD)</label>
              <input
                v-model="lawForm.sortDate"
                type="text"
                :class="{ 'is-invalid': Boolean(lawFieldErrors.sortDate) }"
                placeholder="VD: 2026-04-17"
                @input="lawFieldErrors.sortDate = ''"
              />
              <div v-if="lawFieldErrors.sortDate" class="field-error" data-field-error="true">
                {{ lawFieldErrors.sortDate }}
              </div>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Số hiệu *</label>
              <input
                v-model="lawForm.so"
                type="text"
                :class="{ 'is-invalid': Boolean(lawFieldErrors.so) }"
                placeholder="VD: 49/VBHN-BNNMT"
                @input="lawFieldErrors.so = ''"
              />
              <div v-if="lawFieldErrors.so" class="field-error" data-field-error="true">
                {{ lawFieldErrors.so }}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Trạng thái hiệu lực</label>
              <select v-model="lawForm.status">
                <option value="con_hieu_luc">Còn hiệu lực</option>
                <option value="da_sua_doi">Đã sửa đổi</option>
                <option value="het_hieu_luc">Hết hiệu lực</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Tên văn bản *</label>
            <input
              v-model="lawForm.ten"
              type="text"
              :class="{ 'is-invalid': Boolean(lawFieldErrors.ten) }"
              placeholder="Nhập tên đầy đủ của văn bản..."
              @input="lawFieldErrors.ten = ''"
            />
            <div v-if="lawFieldErrors.ten" class="field-error" data-field-error="true">
              {{ lawFieldErrors.ten }}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Ngày có hiệu lực (Hiển thị)</label>
            <input v-model="lawForm.hieuluc" type="text" placeholder="VD: 17/04/2026" />
          </div>
          <div class="form-group">
            <label class="form-label">Mô tả tóm tắt</label>
            <textarea
              v-model="lawForm.mo_ta"
              rows="3"
              placeholder="Nhập mô tả tóm tắt nội dung..."
            ></textarea>
          </div>
          <div class="form-group">
            <label class="form-label"
              >Các điều khoản quan trọng (Mỗi dòng một tiêu đề điều khoản, giữ nguyên nội dung chi
              tiết)</label
            >
            <textarea
              v-model="lawForm.dieu_khoang_text"
              rows="3"
              placeholder="Điều 1...&#13;Điều 2..."
            ></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Ghi chú áp dụng</label>
            <input
              v-model="lawForm.note"
              type="text"
              placeholder="Nhập lưu ý áp dụng (nếu có)..."
            />
          </div>
          <div class="form-group">
            <label class="form-label">Đường dẫn tài liệu gốc</label>
            <input
              v-model="lawForm.link"
              type="text"
              :class="{ 'is-invalid': Boolean(lawFieldErrors.link) }"
              placeholder="VD: https://luatmoitruong.vn/..."
              @input="lawFieldErrors.link = ''"
            />
            <div v-if="lawFieldErrors.link" class="field-error" data-field-error="true">
              {{ lawFieldErrors.link }}
            </div>
          </div>
          <div v-if="lawModalError" class="form-error-summary" style="margin-bottom: 12px">
            {{ lawModalError }}
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px">
            <button
              type="button"
              class="btn-secondary"
              :disabled="lawSubmitting"
              @click="showLawModal = false"
            >
              Hủy
            </button>
            <button type="submit" class="btn-primary" :disabled="lawSubmitting">
              <i class="ti ti-device-floppy"></i>
              <span>{{ lawSubmitting ? 'Đang lưu...' : 'Lưu văn bản' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
