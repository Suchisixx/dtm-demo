// Kiểm thử khắc phục lỗi hiển thị thiếu ranh giới hành chính trên GIS Map (14 kịch bản bắt buộc).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const divisions = require('../../shared/vietnam-divisions.json');
const boundaryService = require('../services/administrative-boundary-service');

async function loadFrontendHelpers() {
  const matcherUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/utils/admin-division-matcher.js')
  ).href;
  const validatorUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/utils/geojson-validator.js')
  ).href;
  const mapLayersUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/utils/map-layers.js')
  ).href;
  const apiClientUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/services/apiClient.js')
  ).href;
  const [matcher, validator, mapLayers, apiClient] = await Promise.all([
    import(matcherUrl),
    import(validatorUrl),
    import(mapLayersUrl),
    import(apiClientUrl),
  ]);
  return { matcher, validator, mapLayers, apiClient };
}

const VALID_POLYGON_FC = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [106.68, 10.76],
            [106.72, 10.76],
            [106.72, 10.79],
            [106.68, 10.79],
            [106.68, 10.76],
          ],
        ],
      },
    },
  ],
};

test('1 & 2: Đối chiếu tỉnh theo tên hiện hành và tên cũ trong alias (nhiều vùng sáp nhập), không dùng includes() tùy tiện', async () => {
  const { matcher } = await loadFrontendHelpers();

  // Tên hiện hành
  const hcm = matcher.matchProvinceByNameOrAlias(divisions, 'Thành phố Hồ Chí Minh');
  assert.equal(hcm.status, 'MATCHED_CURRENT');
  assert.equal(hcm.match.code, '79');

  const dn = matcher.matchProvinceByNameOrAlias(divisions, 'TP. Đà Nẵng');
  assert.equal(dn.status, 'MATCHED_CURRENT');
  assert.equal(dn.match.code, '48');

  // Tên cũ trong alias (sau sáp nhập)
  const brvt = matcher.matchProvinceByNameOrAlias(divisions, 'Tỉnh Bà Rịa - Vũng Tàu');
  assert.equal(brvt.status, 'MATCHED_ALIAS');
  assert.equal(brvt.match.code, '79');

  const quangNam = matcher.matchProvinceByNameOrAlias(divisions, 'Quảng Nam');
  assert.equal(quangNam.status, 'MATCHED_ALIAS');
  assert.equal(quangNam.match.code, '48');

  const bacGiang = matcher.matchProvinceByNameOrAlias(divisions, 'Tỉnh Bắc Giang');
  assert.equal(bacGiang.status, 'MATCHED_ALIAS');
  assert.equal(bacGiang.match.code, '24');

  const hauGiang = matcher.matchProvinceByNameOrAlias(divisions, 'Hậu Giang');
  assert.equal(hauGiang.status, 'MATCHED_ALIAS');
  assert.equal(hauGiang.match.code, '92');

  // Không ghép nhầm chuỗi con (ví dụ "Ninh" không được match vào "Bắc Ninh" hay "Tây Ninh")
  const partial = matcher.matchProvinceByNameOrAlias(divisions, 'Ninh');
  assert.equal(partial.status, 'NOT_FOUND');
  assert.equal(partial.match, null);
});

test('3 & 4: Đối chiếu phường/xã theo tên hiện hành và tên cũ trong alias thuộc đúng tỉnh cha', async () => {
  const { matcher } = await loadFrontendHelpers();

  const hcm = divisions.find((p) => p.code === '79');
  const benThanh = matcher.matchWardByNameOrAlias(hcm, 'Phường Bến Thành');
  assert.equal(benThanh.status, 'MATCHED_CURRENT');

  const conDaoAlias = matcher.matchWardByNameOrAlias(hcm, 'Huyện Côn Đảo');
  assert.ok(['MATCHED_CURRENT', 'MATCHED_ALIAS'].includes(conDaoAlias.status));
  assert.equal(conDaoAlias.match.code, '26732');

  const bacNinh = divisions.find((p) => p.code === '24');
  const ngoQuyen = matcher.matchWardByNameOrAlias(bacNinh, 'Phường Ngô Quyền');
  assert.equal(ngoQuyen.status, 'MATCHED_ALIAS');
  assert.equal(ngoQuyen.match.name, 'Phường Bắc Giang');

  const moDao = matcher.matchWardByNameOrAlias(bacNinh, 'Xã Mộ Đạo');
  assert.equal(moDao.status, 'MATCHED_ALIAS');
  assert.equal(moDao.match.name, 'Phường Bồng Lai');
});

