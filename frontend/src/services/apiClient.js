// Tiện ích gọi API dùng chung:
// - Đính kèm cookie phiên, chuẩn hóa lỗi mạng tiếng Việt và phát sự kiện hết phiên 401 tập trung.
// - Cache GET nhẹ theo endpoint + tham số + tài khoản (user scope), chống request trùng lặp (dedup).
// - Hỗ trợ stale-while-revalidate, AbortController (abortKey) và tự vô hiệu hóa cache sau CRUD.

export const AUTH_EXPIRED_EVENT = 'auth:expired';
export const DATA_INVALIDATED_EVENT = 'data:invalidated';

const AUTH_EXPIRED_IGNORED_PREFIXES = ['/api/auth/login', '/api/auth/me'];
const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const CACHE_TTL = {
  LEGAL_REFERENCE_MS: 10 * 60 * 1000, // 10 phút: văn bản pháp lý, danh mục ngành, QCVN, lớp GIS tĩnh
  OPERATIONAL_MS: 60 * 1000, // 60 giây: dashboard, dự án, mẫu quan trắc
  REMINDERS_MS: 30 * 1000, // 30 giây: nhắc hạn tuân thủ
};

let currentUserScope = 'guest';
let cacheEpoch = 1;
const responseCache = new Map();
const inFlightGets = new Map();
const activeAbortControllers = new Map();

function cloneValue(value) {
  if (value === undefined || value === null) return value;
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function shouldTriggerAuthExpired(url, status) {
  if (status !== 401 || typeof url !== 'string') return false;
  if (!url.startsWith('/api')) return false;
  return !AUTH_EXPIRED_IGNORED_PREFIXES.some(
    (prefix) => url === prefix || url.startsWith(`${prefix}?`)
  );
}

export function resolveTtlForUrl(url, explicitTtlMs) {
  if (typeof explicitTtlMs === 'number' && explicitTtlMs >= 0) {
    return explicitTtlMs;
  }
  const pathOnly = String(url || '').split('?')[0];
  if (
    pathOnly === '/api/laws' ||
    pathOnly === '/api/laws/active-basis' ||
    pathOnly === '/api/classification/metadata' ||
    pathOnly === '/api/classification/gis-layers' ||
    pathOnly === '/api/classification/administrative-units/catalog' ||
    pathOnly === '/api/qcvns'
  ) {
    return CACHE_TTL.LEGAL_REFERENCE_MS;
  }
  if (pathOnly.startsWith('/api/reminders')) {
    return CACHE_TTL.REMINDERS_MS;
  }
  return CACHE_TTL.OPERATIONAL_MS;
}

function inferInvalidationGroups(url) {
  const pathOnly = String(url || '').split('?')[0];
  const groups = new Set();

  if (pathOnly.startsWith('/api/projects')) {
    groups.add('projects');
    groups.add('dashboard');
    groups.add('reminders');
  }
  if (pathOnly.startsWith('/api/qcvns/samples')) {
    groups.add('qcvn-samples');
    groups.add('dashboard');
    groups.add('projects');
  }
  if (pathOnly.startsWith('/api/reminders')) {
    groups.add('reminders');
    groups.add('dashboard');
  }
  if (pathOnly.startsWith('/api/laws')) {
    groups.add('laws');
    groups.add('dashboard');
  }
  if (pathOnly.startsWith('/api/admin/rules') || pathOnly.startsWith('/api/crawler')) {
    groups.add('laws');
    groups.add('classification-metadata');
    groups.add('qcvns');
    groups.add('dashboard');
  }
  if (pathOnly.startsWith('/api/admin')) {
    groups.add('admin');
  }

  return Array.from(groups);
}

function matchGroupPrefix(url, group) {
  const pathOnly = String(url || '').split('?')[0];
  switch (group) {
    case 'projects':
      return pathOnly.startsWith('/api/projects');
    case 'qcvn-samples':
      return pathOnly.startsWith('/api/qcvns/samples');
    case 'reminders':
      return pathOnly.startsWith('/api/reminders');
    case 'dashboard':
      return pathOnly.startsWith('/api/dashboard');
    case 'laws':
      return pathOnly.startsWith('/api/laws');
    case 'classification-metadata':
      return (
        pathOnly.startsWith('/api/classification/metadata') ||
        pathOnly.startsWith('/api/classification/gis-layers')
      );
    case 'qcvns':
      return pathOnly === '/api/qcvns';
    case 'admin':
      return pathOnly.startsWith('/api/admin');
    default:
      return false;
  }
}

export function setApiCacheUserScope(userOrId) {
  const nextScope =
    userOrId && typeof userOrId === 'object'
      ? userOrId.id !== undefined && userOrId.id !== null
        ? `user:${userOrId.id}`
        : 'guest'
      : userOrId !== undefined && userOrId !== null && String(userOrId).trim() !== ''
        ? `user:${userOrId}`
        : 'guest';

  if (nextScope !== currentUserScope) {
    currentUserScope = nextScope;
    clearApiCache();
  }
}

export function getApiCacheUserScope() {
  return currentUserScope;
}

export function abortPendingRequest(abortKey) {
  if (!abortKey) return;
  const existing = activeAbortControllers.get(abortKey);
  if (existing) {
    existing.abort();
    activeAbortControllers.delete(abortKey);
  }
}

export function clearApiCache() {
  cacheEpoch += 1;
  responseCache.clear();
  inFlightGets.clear();
  for (const controller of activeAbortControllers.values()) {
    controller.abort();
  }
  activeAbortControllers.clear();
}

export function invalidateApiCache(groups = []) {
  const normalizedGroups = Array.isArray(groups)
    ? groups.filter(Boolean)
    : [groups].filter(Boolean);
  if (normalizedGroups.length === 0) {
    responseCache.clear();
    inFlightGets.clear();
  } else {
    for (const [key, entry] of responseCache.entries()) {
      if (normalizedGroups.some((g) => matchGroupPrefix(entry.url, g))) {
        responseCache.delete(key);
      }
    }
    for (const key of Array.from(inFlightGets.keys())) {
      const separatorIdx = key.indexOf('::');
      const entryUrl = separatorIdx >= 0 ? key.slice(separatorIdx + 2) : key;
      if (normalizedGroups.some((g) => matchGroupPrefix(entryUrl, g))) {
        inFlightGets.delete(key);
      }
    }
  }

  if (typeof window !== 'undefined' && normalizedGroups.length > 0) {
    window.dispatchEvent(
      new CustomEvent(DATA_INVALIDATED_EVENT, { detail: { groups: normalizedGroups } })
    );
  }
}

export async function apiFetch(url, options = {}) {
  const { abortKey, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers || {});
  const method = String(fetchOptions.method || 'GET').toUpperCase();
  const hasBody = fetchOptions.body !== undefined && fetchOptions.body !== null;
  const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;

  if (hasBody && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let localController = null;
  let signal = fetchOptions.signal;
  if (abortKey && typeof AbortController !== 'undefined') {
    abortPendingRequest(abortKey);
    localController = new AbortController();
    activeAbortControllers.set(abortKey, localController);
    if (signal) {
      if (signal.aborted) localController.abort();
      else signal.addEventListener('abort', () => localController.abort(), { once: true });
    }
    signal = localController.signal;
  }

  const requestOptions = {
    ...fetchOptions,
    method,
    credentials: fetchOptions.credentials ?? 'same-origin',
    headers,
    signal,
  };

  let response;
  try {
    response = await fetch(url, requestOptions);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw err;
    }
    const networkError = new Error(
      'Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.'
    );
    networkError.cause = err;
    networkError.isNetworkError = true;
    throw networkError;
  } finally {
    if (abortKey && localController && activeAbortControllers.get(abortKey) === localController) {
      activeAbortControllers.delete(abortKey);
    }
  }

  if (shouldTriggerAuthExpired(url, response.status)) {
    clearApiCache();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: { url } }));
    }
  } else if (response.ok && MUTATION_METHODS.has(method)) {
    const groups = inferInvalidationGroups(url);
    if (groups.length > 0) {
      invalidateApiCache(groups);
    }
  }

  return response;
}

