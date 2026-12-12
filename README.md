# ETCL

ETCL hỗ trợ quản lý hồ sơ môi trường, phân loại thủ tục, đối chiếu kết quả quan trắc với QCVN, theo dõi nghĩa vụ định kỳ và tra cứu văn bản pháp luật. Giao diện dùng Vue 3 và Vite; API dùng Express và PostgreSQL/PostGIS.

## Các phân hệ

- **Văn bản pháp luật** (`/laws`): tra cứu văn bản và căn cứ pháp lý.
- **Phân loại hồ sơ** (`/classify`): đánh giá dự án và thẩm quyền theo quy tắc hợp lệ từ PostgreSQL.
- **QCVN** (`/qcvn`): chọn quy chuẩn, đánh giá mẫu quan trắc và lưu kết quả.
- **Dashboard** (`/dashboard`): theo dõi thống kê dự án, mẫu và nghĩa vụ.
- **Bản đồ** (`/map`): xem dự án và lớp dữ liệu không gian.
- **Quản trị** (`/admin`): quản lý tài khoản, dữ liệu pháp lý, kiểm duyệt và crawler.
- **Hướng dẫn** (`/guide`): quy trình sử dụng cho nhân viên và quản trị viên.

## Nguyên tắc vận hành

- PostgreSQL là nguồn runtime cho quy tắc phân loại và giới hạn QCVN đã được xác minh/công bố. Dữ liệu tĩnh là seed hoặc fixture; khi dùng fallback, kết quả phải được đánh dấu chưa xác minh và yêu cầu rà soát.
- Máy chủ tính lại kết quả phân loại và đánh giá QCVN khi lưu, không tin kết luận gửi từ trình duyệt.
- Thiếu dữ liệu hoặc căn cứ pháp lý thì không tạo kết luận chính thức và không cho xuất báo cáo chính thức.
- Không dùng mẫu thiếu chỉ tiêu, cần rà soát hoặc lệch chu kỳ làm mẫu đạt.

## Cấu trúc repo

