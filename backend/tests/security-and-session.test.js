// Kiểm thử bảo mật phiên đăng nhập, chống CSRF (Same-Origin) và gia hạn phiên trượt.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const cookieParser = require('cookie-parser');

const { requireSameOrigin } = require('../middleware/same-origin');
const { createLoginRateLimiter, resolveTrustProxy } = require('../middleware/rate-limit');
const { getSessionCookieOptions, getClearCookieOptions } = require('../utils/constants');
const {
  loadClassificationCatalog,
  verifyThresholdRule,
  invalidateRuleCache,
} = require('../services/rule-repository');

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('A4: tùy chọn cookie phiên và xóa cookie luôn có httpOnly, sameSite=lax, path=/', () => {
  const setOpts = getSessionCookieOptions();
  const clearOpts = getClearCookieOptions();
  assert.equal(setOpts.httpOnly, true);
  assert.equal(setOpts.sameSite, 'lax');
  assert.equal(setOpts.path, '/');
  assert.ok(setOpts.maxAge > 0);
  assert.equal(clearOpts.httpOnly, true);
  assert.equal(clearOpts.sameSite, 'lax');
  assert.equal(clearOpts.path, '/');
});

test('A4: POST /api/projects với Origin lạ bị chặn 403', async () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', requireSameOrigin);
  app.post('/api/projects', (req, res) => res.json({ ok: true }));

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ tenDuAn: 'Test' }),
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.error, 'Yêu cầu bị từ chối: nguồn gửi không hợp lệ.');
  });
});

test('A4: POST /api/projects không có Origin, cùng Origin hoặc từ Vite dev (5173) được phép đi qua', async () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', requireSameOrigin);
  app.post('/api/projects', (req, res) => res.json({ ok: true }));

  await withServer(app, async (baseUrl) => {
    const noOrigin = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noOrigin.status, 200);

    const sameOrigin = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseUrl,
      },
      body: JSON.stringify({}),
    });
    assert.equal(sameOrigin.status, 200);

    const devViteOrigin = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({}),
    });
    assert.equal(devViteOrigin.status, 200);
  });
});

test('A4: ALLOWED_ORIGINS cho phép origin bổ sung hợp lệ', async () => {
  const previousAllowed = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://etcl.example.vn, https://portal.example.vn/';
  try {
    const app = express();
    app.use(express.json());
    app.use('/api', requireSameOrigin);
    app.post('/api/projects', (req, res) => res.json({ ok: true }));

    await withServer(app, async (baseUrl) => {
      const okRes = await fetch(`${baseUrl}/api/projects`, {
        method: 'POST',
        headers: { Origin: 'https://portal.example.vn' },
      });
      assert.equal(okRes.status, 200);
    });
  } finally {
    if (previousAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = previousAllowed;
  }
});

test('A5: giới hạn tốc độ đăng nhập chặn ở lần thứ 11 bằng mã 429 tiếng Việt', async () => {
  const app = express();
  app.use(express.json());
  app.post('/api/auth/login', createLoginRateLimiter({ skip: () => false }), (req, res) => {
    res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác!' });
  });

  await withServer(app, async (baseUrl) => {
    for (let i = 1; i <= 10; i += 1) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'wrong' }),
      });
      assert.equal(res.status, 401, `Lần thử ${i} phải trả 401`);
    }

    const blockedRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrong' }),
    });
    assert.equal(blockedRes.status, 429);
    const body = await blockedRes.json();
    assert.match(body.error, /quá nhiều lần/i);
  });
});

test('A5: resolveTrustProxy xử lý đúng các giá trị biến môi trường', () => {
  assert.equal(resolveTrustProxy(undefined), undefined);
  assert.equal(resolveTrustProxy('false'), undefined);
  assert.equal(resolveTrustProxy('0'), undefined);
  assert.equal(resolveTrustProxy('true'), true);
  assert.equal(resolveTrustProxy('1'), 1);
  assert.equal(resolveTrustProxy('loopback'), 'loopback');
});

