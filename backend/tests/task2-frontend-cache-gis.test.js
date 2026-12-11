// Kiểm thử đơn vị cho tầng cache API dùng chung (apiClient.js) và thuật toán diff marker GIS (map-markers.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadFrontendModules() {
  const apiClientUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/services/apiClient.js')
  ).href;
  const mapMarkersUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/utils/map-markers.js')
  ).href;
  const [apiClient, mapMarkers] = await Promise.all([import(apiClientUrl), import(mapMarkersUrl)]);
  return { apiClient, mapMarkers };
}

test('Task 2 Mục 3: apiClient dedup GET đồng thời, cache theo TTL và cô lập theo tài khoản', async () => {
  const { apiClient } = await loadFrontendModules();
  const originalFetch = global.fetch;
  let fetchCount = 0;
  let activePayload = { count: 1, owner: 'staff1' };

  global.fetch = async (url) => {
    fetchCount += 1;
    await new Promise((r) => setTimeout(r, 15));
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'DATABASE' },
      json: async () => ({ ...activePayload, url, seq: fetchCount }),
    };
  };

  try {
    apiClient.clearApiCache();
    apiClient.setApiCacheUserScope({ id: 10 });

    // 1. Hai lời gọi đồng thời cùng URL chỉ phát 1 HTTP request (dedup)
    const [r1, r2] = await Promise.all([
      apiClient.cachedGetJson('/api/dashboard/stats'),
      apiClient.cachedGetJson('/api/dashboard/stats'),
    ]);
    assert.equal(fetchCount, 1);
    assert.equal(r1.data.seq, 1);
    assert.equal(r2.data.seq, 1);

    // 2. Gọi lại trong hạn TTL không phát thêm HTTP request
    const r3 = await apiClient.cachedGetJson('/api/dashboard/stats');
    assert.equal(fetchCount, 1);
    assert.equal(r3.fromCache, true);
    assert.equal(r3.stale, false);

    // 3. Đổi tài khoản -> cô lập hoàn toàn cache, phải gọi request mới
    activePayload = { count: 99, owner: 'staff2' };
    apiClient.setApiCacheUserScope({ id: 20 });
    const r4 = await apiClient.cachedGetJson('/api/dashboard/stats');
    assert.equal(fetchCount, 2);
    assert.equal(r4.data.owner, 'staff2');
    assert.equal(r4.fromCache, false);
  } finally {
    apiClient.clearApiCache();
    global.fetch = originalFetch;
  }
});

test('Task 2 Mục 3: apiFetch mutation (POST/DELETE) tự vô hiệu hóa cache liên quan và hỗ trợ AbortController', async () => {
  const { apiClient } = await loadFrontendModules();
  const originalFetch = global.fetch;
  let getCount = 0;
  let abortedSignals = 0;

  global.fetch = async (url, options = {}) => {
    if (options.method === 'POST') {
      return {
        ok: true,
        status: 201,
        headers: { get: () => null },
        json: async () => ({ id: 99 }),
      };
    }

    if (options.signal) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          getCount += 1;
          resolve({
            ok: true,
            status: 200,
            headers: { get: () => 'DATABASE' },
            json: async () => ({ items: [getCount] }),
          });
        }, 30);

        options.signal.addEventListener(
          'abort',
          () => {
            abortedSignals += 1;
            clearTimeout(timer);
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          },
          { once: true }
        );
      });
    }

    getCount += 1;
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'DATABASE' },
      json: async () => ({ items: [getCount] }),
    };
  };

  try {
    apiClient.clearApiCache();
    apiClient.setApiCacheUserScope({ id: 1 });

    // Cache /api/projects và /api/laws
    await apiClient.cachedGetJson('/api/projects?page=1');
    await apiClient.cachedGetJson('/api/laws');
    assert.equal(getCount, 2);

    // Thao tác POST /api/projects -> chỉ xóa cache nhóm projects/dashboard/reminders, giữ nguyên /api/laws
    await apiClient.apiFetch('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ tenDuAn: 'A' }),
    });

    await apiClient.cachedGetJson('/api/laws');
    assert.equal(getCount, 2, '/api/laws ít thay đổi không bị xóa bởi CRUD project');

    await apiClient.cachedGetJson('/api/projects?page=1');
    assert.equal(getCount, 3, '/api/projects phải tải lại sau CRUD');

    // Kiểm tra AbortController khi gọi liên tiếp cùng abortKey
    const p1 = apiClient.apiFetch('/api/projects?q=1', { abortKey: 'search-test' }).catch((e) => e);
    const p2 = apiClient.apiFetch('/api/projects?q=2', { abortKey: 'search-test' });
    const [res1, res2] = await Promise.all([p1, p2]);
    assert.equal(res1.name, 'AbortError');
    assert.equal(res2.ok, true);
    assert.equal(abortedSignals, 1);
  } finally {
    apiClient.clearApiCache();
    global.fetch = originalFetch;
  }
});

test('Task 2 Mục 2: diffProjectMarkers tái sử dụng marker không đổi và chỉ thêm/sửa/xóa phần thay đổi', async () => {
  const { mapMarkers } = await loadFrontendModules();

  const p1 = {
    id: 1,
    latitude: 10.77,
    longitude: 106.7,
    nhom_du_an: 'Nhóm II',
    loai_ho_so: 'GPMT',
    ten_du_an: 'Dự án A',
    impact_radius_meters: 1000,
  };
  const p2 = {
    id: 2,
    latitude: 10.8,
    longitude: 106.65,
    nhom_du_an: 'Nhóm I',
    loai_ho_so: 'DTM',
    ten_du_an: 'Dự án B',
    impact_radius_meters: 2000,
  };

  const existing = new Map();
  existing.set(1, { project: p1, signature: mapMarkers.buildProjectMarkerSignature(p1, true) });
  existing.set(2, { project: p2, signature: mapMarkers.buildProjectMarkerSignature(p2, true) });

  // Lọc giữ p1 không đổi, cập nhật trạng thái p2, thêm p3, và xóa p2 ở bước sau
  const p2Updated = { ...p2, nhom_du_an: 'Nhóm III' };
  const p3 = {
    id: 3,
    latitude: 21.02,
    longitude: 105.85,
    nhom_du_an: 'Nhóm IV',
    ten_du_an: 'Dự án C',
  };

  const diff1 = mapMarkers.diffProjectMarkers(existing, [p1, p2Updated, p3], true);
  assert.equal(diff1.unchanged.length, 1);
  assert.equal(diff1.unchanged[0].id, 1);
  assert.equal(diff1.toUpdate.length, 1);
  assert.equal(diff1.toUpdate[0].id, 2);
  assert.equal(diff1.toAdd.length, 1);
  assert.equal(diff1.toAdd[0].id, 3);
  assert.equal(diff1.toRemove.length, 0);

  // Tìm kiếm chỉ còn p1 -> chỉ xóa p2, tái sử dụng p1
  const diff2 = mapMarkers.diffProjectMarkers(existing, [p1], true);
  assert.equal(diff2.unchanged.length, 1);
  assert.equal(diff2.toRemove.length, 1);
  assert.equal(diff2.toRemove[0].id, 2);
  assert.equal(diff2.toAdd.length, 0);
  assert.equal(diff2.toUpdate.length, 0);
});
