// Dịch vụ tra cứu ranh giới hành chính (GeoJSON) và xác định đơn vị cấp tỉnh/cấp xã theo tọa độ từ danh mục 34 tỉnh/thành.

const divisions = require('../../frontend/src/data/vietnam-divisions.json');
const logger = require('../utils/logger');

const BASE_URL = 'https://sapnhap.bando.com.vn';
const MAP_PATH = '/opt/sapnhap/vnsapnhap10.qgz';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const WMS_TILE_CACHE_MAX = 600;
const LOCATE_CACHE_MAX = 500;
const PROVINCE_BATCH_SIZE = 8;
const provinceByCode = new Map();
const unitByCode = new Map();
const unitByMalk = new Map();
const boundaryCache = new Map();
const locateCache = new Map();
const wmsTileCache = new Map();
let allProvincesCache = null;

for (const province of divisions) {
  provinceByCode.set(String(province.code), province);
  for (const unit of province.wards || []) {
    unitByCode.set(String(unit.code), { ...unit, province });
    unitByMalk.set(unit.malk, { ...unit, province });
  }
}

const getProvinceCatalog = () => divisions.map(({ wards, ...province }) => province);

const getProvinceUnits = (provinceCode) => {
  const province = provinceByCode.get(String(provinceCode || '').trim());
  if (!province) {
    const error = new Error('Không tìm thấy mã tỉnh/thành phố');
    error.status = 404;
    throw error;
  }
  return province.wards || [];
};

const fetchJson = async (
  url,
  options = {},
  { label = 'boundary-api', retries = 1, timeoutMs = 10000 } = {}
) => {
  const startedAt = Date.now();
  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) {
        const err = new Error(`Dịch vụ bản đồ trả HTTP ${response.status}`);
        err.status = response.status === 404 ? 404 : response.status >= 500 ? 502 : response.status;
        // Không retry với lỗi 4xx từ phía dữ liệu
        if (response.status >= 400 && response.status < 500) {
          logger.warn(`[${label}] Lỗi HTTP ${response.status} sau ${Date.now() - startedAt}ms`);
          throw err;
        }
        throw err;
      }
      const json = await response.json();
      return json;
    } catch (err) {
      lastError = err;
      if (err && err.status && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
      }
    }
  }

  logger.warn(
    `[${label}] Thất bại sau ${Date.now() - startedAt}ms: ${lastError?.message || lastError}`
  );
  if (lastError && !lastError.status) {
    lastError.status = 502;
  }
  throw lastError;
};

const normalizeGeometry = (value) => {
  if (typeof value === 'string') {
    const pair = value
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    return pair.length === 2 && pair.every(Number.isFinite) ? pair : value;
  }
  if (!Array.isArray(value)) return value;
  if (value.length && typeof value[0] === 'string' && value.length === 1) {
    const pair = value[0].trim().split(/\s+/).map(Number);
    if (pair.length === 2 && pair.every(Number.isFinite)) return pair;
  }
  if (value.length === 2 && value.every((item) => typeof item === 'string')) {
    const pair = value.map(Number);
    if (pair.every(Number.isFinite)) return pair;
  }
  return value.map(normalizeGeometry);
};

function hasValidCoordinates(coords) {
  if (!Array.isArray(coords) || coords.length === 0) return false;
  if (typeof coords[0] === 'number') {
    return (
      coords.length >= 2 &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1]) &&
      !(coords[0] === 0 && coords[1] === 0) &&
      coords[0] >= -180 &&
      coords[0] <= 180 &&
      coords[1] >= -90 &&
      coords[1] <= 90
    );
  }
  return coords.every((sub) => hasValidCoordinates(sub));
}

