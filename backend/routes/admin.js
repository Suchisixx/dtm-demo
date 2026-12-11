// Tuyến API quản trị hệ thống: quản lý tài khoản nhân sự, dự án toàn hệ thống và truy vết nhật ký.

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { requireAdmin } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');
const logger = require('../utils/logger');
const { BCRYPT_SALT_ROUNDS, ACTIONS, ROLES } = require('../utils/constants');
const { sendValidationError, isNonEmptyString, parsePositiveInt } = require('../utils/validation');

// 1. Hằng số và hàm bổ trợ định dạng nhật ký truy vết
const AUDIT_ACTION_META = {
  CREATE_LAW: { label: 'Thêm văn bản pháp lý', category: 'legal' },
  UPDATE_LAW: { label: 'Sửa văn bản pháp lý', category: 'legal' },
  DELETE_LAW: { label: 'Xóa văn bản pháp lý', category: 'legal' },
  create: { label: 'Thêm văn bản pháp lý', category: 'legal' },
  update: { label: 'Cập nhật văn bản pháp lý', category: 'legal' },
  expire: { label: 'Hết hiệu lực / Xóa văn bản', category: 'legal' },
  AUTO_CRAWL_CREATE: { label: 'Cập nhật tự động từ nguồn pháp lý (thêm mới)', category: 'legal' },
  AUTO_CRAWL_UPDATE: { label: 'Cập nhật tự động từ nguồn pháp lý', category: 'legal' },
  AUTO_CRAWL_EXPIRE: { label: 'Cập nhật tự động ghi nhận hết hiệu lực', category: 'legal' },
  auto_crawl_insert: { label: 'Cập nhật tự động từ nguồn pháp lý (thêm mới)', category: 'legal' },
  auto_crawl_update: { label: 'Cập nhật tự động từ nguồn pháp lý', category: 'legal' },
  auto_crawl_expire: { label: 'Cập nhật tự động ghi nhận hết hiệu lực', category: 'legal' },
  MANUAL_LEGAL_OVERRIDE: { label: 'Điều chỉnh pháp lý thủ công', category: 'legal' },
  THRESHOLD_CHANGE: { label: 'Thay đổi ngưỡng phân loại', category: 'legal' },
  TRANSITIONAL_RULE_APPLIED: { label: 'Áp dụng quy tắc chuyển tiếp', category: 'legal' },
  UPDATE_RULE: { label: 'Sửa ngưỡng phân loại', category: 'legal' },
  VERIFY_RULE_CATALOG: { label: 'Xác minh quy tắc / QCVN', category: 'legal' },
  APPROVE_RULE_CANDIDATE: { label: 'Duyệt đề xuất quy tắc', category: 'legal' },
  REJECT_RULE_CANDIDATE: { label: 'Từ chối đề xuất quy tắc', category: 'legal' },
  RESOLVE_LAW_IMPACT: { label: 'Xử lý cảnh báo tác động pháp lý', category: 'legal' },
  REVIEW_LAW: { label: 'Kiểm duyệt văn bản pháp luật', category: 'legal' },
  REVIEW_RULE: { label: 'Kiểm duyệt quy tắc phân loại', category: 'legal' },
  REVIEW_QCVN: { label: 'Kiểm duyệt quy chuẩn QCVN', category: 'legal' },
  CREATE_MODERATION_PROPOSAL: { label: 'Tạo đề xuất thay đổi quy tắc / QCVN', category: 'legal' },
  REVIEW_THRESHOLD_RULE: { label: 'Kiểm duyệt quy tắc phân loại', category: 'legal' },
  REVIEW_QCVN_CATALOG: { label: 'Kiểm duyệt danh mục QCVN', category: 'legal' },
  kiem_duyet_da_xac_minh: { label: 'Phê duyệt văn bản pháp luật', category: 'legal' },
  kiem_duyet_tu_choi: { label: 'Từ chối văn bản pháp luật', category: 'legal' },
  kiem_duyet_can_bo_sung: { label: 'Yêu cầu bổ sung thông tin văn bản', category: 'legal' },
  kiem_duyet_het_hieu_luc: { label: 'Ngừng áp dụng văn bản pháp luật', category: 'legal' },
  CREATE_PROJECT: { label: 'Tạo hồ sơ dự án', category: 'projects' },
  UPDATE_PROJECT: { label: 'Cập nhật hồ sơ dự án', category: 'projects' },
  DELETE_PROJECT: { label: 'Xóa hồ sơ dự án', category: 'projects' },
  DELETE_PROJECT_ADMIN: { label: 'Quản trị viên xóa hồ sơ dự án', category: 'projects' },
  VERIFY_SENSITIVE_CRITERIA: { label: 'Xác minh vùng nhạy cảm', category: 'projects' },
  CREATE_QCVN_SAMPLE: { label: 'Tạo mẫu quan trắc QCVN', category: 'projects' },
  UPDATE_QCVN_SAMPLE: { label: 'Cập nhật mẫu quan trắc QCVN', category: 'projects' },
  DELETE_QCVN_SAMPLE: { label: 'Xóa mẫu quan trắc QCVN', category: 'projects' },
  CREATE_USER: { label: 'Tạo tài khoản nhân sự', category: 'system' },
  UPDATE_USER: { label: 'Cập nhật tài khoản nhân sự', category: 'system' },
  DELETE_USER: { label: 'Xóa tài khoản nhân sự', category: 'system' },
  LOGIN: { label: 'Đăng nhập hệ thống', category: 'system' },
  LOGIN_FAILED: { label: 'Đăng nhập thất bại', category: 'system' },
  LOGOUT: { label: 'Đăng xuất', category: 'system' },
  UPDATE_CRAWLER_SETTINGS: { label: 'Cập nhật cấu hình thu thập tự động', category: 'system' },
  TRIGGER_MANUAL_CRAWL: { label: 'Kích hoạt quét đồng bộ văn bản thủ công', category: 'legal' },
};

