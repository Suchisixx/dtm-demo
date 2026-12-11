// Khởi tạo các lớp nền bản đồ Leaflet cùng lớp ranh giới hành chính WMS và GeoJSON.
import {
  CARTO_VOYAGER_URL,
  CARTO_ATTRIBUTION,
  FALLBACK_CARTO_VOYAGER_URL,
  FALLBACK_CARTO_ATTRIBUTION,
  OSM_LANDUSE_URL,
  OSM_ATTRIBUTION,
  ESRI_IMAGERY_URL,
  API,
} from './constants.js';
import { cachedGetJson } from '../services/apiClient.js';
import { validateBoundaryGeoJson } from './geojson-validator.js';

const BOUNDARY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const sharedCanvasRenderers = new WeakMap();

function getSharedCanvasRenderer(L) {
  if (!L || typeof L.canvas !== 'function') return undefined;
  let renderer = sharedCanvasRenderers.get(L);
  if (!renderer) {
    renderer = L.canvas({ padding: 0.5 });
    sharedCanvasRenderers.set(L, renderer);
  }
  return renderer;
}

/**
 * Tạo lớp nền bản đồ Leaflet và tự động chuyển sang nguồn dự phòng nếu tile chính bị lỗi.
 */
export function createBaseTileLayer(L, mode, map, onLayerReplaced) {
  if (!L || !map) return null;

  let layer;
  if (mode === 'satellite') {
    layer = L.tileLayer(ESRI_IMAGERY_URL, {
      attribution: '&copy; Google Satellite Hybrid',
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
    });
  } else if (mode === 'landuse') {
    layer = L.tileLayer(OSM_LANDUSE_URL, {
      attribution: OSM_ATTRIBUTION,
      subdomains: ['a', 'b', 'c'],
      maxZoom: 19,
    });
  } else {
    layer = L.tileLayer(CARTO_VOYAGER_URL, {
      attribution: CARTO_ATTRIBUTION,
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
    });
  }

  let errorCount = 0;
  let fallbackTriggered = false;
  layer.on('tileerror', () => {
    errorCount += 1;
    if (fallbackTriggered || errorCount < 4 || !map.hasLayer(layer)) return;
    fallbackTriggered = true;
    map.removeLayer(layer);
    const fallback = L.tileLayer(FALLBACK_CARTO_VOYAGER_URL, {
      attribution: FALLBACK_CARTO_ATTRIBUTION,
      subdomains: 'abcd',
      maxZoom: 20,
    }).addTo(map);
    if (typeof onLayerReplaced === 'function') {
      onLayerReplaced(fallback);
    }
  });

  return layer.addTo(map);
}

/**
 * Tạo lớp WMS ranh giới hành chính cấp xã/phường qua proxy cache backend (tileSize 512px, minZoom 10, tự thử lại khi lỗi tile).
 */
export function createAdminBoundaryWmsLayer(L) {
  if (!L) return null;
  const layer = L.tileLayer.wms(API.CLASSIFY_ADMIN_WMS, {
    layers: 'bando',
    format: 'image/png',
    transparent: true,
    version: '1.3.0',
    tileSize: 512,
    minZoom: 10,
    maxZoom: 20,
    opacity: 0.78,
    zIndex: 350,
    keepBuffer: 4,
    updateWhenZooming: false,
  });

  layer.on('tileerror', (evt) => {
    const img = evt?.tile;
    if (!img) return;
    const attempt = Number(img.dataset?.wmsRetry || 0);
    if (attempt >= 2 || !img.src) return;
    img.dataset.wmsRetry = String(attempt + 1);
    setTimeout(
      () => {
        try {
          const url = new URL(img.src, window.location.origin);
          url.searchParams.set('_retry', String(attempt + 1));
          img.src = url.toString();
        } catch {}
      },
      350 * (attempt + 1)
    );
  });

  return layer;
}

/**
 * Tải và vẽ đồng bộ ranh giới toàn bộ 34 tỉnh/thành phố bằng Canvas (trải đều mọi mức zoom, cache 24 giờ).
 */
