# Hướng dẫn Cài đặt, Cấu hình, Môi trường Thực thi & Danh sách Thư viện

Tài liệu này tổng hợp đầy đủ yêu cầu môi trường, danh sách tệp cấu hình, danh mục thư viện sử dụng và quy trình cài đặt, khởi tạo dữ liệu để vận hành hệ thống **ETC LegalHub**.

---

## 1. Môi trường thực thi

| Thành phần | Phiên bản yêu cầu / kiểm chứng | Vai trò |
| :--- | :--- | :--- |
| **Node.js** | `>= 22` (kiểm chứng trên `v22` và `v24.11.0`) | Chạy máy chủ Express, công cụ build Vite và bộ kiểm thử Node.js |
| **npm** | Đi kèm Node.js | Quản lý gói và chạy script ở thư mục gốc, `backend/` và `frontend/` |
| **PostgreSQL** | `16.8` (hoặc `>= 15`) | Lưu trữ dữ liệu nghiệp vụ, quy tắc, văn bản pháp luật, QCVN và nhật ký |
| **PostGIS** | `3.6.2` (tiện ích mở rộng của PostgreSQL) | Lưu cột hình học SRID 4326, chỉ mục GiST và truy vấn không gian (`ST_Covers`, `ST_Intersects`, `ST_DWithin`) |
| **Trình duyệt** | Chrome / Edge / Firefox hiện đại (Chromium cho Playwright) | Truy cập giao diện web và chạy kiểm thử tự động đầu-cuối (E2E) |

---

## 2. File cấu hình và biến môi trường

### 2.1. Biến môi trường (`backend/.env`)

Hệ thống dùng **một tệp cấu hình môi trường duy nhất** tại `backend/.env` (sao chép từ mẫu [backend/.env.example](../backend/.env.example)). Tuyệt đối không đưa tệp `.env` chứa thông tin thật lên Git.

```dotenv
PORT=5000
DB_USER=postgres
DB_PASSWORD=thay_bang_mat_khau_postgres_cua_ban
DB_HOST=localhost
DB_PORT=5432
DB_NAME=etc_legalhub
JWT_SECRET=thay_bang_chuoi_bi_mat_ngau_nhien_toi_thieu_32_ky_tu
```

- **Tự sinh khóa `JWT_SECRET` an toàn (64 ký tự hex):**
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- **Tùy chọn bổ sung:** `NODE_ENV` (`development` | `production` | `test`), `ALLOW_STATIC_FALLBACK=false` (khi đặt `false` hoặc chạy `production`, mất kết nối PostgreSQL sẽ trả HTTP `503` theo nguyên tắc Fail-Closed).

### 2.2. Các tệp cấu hình khác trong dự án

| Tệp cấu hình | Vị trí | Chức năng |
| :--- | :--- | :--- |
| `package.json` | Thư mục gốc | Điều phối script cài đặt, chạy song song dev, lint, format và kiểm thử |
| `backend/package.json` | `backend/` | Khai báo thư viện máy chủ, script `init-db`, `test` và `test:pg` |
| `frontend/package.json` | `frontend/` | Khai báo thư viện giao diện Vue 3 và script build Vite |
| `frontend/vite.config.js` | `frontend/` | Cấu hình proxy `/api` khi dev, alias `@shared` trỏ tới `shared/` và xuất bản dựng tĩnh ra `backend/public/` |
| `backend/config/db.js` | `backend/config/` | Khởi tạo nhóm kết nối PostgreSQL (`pg.Pool`) từ biến môi trường |
| `backend/config/gis-constants.js` | `backend/config/` | Tập trung các hằng số bán kính kiểm tra không gian GIS (`5 km`, `15 km`, `50 km`) |
| `playwright.config.js` | Thư mục gốc | Cấu hình kiểm thử tự động đầu-cuối (E2E) trên Chromium |
| `eslint.config.mjs` & `.prettierrc.json` | Thư mục gốc | Quy tắc kiểm tra chất lượng mã nguồn (bao gồm cấm import chéo `backend` ↔ `frontend`) và định dạng thống nhất |

---

## 3. Danh sách thư viện sử dụng

### 3.1. Thư viện Backend (`backend/package.json`)

| Thư viện | Phiên bản khai báo | Công dụng |
| :--- | :--- | :--- |
| `express` | `^4.19.2` | Framework xây dựng RESTful API |
| `pg` | `^8.11.5` | Trình điều khiển kết nối PostgreSQL / PostGIS |
| `bcryptjs` | `^2.4.3` | Băm mật khẩu người dùng |
| `jsonwebtoken` | `^9.0.2` | Cấp và xác minh mã thông báo phiên JWT |
| `cookie-parser` | `^1.4.6` | Đọc và ghi cookie xác thực HttpOnly |
| `compression` | `^1.8.2` | Nén phản hồi HTTP (gzip) |
| `helmet` | `^8.3.0` | Thiết lập các HTTP header bảo mật |
| `express-rate-limit` | `^8.7.5` | Giới hạn tần suất đăng nhập để chống dò mật khẩu |
| `cheerio` | `^1.2.0` | Phân tích cấu trúc HTML khi thu thập văn bản pháp luật |
| `node-cron` | `^4.6.0` | Lập lịch quét nhắc hạn nghĩa vụ tuân thủ lúc 07:00 hằng ngày |
| `dotenv` | `^16.4.5` | Nạp biến môi trường từ `backend/.env` |