const AUDIT_STATUS_VI = {
  VERIFIED: 'Đã xác minh',
  da_xac_minh: 'Đã xác minh',
  APPROVED: 'Đã phê duyệt',
  da_duyet: 'Đã phê duyệt',
  PENDING_REVIEW: 'Chờ kiểm duyệt',
  cho_duyet: 'Chờ kiểm duyệt',
  PENDING_VERIFICATION: 'Chờ xác minh',
  cho_xac_minh: 'Chờ xác minh',
  NEEDS_LEGAL_VERIFICATION: 'Cần xác minh pháp lý',
  can_xac_minh_phap_ly: 'Cần xác minh pháp lý',
  NEEDS_REVIEW: 'Cần rà soát',
  can_ra_soat: 'Cần rà soát',
  REJECTED: 'Đã từ chối',
  tu_choi: 'Đã từ chối',
  NEED_MORE_INFO: 'Cần bổ sung thông tin',
  can_bo_sung: 'Cần bổ sung thông tin',
  EXPIRED: 'Hết hiệu lực',
  het_hieu_luc: 'Hết hiệu lực',
  DRAFT: 'Bản nháp',
  ban_nhap: 'Bản nháp',
  OPEN: 'Đang chờ xử lý',
  dang_mo: 'Đang chờ xử lý',
  RESOLVED: 'Đã xử lý',
  da_xu_ly: 'Đã xử lý',
  IGNORED: 'Đã bỏ qua',
  bo_qua: 'Đã bỏ qua',
};

