<script setup>
// Phân hệ Bản đồ GIS dự án: trực quan hóa vị trí dự án, vùng đệm tác động và các lớp vùng nhạy cảm.
import {
  ref,
  computed,
  onMounted,
  onUnmounted,
  onActivated,
  onDeactivated,
  watch,
  nextTick,
} from 'vue';
import MapToolbar from './map/MapToolbar.vue';
import MapProjectListSidebar from './map/MapProjectListSidebar.vue';
import MapOverlayControls from './map/MapOverlayControls.vue';
import {
  useAdministrativeDivisions,
  loadDivisions,
  loadProvinceUnits,
} from '../composables/useAdministrativeDivisions.js';
import { loadLeaflet } from '../composables/useLeaflet.js';
import {
  DEFAULT_LAT,
  DEFAULT_LNG,
  DEFAULT_ZOOM,
  NHOM_COLORS,
  EMBEDDED_GIS_LAYERS,
  API,
} from '../utils/constants.js';
import {
  createBaseTileLayer,
  createAdminBoundaryWmsLayer,
  fetchAdminBoundaryGeoJson,
  renderAdminBoundaryGeoJson,
  fetchAndRenderAllProvinceBoundaries,
} from '../utils/map-layers.js';
import {
  matchProvinceByNameOrAlias,
  matchWardByNameOrAlias,
} from '../utils/admin-division-matcher.js';
import { diffProjectMarkers } from '../utils/map-markers.js';
import { logger } from '../utils/logger.js';
import {
  cachedGetJson,
  abortPendingRequest,
  DATA_INVALIDATED_EVENT,
} from '../services/apiClient.js';
import { normalizeString } from '../utils/string-helpers.js';

defineOptions({ name: 'MapTab' });

const emit = defineEmits(['view-project']);

const projects = ref([]);
const error = ref('');
const filterNhom = ref('');
const filterHoSo = ref('');
const filterQcvn = ref('');
const filterTinh = ref('');
const searchQuery = ref('');
const debouncedSearchQuery = ref('');
const selectedProjectId = ref(null);

const activeBaseMap = ref('voyager');
const showImpactBuffers = ref(true);
const showSensitiveLayers = ref(true);
const showAdminBoundary = ref(true);
const activeBoundaryLabel = ref('');
const boundaryStatus = ref('idle'); // 'idle' | 'loading' | 'ready' | 'province_only' | 'not_found' | 'invalid_geojson' | 'service_error'
const boundaryStatusText = ref('');
const { divisions } = useAdministrativeDivisions();
let gisStaticLayers = EMBEDDED_GIS_LAYERS;

let map = null;
let baseTileLayer = null;
let labelTileLayer = null;
let adminBoundaryWmsLayer = null;
let provinceBoundaryLayerGroup = null;
let adminBoundaryLayerGroup = null;
let clusterGroup = null;
let bufferLayerGroup = null;
let sensitiveLayerGroup = null;
const markerMap = new Map();
const markerEntryMap = new Map();
let mapBoundaryReqSeq = 0;
let searchDebounceTimer = null;
let isMapInitializing = false;
let isActiveTab = true;
let isDirty = false;
let listenersAttached = false;
let mapInitCount = 0;
const lastMarkerMetrics = { created: 0, updated: 0, removed: 0, reused: 0 };

const uniqueProvinces = computed(() => {
  const provinces = new Set(projects.value.map((p) => p.tinh).filter(Boolean));
  return Array.from(provinces).sort();
});

const normalizeHoSoCode = (raw) => {
  const text = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/Đ/g, 'D');
  if (
    !text ||
    text === '—' ||
    text === '-' ||
    text === 'NEEDS_REVIEW' ||
    text.includes('CHUA XAC DINH')
  ) {
    return 'CHUA_XAC_DINH';
  }
  if (text.includes('DTM') || text.includes('DANH GIA TAC DONG')) return 'DTM';
  if (text.includes('GPMT') || text.includes('GIAY PHEP MOI TRUONG')) return 'GPMT';
  if (text.includes('DKMT') || text.includes('DANG KY MOI TRUONG')) return 'DKMT';
  return text;
};

const formatHoSoLabel = (raw) => {
  const code = normalizeHoSoCode(raw);
  if (code === 'DTM') return 'ĐTM';
  if (code === 'GPMT') return 'GPMT';
  if (code === 'DKMT') return 'ĐKMT';
  return 'Chưa xác định';
};

