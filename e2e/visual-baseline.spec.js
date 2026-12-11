// @ts-check
const path = require('path');
const http = require('http');
const { test, expect } = require('@playwright/test');

require('../backend/node_modules/dotenv').config({
  path: path.join(__dirname, '../backend/.env'),
});

const express = require('../backend/node_modules/express');
const cookieParser = require('../backend/node_modules/cookie-parser');
const jwt = require('../backend/node_modules/jsonwebtoken');
const db = require('../backend/config/db');
const { JWT_SECRET, COOKIE_NAME } = require('../backend/utils/constants');
const { ensureRuntimeDatabaseReady } = require('../backend/services/db-bootstrap');
const { installSandboxDbFallbackIfNeeded } = require('../backend/scripts/sandbox-db-adapter');

let server = null;
let baseUrl = '';

function createFullApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use('/api/auth', require('../backend/routes/auth'));
  app.use('/api/projects', require('../backend/routes/projects'));
  app.use('/api/classification', require('../backend/routes/classification'));
  app.use('/api/industries', require('../backend/routes/classification'));
  app.use('/api/admin/rules', require('../backend/routes/admin-rules'));
  app.use('/api/admin', require('../backend/routes/admin'));
  app.use('/api/laws', require('../backend/routes/laws'));
  app.use('/api/qcvns', require('../backend/routes/qcvns'));
  app.use('/api/crawler', require('../backend/routes/crawler'));
  app.use('/api/dashboard', require('../backend/routes/dashboard'));
  app.use('/api/reminders', require('../backend/routes/reminders'));
  app.use('/api/thong-bao', require('../backend/routes/thong-bao-phap-ly'));

  const publicDir = path.join(__dirname, '../backend/public');
  app.use(express.static(publicDir));
  app.use((_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  return app;
}

function createAuthCookie(
  user = { id: 1, username: 'admin', fullName: 'Quản trị viên Hệ thống', role: 'admin' }
) {
  const token = jwt.sign(user, JWT_SECRET, { expiresIn: '24h' });
  return {
    name: COOKIE_NAME,
    value: token,
    domain: '127.0.0.1',
    path: '/',
    httpOnly: true,
  };
}

async function prepareDeterministicPage(page, { authenticated = false } = {}) {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Đóng băng Date.now/new Date trên trình duyệt mà không chặn setTimeout/requestAnimationFrame của Vue
  await page.addInitScript(() => {
    const fixedTime = new Date('2026-06-15T09:00:00Z').valueOf();
    const OriginalDate = Date;
    class FrozenDate extends OriginalDate {
      constructor(...args) {
        super(...(args.length === 0 ? [fixedTime] : args));
      }
      static now() {
        return fixedTime;
      }
    }
    window.Date = FrozenDate;
  });
  if (authenticated) {
    await page.context().addCookies([createAuthCookie()]);
  }
}

async function waitForUiSettled(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

test.describe('Ảnh chuẩn giao diện Playwright (chỉ chạy local trước khi tách CSS/Vue)', () => {
  test.beforeAll(async () => {
    await installSandboxDbFallbackIfNeeded(db);
    await ensureRuntimeDatabaseReady({ db });
    const app = createFullApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 3106;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  test.afterAll(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('VS-01: Màn hình Đăng nhập (Khách bấm vào phân hệ nội bộ)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: false });
    await page.goto(`${baseUrl}/laws`);
    await waitForUiSettled(page);
    await page.locator('a.sidebar-link[href="/classify"]').click();
    await expect(page.locator('.modal-card')).toContainText('Đăng nhập');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('01-login-modal.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    });
  });

  test('VS-02: Màn hình Phân loại dự án (che vùng bản đồ)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/classify`);
    await expect(page.locator('body')).toContainText('Thông tin định danh');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('02-classify.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
      mask: [page.locator('.leaflet-container')],
    });
  });

  test('VS-03: Màn hình Đối chiếu quy chuẩn QCVN', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/qcvn`);
    await expect(page.locator('body')).toContainText('Đối chiếu');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('03-qcvn.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    });
  });

  test('VS-04: Màn hình Bản đồ GIS dự án (che vùng bản đồ)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/map`);
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('04-map.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
      mask: [page.locator('.leaflet-container')],
    });
  });

  test('VS-05: Màn hình Bảng điều khiển thống kê (Dashboard)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/dashboard`);
    await expect(page.locator('body')).toContainText('Phân bố Nhóm Dự án');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('05-dashboard.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    });
  });

  test('VS-06: Màn hình Quản trị hệ thống', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/admin`);
    await expect(page.locator('body')).toContainText('Quản trị');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('06-admin.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    });
  });
});