function buildCacheKey(url) {
  return `${currentUserScope}::${url}`;
}

async function performGetAndCache(url, { ttlMs, abortKey, headers } = {}) {
  const cacheKey = buildCacheKey(url);
  const requestEpoch = cacheEpoch;
  const requestScope = currentUserScope;

  if (!abortKey && inFlightGets.has(cacheKey)) {
    return inFlightGets.get(cacheKey);
  }

  const execPromise = (async () => {
    const res = await apiFetch(url, { method: 'GET', abortKey, headers });
    const headerSource = res.headers?.get ? res.headers.get('X-Rule-Source') : null;

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody.error || `Yêu cầu thất bại (HTTP ${res.status})`);
      err.status = res.status;
      err.payload = errBody;
      err.ruleSource = headerSource;
      throw err;
    }

    const data = await res.json();
    const resolvedTtl = resolveTtlForUrl(url, ttlMs);

    if (resolvedTtl > 0 && requestEpoch === cacheEpoch && requestScope === currentUserScope) {
      responseCache.set(cacheKey, {
        url,
        data: cloneValue(data),
        ruleSource: headerSource,
        expiresAt: Date.now() + resolvedTtl,
        cachedAt: Date.now(),
      });
    }

    return {
      data: cloneValue(data),
      ruleSource: headerSource,
      fromCache: false,
      stale: false,
    };
  })();

  if (!abortKey) {
    inFlightGets.set(cacheKey, execPromise);
    execPromise.finally(() => {
      if (inFlightGets.get(cacheKey) === execPromise) {
        inFlightGets.delete(cacheKey);
      }
    });
  }

  return execPromise;
}

export async function cachedGetJson(url, options = {}) {
  const {
    ttlMs,
    staleWhileRevalidate = true,
    forceRefresh = false,
    abortKey,
    headers,
    onBackgroundUpdate,
  } = options;

  const cacheKey = buildCacheKey(url);
  const existing = responseCache.get(cacheKey);
  const now = Date.now();

  if (!forceRefresh && existing) {
    if (now < existing.expiresAt) {
      return {
        data: cloneValue(existing.data),
        ruleSource: existing.ruleSource || null,
        fromCache: true,
        stale: false,
      };
    }

    if (staleWhileRevalidate) {
      performGetAndCache(url, { ttlMs, abortKey, headers })
        .then((fresh) => {
          if (typeof onBackgroundUpdate === 'function') {
            onBackgroundUpdate(fresh);
          }
        })
        .catch(() => {});

      return {
        data: cloneValue(existing.data),
        ruleSource: existing.ruleSource || null,
        fromCache: true,
        stale: true,
      };
    }
  }

  return performGetAndCache(url, { ttlMs, abortKey, headers });
}