test('C2: cache quy tắc trả bản sao sâu và tự vô hiệu hóa ngay khi ký duyệt quy tắc', async () => {
  const prevTtl = process.env.RULE_CACHE_TTL_MS;
  process.env.RULE_CACHE_TTL_MS = '60000';
  invalidateRuleCache();

  let thresholdStatus = 'cho_xac_minh';
  let selectCalls = 0;

  const mockDb = {
    async query(sql, params) {
      if (sql.includes('FROM industries')) {
        selectCalls += 1;
        return {
          rowCount: 1,
          rows: [
            {
              code: 'thep',
              name: 'Luyện thép',
              display_name: 'Luyện thép',
              aliases: [],
              capacity_label: 'Công suất',
              unit: 'tấn/năm',
              verification_status: 'da_xac_minh',
              publication_status: 'da_cong_bo',
              rule_version: '2026.2-audit',
            },
          ],
        };
      }
      if (sql.includes('FROM classification_thresholds') && sql.includes('WHERE id = $1')) {
        return {
          rowCount: 1,
          rows: [
            {
              id: 99,
              industry_code: 'thep',
              legal_ref: 'NĐ 08/2022',
              effective_from: '2025-01-01',
              verification_status: thresholdStatus,
              publication_status: 'da_cong_bo',
            },
          ],
        };
      }
      if (sql.includes('FROM classification_thresholds')) {
        return {
          rowCount: 1,
          rows: [
            {
              id: 99,
              industry_code: 'thep',
              process_stage: '',
              min_value: 100000,
              max_value: null,
              operator: '>=',
              unit: 'tấn/năm',
              capacity_scale: 'lon',
              project_group: 'I',
              legal_doc_required: 'DTM',
              tq: 'cap_bo',
              verification_status: thresholdStatus,
              publication_status: 'da_cong_bo',
              tier_order: 1,
              is_active_version: true,
            },
          ],
        };
      }
      if (sql.includes('UPDATE classification_thresholds')) {
        thresholdStatus = 'da_xac_minh';
        return {
          rowCount: 1,
          rows: [
            {
              id: 99,
              industry_code: 'thep',
              verification_status: 'da_xac_minh',
              publication_status: 'da_cong_bo',
              approved_by: params[0],
            },
          ],
        };
      }
      return { rowCount: 0, rows: [] };
    },
  };

  try {
    const first = await loadClassificationCatalog({ db: mockDb });
    assert.equal(first.ok, true);
    assert.equal(selectCalls, 1);
    assert.equal(first.catalog.thep.t[0].verificationStatus, 'NEEDS_LEGAL_VERIFICATION');

    // Biến đổi dữ liệu trả về không được làm hỏng cache
    first.catalog.thep.t[0].verificationStatus = 'MUTATED';

    const second = await loadClassificationCatalog({ db: mockDb });
    assert.equal(selectCalls, 1, 'Lần đọc thứ 2 phải dùng cache');
    assert.equal(second.catalog.thep.t[0].verificationStatus, 'NEEDS_LEGAL_VERIFICATION');

    // Ký duyệt quy tắc -> cache phải bị xóa ngay lập tức
    await verifyThresholdRule(99, {
      verifiedBy: 'admin',
      legalRef: '49/VBHN-BNNMT',
      effectiveFrom: '2026-01-01',
      db: mockDb,
    });

    const third = await loadClassificationCatalog({ db: mockDb });
    assert.equal(selectCalls, 2, 'Sau khi ký duyệt phải truy vấn lại CSDL');
    assert.equal(third.catalog.thep.t[0].verificationStatus, 'VERIFIED');
  } finally {
    invalidateRuleCache();
    if (prevTtl === undefined) delete process.env.RULE_CACHE_TTL_MS;
    else process.env.RULE_CACHE_TTL_MS = prevTtl;
  }
});