### 3.2. Thư viện Frontend (`frontend/package.json`)

| Thư viện | Phiên bản khai báo | Công dụng |
| :--- | :--- | :--- |
| `vue` | `^3.5.40` | Framework giao diện người dùng (Composition API) |
| `leaflet` | `^1.9.4` | Hiển thị bản đồ GIS tương tác |
| `leaflet.markercluster` | `^1.5.3` | Gom cụm điểm đánh dấu dự án trên bản đồ |
| `@tabler/icons-webfont` | `^3.51.0` | Bộ biểu tượng giao diện |
| `vite` | `^8.2.0` | Máy chủ phát triển và đóng gói sản xuất |
| `@vitejs/plugin-vue` | `^6.0.8` | Biên dịch tệp `.vue` (SFC) |

### 3.3. Công cụ phát triển và kiểm thử (`package.json` gốc)

| Thư viện | Phiên bản khai báo | Công dụng |
| :--- | :--- | :--- |
| `@playwright/test` | `^1.65.0` | Kiểm thử tự động đầu-cuối (E2E) và đối chiếu ảnh giao diện |
| `eslint` / `eslint-plugin-vue` / `@eslint/js` / `eslint-config-prettier` / `globals` | `^10.16.0` / `^10.13.0` / `^10.0.1` / `^10.2.0` / `^17.15.0` | Kiểm tra lỗi tĩnh và chuẩn mã nguồn |
| `prettier` | `^3.10.2` | Chuẩn hóa định dạng mã nguồn và tài liệu |
| `concurrently` | `^8.2.2` | Chạy đồng thời máy chủ backend và Vite dev server |

---

## 4. Hướng dẫn cài đặt và chạy hệ thống

### Bước 1: Chuẩn bị mã nguồn và cài đặt thư viện
```powershell
git clone https://github.com/Suchisixx/dtm-demo.git
cd dtm-demo
npm run install:all
```

### Bước 2: Tạo cơ sở dữ liệu PostgreSQL và kích hoạt PostGIS
Tạo cơ sở dữ liệu trống `etc_legalhub` (và `etc_legalhub_test` nếu chạy kiểm thử tích hợp), bật tiện ích PostGIS:
```sql
CREATE DATABASE etc_legalhub;
\c etc_legalhub
CREATE EXTENSION IF NOT EXISTS postgis;
```
*(Nếu khôi phục trực tiếp từ tệp sao lưu `.sql` đính kèm hồ sơ nộp bài, chạy `psql -U postgres -d etc_legalhub -f etc_legalhub_backup.sql` và bỏ qua lệnh `init-db` ở Bước 4).*

### Bước 3: Cấu hình biến môi trường
Sao chép tệp mẫu thành `backend/.env` và điền mật khẩu PostgreSQL cùng chuỗi `JWT_SECRET` vừa sinh:
```powershell
Copy-Item backend\.env.example backend\.env
```

### Bước 4: Khởi tạo lược đồ và dữ liệu nền
```powershell
npm run init-db --prefix backend
```
Lệnh này tự động tạo đủ 21 bảng, các ràng buộc, chỉ mục và nạp dữ liệu danh mục ngành nghề, ngưỡng phân loại, bảng QCVN và 57 lớp GIS.

### Bước 5: Chạy hệ thống
- **Chế độ phát triển (Dev):**
  ```powershell
  npm run dev
  ```
  Giao diện mở tại `http://localhost:5173`, API chạy tại `http://localhost:5000`.
- **Chế độ đóng gói sản xuất (Production build phục vụ qua Express):**
  ```powershell
  npm run build:frontend
  npm run dev:backend
  ```
  Truy cập trực tiếp ứng dụng hoàn chỉnh tại `http://localhost:5000`.

### Bước 6: Chạy bộ kiểm thử xác minh
```powershell
npm run lint                       # Kiểm tra ESLint
npm run format:check               # Kiểm tra định dạng Prettier
npm test --prefix backend          # 103 ca kiểm thử đơn vị và parity (20 tệp)
npm run test:pg --prefix backend   # 8 ca kiểm thử tích hợp PostgreSQL/PostGIS thật
npx playwright test                # 6 ca kiểm thử đầu-cuối (E2E)
```
