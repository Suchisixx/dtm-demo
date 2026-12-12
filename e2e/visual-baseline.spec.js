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
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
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
      maxDiffPixelRatio: 0.002,
    });
  });

  test('VS-02: Màn hình Phân loại dự án (che vùng bản đồ)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/classify`);
    await expect(page.locator('body')).toContainText('Thông tin định danh');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('02-classify.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
      mask: [page.locator('.leaflet-container')],
    });
  });

  test('VS-02b: ClassifyTab sau khi có kết quả phân loại và checklist hồ sơ', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/classify`);
    await expect(page.locator('body')).toContainText('Dự án đã lưu');
    await page.locator('button', { hasText: 'Dự án đã lưu' }).click();
    await expect(page.locator('.drawer-panel .project-btn').first()).toBeVisible();
    await page.locator('.drawer-panel .project-btn').first().click();
    await expect(page.locator('#result-area')).toContainText('Danh mục tài liệu cần chuẩn bị');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('02b-classify-result.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
      mask: [page.locator('.leaflet-container')],
    });
  });

  test('VS-02c: ClassifyTab trên viewport hẹp (390x844)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/classify`);
    await expect(page.locator('body')).toContainText('Thông tin định danh');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('02c-classify-mobile.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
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
      maxDiffPixelRatio: 0.002,
    });
  });

  test('VS-03b: QCVNTab có kết quả đối chiếu và hai hộp thoại (mẫu đã lưu & chi tiết QCVN)', async ({
    page,
  }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/qcvn`);
    await waitForUiSettled(page);

    // Mở khung dán nhanh và điền bảng số liệu mẫu
    await page.locator('button', { hasText: 'Dán nhanh từ Excel / Lab' }).click();
    await expect(page.locator('textarea')).toBeVisible();
    await page
      .locator('textarea')
      .fill('pH: 7.2\nDO: 5.8\nBOD5: 10\nCOD: 22\nTSS: 18\nAmoni: 0.2\nPhotphat: 0.1');
    await page.locator('button', { hasText: 'Tự động nhận diện' }).click();

    await page.locator('input[placeholder*="NM-01"]').fill('NM-VISUAL-01');
    const recCheckbox = page
      .locator('label', { hasText: 'Đã xác nhận nguồn tiếp nhận' })
      .locator('input');
    if (await recCheckbox.count()) {
      await recCheckbox.check();
    }
    await page.locator('button', { hasText: 'Đối chiếu quy chuẩn' }).click();
    await expect(page.locator('body')).toContainText('Thông số đã nhập');
    await waitForUiSettled(page);

    await expect(page).toHaveScreenshot('03b-qcvn-result.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });

    // Hộp thoại / ngăn trượt 1: Danh sách Mẫu quan trắc đã lưu
    await page.locator('button', { hasText: 'Mẫu đã lưu' }).click();
    await expect(page.locator('.drawer-panel')).toContainText('Danh sách Mẫu quan trắc đã lưu');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('03c-qcvn-samples-drawer.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });
    await page.locator('.drawer-panel .drawer-close-btn').click();

    // Hộp thoại 2: Xem chi tiết quy chuẩn (LegalDetailModal)
    await page.locator('button', { hasText: 'Xem chi tiết quy chuẩn' }).click();
    await expect(page.locator('.legal-modal-card')).toBeVisible();
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('03d-qcvn-detail-modal.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });
  });

  test('VS-04: Màn hình Bản đồ GIS dự án (che vùng bản đồ)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/map`);
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('04-map.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
      mask: [page.locator('.leaflet-container')],
    });
    await expect(page.locator('.gis-floating-controls.left')).toHaveScreenshot(
      '04b-map-controls-left.png',
      { animations: 'disabled', maxDiffPixelRatio: 0.002 }
    );
    await expect(page.locator('.gis-floating-controls.right')).toHaveScreenshot(
      '04c-map-controls-right.png',
      { animations: 'disabled', maxDiffPixelRatio: 0.002 }
    );
    await expect(page.locator('.map-legend')).toHaveScreenshot('04d-map-legend.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });
  });

  test('VS-05: Màn hình Bảng điều khiển thống kê (Dashboard có dữ liệu)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/dashboard`);
    await expect(page.locator('body')).toContainText('Phân bố Nhóm Dự án');
    await expect(page.locator('.kpi-grid').first()).toBeVisible();
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('05-dashboard.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });
  });

  test('VS-05b: DashboardTab trên viewport hẹp (390x844)', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/dashboard`);
    await expect(page.locator('body')).toContainText('Phân bố Nhóm Dự án');
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('05b-dashboard-mobile.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });
  });

  test('VS-06: Màn hình Quản trị hệ thống — từng bảng chức năng', async ({ page }) => {
    await prepareDeterministicPage(page, { authenticated: true });
    await page.goto(`${baseUrl}/admin`);
    await expect(page.locator('#admin-users')).toBeVisible();
    await waitForUiSettled(page);
    await expect(page).toHaveScreenshot('06-admin.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    });

    const adminPanels = [
      { label: 'Dự án toàn hệ thống', shot: '06b-admin-projects.png' },
      { label: 'Văn bản & Quy chuẩn', shot: '06c-admin-laws.png' },
      { label: 'Kiểm duyệt dữ liệu pháp lý', shot: '06d-admin-rules.png' },
      { label: 'Đồng bộ dữ liệu pháp lý', shot: '06e-admin-crawler.png' },
      { label: 'Truy vết dữ liệu', shot: '06f-admin-audit.png' },
    ];
    for (const panel of adminPanels) {
      await page.locator('.admin-tabs-bar button.admin-tab-btn', { hasText: panel.label }).click();
      await waitForUiSettled(page);
      await expect(page).toHaveScreenshot(panel.shot, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.002,
      });
    }
  });
});