const filteredProjects = computed(() => {
  const q = normalizeString(debouncedSearchQuery.value.trim());
  return projects.value.filter((p) => {
    const matchNhom = !filterNhom.value || (p.nhom_du_an || 'Cần rà soát') === filterNhom.value;
    const matchHoSo = !filterHoSo.value || normalizeHoSoCode(p.loai_ho_so) === filterHoSo.value;
    const matchQcvn =
      !filterQcvn.value ||
      (filterQcvn.value === 'dat'
        ? p.quan_trac_gan_nhat_trang_thai === 'dat' ||
          p.quan_trac_gan_nhat_trang_thai === 'dat_chuan'
        : p.quan_trac_gan_nhat_trang_thai === filterQcvn.value);
    const matchTinh = !filterTinh.value || p.tinh === filterTinh.value;
    const matchSearch =
      !q ||
      normalizeString(p.ten_du_an || '').includes(q) ||
      normalizeString(p.dia_chi || '').includes(q);
    return (
      matchNhom && matchHoSo && matchQcvn && matchTinh && matchSearch && p.latitude && p.longitude
    );
  });
});

const getNhomColor = (nhom) => {
  if (nhom === 'Cần rà soát') return '#6B7280';
  return NHOM_COLORS[nhom] || NHOM_COLORS.default;
};

const getQcvnBadgeMeta = (status) => {
  switch (status) {
    case 'vuot_nguong':
      return {
        cls: 'vuot_nguong',
        listLabel: 'Vượt QCVN',
        popupLabel: 'Vượt ngưỡng',
        bg: '#FDF0F0',
        color: '#D65B5B',
      };
    case 'canh_bao':
      return {
        cls: 'canh_bao',
        listLabel: 'Cảnh báo',
        popupLabel: 'Cảnh báo',
        bg: '#FCF6EC',
        color: '#D99A38',
      };
    case 'dat':
    case 'dat_chuan':
      return {
        cls: 'dat',
        listLabel: 'Đạt QCVN',
        popupLabel: 'Đạt chuẩn',
        bg: '#EAF5EF',
        color: '#25845B',
      };
    case 'chua_du_thong_so':
      return {
        cls: 'chua_du_thong_so',
        listLabel: 'Thiếu chỉ tiêu',
        popupLabel: 'Chưa đủ thông số',
        bg: '#EFF4F8',
        color: '#475569',
      };
    case 'period_mismatch':
      return {
        cls: 'can_ra_soat',
        listLabel: 'Lệch chu kỳ',
        popupLabel: 'Lệch chu kỳ lấy mẫu',
        bg: '#F3F4F6',
        color: '#4B5563',
      };
    case 'can_ra_soat':
    default:
      return {
        cls: 'can_ra_soat',
        listLabel: 'Cần rà soát',
        popupLabel: 'Cần rà soát',
        bg: '#F3F4F6',
        color: '#4B5563',
      };
  }
};

const switchBaseMap = (mode) => {
  activeBaseMap.value = mode;
  if (!map || !window.L) return;

  if (baseTileLayer) {
    map.removeLayer(baseTileLayer);
    baseTileLayer = null;
  }
  if (labelTileLayer) {
    map.removeLayer(labelTileLayer);
    labelTileLayer = null;
  }

  baseTileLayer = createBaseTileLayer(window.L, mode, map, (fallbackLayer) => {
    baseTileLayer = fallbackLayer;
  });
};

const syncAdminWmsLayer = () => {
  if (!map || !window.L) return;
  if (showAdminBoundary.value) {
    if (provinceBoundaryLayerGroup && !map.hasLayer(provinceBoundaryLayerGroup)) {
      provinceBoundaryLayerGroup.addTo(map);
    }
    if (provinceBoundaryLayerGroup) {
      fetchAndRenderAllProvinceBoundaries(window.L, provinceBoundaryLayerGroup, {
        abortKey: 'map-province-boundaries',
      }).catch((err) => {
        if (err && err.name !== 'AbortError') {
          logger.warn('Không tải được lớp nền ranh giới 34 tỉnh/TP:', err);
        }
      });
    }
    if (!adminBoundaryWmsLayer) {
      adminBoundaryWmsLayer = createAdminBoundaryWmsLayer(window.L);
    }
    if (adminBoundaryWmsLayer && !map.hasLayer(adminBoundaryWmsLayer)) {
      adminBoundaryWmsLayer.addTo(map);
    } else if (adminBoundaryWmsLayer && typeof adminBoundaryWmsLayer.redraw === 'function') {
      adminBoundaryWmsLayer.redraw();
    }
  } else {
    // Chỉ ẩn lớp ranh giới toàn quốc (WMS + 34 tỉnh), không xóa GeoJSON highlight của dự án đang chọn
    if (provinceBoundaryLayerGroup && map.hasLayer(provinceBoundaryLayerGroup)) {
      map.removeLayer(provinceBoundaryLayerGroup);
    }
    if (adminBoundaryWmsLayer && map.hasLayer(adminBoundaryWmsLayer)) {
      map.removeLayer(adminBoundaryWmsLayer);
    }
  }
};