function parsePayloadObject(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function mapAuditStatusVi(val) {
  if (!val) return '';
  return AUDIT_STATUS_VI[val] || AUDIT_STATUS_VI[String(val).toUpperCase()] || val;
}

function summarizeAuditEntry(action, payload = {}) {
  const target =
    payload.so ||
    payload.law_id ||
    payload.industry_code ||
    payload.project_name ||
    (payload.project_id ? `Dự án #${payload.project_id}` : null) ||
    payload.target_username ||
    payload.username ||
    (payload.id ? `#${payload.id}` : null) ||
    'Hệ thống';

  const parts = [];
  if (payload.so) parts.push(`Số hiệu: ${payload.so}`);
  if (payload.changedFields && typeof payload.changedFields === 'object') {
    const diffs = Object.entries(payload.changedFields).map(([field, diff]) => {
      if (diff && typeof diff === 'object' && ('from' in diff || 'to' in diff)) {
        return `${field}: "${mapAuditStatusVi(diff.from) || '—'}" → "${mapAuditStatusVi(diff.to) || '—'}"`;
      }
      return `${field}: ${mapAuditStatusVi(String(diff))}`;
    });
    if (diffs.length > 0) parts.push(`Thay đổi: ${diffs.join('; ')}`);
  }
  if (payload.industry_code) parts.push(`Ngành: ${payload.industry_code}`);
  if (payload.min_value !== undefined) parts.push(`Ngưỡng tối thiểu: ${payload.min_value}`);
  if (payload.max_value !== undefined && payload.max_value !== null)
    parts.push(`Ngưỡng tối đa: ${payload.max_value}`);
  if (payload.legal_doc_required) parts.push(`Hồ sơ: ${payload.legal_doc_required}`);
  if (payload.tq) parts.push(`Thẩm quyền: ${payload.tq}`);
  if (payload.legalRef || payload.legal_ref)
    parts.push(`Căn cứ: ${payload.legalRef || payload.legal_ref}`);
  if (payload.verification_status)
    parts.push(`Trạng thái: ${mapAuditStatusVi(payload.verification_status)}`);
  if (payload.project_name || payload.name)
    parts.push(`Tên: ${payload.project_name || payload.name}`);
  if (payload.target_username) parts.push(`Tài khoản: ${payload.target_username}`);
  if (payload.impactId)
    parts.push(
      `Tác động #${payload.impactId}${payload.status ? ` (${mapAuditStatusVi(payload.status)})` : ''}`
    );
  if (payload.candidateId) parts.push(`Đề xuất #${payload.candidateId}`);
  if (payload.decision_label || payload.decision)
    parts.push(`Quyết định: ${payload.decision_label || mapAuditStatusVi(payload.decision)}`);
  if (payload.reason || payload.reviewNote)
    parts.push(`Lý do/Ghi chú: ${payload.reason || payload.reviewNote}`);

  return {
    targetLabel: String(target),
    summary: parts.join(' · ') || AUDIT_ACTION_META[action]?.label || 'Thao tác nghiệp vụ hệ thống',
  };
}

// Yêu cầu quyền Quản trị viên cho toàn bộ tuyến bên dưới
router.use(requireAdmin);

// 2. Quản lý nhân viên và tài khoản

// GET /api/admin/users — danh sách toàn bộ tài khoản
router.get('/users', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, username, full_name, role, created_at FROM users ORDER BY created_at DESC'
    );
    return res.json(result.rows);
  } catch (error) {
    logger.error('Lỗi lấy danh sách tài khoản:', error);
    return res.status(500).json({ error: 'Không thể tải danh sách tài khoản!' });
  }
});

