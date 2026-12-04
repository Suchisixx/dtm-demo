// Tiện ích gọi API dùng chung: tự động đính kèm cookie phiên, chuẩn hóa lỗi mạng tiếng Việt và phát sự kiện hết phiên 401 tập trung.

export const AUTH_EXPIRED_EVENT = 'auth:expired'

const AUTH_EXPIRED_IGNORED_PREFIXES = ['/api/auth/login', '/api/auth/me']

function shouldTriggerAuthExpired(url, status) {
  if (status !== 401 || typeof url !== 'string') return false
  if (!url.startsWith('/api')) return false
  return !AUTH_EXPIRED_IGNORED_PREFIXES.some((prefix) => url === prefix || url.startsWith(`${prefix}?`))
}

export async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {})
  const hasBody = options.body !== undefined && options.body !== null
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData

  if (hasBody && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const requestOptions = {
    ...options,
    credentials: options.credentials ?? 'same-origin',
    headers,
  }

  let response
  try {
    response = await fetch(url, requestOptions)
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw err
    }
    const networkError = new Error('Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.')
    networkError.cause = err
    networkError.isNetworkError = true
    throw networkError
  }

  if (shouldTriggerAuthExpired(url, response.status) && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: { url } }))
  }

  return response
}