const toggleAdminBoundary = () => {
  showAdminBoundary.value = !showAdminBoundary.value;
  syncAdminWmsLayer();
};

const findAdminUnitCode = async (provinceName, wardName) => {
  const list = divisions.value || [];
  if (!provinceName || list.length === 0) {
    return { level: 'none', code: null, reason: 'MISSING_PROVINCE' };
  }

  const provMatch = matchProvinceByNameOrAlias(list, provinceName);
  if (!provMatch.match) {
    return {
      level: 'none',
      code: null,
      reason: provMatch.status === 'AMBIGUOUS' ? 'AMBIGUOUS_PROVINCE' : 'PROVINCE_NOT_FOUND',
    };
  }

  let prov = provMatch.match;
  if (wardName) {
    await loadProvinceUnits(prov.code);
    prov = (divisions.value || []).find((p) => String(p.code) === String(prov.code)) || prov;
    const wardMatch = matchWardByNameOrAlias(prov, wardName);
    if (wardMatch.match) {
      return {
        level: 'ward',
        code: wardMatch.match.code,
        label: `${wardMatch.match.name}, ${prov.name}`,
        provinceCode: prov.code,
        provinceName: prov.name,
        missingWard: false,
      };
    }
    return {
      level: 'province_only',
      code: prov.code,
      label: prov.name,
      provinceCode: prov.code,
      provinceName: prov.name,
      missingWard: true,
    };
  }

  return {
    level: 'province',
    code: prov.code,
    label: prov.name,
    provinceCode: prov.code,
    provinceName: prov.name,
    missingWard: false,
  };
};

const locateAdminUnitByCoordinates = async (lat, lng) => {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return null;
  if (numLat === 0 && numLng === 0) return null;
  if (numLat < -90 || numLat > 90 || numLng < -180 || numLng > 180) return null;

  const { data } = await cachedGetJson(
    `${API.CLASSIFY_ADMIN_LOCATE}?lat=${encodeURIComponent(numLat)}&lng=${encodeURIComponent(numLng)}`,
    {
      ttlMs: 300000,
      abortKey: 'map-unit-locate',
      staleWhileRevalidate: false,
    }
  );
  const located = data?.result;
  if (!located?.unit?.code) return null;
  return {
    level: 'ward',
    code: located.unit.code,
    label: located.province?.name
      ? `${located.unit.name}, ${located.province.name}`
      : located.unit.name,
    provinceCode: located.province?.code || null,
    provinceName: located.province?.name || '',
    missingWard: false,
  };
};

