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
backend/          Express API, dịch vụ nghiệp vụ, migration và kiểm thử
frontend/         Ứng dụng Vue 3, dữ liệu seed/fixture và giao diện
docs/             Tài liệu nghiệp vụ, kiến trúc, vận hành, sơ đồ và bằng chứng
tests/            Kiểm thử đầu-cuối Playwright
AGENTS.md         Quy tắc an toàn pháp lý và yêu cầu kiểm thử
```

## Yêu cầu

- Node.js 22 trở lên.
- PostgreSQL; cần PostGIS để dùng đầy đủ kiểm tra không gian chính xác. Khi không có PostGIS, kết quả không gian phải được đánh dấu chưa xác minh.
- Cấu hình môi trường trong `backend/.env` (sao chép từ `backend/.env.example`). Các biến kết nối cơ sở dữ liệu và `JWT_SECRET` được đọc tại backend; production yêu cầu mật khẩu DB và khóa JWT đủ an toàn. Để tự sinh `JWT_SECRET` ngẫu nhiên 64 ký tự hex:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

## Cài đặt và chạy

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

## Kiểm tra

```powershell
npm test --prefix backend
npm run test:pg --prefix backend
npm run build --prefix frontend
npx playwright test
```

`test:pg` cần PostgreSQL/PostGIS. Workflow CI nằm trong `.github/workflows/`.

## Tài liệu

- [Tổng quan nghiệp vụ](docs/01-tong-quan-nghiep-vu.md)
- [Kiến trúc và luồng dữ liệu](docs/02-kien-truc-va-luong-du-lieu.md)
- [Cơ sở dữ liệu, API và vận hành](docs/03-co-so-du-lieu-api-van-hanh.md)
- [Lược đồ SQL](docs/etc_legalhub_schema.sql)
- [Ma trận kiểm thử](docs/audit/Test_Matrix.md)
