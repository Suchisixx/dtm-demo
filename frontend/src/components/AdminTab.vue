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
import ModerationWorkspace from './moderation/ModerationWorkspace.vue';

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
      <!-- Trang con: người dùng -->
      <div v-if="currentSubpage === 'users'" id="admin-users" class="admin-subpage">
        <div class="admin-section-header">
          <div class="admin-section-title" style="display: flex; align-items: center; gap: 8px">
            <span>Danh sách tài khoản nhân sự</span>
            <span class="chip chip-gray" style="font-size: 12px">{{ users.length }}</span>
          </div>
          <button type="button" class="btn-primary btn-sm" @click="openAddUserModal">
            <i class="ti ti-user-plus"></i>
            <span>Thêm nhân viên</span>
          </button>
        </div>

        <div style="overflow-x: auto">
          <table class="saas-table">
            <thead>
              <tr>
                <th>Tên đăng nhập</th>
                <th>Họ và tên</th>
                <th>Vai trò</th>
                <th>Ngày khởi tạo</th>
                <th style="width: 150px; text-align: right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="users.length === 0">
                <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                  Chưa có tài khoản nào được tạo.
                </td>
              </tr>
              <tr v-for="u in paginatedUsers" :key="u.id">
                <td>
                  <strong style="color: var(--text)">{{ u.username }}</strong>
                </td>
                <td>{{ u.full_name }}</td>
                <td>
                  <span class="chip-status" :class="u.role === 'admin' ? 'valid' : 'amended'">
                    {{ u.role === 'admin' ? 'Quản trị viên' : 'Chuyên viên' }}
                  </span>
                </td>
                <td style="color: var(--text2)">
                  {{ new Date(u.created_at).toLocaleDateString('vi-VN') }}
                </td>
                <td style="text-align: right">
                  <div style="display: flex; gap: 6px; justify-content: flex-end">
                    <button type="button" class="btn-action-edit" @click="openEditUserModal(u)">
                      <i class="ti ti-edit"></i>
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      class="btn-action-delete"
                      :disabled="currentUser && currentUser.id === u.id"
                      @click="handleDeleteUser(u.id, u.username)"
                    >
                      <i class="ti ti-trash"></i>
                      <span>Xóa</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Phân trang người dùng -->
        <div
          v-if="users.length > 0"
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 16px;
            flex-wrap: wrap;
            gap: 12px;
            padding-top: 14px;
            border-top: 1px solid var(--border);
          "
        >
          <div style="font-size: 12.5px; color: var(--text2)">
            Hiển thị <strong>{{ (userCurrentPage - 1) * userPageSize + 1 }}</strong> –
            <strong>{{ Math.min(userCurrentPage * userPageSize, users.length) }}</strong> /
            {{ users.length }} nhân viên
          </div>
          <div style="display: flex; align-items: center; gap: 6px">
            <button
              type="button"
              class="pagination-btn"
              :disabled="userCurrentPage === 1"
              @click="userCurrentPage--"
            >
              ‹
            </button>
            <button
              v-for="pg in userTotalPages"
              :key="pg"
              type="button"
              class="pagination-btn"
              :class="{ active: pg === userCurrentPage }"
              @click="userCurrentPage = pg"
            >
              {{ pg }}
            </button>
            <button
              type="button"
              class="pagination-btn"
              :disabled="userCurrentPage === userTotalPages"
              @click="userCurrentPage++"
            >
              ›
            </button>
          </div>
          <div
            style="
              display: flex;
              align-items: center;
              gap: 8px;
              font-size: 12.5px;
              color: var(--text2);
            "
          >
            <span>Hiển thị:</span>
            <select
              v-model.number="userPageSize"
              style="width: 100px; height: 30px; font-size: 12.5px"
            >
              <option :value="10">10 / trang</option>
              <option :value="20">20 / trang</option>
              <option :value="50">50 / trang</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Trang con: dự án -->
      <div v-if="currentSubpage === 'projects'" id="admin-projects" class="admin-subpage">
        <div class="admin-section-header">
          <div class="admin-section-title" style="display: flex; align-items: center; gap: 8px">
            <span>Quản lý hồ sơ dự án toàn hệ thống</span>
            <span class="chip chip-gray" style="font-size: 12px">{{ projects.length }}</span>
          </div>
        </div>
        <div style="overflow-x: auto">
          <table class="saas-table">
            <thead>
              <tr>
                <th>Tên dự án</th>
                <th>Chuyên viên phụ trách</th>
                <th>Ngành nghề</th>
                <th>Xác minh nhạy cảm</th>
                <th>Thời gian tạo</th>
                <th style="width: 220px; text-align: right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="projects.length === 0">
                <td colspan="6" style="text-align: center; color: var(--text3); padding: 32px">
                  Chưa có dự án nào trên hệ thống.
                </td>
              </tr>
              <tr v-for="p in paginatedProjects" :key="p.id">
                <td>
                  <strong style="color: var(--text)">{{ p.name }}</strong>
                  <div
                    v-if="p.classification_result?.nhom"
                    style="font-size: 11.5px; color: var(--text3); margin-top: 2px"
                  >
                    {{ p.classification_result.nhom }} · {{ p.classification_result.hs || '—' }}
                  </div>
                </td>
                <td style="color: var(--text2)">{{ p.owner_name }} ({{ p.owner_username }})</td>
                <td>
                  <span class="chip chip-gray">
                    {{
                      industriesMeta[p.form_data?.nganh]?.displayName ||
                      industriesMeta[p.form_data?.nganh]?.name ||
                      p.form_data?.nganh ||
                      'Chưa xác định'
                    }}
                  </span>
                </td>
                <td>
                  <span
                    v-if="getProjectSensitiveMeta(p).cls"
                    class="chip-status"
                    :class="getProjectSensitiveMeta(p).cls"
                  >
                    {{ getProjectSensitiveMeta(p).label }}
                  </span>
                  <span v-else style="font-size: 12px; color: var(--text3)">{{
                    getProjectSensitiveMeta(p).label
                  }}</span>
                </td>
                <td style="color: var(--text2)">
                  {{ new Date(p.created_at).toLocaleString('vi-VN') }}
                </td>
                <td style="text-align: right">
                  <div style="display: flex; gap: 6px; justify-content: flex-end">
                    <button
                      type="button"
                      class="btn-action-edit"
                      @click="openSensitiveVerifyModal(p)"
                    >
                      <i class="ti ti-map-pin-check"></i>
                      <span>Xác minh nhạy cảm</span>
                    </button>
                    <button
                      type="button"
                      class="btn-action-delete"
                      @click="handleDeleteProject(p.id, p.name)"
                    >
                      <i class="ti ti-trash"></i>
                      <span>Xóa</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Phân trang dự án -->
        <div
          v-if="projects.length > 0"
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 16px;
            flex-wrap: wrap;
            gap: 12px;
            padding-top: 14px;
            border-top: 1px solid var(--border);
          "
        >
          <div style="font-size: 12.5px; color: var(--text2)">
            Hiển thị <strong>{{ (projectCurrentPage - 1) * projectPageSize + 1 }}</strong> –
            <strong>{{ Math.min(projectCurrentPage * projectPageSize, projects.length) }}</strong> /
            {{ projects.length }} dự án
          </div>
          <div style="display: flex; align-items: center; gap: 6px">
            <button
              type="button"
              class="pagination-btn"
              :disabled="projectCurrentPage === 1"
              @click="projectCurrentPage--"
            >
              ‹
            </button>
            <button
              v-for="pg in projectTotalPages"
              :key="pg"
              type="button"
              class="pagination-btn"
              :class="{ active: pg === projectCurrentPage }"
              @click="projectCurrentPage = pg"
            >
              {{ pg }}
            </button>
            <button
              type="button"
              class="pagination-btn"
              :disabled="projectCurrentPage === projectTotalPages"
              @click="projectCurrentPage++"
            >
              ›
            </button>
          </div>
          <div
            style="
              display: flex;
              align-items: center;
              gap: 8px;
              font-size: 12.5px;
              color: var(--text2);
            "
          >
            <span>Hiển thị:</span>
            <select
              v-model.number="projectPageSize"
              style="width: 100px; height: 30px; font-size: 12.5px"
            >
              <option :value="10">10 / trang</option>
              <option :value="20">20 / trang</option>
              <option :value="50">50 / trang</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Trang con: văn bản -->
      <div v-if="currentSubpage === 'laws'" id="admin-laws" class="admin-subpage">
        <div class="admin-section-header">
          <div class="admin-section-title" style="display: flex; align-items: center; gap: 8px">
            <span>Quản lý cơ sở dữ liệu Văn bản pháp lý &amp; Quy chuẩn</span>
            <span class="chip chip-gray" style="font-size: 12px">{{ laws.length }}</span>
          </div>
          <button type="button" class="btn-primary btn-sm" @click="openAddLawModal">
            <i class="ti ti-plus"></i>
            <span>Thêm văn bản / quy chuẩn</span>
          </button>
        </div>

        <div
          style="
            display: flex;
            gap: 12px;
            margin-bottom: 16px;
            align-items: center;
            flex-wrap: wrap;
          "
        >
          <div style="position: relative; flex: 1; min-width: 240px">
            <i
              class="ti ti-search"
              style="
                position: absolute;
                left: 11px;
                top: 50%;
                transform: translateY(-50%);
                color: var(--text3);
              "
            ></i>
            <input
              v-model="lawSearchQuery"
              type="text"
              placeholder="Tìm theo mã, số hiệu hoặc tên văn bản..."
              style="padding-left: 32px"
            />
          </div>
          <select v-model="lawFilterType" style="width: 200px">
            <option value="all">Tất cả loại văn bản</option>
            <option value="luat">Luật</option>
            <option value="nd">Nghị định</option>
            <option value="vbhn">Văn bản hợp nhất</option>
            <option value="tt">Thông tư</option>
            <option value="qcvn">Quy chuẩn (QCVN)</option>
          </select>
        </div>

        <div style="overflow-x: auto">
          <table class="saas-table">
            <thead>
              <tr>
                <th style="width: 150px">Mã định danh</th>
                <th style="width: 110px">Loại</th>
                <th>Số hiệu &amp; Tên văn bản</th>
                <th style="width: 125px">Trạng thái</th>
                <th style="width: 150px; text-align: right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="filteredLaws.length === 0">
                <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                  Không tìm thấy văn bản phù hợp.
                </td>
              </tr>
              <tr v-for="l in paginatedLaws" :key="l.id">
                <td>
                  <code
                    style="
                      font-size: 12px;
                      color: var(--text2);
                      background: var(--bg);
                      padding: 2px 6px;
                      border-radius: 4px;
                    "
                    >{{ l.id }}</code
                  >
                </td>
                <td>
                  <span class="chip chip-gray">{{ getLawTypeLabel(l.type) }}</span>
                </td>
                <td>
                  <div style="font-weight: 600; color: var(--accent)">{{ l.so }}</div>
                  <div style="font-size: 13px; color: var(--text); margin-top: 2px">
                    {{ l.ten }}
                  </div>
                  <div style="font-size: 11.5px; color: var(--text3); margin-top: 2px">
                    Năm ban hành: {{ l.year }}
                  </div>
                </td>
                <td>
                  <span class="chip-status" :class="l.status">
                    {{
                      l.status === 'con_hieu_luc' || l.status === 'valid'
                        ? 'Hiệu lực'
                        : l.status === 'da_sua_doi' || l.status === 'amended'
                          ? 'Sửa đổi'
                          : 'Hết HL'
                    }}
                  </span>
                </td>
                <td style="text-align: right">
                  <div style="display: flex; gap: 6px; justify-content: flex-end">
                    <button type="button" class="btn-action-edit" @click="openEditLawModal(l)">
                      <i class="ti ti-edit"></i>
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      class="btn-action-delete"
                      @click="handleDeleteLaw(l.id, l.so)"
                    >
                      <i class="ti ti-trash"></i>
                      <span>Xóa</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Phân trang văn bản -->
        <div
          v-if="filteredLaws.length > 0"
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 16px;
            flex-wrap: wrap;
            gap: 12px;
            padding-top: 14px;
            border-top: 1px solid var(--border);
          "
        >
          <div style="font-size: 12.5px; color: var(--text2)">
            Hiển thị <strong>{{ (lawCurrentPage - 1) * lawPageSize + 1 }}</strong> –
            <strong>{{ Math.min(lawCurrentPage * lawPageSize, filteredLaws.length) }}</strong> /
            {{ filteredLaws.length }} văn bản
          </div>
          <div style="display: flex; align-items: center; gap: 6px">
            <button
              type="button"
              class="pagination-btn"
              :disabled="lawCurrentPage === 1"
              @click="lawCurrentPage--"
            >
              ‹
            </button>
            <button
              v-for="pg in lawTotalPages"
              :key="pg"
              type="button"
              class="pagination-btn"
              :class="{ active: pg === lawCurrentPage }"
              @click="lawCurrentPage = pg"
            >
              {{ pg }}
            </button>
            <button
              type="button"
              class="pagination-btn"
              :disabled="lawCurrentPage === lawTotalPages"
              @click="lawCurrentPage++"
            >
              ›
            </button>
          </div>
          <div
            style="
              display: flex;
              align-items: center;
              gap: 8px;
              font-size: 12.5px;
              color: var(--text2);
            "
          >
            <span>Hiển thị:</span>
            <select
              v-model.number="lawPageSize"
              style="width: 100px; height: 30px; font-size: 12.5px"
            >
              <option :value="10">10 / trang</option>
              <option :value="20">20 / trang</option>
              <option :value="50">50 / trang</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Trang con: trình thu thập văn bản -->
      <div v-if="currentSubpage === 'crawler'" id="admin-crawler" class="admin-subpage">
        <div class="admin-section-header">
          <div class="admin-section-title">Đồng bộ cơ sở dữ liệu văn bản pháp lý</div>
        </div>

        <div
          style="
            padding: 20px;
            background: var(--bg);
            border: 1px solid var(--border);
            border-radius: var(--radius-lg);
            margin-bottom: 20px;
          "
        >
          <div
            style="
              font-size: 14.5px;
              font-weight: 600;
              color: var(--text);
              margin-bottom: 6px;
              display: flex;
              align-items: center;
              gap: 8px;
            "
          >
            <i class="ti ti-cloud-download" style="color: var(--accent); font-size: 18px"></i>
            <span>Trình kiểm tra &amp; đồng bộ văn bản pháp lý (luatmoitruong.vn)</span>
          </div>
          <p style="font-size: 13px; color: var(--text2); margin-bottom: 14px; line-height: 1.6">
            Hệ thống vận hành theo cơ chế
            <strong
              >Đồng bộ 2 tầng theo yêu cầu (Chủ động kích hoạt &amp; Quản trị viên kiểm
              duyệt)</strong
            >: Tầng 1 chạy khi Quản trị viên kích hoạt kiểm tra, quét danh mục văn bản từ nguồn pháp
            lý và đối chiếu thời gian cập nhật với bộ nhớ đệm PostgreSQL (bỏ qua nhanh văn bản không
            đổi), đồng thời bóc tách điều khoản và phát hiện văn bản hết hiệu lực. Tầng 2 ghi nhận
            nhật ký biến động, cảnh báo tác động và đề xuất quy tắc chờ duyệt để Quản trị viên rà
            soát, không tự động ghi đè ngưỡng phân loại hay QCVN đang hiệu lực.
          </p>

          <div
            style="
              display: flex;
              align-items: center;
              justify-content: space-between;
              flex-wrap: wrap;
              gap: 14px;
              padding-top: 10px;
              border-top: 1px solid var(--border);
            "
          >
            <div
              style="
                display: inline-flex;
                align-items: center;
                gap: 8px;
                font-size: 13px;
                color: var(--text2);
              "
            >
              <i class="ti ti-hand-click" style="color: var(--accent); font-size: 16px"></i>
              <span
                ><strong>Chế độ vận hành:</strong> Kích hoạt thủ công theo yêu cầu (không chạy lịch
                tự động ngầm)</span
              >
            </div>

            <button
              type="button"
              class="btn-primary"
              :disabled="isCrawling"
              @click="triggerCrawlNow"
            >
              <i class="ti" :class="isCrawling ? 'ti-loader' : 'ti-player-play'"></i>
              <span>{{
                isCrawling ? 'Đang quét & đồng bộ dữ liệu...' : 'Chạy kiểm tra & cập nhật ngay'
              }}</span>
            </button>
          </div>

          <div
            v-if="crawlerMessage"
            style="
              margin-top: 14px;
              padding: 10px 14px;
              border-radius: var(--radius);
              font-size: 13px;
              border: 1px solid;
            "
            :style="{
              backgroundColor:
                crawlerStatusType === 'success'
                  ? 'var(--success-bg)'
                  : crawlerStatusType === 'error'
                    ? 'var(--red-bg)'
                    : 'var(--info-bg)',
              color:
                crawlerStatusType === 'success'
                  ? 'var(--success)'
                  : crawlerStatusType === 'error'
                    ? 'var(--red)'
                    : 'var(--info)',
              borderColor:
                crawlerStatusType === 'success'
                  ? 'var(--success-border)'
                  : crawlerStatusType === 'error'
                    ? 'var(--danger-border)'
                    : 'var(--info-border)',
            }"
          >
            {{ crawlerMessage }}
          </div>
        </div>

        <!-- Bảng thống kê phiên thu thập dữ liệu -->
        <div v-if="lastCrawlStats" class="kpi-grid fade-up" style="margin-bottom: 24px">
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">Tổng liên kết danh mục đã quét</span>
              <div class="kpi-icon"><i class="ti ti-sitemap"></i></div>
            </div>
            <div class="kpi-value">{{ lastCrawlStats.totalSitemapUrls || 0 }}</div>
            <div class="kpi-sub">
              {{ lastCrawlStats.totalMainDocs || 0 }} văn bản gốc ·
              {{ lastCrawlStats.totalSubPages || 0 }} trang điều khoản
            </div>
          </div>

          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">Đã đồng bộ (Bỏ qua không đổi)</span>
              <div class="kpi-icon" style="color: var(--success); background: var(--success-bg)">
                <i class="ti ti-database-check"></i>
              </div>
            </div>
            <div class="kpi-value" style="color: var(--success)">
              {{ lastCrawlStats.skippedExistingCount || 0 }}
            </div>
            <div class="kpi-sub">Khớp dấu thời gian cập nhật trong PostgreSQL</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">Biến động pháp lý ghi nhận</span>
              <div class="kpi-icon" style="color: var(--info); background: var(--info-bg)">
                <i class="ti ti-file-diff"></i>
              </div>
            </div>
            <div class="kpi-value" style="color: var(--info)">
              {{
                (lastCrawlStats.createdCount || 0) +
                (lastCrawlStats.updatedCount || 0) +
                (lastCrawlStats.expiredUpdatedCount || 0)
              }}
            </div>
            <div class="kpi-sub">
              +{{ lastCrawlStats.createdCount || 0 }} mới ·
              {{ lastCrawlStats.updatedCount || 0 }} sửa đổi ·
              {{ lastCrawlStats.expiredUpdatedCount || 0 }} hết HL
            </div>
          </div>

          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">Thời gian thực thi</span>
              <div class="kpi-icon"><i class="ti ti-clock-bolt"></i></div>
            </div>
            <div class="kpi-value">{{ ((lastCrawlStats.durationMs || 0) / 1000).toFixed(2) }}s</div>
            <div class="kpi-sub">
              Bỏ qua {{ lastCrawlStats.skippedExpiredCount || 0 }} văn bản ngoài hệ thống đã hết HL
            </div>
          </div>
        </div>

        <div class="admin-section-header" style="margin-top: 8px">
          <div class="admin-section-title" style="font-size: 15px">
            Nhật ký cập nhật cơ sở dữ liệu pháp lý
          </div>
        </div>

        <div style="overflow-x: auto">
          <table class="saas-table" style="min-width: 650px">
            <thead>
              <tr>
                <th style="width: 165px">Thời gian</th>
                <th style="width: 140px">Mã văn bản</th>
                <th style="width: 125px">Loại thao tác</th>
                <th style="width: 150px">Thực hiện bởi</th>
                <th>Chi tiết thay đổi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="crawlHistory.length === 0">
                <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                  Chưa ghi nhận lịch sử cập nhật nào.
                </td>
              </tr>
              <tr v-for="h in crawlHistory" :key="h.id">
                <td style="color: var(--text2); font-size: 12.5px">
                  {{ new Date(h.updated_at).toLocaleString('vi-VN') }}
                </td>
                <td>
                  <code style="font-size: 12px">{{ h.law_id }}</code>
                </td>
                <td>
                  <span class="chip-status" :class="getHistoryActionClass(h.action)">
                    {{ getHistoryActionLabel(h.action) }}
                  </span>
                </td>
                <td style="font-weight: 500">{{ h.updated_by_name || 'Hệ thống tự động' }}</td>
                <td style="color: var(--text2)">{{ h.description }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Trang con: Kiểm duyệt dữ liệu pháp lý -->
      <div v-if="currentSubpage === 'rules'" class="admin-subpage">
        <ModerationWorkspace
          @stats-updated="
            (n) => {
              if (moderationOverview.stats) moderationOverview.stats.totalPendingCount = n;
            }
          "
        />

        <!-- Công cụ quản trị mở rộng thu gọn (mặc định đóng để giữ giao diện kiểm duyệt tối giản) -->
        <details
          style="
            margin-top: 20px;
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: var(--radius-lg);
            padding: 12px 18px;
          "
        >
          <summary
            style="
              cursor: pointer;
              font-size: 13px;
              font-weight: 600;
              color: var(--text2);
              user-select: none;
            "
          >
            Công cụ chuyên sâu: Nhập bảng QCVN chuyển tiếp (40:2011 / 14:2008) &amp; Cảnh báo tác
            động văn bản
          </summary>
          <div style="margin-top: 14px; display: flex; flex-direction: column; gap: 16px">
            <div v-if="rulesFeedbackError" class="form-status-banner form-status-banner--error">
              {{ rulesFeedbackError }}
            </div>
            <div v-if="rulesFeedback" class="form-status-banner form-status-banner--success">
              {{ rulesFeedback }}
            </div>
            <div v-if="lawImpacts.length > 0">
              <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px">
                Cảnh báo tác động văn bản ({{ pendingImpactsCount }} chờ xử lý)
              </div>
              <div style="display: flex; flex-direction: column; gap: 8px">
                <div
                  v-for="imp in lawImpacts"
                  :key="imp.id"
                  style="
                    padding: 10px 12px;
                    background: var(--bg);
                    border: 1px solid var(--border);
                    border-radius: var(--radius);
                    font-size: 12.5px;
                  "
                >
                  <div
                    style="display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap"
                  >
                    <strong>{{ imp.law_id }}: {{ imp.law_title || imp.target_label }}</strong>
                    <span class="chip chip-gray" style="font-size: 11px">{{
                      getAdminStatusLabel(imp.status)
                    }}</span>
                  </div>
                  <div style="color: var(--text2); margin: 4px 0">{{ imp.impact_reason }}</div>
                  <div
                    v-if="['OPEN', 'dang_mo'].includes(imp.status)"
                    style="display: flex; gap: 8px; margin-top: 6px"
                  >
                    <input
                      v-model="impactNotes[imp.id]"
                      type="text"
                      placeholder="Ghi chú xử lý..."
                      style="flex: 1; height: 32px; font-size: 12px"
                    />
                    <button
                      type="button"
                      class="btn-primary btn-sm"
                      @click="resolveImpactAction(imp.id, 'da_xu_ly')"
                    >
                      Đã xử lý
                    </button>
                    <button
                      type="button"
                      class="btn-secondary btn-sm"
                      @click="resolveImpactAction(imp.id, 'bo_qua')"
                    >
                      Bỏ qua
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px">
                Nhập &amp; Xác nhận Bảng QCVN Chuyển tiếp từ văn bản gốc
              </div>
              <div class="form-grid-2" style="gap: 10px; margin-bottom: 10px">
                <div class="form-group">
                  <label class="form-label">Mã QCVN chuyển tiếp *</label>
                  <select v-model="transitionalForm.id">
                    <option value="qcvn40_2011_a">qcvn40_2011_a (QCVN 40:2011 Cột A)</option>
                    <option value="qcvn40_2011_b">qcvn40_2011_b (QCVN 40:2011 Cột B)</option>
                    <option value="qcvn14_2008_a">qcvn14_2008_a (QCVN 14:2008 Cột A)</option>
                    <option value="qcvn14_2008_b">qcvn14_2008_b (QCVN 14:2008 Cột B)</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Số hiệu chứng từ / Thông tư ban hành *</label>
                  <input
                    v-model="transitionalForm.sourceDocument"
                    type="text"
                    placeholder="VD: Thông tư 47/2011/TT-BTNMT"
                  />
                </div>
                <div class="form-group">
                  <label class="form-label">Tên quy chuẩn *</label>
                  <input
                    v-model="transitionalForm.ten"
                    type="text"
                    placeholder="VD: QCVN 40:2011/BTNMT, Nước thải công nghiệp (Cột B)"
                  />
                </div>
                <div class="form-group">
                  <label class="form-label">Phạm vi áp dụng</label>
                  <input
                    v-model="transitionalForm.apDung"
                    type="text"
                    placeholder="VD: Cơ sở trước 01/09/2025 trong thời hạn chuyển tiếp"
                  />
                </div>
                <div class="form-group">
                  <label class="form-label">Hiệu lực từ</label>
                  <input v-model="transitionalForm.effectiveFrom" type="date" />
                </div>
                <div class="form-group">
                  <label class="form-label">Hết hiệu lực / Kết thúc chuyển tiếp</label>
                  <input v-model="transitionalForm.effectiveTo" type="date" />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label"
                  >Danh sách thông số &amp; giới hạn từ văn bản gốc (định dạng JSON) *</label
                >
                <textarea
                  v-model="transitionalForm.thamSoText"
                  rows="3"
                  style="font-family: monospace; font-size: 12px"
                  placeholder='[{"key":"pH","ten":"pH","don_vi":"-","loai":"range","min":5.5,"max":9,"required":true}]'
                ></textarea>
              </div>
              <button type="button" class="btn-primary btn-sm" @click="submitTransitionalQcvn">
                <i class="ti ti-device-floppy"></i>
                <span>Lưu &amp; Xác nhận Bảng Chuyển tiếp</span>
              </button>
            </div>
          </div>
        </details>
      </div>

      <!-- Trang con: Truy vết dữ liệu (nhat_ky_kiem_toan & lich_su_cap_nhat_van_ban) -->
      <div v-if="currentSubpage === 'audit'" id="admin-audit" class="admin-subpage">
        <div class="admin-section-header">
          <div>
            <div class="admin-section-title">Truy vết thao tác &amp; Sửa đổi văn bản pháp lý</div>
            <div style="font-size: 12.5px; color: var(--text3); margin-top: 2px">
              Tổng hợp từ bảng <code>nhat_ky_kiem_toan</code> và
              <code>lich_su_cap_nhat_van_ban</code>: sửa luật gì, nội dung sửa đổi, thời gian và
              người thực hiện.
            </div>
          </div>
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap">
            <select
              v-model="auditScope"
              style="width: auto; min-width: 190px"
              @change="fetchAuditLogs"
            >
              <option value="all">Tất cả thao tác</option>
              <option value="legal">Văn bản pháp lý &amp; Quy tắc</option>
              <option value="projects">Hồ sơ dự án &amp; Quan trắc</option>
              <option value="system">Tài khoản &amp; Hệ thống</option>
            </select>
            <input
              v-model="auditSearch"
              type="text"
              placeholder="Tìm số hiệu luật, người sửa, nội dung..."
              style="width: 240px"
              @keyup.enter="fetchAuditLogs"
            />
            <button
              type="button"
              class="btn-secondary btn-sm"
              :disabled="auditLoading"
              @click="fetchAuditLogs"
            >
              <i class="ti ti-refresh"></i>
              <span>{{ auditLoading ? 'Đang tải...' : 'Làm mới' }}</span>
            </button>
          </div>
        </div>

        <div class="card" style="padding: 0; overflow: hidden; margin-top: 10px">
          <div
            class="table-wrap"
            style="border: none; border-radius: 0; max-height: 560px; overflow-y: auto"
          >
            <table class="saas-table">
              <thead>
                <tr>
                  <th style="width: 165px">Thời gian</th>
                  <th style="width: 170px">Người thực hiện</th>
                  <th style="width: 190px">Thao tác</th>
                  <th style="width: 180px">Luật / Đối tượng</th>
                  <th>Thông tin sửa đổi / Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="auditLoading && auditLogs.length === 0">
                  <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                    Đang tải nhật ký truy vết...
                  </td>
                </tr>
                <tr v-else-if="auditLogs.length === 0">
                  <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                    Chưa có bản ghi truy vết nào khớp điều kiện lọc.
                  </td>
                </tr>
                <template v-for="item in auditLogs" :key="item.uid">
                  <tr>
                    <td style="font-size: 12px; color: var(--text2); white-space: nowrap">
                      {{ formatAuditDateTime(item.created_at) }}
                    </td>
                    <td>
                      <div style="font-weight: 600; color: var(--text); font-size: 13px">
                        {{ item.actor_name }}
                      </div>
                      <div
                        v-if="item.actor_username"
                        style="font-size: 11.5px; color: var(--text3)"
                      >
                        @{{ item.actor_username }}
                      </div>
                    </td>
                    <td>
                      <span class="chip" :class="getAuditCategoryBadgeClass(item.category)">
                        {{ item.action_label }}
                      </span>
                    </td>
                    <td style="font-weight: 500; color: var(--text)">
                      {{ item.target_label }}
                    </td>
                    <td>
                      <div
                        style="
                          display: flex;
                          justify-content: space-between;
                          align-items: flex-start;
                          gap: 8px;
                        "
                      >
                        <span style="font-size: 12.5px; color: var(--text2); line-height: 1.45">{{
                          item.summary
                        }}</span>
                        <button
                          v-if="item.details && Object.keys(item.details).length > 0"
                          type="button"
                          class="btn-secondary btn-sm"
                          style="padding: 2px 8px; font-size: 11.5px; flex-shrink: 0"
                          @click="toggleAuditDetail(item.uid)"
                        >
                          {{ expandedAuditUid === item.uid ? 'Ẩn' : 'Chi tiết' }}
                        </button>
                      </div>
                      <div
                        v-if="expandedAuditUid === item.uid"
                        style="
                          margin-top: 8px;
                          padding: 10px 12px;
                          background: var(--bg);
                          border: 1px solid var(--border);
                          border-radius: 6px;
                          font-size: 12px;
                          color: var(--text2);
                          display: flex;
                          flex-direction: column;
                          gap: 5px;
                        "
                      >
                        <div>
                          <strong>Nguồn ghi nhận:</strong> {{ getAuditSourceLabel(item.source) }}
                          <span v-if="item.ip_address">
                            · <strong>Địa chỉ IP:</strong> {{ item.ip_address }}</span
                          >
                        </div>
                        <div
                          v-for="(row, rIdx) in formatAuditDetailsForUser(item.details)"
                          :key="rIdx"
                          style="line-height: 1.45"
                        >
                          <strong>{{ row.label }}:</strong> {{ row.value }}
                        </div>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>
      </div>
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