const highlightProjectBoundary = async ({
  provinceName,
  wardName,
  lat = null,
  lng = null,
  fitBounds = false,
}) => {
  if (!map || !window.L || !adminBoundaryLayerGroup) return;
  const reqId = ++mapBoundaryReqSeq;
  abortPendingRequest('map-unit-locate');
  abortPendingRequest('map-unit-boundary');

  boundaryStatus.value = 'loading';
  boundaryStatusText.value = 'Đang tải ranh giới hành chính...';

  try {
    let resolved = null;

    // 1. Ưu tiên xác định địa giới hiện hành bằng tọa độ dự án
    if (lat !== null && lng !== null && lat !== undefined && lng !== undefined) {
      try {
        resolved = await locateAdminUnitByCoordinates(lat, lng);
      } catch (locErr) {
        if (locErr && locErr.name === 'AbortError') return;
        // Tiếp tục đối chiếu theo tên & alias nếu dịch vụ locate tạm lỗi
      }
      if (reqId !== mapBoundaryReqSeq) return;
    }

    // 2. Đối chiếu tên hiện hành và alias nếu chưa xác định được từ tọa độ
    if (!resolved) {
      await loadDivisions();
      if (reqId !== mapBoundaryReqSeq) return;
      resolved = await findAdminUnitCode(provinceName, wardName);
      if (reqId !== mapBoundaryReqSeq) return;
    }

    if (!resolved || !resolved.code) {
      boundaryStatus.value = 'not_found';
      boundaryStatusText.value = 'Không tìm thấy đơn vị hành chính phù hợp';
      activeBoundaryLabel.value = '';
      return;
    }

    // 3. Tải và kiểm tra chất lượng GeoJSON trước khi chạm vào layerGroup
    const featureCollection = await fetchAdminBoundaryGeoJson(resolved.code, {
      abortKey: 'map-unit-boundary',
    });
    if (reqId !== mapBoundaryReqSeq) return;

    renderAdminBoundaryGeoJson(window.L, map, adminBoundaryLayerGroup, featureCollection, {
      fitBounds,
      maxZoom: resolved.level === 'ward' ? 14 : 11,
      color: '#15803d',
      fillColor: '#16a34a',
      weight: 2.8,
      fillOpacity: 0.1,
    });

    if (reqId !== mapBoundaryReqSeq) return;
    activeBoundaryLabel.value = resolved.label;
    if (resolved.missingWard) {
      boundaryStatus.value = 'province_only';
      boundaryStatusText.value = `Chưa có dữ liệu ranh giới cấp xã • Đang hiển thị: ${resolved.label}`;
    } else {
      boundaryStatus.value = 'ready';
      boundaryStatusText.value = `Ranh giới: ${resolved.label}`;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    if (reqId !== mapBoundaryReqSeq) return;
    logger.warn('Không tải được ranh giới hành chính trên MapTab:', err);
    if (err && err.code === 'INVALID_BOUNDARY_GEOJSON') {
      boundaryStatus.value = 'invalid_geojson';
      boundaryStatusText.value = 'Dữ liệu ranh giới GeoJSON không hợp lệ';
    } else {
      boundaryStatus.value = 'service_error';
      boundaryStatusText.value = 'Dịch vụ bản đồ tạm thời không phản hồi';
    }
  }
};

const renderStaticGisOverlays = () => {
  if (!map || !sensitiveLayerGroup || !window.L) return;
  sensitiveLayerGroup.clearLayers();
  if (!showSensitiveLayers.value || !gisStaticLayers) return;

  for (const kcn of gisStaticLayers.industrialParks || []) {
    const circle = window.L.circle([kcn.lat, kcn.lng], {
      radius: kcn.radiusKm * 1000,
      color: '#7C3AED',
      weight: 1.5,
      dashArray: '4, 4',
      fillColor: '#8B5CF6',
      fillOpacity: 0.16,
    });
    circle.bindTooltip(
      `<div style="font-family:'Be Vietnam Pro',sans-serif;font-size:12px">
        <strong style="color:#7C3AED">${kcn.name}</strong><br/>
        <span>Địa bàn: ${kcn.province} (Bán kính ~${kcn.radiusKm} km)</span>
      </div>`,
      { sticky: true }
    );
    sensitiveLayerGroup.addLayer(circle);
  }

  for (const sz of gisStaticLayers.sensitiveZones || []) {
    const circle = window.L.circle([sz.lat, sz.lng], {
      radius: sz.radiusKm * 1000,
      color: '#D65B5B',
      weight: 1.5,
      dashArray: '6, 4',
      fillColor: '#D65B5B',
      fillOpacity: 0.12,
    });
    circle.bindTooltip(
      `<div style="font-family:'Be Vietnam Pro',sans-serif;font-size:12px">
        <strong style="color:#D65B5B">Vùng bảo vệ: ${sz.name}</strong><br/>
        <span>Bán kính nhạy cảm: ${sz.radiusKm} km (${sz.ref})</span>
      </div>`,
      { sticky: true }
    );
    sensitiveLayerGroup.addLayer(circle);
  }
};

const toggleImpactBuffers = () => {
  showImpactBuffers.value = !showImpactBuffers.value;
  updateMapMarkers(false);
};

const toggleSensitiveLayers = () => {
  showSensitiveLayers.value = !showSensitiveLayers.value;
  renderStaticGisOverlays();
};

const createProjectLayerEntry = (p, signature) => {
  const color = getNhomColor(p.nhom_du_an);
  const radiusMeters = Number(p.impact_radius_meters) || 1000;

  let bufferCircle = null;
  if (showImpactBuffers.value && bufferLayerGroup) {
    bufferCircle = window.L.circle([p.latitude, p.longitude], {
      radius: radiusMeters,
      color,
      weight: 1.5,
      dashArray: '5, 4',
      fillColor: color,
      fillOpacity: 0.12,
    });
    bufferCircle.bindTooltip(
      `<strong>${p.ten_du_an}</strong><br/>Phạm vi ảnh hưởng dự kiến: ${(radiusMeters / 1000).toFixed(1)} km`,
      { sticky: true }
    );
    bufferLayerGroup.addLayer(bufferCircle);
  }

  const iconHtml = `
    <div class="gis-pin" style="--pin-color: ${color}">
      <svg viewBox="0 0 24 36" width="28" height="38">
        <path fill="${color}" stroke="#ffffff" stroke-width="1.8" d="M12 0C5.38 0 0 5.38 0 12c0 9 12 24 12 24s12-15 12-24c0-6.62-5.38-12-12-12z" filter="drop-shadow(0 3px 6px rgba(0,0,0,0.35))"/>
        <circle cx="12" cy="12" r="4.5" fill="#ffffff"/>
      </svg>
    </div>
  `;

  const customIcon = window.L.divIcon({
    html: iconHtml,
    className: 'custom-gis-pin-icon',
    iconSize: [28, 38],
    iconAnchor: [14, 38],
    popupAnchor: [0, -38],
  });

  const marker = window.L.marker([p.latitude, p.longitude], { icon: customIcon });
  const qcvnMeta = p.quan_trac_gan_nhat_trang_thai
    ? getQcvnBadgeMeta(p.quan_trac_gan_nhat_trang_thai)
    : null;

  const popupContent = `
    <div style="min-width:250px;max-width:290px;font-family:'Be Vietnam Pro',sans-serif;padding:4px 2px">
      <div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#192A21;line-height:1.4">${p.ten_du_an || 'Chưa có tên'}</div>
      <div style="font-size:12px;color:#526158;margin-bottom:8px;line-height:1.4">${p.dia_chi || p.tinh || 'Chưa có địa chỉ'}</div>
      <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">
        <span style="background:${color};color:#fff;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px">${p.nhom_du_an || 'Cần rà soát'}</span>
        <span style="background:#EFF4F8;color:#5681A5;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px">${formatHoSoLabel(p.loai_ho_so)}</span>
        <span style="background:#F0F4F1;color:#286B4F;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px">R=${(radiusMeters / 1000).toFixed(1)}km</span>
      </div>
      <div style="font-size:12px;color:#526158;margin-bottom:4px;line-height:1.4"><strong style="color:#192A21">Thẩm quyền:</strong> ${p.co_quan || '—'}</div>
      ${p.nt || p.kt ? `<div style="font-size:12px;color:#526158;margin-bottom:4px;line-height:1.4"><strong style="color:#192A21">Phát thải:</strong> NT ${p.nt || 0} m³/ngđ • KT ${p.kt || 0} m³/h</div>` : ''}
      <div style="font-size:12px;color:#526158;margin-bottom:8px;line-height:1.4"><strong style="color:#192A21">Phụ trách:</strong> ${p.user_name || '—'}</div>
      ${
        qcvnMeta
          ? `
      <div style="font-size:12px;margin-bottom:8px;display:flex;align-items:center;gap:6px;line-height:1.4">
        <strong style="color:#192A21">Quan trắc:</strong>
        <span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600;background:${qcvnMeta.bg};color:${qcvnMeta.color}">
          ${qcvnMeta.popupLabel}
        </span>
      </div>`
          : ''
      }
      <div style="margin-top:10px">
        <button type="button" class="gis-popup-btn" onclick="window.__gisViewProject(${p.id})">
          Mở chi tiết hồ sơ dự án <i class="ti ti-arrow-right" style="vertical-align:-1px"></i>
        </button>
      </div>
    </div>
  `;

  marker.bindPopup(popupContent);
  clusterGroup.addLayer(marker);

  return { project: p, marker, bufferCircle, signature };
};

const removeLayerEntry = (id, entry) => {
  if (!entry) return;
  if (entry.marker && clusterGroup) {
    clusterGroup.removeLayer(entry.marker);
  }
  if (entry.bufferCircle && bufferLayerGroup) {
    bufferLayerGroup.removeLayer(entry.bufferCircle);
  }
  markerMap.delete(id);
  markerEntryMap.delete(id);
};

const updateMapMarkers = (shouldFit = true) => {
  if (!map || !clusterGroup || !window.L) return;

  const nextList = filteredProjects.value;
  const { toAdd, toUpdate, toRemove, unchanged } = diffProjectMarkers(
    markerEntryMap,
    nextList,
    showImpactBuffers.value
  );

  lastMarkerMetrics.created = toAdd.length;
  lastMarkerMetrics.updated = toUpdate.length;
  lastMarkerMetrics.removed = toRemove.length;
  lastMarkerMetrics.reused = unchanged.length;

  if (toAdd.length === 0 && toUpdate.length === 0 && toRemove.length === 0) {
    return;
  }

  for (const { id, entry } of toRemove) {
    removeLayerEntry(id, entry);
  }

  for (const { id, project, signature, existing } of toUpdate) {
    removeLayerEntry(id, existing);
    const entry = createProjectLayerEntry(project, signature);
    markerEntryMap.set(id, entry);
    markerMap.set(id, entry.marker);
  }

  for (const { id, project, signature } of toAdd) {
    const entry = createProjectLayerEntry(project, signature);
    markerEntryMap.set(id, entry);
    markerMap.set(id, entry.marker);
  }

  const displaySetChanged = toAdd.length > 0 || toRemove.length > 0;
  if (shouldFit && displaySetChanged && nextList.length > 0) {
    if (nextList.length === 1) {
      const p = nextList[0];
      map.flyTo([p.latitude, p.longitude], 13, { duration: 1 });
    } else {
      const bounds = window.L.latLngBounds(nextList.map((p) => [p.latitude, p.longitude]));
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
    }
  }
};

const focusProject = (p) => {
  selectedProjectId.value = p.id;
  if (!map) return;
  map.flyTo([p.latitude, p.longitude], 15, { duration: 1 });
  const wardName = p.phuong_xa || p.form_data?.phuongXa || p.form_data?.ward || '';
  highlightProjectBoundary({
    provinceName: p.tinh,
    wardName,
    lat: p.latitude,
    lng: p.longitude,
    fitBounds: false,
  });
  const marker = markerMap.get(p.id);
  if (marker) {
    setTimeout(() => {
      marker.openPopup();
    }, 900);
  }
};

watch(searchQuery, (nextVal) => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer);
  }
  searchDebounceTimer = setTimeout(() => {
    debouncedSearchQuery.value = nextVal;
    updateMapMarkers(true);
  }, 300);
});