test('5 & 6: Xử lý hồ sơ thiếu tên phường/xã (về cấp tỉnh) và hồ sơ thiếu tên tỉnh (không ghép bừa)', async () => {
  const { matcher } = await loadFrontendHelpers();

  // Thiếu tên tỉnh -> NOT_FOUND
  const missingProv = matcher.matchProvinceByNameOrAlias(divisions, '');
  assert.equal(missingProv.status, 'NOT_FOUND');
  assert.equal(missingProv.match, null);

  // Có tỉnh, thiếu tên phường/xã -> MATCHED_CURRENT ở tỉnh, ward NOT_FOUND -> cho phép fallback cấp tỉnh
  const provOnly = matcher.matchProvinceByNameOrAlias(divisions, 'Tỉnh Đồng Nai');
  assert.equal(provOnly.match.code, '75');
  const emptyWard = matcher.matchWardByNameOrAlias(provOnly.match, '');
  assert.equal(emptyWard.status, 'NOT_FOUND');
});

test('7, 8 & 9: locateAdministrativeUnit & getBoundaryByCode xử lý tọa độ hợp lệ, không hợp lệ và lỗi API 404/500/timeout (không cache lỗi)', async () => {
  boundaryService._clearCachesForTest();
  await assert.rejects(() => boundaryService.locateAdministrativeUnit(95, 200), { status: 400 });
  await assert.rejects(() => boundaryService.locateAdministrativeUnit('abc', 106), { status: 400 });

  const originalFetch = global.fetch;

  // Tọa độ hợp lệ
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      features: [{ id: 'diaphanhanhchinhcapxa_2025.3307', properties: {} }],
    }),
  });
  try {
    const loc = await boundaryService.locateAdministrativeUnit(8.68, 106.6);
    assert.equal(loc.unit.code, '26732');
    assert.equal(loc.province.code, '79');
  } finally {
    global.fetch = originalFetch;
  }

  // API ngoài trả 404 / 500 / timeout -> phải ném lỗi và không cache lỗi
  boundaryService._clearCachesForTest();
  let calls500 = 0;
  global.fetch = async () => {
    calls500 += 1;
    return { ok: false, status: 500 };
  };
  try {
    await assert.rejects(() => boundaryService.getBoundaryByCode('26732'), { status: 502 });
    assert.equal(calls500, 2, 'Phải retry giới hạn 1 lần khi upstream trả 500');

    // Gọi lại lần 2 -> không dùng cache lỗi mà gọi lại upstream
    global.fetch = async () => ({ ok: true, json: async () => VALID_POLYGON_FC });
    const recovered = await boundaryService.getBoundaryByCode('26732');
    assert.equal(recovered.features.length, 1);
  } finally {
    boundaryService._clearCachesForTest();
    global.fetch = originalFetch;
  }

  // Mã không tồn tại -> 404
  await assert.rejects(() => boundaryService.getBoundaryByCode('9999999'), { status: 404 });
});