// POST /api/admin/users — tạo tài khoản mới
router.post('/users', async (req, res) => {
  const { username, password, fullName, role } = req.body || {};
  const fieldErrors = {};
  if (!isNonEmptyString(username)) fieldErrors.username = 'Vui lòng nhập tên đăng nhập.';
  else if (username.trim().length < 3)
    fieldErrors.username = 'Tên đăng nhập phải có ít nhất 3 ký tự.';
  if (!isNonEmptyString(password)) fieldErrors.password = 'Vui lòng nhập mật khẩu.';
  else if (password.trim().length < 4) fieldErrors.password = 'Mật khẩu phải có ít nhất 4 ký tự.';
  if (!isNonEmptyString(fullName)) fieldErrors.fullName = 'Vui lòng nhập họ và tên.';
  if (![ROLES.ADMIN, ROLES.STAFF].includes(role))
    fieldErrors.role = 'Vai trò tài khoản không hợp lệ.';

  if (Object.keys(fieldErrors).length > 0) {
    return sendValidationError(
      res,
      'Vui lòng điền đầy đủ và đúng định dạng các thông tin tài khoản!',
      fieldErrors,
      400
    );
  }

  const cleanUsername = username.toLowerCase().trim();
  const cleanFullName = fullName.trim();

  try {
    // Kiểm tra trùng lặp tên đăng nhập
    const checkDup = await db.query('SELECT 1 FROM users WHERE username = $1', [cleanUsername]);
    if (checkDup.rowCount > 0) {
      return sendValidationError(
        res,
        'Tên đăng nhập đã tồn tại trên hệ thống!',
        { username: 'Tên đăng nhập này đã được sử dụng.' },
        409
      );
    }

    const hashedPw = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const result = await db.query(
      `INSERT INTO users (username, password_hash, full_name, role) 
       VALUES ($1, $2, $3, $4) 
       RETURNING id, username, full_name, role, created_at`,
      [cleanUsername, hashedPw, cleanFullName, role]
    );

    const newUser = result.rows[0];
    await logAudit(req.user.id, ACTIONS.CREATE_USER, req, {
      target_id: newUser.id,
      target_username: newUser.username,
    });

    return res.json({
      message: 'Tạo tài khoản nhân viên thành công!',
      user: newUser,
    });
  } catch (error) {
    logger.error('Lỗi tạo tài khoản nhân viên:', error);
    return res.status(500).json({ error: 'Không thể tạo tài khoản!' });
  }
});

