// Điểm khởi đầu máy chủ ứng dụng: cấu hình Express, đăng ký các tuyến API và khởi chạy bộ lập lịch.

const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
require('dotenv').config();

const logger = require('./utils/logger');
const db = require('./config/db');
const scheduler = require('./utils/scheduler');
const { ensureRuntimeDatabaseReady } = require('./services/db-bootstrap');
const { requireSameOrigin } = require('./middleware/same-origin');
const { createLoginRateLimiter, resolveTrustProxy } = require('./middleware/rate-limit');

const app = express();
const PORT = process.env.PORT || 5000;

// Cấu hình tin cậy reverse proxy (chỉ bật khi khai báo TRUST_PROXY) để rate limit nhận đúng IP người dùng
const trustProxySetting = resolveTrustProxy();
if (trustProxySetting !== undefined) {
  app.set('trust proxy', trustProxySetting);
}

// 1. Cấu hình bảo mật HTTP header, nén phản hồi và các lớp xử lý trung gian cơ bản
// Tắt Content-Security-Policy để cho phép tải tile bản đồ và dùng style inline của giao diện.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Chống CSRF bằng kiểm tra Origin cho các yêu cầu ghi dữ liệu dưới /api
app.use('/api', requireSameOrigin);

// Giới hạn tốc độ đăng nhập (10 lần / 15 phút / IP; tự động bỏ qua khi NODE_ENV=test)
const loginRateLimiter = createLoginRateLimiter();

// 2. Điểm kiểm tra tình trạng dịch vụ (không yêu cầu đăng nhập)
app.get('/healthz', (req, res) => {
  return res.status(200).json({ status: 'ok' });
});

app.get('/readyz', async (req, res) => {
  try {
    await db.query('SELECT 1');
    return res.status(200).json({ status: 'ready' });
  } catch (err) {
    logger.warn('Kiểm tra sẵn sàng (/readyz) thất bại:', err?.message || err);
    return res.status(503).json({
      status: 'unavailable',
      error: 'Cơ sở dữ liệu chưa sẵn sàng.',
    });
  }
});

// 3. Phục vụ các tệp giao diện tĩnh đã đóng gói trong thư mục 'public' với chính sách cache phân tầng
const PUBLIC_DIR = path.join(__dirname, 'public');
const PUBLIC_ASSETS_DIR = path.join(PUBLIC_DIR, 'assets');
app.use(
  express.static(PUBLIC_DIR, {
    setHeaders: (res, filePath) => {
      const normalizedPath = path.resolve(filePath);
      if (normalizedPath.startsWith(PUBLIC_ASSETS_DIR + path.sep)) {
        // Tệp trong /assets/ có mã băm (hash) do Vite sinh ra -> cache dài hạn bất biến
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        // index.html và các tệp không băm luôn kiểm tra bản mới nhất
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

// 4. Đăng ký các tuyến API nghiệp vụ
app.post('/api/auth/login', loginRateLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/classification', require('./routes/classification'));
app.use('/api/industries', (req, res, next) => {
  req.url = '/industries' + (req.url === '/' ? '' : req.url);
  return require('./routes/classification')(req, res, next);
});
app.use('/api/admin/rules', require('./routes/admin-rules'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/laws', require('./routes/laws'));
app.use('/api/qcvns', require('./routes/qcvns'));
app.use('/api/crawler', require('./routes/crawler'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/reminders', require('./routes/reminders'));
app.use('/api/thong-bao', require('./routes/thong-bao-phap-ly'));

// Chặn các đường dẫn /api/* không tồn tại, trả về lỗi JSON 404 thay vì rơi về trang HTML
app.use('/api', (req, res) => {
  return res.status(404).json({ error: `Không tìm thấy API ${req.method} ${req.originalUrl}` });
});

// Tuyến dự phòng cho ứng dụng đơn trang (SPA): trả về trang chủ index.html không cache
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Bộ xử lý lỗi tập trung: bắt lỗi JSON sai cú pháp và ngoại lệ không mong muốn (không lộ stack trace)
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Dữ liệu JSON gửi lên không đúng định dạng.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Dữ liệu gửi lên vượt quá dung lượng cho phép.' });
  }
  logger.error('Lỗi máy chủ không mong muốn:', err?.message || err);
  if (res.headersSent) return next(err);
  return res.status(500).json({ error: 'Lỗi hệ thống nội bộ. Vui lòng thử lại sau.' });
});

// 5. Kiểm tra cấu trúc cơ sở dữ liệu an toàn trước khi mở cổng phục vụ
let httpServer = null;
let isShuttingDown = false;

async function shutdownGracefully(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info(`Nhận tín hiệu ${signal}, đang dừng máy chủ êm ái...`);

  const forceExitTimer = setTimeout(() => {
    logger.error('Hết thời gian chờ tắt máy chủ êm ái, buộc thoát tiến trình.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    if (db && db.pool && typeof db.pool.end === 'function') {
      await db.pool.end();
    }
    clearTimeout(forceExitTimer);
    logger.info('Đã đóng máy chủ HTTP và nhóm kết nối cơ sở dữ liệu an toàn.');
    process.exit(0);
  } catch (err) {
    clearTimeout(forceExitTimer);
    logger.error('Lỗi khi đóng tài nguyên lúc tắt máy chủ:', err?.message || err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
process.on('SIGINT', () => shutdownGracefully('SIGINT'));

async function startServer() {
  try {
    await ensureRuntimeDatabaseReady();
  } catch (err) {
    logger.error('Lỗi khởi tạo cấu trúc cơ sở dữ liệu khi khởi động:', err?.message || err);
    if (process.env.NODE_ENV === 'production') {
      logger.error(
        'Từ chối mở cổng phục vụ ở môi trường production do khởi tạo cơ sở dữ liệu thất bại.'
      );
      process.exit(1);
    }
  }

  // Khởi chạy bộ lập lịch quét nhắc hạn nghĩa vụ tuân thủ hàng ngày lúc 07:00 sáng
  scheduler.init();

  httpServer = app.listen(PORT, () => {
    logger.info(`Máy chủ hệ thống đang hoạt động tại: http://localhost:${PORT}`);
  });
}

startServer();