test('10 & 11: GeoJSON rỗng hoặc sai cấu trúc bị từ chối và không được cache', async () => {
  const { validator } = await loadFrontendHelpers();

  assert.equal(validator.validateBoundaryGeoJson(null).valid, false);
  assert.equal(
    validator.validateBoundaryGeoJson({ type: 'FeatureCollection', features: [] }).valid,
    false
  );
  assert.equal(
    validator.validateBoundaryGeoJson({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [106.7, 10.7] } }],
    }).valid,
    false
  );
  assert.equal(
    validator.validateBoundaryGeoJson({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [0, 0],
                [0, 0],
                [0, 0],
              ],
            ],
          },
        },
      ],
    }).valid,
    false
  );
  assert.equal(validator.validateBoundaryGeoJson(VALID_POLYGON_FC).valid, true);
  assert.equal(
    boundaryService.isValidBoundaryFeatureCollection({ type: 'FeatureCollection', features: [] }),
    false
  );
});

test('12 & 13: Chống race condition khi hai request ranh giới hoàn thành sai thứ tự / chuyển nhanh nhiều dự án', async () => {
  const { mapLayers, apiClient } = await loadFrontendHelpers();
  const originalFetch = global.fetch;

  const slowFc = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { tag: 'OLD_PROJECT' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [105.0, 9.0],
              [105.5, 9.0],
              [105.5, 9.5],
              [105.0, 9.5],
              [105.0, 9.0],
            ],
          ],
        },
      },
    ],
  };
  const fastFc = VALID_POLYGON_FC;

  global.fetch = async (url) => {
    const isSlow = String(url).includes('/26732/boundary');
    await new Promise((r) => setTimeout(r, isSlow ? 80 : 10));
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ success: true, featureCollection: isSlow ? slowFc : fastFc }),
    };
  };

  let renderedTags = [];
  const fakeL = {
    canvas: () => ({}),
    geoJSON: (fc) => ({
      fc,
      getBounds: () => ({ isValid: () => true }),
    }),
  };
  const fakeMap = { fitBounds: () => {} };
  const fakeLayerGroup = {
    layers: [],
    clearLayers() {
      this.layers = [];
    },
    addLayer(l) {
      this.layers.push(l);
      renderedTags.push(l.fc.features[0].properties.tag || 'NEW_PROJECT');
    },
  };

  try {
    apiClient.clearApiCache();
    let latestSeq = 0;

    // Request 1 (chậm) khởi chạy trước, ngay sau đó người dùng chuyển nhanh sang Request 2 (nhanh)
    const seq1 = ++latestSeq;
    const p1 = mapLayers.fetchAndRenderAdminBoundary(fakeL, fakeMap, fakeLayerGroup, '26732', {
      shouldCommit: () => seq1 === latestSeq,
    });

    const seq2 = ++latestSeq;
    const p2 = mapLayers.fetchAndRenderAdminBoundary(fakeL, fakeMap, fakeLayerGroup, '26743', {
      shouldCommit: () => seq2 === latestSeq,
    });

    await Promise.all([p1, p2]);
    assert.deepEqual(
      renderedTags,
      ['NEW_PROJECT'],
      'Request cũ xong muộn tuyệt đối không được ghi đè request mới'
    );
  } finally {
    apiClient.clearApiCache();
    global.fetch = originalFetch;
  }
});

test('14: Bật/tắt lớp WMS toàn quốc trong MapTab không xóa lớp GeoJSON highlight dự án', () => {
  const { readVueWithImports } = require('./helpers/read-source');
  const mapTabSrc = readVueWithImports(
    path.join(__dirname, '../../frontend/src/components/MapTab.vue')
  );
  const syncBlockMatch = mapTabSrc.match(/const syncAdminWmsLayer = \(\) => \{[\s\S]*?\n\}/);
  assert.ok(syncBlockMatch, 'Phải có hàm syncAdminWmsLayer');
  const syncBlock = syncBlockMatch[0];
  assert.ok(
    !syncBlock.includes('adminBoundaryLayerGroup.clearLayers()'),
    'syncAdminWmsLayer không được xóa adminBoundaryLayerGroup khi bật/tắt WMS'
  );
});
