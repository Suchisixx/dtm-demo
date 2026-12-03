// Điểm khởi đầu máy chủ ứng dụng: cấu hình Express, đăng ký các tuyến API và khởi chạy bộ lập lịch.

const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const path = require('path');
require('dotenv').config();

const logger = require('./utils/logger');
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

// 1. Cấu hình bảo mật HTTP header và các lớp xử lý trung gian cơ bản
// Tạm tắt Content-Security-Policy vì bản đồ nạp tile từ ESRI/Carto/OSM và giao diện có style inline (xem hạng mục tùy chọn F3).
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Chống CSRF bằng kiểm tra Origin cho các yêu cầu ghi dữ liệu dưới /api
app.use('/api', requireSameOrigin);

// Giới hạn tốc độ đăng nhập (10 lần / 15 phút / IP; tự động bỏ qua khi NODE_ENV=test)
const loginRateLimiter = createLoginRateLimiter();

// 2. Phục vụ các tệp giao diện tĩnh đã đóng gói trong thư mục 'public'
app.use(express.static(path.join(__dirname, 'public')));

// 3. Đăng ký các tuyến API nghiệp vụ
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

// Chặn các đường dẫn /api/* không tồn tại, trả về lỗi JSON 404 thay vì rơi về trang HTML
app.use('/api', (req, res) => {
  return res.status(404).json({ error: `Không tìm thấy API ${req.method} ${req.originalUrl}` });
});

// Tuyến dự phòng cho ứng dụng đơn trang (SPA): trả về trang chủ index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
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

// 4. Kiểm tra cấu trúc cơ sở dữ liệu an toàn trước khi mở cổng phục vụ
async function startServer() {
  try {
    await ensureRuntimeDatabaseReady();
  } catch (err) {
    logger.error('Lỗi khởi tạo cấu trúc cơ sở dữ liệu khi khởi động:', err.message);
  }

  // Khởi chạy bộ lập lịch quét nhắc hạn nghĩa vụ tuân thủ hàng ngày lúc 07:00 sáng
  scheduler.init();

  app.listen(PORT, () => {
    logger.info(`Máy chủ hệ thống đang hoạt động tại: http://localhost:${PORT}`);
  });
}

startServer();
