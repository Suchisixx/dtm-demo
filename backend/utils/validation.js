/**
 * Tiện ích kiểm tra dữ liệu đầu vào và trả lỗi chuẩn hóa tiếng Việt cho toàn bộ API backend.
 * Mọi phản hồi lỗi đều giữ trường `error` (tương thích ngược) và bổ sung `fieldErrors` khi có lỗi theo trường.
 */

function sendValidationError(res, message, fieldErrors = {}, status = 400) {
  const payload = { error: message || 'Dữ liệu đầu vào không hợp lệ.' };
  if (fieldErrors && typeof fieldErrors === 'object' && Object.keys(fieldErrors).length > 0) {
    payload.fieldErrors = fieldErrors;
  }
  return res.status(status).json(payload);
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function parsePositiveInt(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return null;
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

function parseFiniteNumber(val, { min = -Infinity, max = Infinity, allowNull = false } = {}) {
  if (val === null || val === undefined || val === '') {
    return allowNull ? { ok: true, value: null } : { ok: false, value: null };
  }
  if (typeof val === 'boolean') return { ok: false, value: null };
  const normalized = typeof val === 'string' ? val.trim().replace(',', '.') : val;
  if (normalized === '') return allowNull ? { ok: true, value: null } : { ok: false, value: null };
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { ok: false, value: null };
  }
  return { ok: true, value: num };
}

function isValidDateIso(val) {
  if (!isNonEmptyString(val)) return false;
  const str = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidHttpUrl(val) {
  if (!isNonEmptyString(val)) return false;
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = {
  sendValidationError,
  isPlainObject,
  isNonEmptyString,
  parsePositiveInt,
  parseFiniteNumber,
  isValidDateIso,
  isValidHttpUrl,
};