export async function fetchAndRenderAllProvinceBoundaries(L, layerGroup, options = {}) {
  if (!L || !layerGroup) return null;
  if (
    !options.forceRefresh &&
    typeof layerGroup.getLayers === 'function' &&
    layerGroup.getLayers().length > 0
  ) {
    return { reused: true };
  }

  const { data } = await cachedGetJson(API.CLASSIFY_PROVINCE_BOUNDARIES, {
    ttlMs: BOUNDARY_CACHE_TTL_MS,
    abortKey: options.abortKey || 'province-boundaries-all',
  });

  if (!data?.featureCollection?.features?.length) return null;

  layerGroup.clearLayers();
  const renderer = getSharedCanvasRenderer(L);
  const layer = L.geoJSON(data.featureCollection, {
    renderer,
    interactive: false,
    style: {
      color: options.color || '#0f766e',
      weight: options.weight || 1.4,
      opacity: options.opacity ?? 0.72,
      dashArray: options.dashArray ?? '5, 3',
      fill: false,
    },
  });
  layerGroup.addLayer(layer);
  return { layer, count: data.featureCollection.features.length };
}

/**
 * Tải và kiểm tra chất lượng GeoJSON ranh giới hành chính (tách riêng bước fetch để chống race condition).
 */
export async function fetchAdminBoundaryGeoJson(code, options = {}) {
  if (!code) return null;
  const { data } = await cachedGetJson(
    `${API.CLASSIFY_ADMIN_BOUNDARY}/${encodeURIComponent(code)}/boundary`,
    {
      ttlMs: BOUNDARY_CACHE_TTL_MS,
      abortKey: options.abortKey,
      staleWhileRevalidate: false,
    }
  );
  const fc = data?.featureCollection;
  const validation = validateBoundaryGeoJson(fc);
  if (!validation.valid) {
    const err = new Error('Dữ liệu GeoJSON ranh giới không hợp lệ');
    err.code = 'INVALID_BOUNDARY_GEOJSON';
    err.reason = validation.reason;
    throw err;
  }
  return fc;
}

/**
 * Vẽ GeoJSON ranh giới hành chính đã kiểm định lên layerGroup.
 */
export function renderAdminBoundaryGeoJson(L, map, layerGroup, featureCollection, options = {}) {
  if (!L || !layerGroup) return null;
  const validation = validateBoundaryGeoJson(featureCollection);
  if (!validation.valid) {
    const err = new Error('Dữ liệu GeoJSON ranh giới không hợp lệ');
    err.code = 'INVALID_BOUNDARY_GEOJSON';
    err.reason = validation.reason;
    throw err;
  }

  const renderer = getSharedCanvasRenderer(L);
  const layer = L.geoJSON(featureCollection, {
    renderer,
    style: {
      color: options.color || '#15803d',
      weight: options.weight || 2.8,
      opacity: 0.95,
      fillColor: options.fillColor || '#16a34a',
      fillOpacity: options.fillOpacity ?? 0.12,
    },
  });
  const bounds = layer.getBounds();
  if (!bounds || !bounds.isValid()) {
    const err = new Error('Phạm vi ranh giới GeoJSON không hợp lệ');
    err.code = 'INVALID_BOUNDARY_GEOJSON';
    throw err;
  }

  layerGroup.clearLayers();
  layerGroup.addLayer(layer);
  if (map && options.fitBounds !== false) {
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: options.maxZoom || 14 });
  }
  return { layer, bounds };
}

/**
 * Tải GeoJSON ranh giới hành chính theo mã tỉnh hoặc mã phường/xã và vẽ lên layerGroup (có cache 24 giờ).
 */
export async function fetchAndRenderAdminBoundary(L, map, layerGroup, code, options = {}) {
  if (!L || !layerGroup || !code) return null;
  const featureCollection = await fetchAdminBoundaryGeoJson(code, options);
  if (typeof options.shouldCommit === 'function' && !options.shouldCommit()) {
    return null;
  }
  const rendered = renderAdminBoundaryGeoJson(L, map, layerGroup, featureCollection, options);
  return { ...rendered, data: { success: true, featureCollection } };
}
