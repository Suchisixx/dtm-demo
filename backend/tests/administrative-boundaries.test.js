const test = require('node:test');
const assert = require('node:assert/strict');
const divisions = require('../../frontend/src/data/vietnam-divisions.json');
const {
  getProvinceCatalog,
  getProvinceUnits,
  getBoundaryByCode,
  getAllProvinceBoundaries,
  fetchAdminWmsTile,
  locateAdministrativeUnit,
} = require('../services/administrative-boundary-service');
const classificationRouter = require('../routes/classification');

test('danh mục địa giới hiện hành có đủ tỉnh và đơn vị cấp xã, mã duy nhất', () => {
  const units = divisions.flatMap((province) =>
    province.wards.map((unit) => ({ ...unit, province }))
  );
  assert.equal(divisions.length, 34);
  assert.equal(units.length, 3321);
  assert.equal(new Set(divisions.map((item) => item.code)).size, 34);
  assert.equal(new Set(units.map((item) => item.code)).size, 3321);
  assert.ok(units.every((unit) => unit.province.code && unit.malk && unit.name));
});

test('API danh mục chỉ trả tỉnh trước và tải xã/phường theo mã tỉnh', async () => {
  const provinceRoute = classificationRouter.stack.find(
    (item) => item.route?.path === '/administrative-units/catalog'
  );
  const unitsRoute = classificationRouter.stack.find(
    (item) => item.route?.path === '/administrative-units/catalog/:provinceCode'
  );
  assert.ok(provinceRoute, 'route danh sách tỉnh phải được đăng ký');
  assert.ok(unitsRoute, 'route danh sách xã/phường theo tỉnh phải được đăng ký');

  const provinces = getProvinceCatalog();
  assert.equal(provinces.length, 34);
  assert.ok(provinces.every((province) => !Object.hasOwn(province, 'wards')));
  assert.equal(
    getProvinceUnits('79').length,
    divisions.find((province) => province.code === '79').wards.length
  );
  assert.throws(() => getProvinceUnits('unknown'), { status: 404 });

  const invoke = async (handler, params = {}) => {
    let body;
    let statusCode = 200;
    const response = {
      headers: {},
      setHeader(key, value) {
        this.headers[key] = value;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(value) {
        body = value;
        return this;
      },
    };
    await handler({ params }, response);
    return { body, statusCode, headers: response.headers };
  };

  const provinceResponse = await invoke(provinceRoute.route.stack[0].handle);
  assert.equal(provinceResponse.body.data.length, 34);
  assert.equal(provinceResponse.headers['Cache-Control'], 'public, max-age=86400');

  const unitsResponse = await invoke(unitsRoute.route.stack[0].handle, { provinceCode: '79' });
  assert.equal(unitsResponse.body.data.length, getProvinceUnits('79').length);

  const missingResponse = await invoke(unitsRoute.route.stack[0].handle, {
    provinceCode: 'unknown',
  });
  assert.equal(missingResponse.statusCode, 404);
});

test('ranh giới được truy vấn theo mã và chuẩn hóa tọa độ chuỗi', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    assert.match(String(url), /\/pread_json$/);
    assert.match(String(options.body), /diaphanhanhchinhcapxa_2025\.39/);
    return {
      ok: true,
      json: async () => ({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[['106.7 10.7'], ['106.8 10.8'], ['106.7 10.7']]],
            },
            properties: {},
          },
        ],
      }),
    };
  };
  try {
    const result = await getBoundaryByCode('26743');
    assert.deepEqual(result.features[0].geometry.coordinates[0][0], [106.7, 10.7]);
    assert.deepEqual(result.features[0].geometry.coordinates[0][1], [106.8, 10.8]);
  } finally {
    global.fetch = originalFetch;
  }
});