watch([filterNhom, filterHoSo, filterQcvn, filterTinh], () => {
  updateMapMarkers(true);
  if (filterTinh.value) {
    highlightProjectBoundary({ provinceName: filterTinh.value, fitBounds: true });
  } else if (adminBoundaryLayerGroup && !selectedProjectId.value) {
    adminBoundaryLayerGroup.clearLayers();
    activeBoundaryLabel.value = '';
    boundaryStatus.value = 'idle';
    boundaryStatusText.value = '';
  }
});

const isLoadingMap = ref(false);
const isLeafletLoading = ref(false);
const leafletError = ref('');
let isUnmounted = false;

const fetchData = async ({ silent = false, forceRefresh = false } = {}) => {
  const showLoading = !silent && projects.value.length === 0;
  if (showLoading) {
    isLoadingMap.value = true;
  }
  if (!silent) {
    error.value = '';
  }
  try {
    renderStaticGisOverlays();
    const [geoPayload, layersPayload] = await Promise.all([
      cachedGetJson(API.PROJECTS_GEO, {
        abortKey: 'map-projects-geo',
        forceRefresh,
        onBackgroundUpdate: (fresh) => {
          if (Array.isArray(fresh?.data)) {
            projects.value = fresh.data;
            updateMapMarkers(false);
          }
        },
      }),
      cachedGetJson(API.CLASSIFY_GIS_LAYERS, {
        abortKey: 'map-gis-layers',
      }).catch(() => null),
    ]);

    projects.value = Array.isArray(geoPayload?.data) ? geoPayload.data : [];

    if (layersPayload?.data?.industrialParks) {
      gisStaticLayers = layersPayload.data;
      renderStaticGisOverlays();
    }

    isDirty = false;
    updateMapMarkers(!silent);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    if (!silent || projects.value.length === 0) {
      error.value = err.message || 'Không thể tải dữ liệu bản đồ dự án';
    }
    logger.error(err);
  } finally {
    if (showLoading) {
      isLoadingMap.value = false;
    }
  }
};