```text
backend/                         Express API, dịch vụ nghiệp vụ, migration và kiểm thử
  ├── config/                    Cấu hình kết nối PostgreSQL/PostGIS (`db.js`) và tham số bán kính GIS (`gis-constants.js`)
  ├── fixtures/                  Dữ liệu nền phân loại (`classification-catalog.js`) và mẫu chuẩn crawler (`crawler-benchmark-laws.json`)
  ├── middleware/                Xác thực JWT, rate-limit, same-origin
  ├── routes/                    11 tệp định tuyến REST API (`/api/*`)
  ├── scripts/                   Migration, seed, đánh giá thực nghiệm, test tải và phân tích độ nhạy GIS
  ├── services/                  Nghiệp vụ & kho lưu trữ (`rule-repository/`, `moderation/`, `classification/`, `legal-conflict/`, `crawler-metrics.js`)
  ├── tests/                     20 tệp unit/parity (103 ca) + `postgres-integration` (8 ca)
  ├── .env.example               Mẫu biến môi trường (sao chép thành `backend/.env`)
  └── init-db.js                 Khởi tạo lược đồ và dữ liệu nền
frontend/                        Ứng dụng Vue 3 + Vite + Leaflet
  └── src/
      ├── assets/css/            `styles.css` nhập 7 tệp theo thứ tự (`base`, `layout`, `components`, `pages`, `print`, `moderation`, `guide-and-legal`)
      ├── components/            Các tab và nhóm component con (`admin/`, `qcvn/`, `dashboard/`, `map/`, `classify/`, `moderation/`)
      ├── composables/           Composable dùng chung (`useClassificationCatalog`, `useAdministrativeDivisions`, `useAdminPagination`)
      ├── data/                  Dữ liệu hướng dẫn (`user-guide-data.js`)
      ├── services/              Client gọi API backend
      └── utils/                 Tiện ích định dạng, parser, bản đồ, nhãn tiếng Việt
shared/                          Mã/dữ liệu dùng chung Backend & Frontend (`qcvn-evaluator.js`, `qcvn-db.js`, `vietnam-divisions.json`)
e2e/                             Kiểm thử đầu-cuối Playwright (6 ca E2E) & ảnh chuẩn giao diện local (`__screenshots__/`)
docs/                            Tài liệu nghiệp vụ, kiến trúc, vận hành, sơ đồ (`diagrams/`), báo cáo (`report/`) và kết quả đo
```

## Yêu cầu

- **Node.js 22 trở lên** (`engines.node >= 22`).
- PostgreSQL; cần PostGIS để dùng đầy đủ kiểm tra không gian chính xác. Khi không có PostGIS, kết quả không gian phải được đánh dấu chưa xác minh.
- Cấu hình môi trường tại **một nơi duy nhất** là `backend/.env` (sao chép từ `backend/.env.example`, không commit secret thật). Các biến kết nối cơ sở dữ liệu và `JWT_SECRET` được đọc tại backend; môi trường production yêu cầu mật khẩu DB và khóa JWT đủ an toàn. Để tự sinh `JWT_SECRET` ngẫu nhiên 64 ký tự hex:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

## Cài đặt và chạy

Xem hướng dẫn chi tiết từng bước, tệp cấu hình mẫu và danh sách đầy đủ thư viện tại [Hướng dẫn cài đặt, cấu hình và thư viện](docs/huong-dan-cai-dat-va-cau-hinh.md).

```powershell
npm run install:all
npm run init-db --prefix backend
npm run dev
```

Vite phục vụ giao diện tại `http://localhost:5173`, API tại `http://localhost:5000`. Để đóng gói giao diện và phục vụ qua Express:

```powershell
npm run build:frontend
npm run dev:backend
```

## Kiểm tra và chất lượng mã

```powershell
npm run lint                       # Kiểm tra quy tắc ESLint toàn repo
npm run format:check               # Kiểm tra định dạng Prettier
npm test --prefix backend          # 103 ca kiểm thử đơn vị và parity (20 tệp)
npm run test:pg --prefix backend   # 8 ca kiểm thử tích hợp PostgreSQL/PostGIS
npm run build:frontend             # Đóng gói giao diện Vite ra backend/public
npx playwright test                # 6 ca kiểm thử đầu-cuối (E2E)
npm run test:all                   # Chạy gộp lint + backend unit tests + build frontend
npm run test:visual                # Đối chiếu 20 ảnh chuẩn Playwright (chỉ chạy local)
```

`test:pg` cần PostgreSQL/PostGIS. Workflow CI nằm trong `.github/workflows/ci.yml`.

## Tài liệu

- [Tổng quan nghiệp vụ](docs/01-tong-quan-nghiep-vu.md)
- [Kiến trúc và luồng dữ liệu](docs/02-kien-truc-va-luong-du-lieu.md)
- [Cơ sở dữ liệu, API và vận hành](docs/03-co-so-du-lieu-api-van-hanh.md)
- [Hướng dẫn cài đặt, cấu hình và danh sách thư viện](docs/huong-dan-cai-dat-va-cau-hinh.md)
- [Lược đồ SQL](docs/etc_legalhub_schema.sql)
- [Thuật toán giải quyết xung đột văn bản](docs/thuat-toan-xung-dot.md)
- [Nguồn dữ liệu GIS và tham số bán kính](docs/gis-data-sources.md)
- [Phân tích độ nhạy GIS](docs/gis-sensitivity.md)
- [Kết quả kiểm thử chịu tải](docs/ket-qua-tai.md)
- [Ma trận kiểm thử](docs/audit/Test_Matrix.md)
- [Báo cáo tổng kết luận văn](docs/report/báo-cáo-luận-văn.md)
- [Báo cáo dọn dẹp kiến trúc](docs/report/báo-cáo-dọn-dẹp.md)