test('tọa độ trung tâm Quận 1 cũ được xác định đúng phường hiện hành', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    assert.match(String(url), /GetFeatureInfo/);
    return {
      ok: true,
      json: async () => ({
        features: [
          { id: 'diaphanhanhchinhcapxa_2025.39', properties: { a03_ten: 'Phường Bến Thành' } },
        ],
      }),
    };
  };
  try {
    const result = await locateAdministrativeUnit(10.77, 106.698);
    assert.equal(result.unit.name, 'Phường Bến Thành');
    assert.notEqual(result.unit.name, 'Phường Bình Tân');
    assert.equal(result.province.name, divisions.find((province) => province.code === '79').name);
  } finally {
    global.fetch = originalFetch;
  }
});

test('tọa độ ngoài phạm vi địa lý không được gửi tới dịch vụ', async () => {
  await assert.rejects(() => locateAdministrativeUnit(95, 200), { status: 400 });
});

test('API tra cứu ranh giới nhận mã đơn vị và trả GeoJSON', async () => {
  const layer = classificationRouter.stack.find(
    (item) => item.route?.path === '/administrative-units/:code/boundary'
  );
  assert.ok(layer, 'route boundary phải được đăng ký');
  const handler = layer.route.stack[0].handle;
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [106, 10],
                [107, 10],
                [106, 10],
              ],
            ],
          },
          properties: {},
        },
      ],
    }),
  });
  let statusCode = 200;
  let body;
  const response = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      body = data;
      return this;
    },
  };
  try {
    await handler({ params: { code: '26743' } }, response);
    assert.equal(statusCode, 200);
    assert.equal(body.success, true);
    assert.equal(body.featureCollection.type, 'FeatureCollection');
  } finally {
    global.fetch = originalFetch;
  }
});

test('getAllProvinceBoundaries tổng hợp đủ 34 tỉnh, làm tròn tọa độ và dùng cache 24h', async () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return {
      ok: true,
      json: async () => ({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [106.123456789, 10.987654321],
                  [106.2, 10.9],
                  [106.123456789, 10.987654321],
                ],
              ],
            },
            properties: {},
          },
        ],
      }),
    };
  };
  try {
    const first = await getAllProvinceBoundaries();
    assert.equal(first.type, 'FeatureCollection');
    assert.equal(first.features.length, 34);
    assert.equal(
      new Set(first.features.map((feature) => feature.properties.provinceCode)).size,
      34
    );
    assert.deepEqual(first.features[0].geometry.coordinates[0][0], [106.12346, 10.98765]);
    const callsAfterFirst = calls;

    const second = await getAllProvinceBoundaries();
    assert.equal(calls, callsAfterFirst, 'Lần gọi thứ 2 phải dùng cache 24h');
    assert.equal(second.features.length, 34);
  } finally {
    global.fetch = originalFetch;
  }
});

test('fetchAdminWmsTile kiểm tra tham số và cache tile PNG', async () => {
  await assert.rejects(() => fetchAdminWmsTile({}), { status: 400 });
  await assert.rejects(() => fetchAdminWmsTile({ BBOX: '0,0,1,1', WIDTH: '2048', HEIGHT: '512' }), {
    status: 400,
  });

  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async (url) => {
    calls += 1;
    assert.match(String(url), /WIDTH=512&HEIGHT=512/);
    return {
      ok: true,
      headers: { get: () => 'image/png' },
      arrayBuffer: async () => Uint8Array.from([137, 80, 78, 71]).buffer,
    };
  };
  try {
    const t1 = await fetchAdminWmsTile({
      BBOX: '11858134,1203424,11877702,1222992',
      WIDTH: '512',
      HEIGHT: '512',
      CRS: 'EPSG:3857',
    });
    assert.equal(t1.contentType, 'image/png');
    assert.equal(calls, 1);

    const t2 = await fetchAdminWmsTile({
      BBOX: '11858134,1203424,11877702,1222992',
      WIDTH: '512',
      HEIGHT: '512',
      CRS: 'EPSG:3857',
    });
    assert.equal(calls, 1, 'Cùng BBOX/WIDTH/HEIGHT phải trả từ LRU cache');
    assert.equal(t2.buffer.length, 4);
  } finally {
    global.fetch = originalFetch;
  }
});