const handleWindowResize = () => {
  if (map) map.invalidateSize();
};

const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible' && map && isActiveTab) {
    setTimeout(() => {
      if (map && isActiveTab) map.invalidateSize();
    }, 120);
  }
};

const handleDataInvalidated = (evt) => {
  const groups = evt?.detail?.groups || [];
  if (!groups.includes('projects') && !groups.includes('qcvn-samples')) return;
  if (isActiveTab) {
    fetchData({ silent: true, forceRefresh: true });
  } else {
    isDirty = true;
  }
};

const attachMapListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;
  window.addEventListener('resize', handleWindowResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);
};

const detachMapListeners = () => {
  if (!listenersAttached) return;
  listenersAttached = false;
  window.removeEventListener('resize', handleWindowResize);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
};

const initMap = async () => {
  if (map || isMapInitializing) return;
  isMapInitializing = true;
  isLeafletLoading.value = true;
  leafletError.value = '';
  try {
    const L = await loadLeaflet();
    if (isUnmounted) return;

    await nextTick();
    if (isUnmounted || !document.getElementById('gis-map')) return;

    map = L.map('gis-map', { zoomControl: false }).setView(
      [DEFAULT_LAT, DEFAULT_LNG],
      DEFAULT_ZOOM
    );
    mapInitCount += 1;
    L.control.zoom({ position: 'bottomleft' }).addTo(map);

    switchBaseMap(activeBaseMap.value);

    provinceBoundaryLayerGroup = L.layerGroup();
    adminBoundaryLayerGroup = L.layerGroup().addTo(map);
    syncAdminWmsLayer();
    sensitiveLayerGroup = L.layerGroup().addTo(map);
    bufferLayerGroup = L.layerGroup().addTo(map);

    setTimeout(() => {
      if (map) map.invalidateSize();
    }, 250);

    if (L.markerClusterGroup) {
      clusterGroup = L.markerClusterGroup({
        maxClusterRadius: 40,
        showCoverageOnHover: false,
      });
      map.addLayer(clusterGroup);
    } else {
      clusterGroup = L.featureGroup().addTo(map);
    }

    isLeafletLoading.value = false;
    await fetchData();
  } catch (err) {
    if (isUnmounted) return;
    logger.error('Lỗi tải thư viện bản đồ Leaflet:', err);
    leafletError.value =
      'Không thể tải thư viện bản đồ. Vui lòng kiểm tra kết nối mạng và thử lại.';
    isLeafletLoading.value = false;
  } finally {
    isMapInitializing = false;
  }
};