test('C3: GET /api/laws hỗ trợ phân trang tùy chọn (tối đa 200) và giữ nguyên mảng mặc định', async () => {
  const db = require('../config/db');
  const lawsRouter = require('../routes/laws');
  const originalQuery = db.query;

  const sampleRows = Array.from({ length: 25 }, (_, idx) => ({
    id: `law_${idx + 1}`,
    type: 'nd',
    year: 2026,
    sort_date: `2026-01-${String((idx % 28) + 1).padStart(2, '0')}`,
    so: `${idx + 1}/2026/NĐ-CP`,
    ten: `Văn bản pháp lý mẫu số ${idx + 1}`,
    hieuluc: 'Đang hiệu lực',
    status: 'active',
    mo_ta: 'Mô tả mẫu',
    dieu_khoang: [],
    note: null,
    link: null,
    verification_status: 'da_xac_minh',
  }));

  db.query = async (sql) => {
    if (String(sql).includes('SELECT * FROM laws')) {
      return { rowCount: sampleRows.length, rows: sampleRows };
    }
    return { rowCount: 0, rows: [] };
  };

  try {
    const app = express();
    app.use(cookieParser());
    app.use('/api/laws', lawsRouter);

    await withServer(app, async (baseUrl) => {
      const legacyRes = await fetch(`${baseUrl}/api/laws`);
      assert.equal(legacyRes.status, 200);
      const legacyBody = await legacyRes.json();
      assert.ok(
        Array.isArray(legacyBody),
        'Không truyền page/limit phải trả mảng để giữ tương thích ngược'
      );
      assert.equal(legacyBody.length, 25);

      const pagedRes = await fetch(`${baseUrl}/api/laws?page=1&limit=20`);
      assert.equal(pagedRes.status, 200);
      const pagedBody = await pagedRes.json();
      assert.equal(pagedBody.items.length, 20);
      assert.equal(pagedBody.total, 25);
      assert.equal(pagedBody.page, 1);
      assert.equal(pagedBody.limit, 20);
      assert.equal(pagedBody.totalPages, 2);

      const cappedRes = await fetch(`${baseUrl}/api/laws?page=1&limit=999`);
      assert.equal(cappedRes.status, 200);
      const cappedBody = await cappedRes.json();
      assert.equal(cappedBody.limit, 200, 'limit phải bị chặn tối đa 200');
      assert.equal(cappedBody.items.length, 25);
    });
  } finally {
    db.query = originalQuery;
  }
});

test('D2: gia hạn phiên trượt cấp Set-Cookie khi token còn < 6 giờ, giữ nguyên khi còn 20 giờ và trả 401 khi hết hạn', async () => {
  const jwt = require('jsonwebtoken');
  const { requireAuth } = require('../middleware/auth');
  const { JWT_SECRET, COOKIE_NAME } = require('../utils/constants');

  const app = express();
  app.use(cookieParser());
  app.get('/api/protected', requireAuth, (req, res) => {
    res.json({ ok: true, username: req.user.username });
  });

  const payload = { id: 1, username: 'staff1', fullName: 'Nhân viên 1', role: 'staff' };
  const token3h = jwt.sign(payload, JWT_SECRET, { expiresIn: '3h' });
  const token20h = jwt.sign(payload, JWT_SECRET, { expiresIn: '20h' });
  const expiredToken = jwt.sign(payload, JWT_SECRET, { expiresIn: -10 });

  await withServer(app, async (baseUrl) => {
    // 1. Token còn 3 giờ -> phải cấp Set-Cookie mới với HttpOnly và SameSite=Lax
    const res3h = await fetch(`${baseUrl}/api/protected`, {
      headers: { Cookie: `${COOKIE_NAME}=${token3h}` },
    });
    assert.equal(res3h.status, 200);
    const setCookie3h = res3h.headers.get('set-cookie') || '';
    assert.match(setCookie3h, new RegExp(`${COOKIE_NAME}=`));
    assert.match(setCookie3h, /HttpOnly/i);
    assert.match(setCookie3h, /SameSite=Lax/i);

    // 2. Token còn 20 giờ -> không cần cấp lại cookie
    const res20h = await fetch(`${baseUrl}/api/protected`, {
      headers: { Cookie: `${COOKIE_NAME}=${token20h}` },
    });
    assert.equal(res20h.status, 200);
    assert.equal(res20h.headers.get('set-cookie'), null);

    // 3. Token đã hết hạn -> trả 401 và không gia hạn
    const resExpired = await fetch(`${baseUrl}/api/protected`, {
      headers: { Cookie: `${COOKIE_NAME}=${expiredToken}` },
    });
    assert.equal(resExpired.status, 401);
  });
});

test('Task 2 Mục 5: DB_PASSWORD ở production từ chối giá trị rỗng, mặc định "admin" hoặc mật khẩu yếu, vẫn giữ fallback ở dev', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevPwd = process.env.DB_PASSWORD;
  const { resolveDbPassword } = require('../config/db');

  try {
    process.env.NODE_ENV = 'production';
    for (const badPwd of ['', '   ', 'admin', 'ADMIN', 'password', 'postgres', '123456', 'short']) {
      process.env.DB_PASSWORD = badPwd;
      assert.throws(() => resolveDbPassword(), /DB_PASSWORD/);
    }

    process.env.DB_PASSWORD = 'StrongPg#Password2026!';
    assert.equal(resolveDbPassword(), 'StrongPg#Password2026!');

    process.env.NODE_ENV = 'development';
    delete process.env.DB_PASSWORD;
    assert.equal(resolveDbPassword(), 'admin');
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevPwd === undefined) delete process.env.DB_PASSWORD;
    else process.env.DB_PASSWORD = prevPwd;
  }
});
