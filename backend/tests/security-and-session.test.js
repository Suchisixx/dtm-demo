// Kiểm thử bảo mật phiên đăng nhập, chống CSRF (Same-Origin) và gia hạn phiên trượt.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const cookieParser = require('cookie-parser');

const { requireSameOrigin } = require('../middleware/same-origin');
const { getSessionCookieOptions, getClearCookieOptions } = require('../utils/constants');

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