// PUT /api/admin/users/:id — cập nhật thông tin tài khoản
router.put('/users/:id', async (req, res) => {
  const targetId = parsePositiveInt(req.params.id);
  if (!targetId) {
    return sendValidationError(
      res,
      'Mã tài khoản không hợp lệ.',
      { id: 'Mã tài khoản phải là số nguyên dương.' },
      400
    );
  }
  const { username, password, fullName, role } = req.body || {};
  const fieldErrors = {};
  if (!isNonEmptyString(username)) fieldErrors.username = 'Vui lòng nhập tên đăng nhập.';
  else if (username.trim().length < 3)
    fieldErrors.username = 'Tên đăng nhập phải có ít nhất 3 ký tự.';
  if (!isNonEmptyString(fullName)) fieldErrors.fullName = 'Vui lòng nhập họ và tên.';
  if (![ROLES.ADMIN, ROLES.STAFF].includes(role))
    fieldErrors.role = 'Vai trò tài khoản không hợp lệ.';
  if (password && password.trim() !== '' && password.trim().length < 4) {
    fieldErrors.password = 'Mật khẩu mới phải có ít nhất 4 ký tự.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return sendValidationError(res, 'Thông tin tài khoản chưa hợp lệ!', fieldErrors, 400);
  }

  const cleanUsername = username.toLowerCase().trim();
  const cleanFullName = fullName.trim();

  try {
    // Kiểm tra trùng tên đăng nhập với tài khoản khác
    const checkDup = await db.query('SELECT 1 FROM users WHERE username = $1 AND id <> $2', [
      cleanUsername,
      targetId,
    ]);
    if (checkDup.rowCount > 0) {
      return sendValidationError(
        res,
        'Tên đăng nhập đã tồn tại cho tài khoản khác!',
        { username: 'Tên đăng nhập này đã được sử dụng.' },
        409
      );
    }

    const fields = ['username = $1', 'full_name = $2', 'role = $3'];
    const values = [cleanUsername, cleanFullName, role];

    if (password && password.trim() !== '') {
      const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
      fields.push(`password_hash = $${fields.length + 1}`);
      values.push(hashedPassword);
    }

    values.push(targetId);

    const result = await db.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING id, username, full_name, role, created_at`,
      values
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản cần cập nhật!' });
    }

    const updatedUser = result.rows[0];
    const password_changed = !!(password && password.trim() !== '');

    await logAudit(req.user.id, ACTIONS.UPDATE_USER, req, {
      target_id: updatedUser.id,
      target_username: updatedUser.username,
      password_changed,
    });

    return res.json({
      message: password_changed
        ? 'Cập nhật tài khoản và mật khẩu thành công!'
        : 'Cập nhật thông tin tài khoản thành công!',
      user: updatedUser,
    });
  } catch (error) {
    logger.error('Lỗi cập nhật tài khoản:', error);
    return res.status(500).json({ error: 'Không thể cập nhật tài khoản!' });
  }
});

// DELETE /api/admin/users/:id — xóa tài khoản
router.delete('/users/:id', async (req, res) => {
  const targetId = parsePositiveInt(req.params.id);
  if (!targetId) {
    return sendValidationError(
      res,
      'Mã tài khoản không hợp lệ.',
      { id: 'Mã tài khoản phải là số nguyên dương.' },
      400
    );
  }
  const currentAdminId = req.user.id;

  if (targetId === currentAdminId) {
    return res.status(400).json({ error: 'Bạn không thể tự xóa tài khoản của chính mình!' });
  }

  try {
    const result = await db.query('DELETE FROM users WHERE id = $1 RETURNING *', [targetId]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Tài khoản không tồn tại!' });
    }
    const deletedUser = result.rows[0];
    await logAudit(req.user.id, ACTIONS.DELETE_USER, req, {
      target_id: deletedUser.id,
      target_username: deletedUser.username,
    });

    return res.json({
      message: 'Xóa tài khoản nhân viên thành công!',
      deletedUser: {
        id: deletedUser.id,
        username: deletedUser.username,
        fullName: deletedUser.full_name,
      },
    });
  } catch (error) {
    logger.error('Lỗi xóa tài khoản:', error);
    return res.status(500).json({ error: 'Không thể xóa tài khoản này!' });
  }
});

// 3. Quản lý dự án toàn hệ thống

// GET /api/admin/projects — xem dự án của mọi tài khoản kèm trạng thái xác minh yếu tố nhạy cảm
router.get('/projects', async (req, res) => {
  try {
    let rows;
    try {
      const result = await db.query(`
        SELECT p.id, p.name, p.form_data, p.checklist_state, p.classification_result, p.created_at,
               u.username AS owner_username, u.full_name AS owner_name,
               psv.verification_status AS sensitive_verification_status,
               psv.evidence_ref AS sensitive_evidence_ref,
               psv.verification_note AS sensitive_verification_note,
               psv.declared_flags AS sensitive_declared_flags,
               psv.declared_details AS sensitive_declared_details
        FROM projects p
        JOIN users u ON p.user_id = u.id
        LEFT JOIN project_sensitive_verifications psv ON psv.project_id = p.id
        ORDER BY p.created_at DESC
      `);
      rows = result.rows;
    } catch {
      const fallback = await db.query(`
        SELECT p.id, p.name, p.form_data, p.checklist_state, p.created_at,
               u.username AS owner_username, u.full_name AS owner_name
        FROM projects p
        JOIN users u ON p.user_id = u.id
        ORDER BY p.created_at DESC
      `);
      rows = fallback.rows;
    }
    return res.json(rows);
  } catch (error) {
    logger.error('Lỗi lấy toàn bộ dự án:', error);
    return res.status(500).json({ error: 'Không thể tải toàn bộ danh sách dự án!' });
  }
});

// DELETE /api/admin/projects/:id — xóa dự án
router.delete('/projects/:id', async (req, res) => {
  const projectId = parsePositiveInt(req.params.id);
  if (!projectId) {
    return sendValidationError(
      res,
      'Mã dự án không hợp lệ.',
      { id: 'Mã dự án phải là số nguyên dương.' },
      400
    );
  }
  try {
    const result = await db.query('DELETE FROM projects WHERE id = $1 RETURNING *', [projectId]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Dự án không tồn tại!' });
    }
    const deletedProject = result.rows[0];
    await logAudit(req.user.id, ACTIONS.DELETE_PROJECT_ADMIN, req, {
      project_id: deletedProject.id,
      project_name: deletedProject.name,
    });

    return res.json({
      message: 'Xóa dự án thành công!',
      deletedProject,
    });
  } catch (error) {
    logger.error('Lỗi xóa dự án bởi quản trị viên:', error);
    return res.status(500).json({ error: 'Không thể xóa dự án!' });
  }
});

// 4. Truy vết nhật ký hệ thống và lịch sử văn bản pháp lý

// GET /api/admin/audit-logs — hợp nhất nhật ký kiểm toán hệ thống và lịch sử cập nhật văn bản pháp lý
router.get('/audit-logs', async (req, res) => {
  try {
    const scope = String(req.query.scope || 'all')
      .trim()
      .toLowerCase();
    const search = String(req.query.search || '')
      .trim()
      .toLowerCase();
    const rawLimit = Number(req.query.limit || 100);
    const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 100, 1), 300);

    const [auditRes, lawHistRes] = await Promise.all([
      db.query(
        `SELECT al.id, al.user_id, al.action, al.ip_address, al.payload, al.created_at,
                u.username AS actor_username, u.full_name AS actor_name
         FROM audit_logs al
         LEFT JOIN users u ON al.user_id = u.id
         ORDER BY al.created_at DESC, al.id DESC
         LIMIT $1`,
        [limit]
      ),
      db.query(
        `SELECT h.id, h.law_id, h.action, h.updated_by, h.updated_at, h.description,
                u.username AS actor_username, u.full_name AS actor_name,
                l.so AS law_so, l.ten AS law_ten
         FROM law_update_history h
         LEFT JOIN users u ON h.updated_by = u.id
         LEFT JOIN laws l ON h.law_id = l.id
         ORDER BY h.updated_at DESC, h.id DESC
         LIMIT $1`,
        [limit]
      ),
    ]);

    const items = [];

    for (const row of auditRes?.rows || []) {
      const payload = parsePayloadObject(row.payload);
      const meta = AUDIT_ACTION_META[row.action] || {
        label: 'Thao tác nghiệp vụ hệ thống',
        category: 'system',
      };
      const { targetLabel, summary } = summarizeAuditEntry(row.action, payload);
      items.push({
        uid: `audit-${row.id}`,
        id: row.id,
        source: 'audit_logs',
        created_at: row.created_at,
        actor_id: row.user_id || null,
        actor_name:
          row.actor_name ||
          row.actor_username ||
          (payload.username ? payload.username : 'Hệ thống'),
        actor_username: row.actor_username || payload.username || null,
        action: row.action,
        action_label: meta.label,
        category: meta.category,
        target_label: targetLabel,
        summary,
        details: payload,
        ip_address: row.ip_address || null,
      });
    }

    for (const h of lawHistRes?.rows || []) {
      const meta = AUDIT_ACTION_META[h.action] || {
        label: 'Cập nhật dữ liệu văn bản pháp lý',
        category: 'legal',
      };
      const isCrawler = String(h.action || '')
        .toLowerCase()
        .startsWith('auto_crawl');
      items.push({
        uid: `lawhist-${h.id}`,
        id: h.id,
        source: 'law_update_history',
        created_at: h.updated_at,
        actor_id: h.updated_by || null,
        actor_name:
          h.actor_name ||
          h.actor_username ||
          (isCrawler ? 'Trình thu thập dữ liệu tự động' : 'Quản trị viên'),
        actor_username: h.actor_username || (isCrawler ? 'crawler' : null),
        action: h.action,
        action_label: meta.label,
        category: 'legal',
        target_label: h.law_so || h.law_id || 'Văn bản pháp lý',
        summary: h.description || meta.label,
        details: {
          law_id: h.law_id,
          law_so: h.law_so || null,
          law_ten: h.law_ten || null,
          description: h.description || null,
        },
        ip_address: null,
      });
    }

    const filtered = items
      .filter((item) => (scope === 'all' ? true : item.category === scope))
      .filter((item) => {
        if (!search) return true;
        const haystack = [
          item.actor_name,
          item.actor_username,
          item.action,
          item.action_label,
          item.target_label,
          item.summary,
          JSON.stringify(item.details || {}),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(search);
      })
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .slice(0, limit);

    return res.json({
      logs: filtered,
      total: filtered.length,
    });
  } catch (error) {
    logger.error('Lỗi tải nhật ký truy vết dữ liệu:', error);
    return res.status(500).json({ error: 'Không thể tải nhật ký truy vết dữ liệu!' });
  }
});

module.exports = router;
