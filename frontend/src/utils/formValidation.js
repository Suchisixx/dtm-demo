/**
 * Tiện ích kiểm tra dữ liệu đầu vào, phân tích lỗi API và điều hướng lỗi dùng chung trên Frontend.
 */

export function isBlank(val) {
  return val === null || val === undefined || String(val).trim() === '';
}

export function validateRequired(val, label) {
  if (isBlank(val)) {
    return `Vui lòng nhập ${label}.`;
  }
  return '';
}

export function validateSelectRequired(val, label) {
  if (isBlank(val)) {
    return `Vui lòng chọn ${label}.`;
  }
  return '';
}

export function validateLength(val, { min = 0, max = Infinity, label = 'trường này' } = {}) {
  const str = String(val ?? '').trim();
  if (min > 0 && str.length < min) {
    return `${label} phải có ít nhất ${min} ký tự.`;
  }
  if (Number.isFinite(max) && str.length > max) {
    return `${label} không được vượt quá ${max} ký tự.`;
  }
  return '';
}

export function validateNumber(
  val,
  { min = -Infinity, max = Infinity, integer = false, required = false, label = 'Giá trị' } = {}
) {
  if (isBlank(val)) {
    return required ? `Vui lòng nhập ${label.toLowerCase()}.` : '';
  }
  const normalized = typeof val === 'string' ? val.trim().replace(',', '.') : val;
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return `${label} phải là một giá trị số hợp lệ.`;
  }
  if (integer && !Number.isInteger(num)) {
    return `${label} phải là số nguyên.`;
  }
  if (num < min) {
    return min === 0 ? `${label} không được nhỏ hơn 0.` : `${label} phải lớn hơn hoặc bằng ${min}.`;
  }
  if (num > max) {
    return `${label} không được vượt quá ${max}.`;
  }
  return '';
}

export function validateDateIso(val, { required = false, label = 'Ngày' } = {}) {
  if (isBlank(val)) {
    return required ? `Vui lòng chọn ${label.toLowerCase()}.` : '';
  }
  const str = String(val).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return `${label} không đúng định dạng (YYYY-MM-DD).`;
  }
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return `${label} không phải là ngày hợp lệ.`;
  }
  return '';
}

export function validateDateOrder(
  startDate,
  endDate,
  message = 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu.'
) {
  if (isBlank(startDate) || isBlank(endDate)) return '';
  if (String(endDate).trim() < String(startDate).trim()) {
    return message;
  }
  return '';
}

export function validateHttpUrl(val, { required = false, label = 'Liên kết' } = {}) {
  if (isBlank(val)) {
    return required ? `Vui lòng nhập ${label.toLowerCase()}.` : '';
  }
  try {
    const u = new URL(String(val).trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return `${label} phải bắt đầu bằng http:// hoặc https://.`;
    }
    return '';
  } catch {
    return `${label} không đúng định dạng đường dẫn (URL).`;
  }
}

export function validateVietnamCoords(lat, lng) {
  const latStr = String(lat ?? '').trim();
  const lngStr = String(lng ?? '').trim();
  if (!latStr && !lngStr) return { lat: '', lng: '' };
  const errs = { lat: '', lng: '' };
  const latNum = Number(latStr.replace(',', '.'));
  const lngNum = Number(lngStr.replace(',', '.'));
  if (!latStr || !Number.isFinite(latNum) || latNum < 7.5 || latNum > 24.5) {
    errs.lat = 'Vĩ độ phải là số hợp lệ trong phạm vi Việt Nam (7,5 đến 24,5).';
  }
  if (!lngStr || !Number.isFinite(lngNum) || lngNum < 101.5 || lngNum > 118.0) {
    errs.lng = 'Kinh độ phải là số hợp lệ trong phạm vi Việt Nam (101,5 đến 118,0).';
  }
  return errs;
}

export async function parseApiErrorResponse(
  res,
  fallbackMessage = 'Không thể xử lý yêu cầu. Vui lòng thử lại.'
) {
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  const message =
    typeof data?.error === 'string' && data.error.trim()
      ? data.error.trim()
      : typeof data?.message === 'string' && data.message.trim()
        ? data.message.trim()
        : fallbackMessage;
  const fieldErrors =
    data?.fieldErrors && typeof data.fieldErrors === 'object' && !Array.isArray(data.fieldErrors)
      ? data.fieldErrors
      : {};
  return { message, fieldErrors, data };
}

export function scrollToFirstError(containerEl = null) {
  const root = containerEl || document;
  const target = root.querySelector('.is-invalid, [data-field-error="true"], .field-error');
  if (!target) return;
  if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  const focusable = target.matches('input, select, textarea, button')
    ? target
    : target.parentElement?.querySelector('input, select, textarea');
  if (focusable && typeof focusable.focus === 'function') {
    focusable.focus({ preventScroll: true });
  }
}