function isValidBoundaryFeatureCollection(data) {
  if (
    !data ||
    data.type !== 'FeatureCollection' ||
    !Array.isArray(data.features) ||
    data.features.length === 0
  ) {
    return false;
  }
  return data.features.every(
    (feature) =>
      feature &&
      feature.type === 'Feature' &&
      feature.geometry &&
      (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') &&
      hasValidCoordinates(feature.geometry.coordinates)
  );
}

const getBoundaryByCode = async (code) => {
  const key = String(code || '').trim();
  const province = provinceByCode.get(key);
  const unit = unitByCode.get(key);
  let entry = unit || (province ? { ...province, province } : null);
  if (!entry && key) {
    const normKey = key.toLowerCase();
    for (const p of divisions) {
      if (String(p.name || '').toLowerCase() === normKey) {
        entry = { ...p, province: p };
        break;
      }
      const matchedWard = (p.wards || []).find(
        (w) => String(w.name || '').toLowerCase() === normKey
      );
      if (matchedWard) {
        entry = { ...matchedWard, province: p };
        break;
      }
    }
  }
  if (!entry) {
    const error = new Error('Không tìm thấy mã đơn vị hành chính');
    error.status = 404;
    throw error;
  }
  const cached = boundaryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.promise || cached.value;

  const promise = (async () => {
    const body = new URLSearchParams({ id: entry.malk });
    const data = await fetchJson(
      `${BASE_URL}/pread_json`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
      { label: `boundary:${key}`, retries: 1, timeoutMs: 10000 }
    );
    if (
      !data ||
      data.type !== 'FeatureCollection' ||
      !Array.isArray(data.features) ||
      !data.features.length
    ) {
      const err = new Error('Dịch vụ bản đồ không trả về dữ liệu ranh giới hợp lệ');
      err.status = 502;
      throw err;
    }
    for (const feature of data.features) {
      if (feature.geometry)
        feature.geometry.coordinates = normalizeGeometry(feature.geometry.coordinates);
    }
    if (!isValidBoundaryFeatureCollection(data)) {
      const err = new Error('Dữ liệu GeoJSON ranh giới hành chính không hợp lệ');
      err.status = 502;
      throw err;
    }
    boundaryCache.set(key, { value: data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  })();
  boundaryCache.set(key, { promise, expiresAt: Date.now() + CACHE_TTL_MS });
  try {
    return await promise;
  } catch (error) {
    boundaryCache.delete(key);
    throw error;
  }
};

const locateAdministrativeUnit = async (latitude, longitude) => {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    const error = new Error('Tọa độ không hợp lệ');
    error.status = 400;
    throw error;
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = locateCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise || cached.value;
  }

  const promise = (async () => {
    const x = (lng * 20037508.34) / 180;
    const y =
      ((Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / (Math.PI / 180)) * 20037508.34) / 180;
    const params = new URLSearchParams({
      SERVICE: 'WMS',
      VERSION: '1.3.0',
      REQUEST: 'GetFeatureInfo',
      MAP: MAP_PATH,
      LAYERS: 'bando',
      QUERY_LAYERS: 'bando',
      STYLES: '',
      FORMAT: 'image/png',
      TRANSPARENT: 'true',
      INFO_FORMAT: 'application/json',
      CRS: 'EPSG:3857',
      BBOX: `${x - 150},${y - 150},${x + 150},${y + 150}`,
      WIDTH: '101',
      HEIGHT: '101',
      I: '50',
      J: '50',
      FEATURE_COUNT: '10',
    });
    const data = await fetchJson(
      `${BASE_URL}/gis/?${params}`,
      {},
      { label: `locate:${cacheKey}`, retries: 1, timeoutMs: 8000 }
    );
    const features = Array.isArray(data.features) ? data.features : [];
    let resolved = null;
    for (const feature of features) {
      const properties = feature.properties || {};
      const malk = feature.id || properties.a02_xa;
      const unit = unitByMalk.get(malk);
      if (unit) {
        resolved = {
          province: {
            code: unit.province.code,
            name: unit.province.name,
            malk: unit.province.malk,
          },
          unit: { code: unit.code, name: unit.name, malk: unit.malk, type: unit.type },
        };
        break;
      }
    }

    if (locateCache.size >= LOCATE_CACHE_MAX) {
      const oldestKey = locateCache.keys().next().value;
      if (oldestKey) locateCache.delete(oldestKey);
    }
    locateCache.set(cacheKey, { value: resolved, expiresAt: Date.now() + CACHE_TTL_MS });
    return resolved;
  })();

  locateCache.set(cacheKey, { promise, expiresAt: Date.now() + CACHE_TTL_MS });
  try {
    return await promise;
  } catch (error) {
    locateCache.delete(cacheKey);
    throw error;
  }
};

const roundCoordinates = (value, decimals = 5) => {
  if (typeof value === 'number') {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
  }
  if (Array.isArray(value)) {
    return value.map((item) => roundCoordinates(item, decimals));
  }
  return value;
};

const getAllProvinceBoundaries = async () => {
  if (allProvincesCache && allProvincesCache.expiresAt > Date.now()) {
    return allProvincesCache.promise || allProvincesCache.value;
  }

  const promise = (async () => {
    const features = [];
    for (let i = 0; i < divisions.length; i += PROVINCE_BATCH_SIZE) {
      const batch = divisions.slice(i, i + PROVINCE_BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (prov) => {
          for (let attempt = 0; attempt < 2; attempt += 1) {
            try {
              const fc = await getBoundaryByCode(prov.code);
              return (fc?.features || [])
                .map((f) => ({
                  type: 'Feature',
                  properties: {
                    ...(f.properties || {}),
                    provinceCode: String(prov.code),
                    provinceName: prov.name,
                  },
                  geometry: f.geometry
                    ? {
                        type: f.geometry.type,
                        coordinates: roundCoordinates(f.geometry.coordinates, 5),
                      }
                    : null,
                }))
                .filter((f) => f.geometry);
            } catch {
              if (attempt === 1) return [];
            }
          }
          return [];
        })
      );
      for (const items of batchResults) {
        features.push(...items);
      }
    }

    if (features.length === 0) {
      throw new Error('Không thể tải ranh giới 34 tỉnh/thành phố từ dịch vụ bản đồ');
    }

    const collection = { type: 'FeatureCollection', features };
    allProvincesCache = { value: collection, expiresAt: Date.now() + CACHE_TTL_MS };
    return collection;
  })();

  allProvincesCache = { promise, expiresAt: Date.now() + CACHE_TTL_MS };
  try {
    return await promise;
  } catch (error) {
    allProvincesCache = null;
    throw error;
  }
};

const ALLOWED_WMS_PARAMS = [
  'SERVICE',
  'REQUEST',
  'LAYERS',
  'STYLES',
  'FORMAT',
  'TRANSPARENT',
  'VERSION',
  'CRS',
  'SRS',
  'BBOX',
  'WIDTH',
  'HEIGHT',
];

const fetchAdminWmsTile = async (rawQuery = {}) => {
  const normalized = {};
  for (const key of ALLOWED_WMS_PARAMS) {
    const val = rawQuery[key] ?? rawQuery[key.toLowerCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      normalized[key] = String(val).trim();
    }
  }

  if (!normalized.BBOX) {
    const err = new Error('Thiếu tham số BBOX cho yêu cầu tile WMS');
    err.status = 400;
    throw err;
  }

  const width = Number(normalized.WIDTH || 512);
  const height = Number(normalized.HEIGHT || 512);
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 64 ||
    width > 1024 ||
    height < 64 ||
    height > 1024
  ) {
    const err = new Error('Kích thước tile WMS không hợp lệ');
    err.status = 400;
    throw err;
  }

  const params = new URLSearchParams({
    SERVICE: 'WMS',
    REQUEST: 'GetMap',
    LAYERS: normalized.LAYERS || 'bando',
    MAP: MAP_PATH,
    STYLES: normalized.STYLES || '',
    FORMAT: normalized.FORMAT || 'image/png',
    TRANSPARENT: normalized.TRANSPARENT || 'true',
    VERSION: normalized.VERSION || '1.3.0',
    ...(normalized.CRS ? { CRS: normalized.CRS } : {}),
    ...(normalized.SRS ? { SRS: normalized.SRS } : {}),
    BBOX: normalized.BBOX,
    WIDTH: String(width),
    HEIGHT: String(height),
  });

  const cacheKey = params.toString();
  const cached = wmsTileCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    // Cập nhật vị trí LRU
    wmsTileCache.delete(cacheKey);
    wmsTileCache.set(cacheKey, cached);
    return cached.value;
  }

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${BASE_URL}/gis/?${cacheKey}`, {
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        throw new Error(`Dịch vụ WMS trả HTTP ${response.status}`);
      }
      const contentType = response.headers.get('content-type') || 'image/png';
      const buffer = Buffer.from(await response.arrayBuffer());
      const result = { buffer, contentType };

      if (wmsTileCache.size >= WMS_TILE_CACHE_MAX) {
        const oldestKey = wmsTileCache.keys().next().value;
        if (oldestKey) wmsTileCache.delete(oldestKey);
      }
      wmsTileCache.set(cacheKey, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
      return result;
    } catch (err) {
      lastError = err;
    }
  }

  const error = new Error(lastError?.message || 'Không thể tải tile ranh giới hành chính');
  error.status = 502;
  throw error;
};

module.exports = {
  getProvinceCatalog,
  getProvinceUnits,
  getBoundaryByCode,
  getAllProvinceBoundaries,
  fetchAdminWmsTile,
  locateAdministrativeUnit,
  isValidBoundaryFeatureCollection,
  _catalog: { divisions, unitByCode },
  _clearCachesForTest: () => {
    boundaryCache.clear();
    locateCache.clear();
    wmsTileCache.clear();
    allProvincesCache = null;
  },
};
