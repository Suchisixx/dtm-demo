// Nạp trước danh mục tỉnh; xã/phường được tải và lưu đệm riêng theo tỉnh.
import { shallowRef, ref, onMounted } from 'vue';
import { cachedGetJson } from '../services/apiClient.js';
import { API } from '../utils/constants.js';

const divisions = shallowRef([]);
const isLoaded = ref(false);
const loadError = ref('');
let loadPromise = null;
const provinceUnitPromises = new Map();
const loadedProvinceCodes = new Set();

export function loadDivisions({ forceRefresh = false } = {}) {
  if (!forceRefresh && isLoaded.value && divisions.value.length > 0) {
    return Promise.resolve(divisions.value);
  }
  if (!loadPromise) {
    loadError.value = '';
    loadPromise = cachedGetJson(API.CLASSIFY_ADMIN_CATALOG, {
      ttlMs: 24 * 60 * 60 * 1000,
      staleWhileRevalidate: false,
      forceRefresh,
    })
      .then(({ data }) => {
        const provinces = data?.data;
        if (!data?.success || !Array.isArray(provinces)) {
          throw new Error('Danh mục tỉnh/thành phố trả về không hợp lệ.');
        }
        divisions.value = provinces.map((province) => ({ ...province, wards: [] }));
        isLoaded.value = true;
        return divisions.value;
      })
      .catch((error) => {
        loadError.value = error.message || 'Không thể tải danh mục tỉnh/thành phố.';
        throw error;
      })
      .finally(() => {
        loadPromise = null;
      });
  }
  return loadPromise;
}

export async function loadProvinceUnits(provinceCode, { forceRefresh = false } = {}) {
  const code = String(provinceCode || '').trim();
  if (!code) return [];

  await loadDivisions();
  const province = divisions.value.find((item) => String(item.code) === code);
  if (!province) throw new Error('Không tìm thấy tỉnh/thành phố đã chọn.');
  if (!forceRefresh && loadedProvinceCodes.has(code)) return province.wards;
  if (!provinceUnitPromises.has(code)) {
    loadError.value = '';
    const url = `${API.CLASSIFY_ADMIN_CATALOG}/${encodeURIComponent(code)}`;
    const request = cachedGetJson(url, {
      ttlMs: 24 * 60 * 60 * 1000,
      staleWhileRevalidate: false,
      forceRefresh,
    })
      .then(({ data }) => {
        const units = data?.data;
        if (!data?.success || !Array.isArray(units)) {
          throw new Error('Danh mục xã/phường trả về không hợp lệ.');
        }
        divisions.value = divisions.value.map((item) =>
          String(item.code) === code ? { ...item, wards: units } : item
        );
        loadedProvinceCodes.add(code);
        return units;
      })
      .catch((error) => {
        loadError.value = error.message || 'Không thể tải danh mục xã/phường.';
        throw error;
      })
      .finally(() => {
        provinceUnitPromises.delete(code);
      });
    provinceUnitPromises.set(code, request);
  }
  return provinceUnitPromises.get(code);
}

export function useAdministrativeDivisions() {
  onMounted(() => {
    if (!isLoaded.value) loadDivisions().catch(() => {});
  });

  return {
    divisions,
    isLoaded,
    loadError,
    loadDivisions,
    loadProvinceUnits,
  };
}