onMounted(() => {
  isUnmounted = false;
  isActiveTab = true;
  window.__gisViewProject = (id) => {
    emit('view-project', id);
  };
  window.addEventListener(DATA_INVALIDATED_EVENT, handleDataInvalidated);
  attachMapListeners();
  initMap();
});

onActivated(() => {
  isActiveTab = true;
  attachMapListeners();
  nextTick(() => {
    if (map) {
      map.invalidateSize();
    }
  });
  if (isDirty) {
    fetchData({ silent: true, forceRefresh: true });
  }
});

onDeactivated(() => {
  isActiveTab = false;
  detachMapListeners();
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  abortPendingRequest('map-projects-geo');
  abortPendingRequest('map-gis-layers');
  abortPendingRequest('map-unit-locate');
  abortPendingRequest('map-unit-boundary');
  if (map) {
    map.closePopup();
  }
});

onUnmounted(() => {
  isUnmounted = true;
  isActiveTab = false;
  detachMapListeners();
  window.removeEventListener(DATA_INVALIDATED_EVENT, handleDataInvalidated);
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
  abortPendingRequest('map-projects-geo');
  abortPendingRequest('map-gis-layers');
  abortPendingRequest('map-unit-locate');
  abortPendingRequest('map-unit-boundary');
  markerMap.clear();
  markerEntryMap.clear();
  if (map) {
    map.remove();
    map = null;
  }
  delete window.__gisViewProject;
});
</script>

<template>
  <div class="page fade-up">
    <div class="container">
      <!-- Tiêu đề trang -->
      <div class="page-header">
        <div>
          <h2 class="section-head">Bản đồ Không gian Dự án (GIS Workspace)</h2>
          <p class="section-desc">
            Trực quan hóa vị trí địa lý các dự án đầu tư, vùng đệm tác động môi trường, phân khu Khu
            công nghiệp / vùng nhạy cảm và trạng thái quan trắc QCVN trên nền bản đồ số.
          </p>
        </div>
      </div>

      <div class="card map-workspace-card">
        <MapToolbar
          :search-query="searchQuery"
          :filter-nhom="filterNhom"
          :filter-ho-so="filterHoSo"
          :filter-qcvn="filterQcvn"
          :filter-tinh="filterTinh"
          :unique-provinces="uniqueProvinces"
          :filtered-count="filteredProjects.length"
          :total-count="projects.length"
          @update:search-query="searchQuery = $event"
          @update:filter-nhom="filterNhom = $event"
          @update:filter-ho-so="filterHoSo = $event"
          @update:filter-qcvn="filterQcvn = $event"
          @update:filter-tinh="filterTinh = $event"
        />

        <div
          v-if="error"
          style="
            padding: 12px 16px;
            background: var(--red-bg);
            color: var(--red);
            border-bottom: 1px solid var(--danger-border);
            font-size: 13px;
          "
        >
          <i class="ti ti-alert-circle"></i> {{ error }}
        </div>

        <!-- Vùng làm việc chia đôi: danh sách và bản đồ -->
        <div class="map-layout">
          <MapProjectListSidebar
            :filtered-projects="filteredProjects"
            :selected-project-id="selectedProjectId"
            :get-nhom-color="getNhomColor"
            :format-ho-so-label="formatHoSoLabel"
            :get-qcvn-badge-meta="getQcvnBadgeMeta"
            @focus-project="focusProject"
            @view-project="emit('view-project', $event)"
          />
          <!-- Khu vực bên phải: bản đồ GIS tương tác -->
          <div class="map-container">
            <MapOverlayControls
              :active-base-map="activeBaseMap"
              :show-admin-boundary="showAdminBoundary"
              :show-impact-buffers="showImpactBuffers"
              :show-sensitive-layers="showSensitiveLayers"
              @switch-basemap="switchBaseMap"
              @toggle-admin-boundary="toggleAdminBoundary"
              @toggle-impact-buffers="toggleImpactBuffers"
              @toggle-sensitive-layers="toggleSensitiveLayers"
            />
            <div id="gis-map" class="map-view"></div>

            <div
              v-if="isLeafletLoading || leafletError"
              style="
                position: absolute;
                inset: 0;
                z-index: 500;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 10px;
                background: rgba(248, 250, 249, 0.92);
                padding: 20px;
                text-align: center;
              "
            >
              <template v-if="isLeafletLoading">
                <i class="ti ti-loader-2" style="font-size: 26px; color: var(--accent)"></i>
                <span style="font-size: 13.5px; font-weight: 600; color: var(--text1)"
                  >Đang tải bản đồ…</span
                >
              </template>
              <template v-else>
                <i class="ti ti-wifi-off" style="font-size: 26px; color: var(--red)"></i>
                <span style="font-size: 13.5px; color: var(--red); max-width: 340px">{{
                  leafletError
                }}</span>
                <button type="button" class="btn-primary btn-sm" @click="initMap">
                  <i class="ti ti-refresh"></i>
                  <span>Thử lại</span>
                </button>
              </template>
            </div>

            <div
              v-if="boundaryStatusText"
              :style="{
                position: 'absolute',
                left: '56px',
                bottom: '14px',
                zIndex: 400,
                background: 'rgba(255,255,255,0.96)',
                border:
                  boundaryStatus === 'service_error' || boundaryStatus === 'invalid_geojson'
                    ? '1px solid #fecaca'
                    : boundaryStatus === 'not_found' || boundaryStatus === 'province_only'
                      ? '1px solid #fde68a'
                      : '1px solid #86efac',
                color:
                  boundaryStatus === 'service_error' || boundaryStatus === 'invalid_geojson'
                    ? '#b91c1c'
                    : boundaryStatus === 'not_found' || boundaryStatus === 'province_only'
                      ? '#92400e'
                      : '#166534',
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: 600,
                boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }"
            >
              <i
                class="ti"
                :class="
                  boundaryStatus === 'loading'
                    ? 'ti-loader-2'
                    : boundaryStatus === 'service_error' || boundaryStatus === 'invalid_geojson'
                      ? 'ti-alert-triangle'
                      : boundaryStatus === 'not_found' || boundaryStatus === 'province_only'
                        ? 'ti-info-circle'
                        : 'ti-map-pin-check'
                "
              ></i>
              <span>{{ boundaryStatusText }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map-workspace-card {
  padding: 0;
  overflow: hidden;
  margin-bottom: 0;
}

.map-layout {
  display: flex;
  height: calc(100vh - 235px);
  min-height: 540px;
}

.map-container {
  position: relative;
  flex: 1;
  height: 100%;
}

.map-view {
  width: 100%;
  height: 100%;
  background: var(--surface2);
}

@media (max-width: 900px) {
  .map-layout {
    flex-direction: column-reverse;
    height: auto;
  }
  .map-container {
    height: 440px;
  }
}
</style>
