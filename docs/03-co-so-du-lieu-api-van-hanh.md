# 03. Cơ sở dữ liệu, Danh mục API và Hướng dẫn Vận hành

## 1. Thiết kế Cơ sở dữ liệu PostgreSQL & PostGIS

Hệ thống sử dụng **PostgreSQL** kết hợp tiện ích mở rộng không gian **PostGIS** (`SRID 4326`, chỉ mục không gian `GiST`). Toàn bộ bảng vật lý và cột dữ liệu được chuẩn hóa bằng **tiếng Việt không dấu (`snake_case`)**, đồng thời duy trì hệ thống khung nhìn SQL tương thích qua `backend/services/vietnamese-schema.js`.

### 1.1. Các nhóm dữ liệu

Lược đồ vật lý có thể được mở rộng qua migration. Tên bảng, cột, khóa và chỉ mục chuẩn được duy trì trong [lược đồ SQL](etc_legalhub_schema.sql); không dùng số lượng bảng trong tài liệu này làm hợp đồng dữ liệu.

| STT | Tên bảng vật lý | Chức năng lưu trữ chính |
| :---: | :--- | :--- |
| 1 | `nguoi_dung` | Tài khoản đăng nhập, mật khẩu băm (`bcrypt`), họ tên và vai trò (`admin`, `staff`) |
| 2 | `du_an` | Hồ sơ dự án, thông số đầu vào, kết quả phân loại, thẩm quyền, tọa độ và hình học `Point` |
| 3 | `xac_minh_yeu_to_nhay_cam_du_an` | Khai báo yếu tố nhạy cảm môi trường, tài liệu chứng cứ và quyết định xác minh của Quản trị viên |
| 4 | `luat` | Văn bản pháp luật, cơ quan ban hành, hiệu lực, điều khoản (`JSONB`) và trạng thái kiểm duyệt |
| 5 | `phu_luc_phap_ly` | Danh mục phụ lục văn bản pháp lý, mã mục và nội dung trích yếu |
| 6 | `nganh_nghe` | Danh mục ngành nghề, đơn vị tính, bí danh tìm kiếm và quy tắc phân nhánh công đoạn (`process_rules`) |
| 7 | `nguong_phan_loai` | Ngưỡng theo ngành, công đoạn, nhóm dự án, hồ sơ, thẩm quyền và khoảng ngày hiệu lực |
| 8 | `quy_tac` | Tập quy tắc suy diễn tổng quát của hệ thống |
| 9 | `phien_ban_quy_tac` | Lịch sử các phiên bản quy tắc phục vụ đối chiếu và khôi phục khi kiểm duyệt |
| 10 | `quy_chuan_qcvn` | Bảng giới hạn QCVN, phân loại nguồn thải, cột áp dụng, lưu lượng và danh sách thông số |
| 11 | `mau_quan_trac_qcvn` | Biên bản mẫu quan trắc của dự án, giá trị đo thực tế và kết quả đánh giá từng chỉ tiêu |
| 12 | `lop_ban_do` | Các lớp dữ liệu không gian GIS (Khu công nghiệp, vùng nhạy cảm, biên giới/bờ biển) kèm hình học PostGIS |
| 13 | `nghia_vu_tuan_thu` | Danh sách nghĩa vụ báo cáo/quan trắc định kỳ theo dự án, chu kỳ lặp lại và hạn hoàn thành |
| 14 | `lich_su_cap_nhat_van_ban` | Lịch sử các đợt quét và cập nhật văn bản pháp luật từ trình thu thập tự động |
| 15 | `anh_huong_quy_tac_van_ban` | Bản ghi cảnh báo các quy tắc/ngưỡng bị ảnh hưởng khi văn bản nguồn sửa đổi hoặc hết hiệu lực |
| 16 | `de_xuat_quy_tac` | Các đề xuất quy tắc hoặc ngưỡng bóc tách tự động đang chờ Quản trị viên kiểm duyệt |
| 17 | `nhat_ky_kiem_toan` | Nhật ký kiểm toán ghi vết mọi thao tác thêm, sửa, xóa, phê duyệt của người dùng |
| 18 | `nhat_ky_truy_van` | Nhật ký phục vụ thống kê tra cứu và đánh giá vận hành |
| 19 | `cai_dat_he_thong` | Lưu trữ cấu hình hệ thống |
| 20 | `thong_bao_phap_ly` | Thông báo biến động văn bản pháp luật và cập nhật dữ liệu QCVN |
| 21 | `trang_thai_thong_bao_nguoi_dung` | Trạng thái đã đọc/chưa đọc thông báo pháp lý riêng theo từng tài khoản |

*(Lược đồ định nghĩa chi tiết các bảng, khóa ngoại, ràng buộc và chỉ mục được lưu tại tệp [docs/etc_legalhub_schema.sql](etc_legalhub_schema.sql)).*

### 1.2. Khởi tạo An toàn và Bảo toàn Dữ liệu Đã Xác minh
- Khi chạy `npm run init-db --prefix backend` hoặc khởi động máy chủ qua `db-bootstrap.js`, hệ thống chỉ bổ sung bảng/cột còn thiếu và nạp dữ liệu nền cho các mục chưa có.
- Tuyệt đối **không chạy `TRUNCATE`** và **không ghi đè** bất kỳ bản ghi nào đã được Quản trị viên xác minh (`da_xac_minh` / `da_cong_bo`).

---

## 2. Danh mục Tuyến REST API (`/api/*`)

Các tuyến API trao đổi dữ liệu JSON. Quyền truy cập được áp dụng theo từng tuyến; các phiên đăng nhập dùng cookie `HttpOnly`.

| Nhóm tuyến API | Các điểm cuối (Endpoints) tiêu biểu | Phân quyền & Chức năng |
| :--- | :--- | :--- |
| **`/api/auth`** | `POST /login`, `POST /logout`, `GET /me` | Đăng nhập, đăng xuất và kiểm tra phiên làm việc hiện tại |
| **`/api/laws`** | `GET /`, `GET /active-basis`, `POST /`, `PUT /:id`, `DELETE /:id` | Tra cứu văn bản & chuẩn pháp lý hợp nhất (công khai); thêm/sửa/xóa văn bản (`admin`) |
| **`/api/classification`** | `GET /metadata`, `GET /administrative-units/catalog`, `GET /administrative-units/catalog/:provinceCode`, `POST /evaluate`, `POST /spatial-check`, `GET /gis-layers` | Nạp danh mục tỉnh và xã/phường theo nhu cầu, ngành nghề, phân loại và phân tích GIS |
| **`/api/classification`** | `GET /administrative-units/:code/boundary`, `GET /administrative-units/locate` | Tải ranh giới GeoJSON theo mã đơn vị và xác định phường/xã từ tọa độ ghim |
| **`/api/projects`** | `GET /`, `GET /search`, `GET /geo`, `GET /:id`, `POST /`, `PATCH /:id/location`, `DELETE /:id` | Quản lý hồ sơ dự án (máy chủ tính lại phân loại khi lưu) và dữ liệu tọa độ bản đồ |
| **`/api/projects`** | `GET /:id/qcvn-samples`, `PUT /:id/sensitive-verification` | Xem mẫu QCVN của dự án; Quản trị viên xác minh yếu tố nhạy cảm môi trường (`admin`) |
| **`/api/qcvns`** | `GET /`, `POST /select`, `POST /evaluate`, `GET /samples`, `GET /samples/:id`, `POST /samples`, `DELETE /samples/:id` | Nạp danh mục QCVN, gợi ý quy chuẩn, đánh giá thông số và quản lý mẫu quan trắc |
| **`/api/dashboard`** | `GET /stats` | Tổng hợp chỉ số KPI dự án, thẩm quyền và mẫu quan trắc theo phạm vi quyền |
| **`/api/reminders`** | `GET /`, `POST /`, `POST /projects/:projectId/sync`, `PATCH /:id/complete`, `DELETE /:id`, `POST /scan` | Quản lý nghĩa vụ định kỳ, đánh dấu hoàn thành và quét nhắc hạn |
| **`/api/admin`** | `GET/POST/PUT/DELETE /users`, `GET/DELETE /projects`, `GET /audit-logs` | Quản trị tài khoản nhân sự, quản lý dự án toàn cục và truy vết nhật ký kiểm toán (`admin`) |
| **`/api/admin/rules`** | `GET /moderation-overview`, `GET /moderation-history`, `PUT /checklist`, `PUT /laws/:id/review` | Tổng quan hàng đợi kiểm duyệt, lịch sử phiên bản, lưu danh mục kiểm tra 5 bước và duyệt văn bản (`admin`) |
| **`/api/admin/rules`** | `/laws`, `/impacts`, `/candidates`, `/catalog`, `/thresholds`, `/qcvns` | Kiểm duyệt văn bản, tác động, đề xuất, ngưỡng và QCVN (`admin`); xem từng route trong `backend/routes/admin-rules.js` |
| **`/api/crawler`** | `GET /settings`, `POST /settings`, `POST /run`, `GET /history` | Xem trạng thái, lưu cờ cấu hình và chạy crawler theo yêu cầu thủ công (`admin`) |

---

## 3. Cấu hình, Vận hành & Các Kịch bản Tiện ích

### 3.1. Biến môi trường (`backend/.env`)
```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=<your_postgres_password>
DB_NAME=etc_legalhub
JWT_SECRET=<generate_random_64_hex_secret>
PORT=5000
NODE_ENV=development
ALLOW_STATIC_FALLBACK=false
```
- Trong môi trường `production` hoặc khi đặt `ALLOW_STATIC_FALLBACK=false`, nếu cơ sở dữ liệu PostgreSQL ngắt kết nối, máy chủ trả mã lỗi `503` thay vì dùng dữ liệu tĩnh dự phòng.

### 3.2. Các kịch bản hỗ trợ kỹ thuật trong `backend/scripts/`
| Tệp kịch bản | Công dụng |
| :--- | :--- |
| `enable-postgis.js` | Kiểm tra và kích hoạt tiện ích mở rộng PostGIS cùng các cột hình học không gian |
| `migrate-vietnamese-schema.js` | Sao lưu dữ liệu trong giao dịch và chuyển đổi lược đồ sang bảng vật lý tiếng Việt |
| `verify-vietnamese-schema.js` | Đối chiếu tính toàn vẹn số bản ghi, khóa ngoại, khung nhìn và danh mục sau di cư |
| `backfill-legacy-evaluations.js` | Bổ sung thông tin phiên bản và nguồn quy tắc cho các hồ sơ dự án đời cũ |
| `seed-demo-projects.js` | Khởi tạo bộ hồ sơ dự án và mẫu quan trắc minh họa trên môi trường thử nghiệm |
| `generate-drawio-diagrams.js` | Sinh tự động bộ sơ đồ kỹ thuật chuẩn `.drawio` vào thư mục `docs/diagrams/` |
| `run-chapter3-evaluation.js` | Chạy 32 kịch bản thực nghiệm nghiệp vụ và đo độ trễ phản hồi của 8 tuyến API chính |
| `sandbox-db-adapter.js` | Bộ điều phối dữ liệu dự phòng phục vụ chạy thực nghiệm và kiểm thử tự động trong môi trường hộp cát |
| `seed-load-data.js` | Sinh và dọn dữ liệu dự án giả lập theo seed cố định (`100` / `1.000` / `10.000`) trên `etc_legalhub_test` |
| `load-test.js` | Kiểm thử chịu tải HTTP Keep-Alive ở `10` / `50` / `100` kết nối đồng thời và ghi kết quả vào `docs/ket-qua-tai.md` |
| `gis-sensitivity.js` | Phân tích độ nhạy tham số bán kính GIS (`5` / `10` / `15` / `20 km`) trên `etc_legalhub_test` và xuất `docs/gis-sensitivity.md` |
| `evaluate-crawler-benchmark.js` | Tính tỷ lệ thu thập thành công của crawler trên danh sách văn bản chuẩn trong `backend/fixtures/` |

### 3.3. Tác vụ chạy ngầm định kỳ (`backend/utils/scheduler.js`)
- **Quét nhắc hạn nghĩa vụ tuân thủ:** Tự động kích hoạt lúc `07:00` hằng ngày.
- **Thu thập văn bản pháp luật:** Chỉ chạy theo yêu cầu thủ công của Quản trị viên; không được lập lịch nền.

---

## 4. Cấu trúc mã nguồn và kiểm thử

- `backend/routes/` đăng ký endpoint theo miền nghiệp vụ; `backend/services/` chứa xử lý nghiệp vụ và truy cập dữ liệu; `backend/middleware/`, `backend/config/` và `backend/utils/` chứa các thành phần dùng chung.
- `backend/init-db.js` và `backend/scripts/` phục vụ khởi tạo, migration và tác vụ vận hành. `backend/fixtures/` chứa dữ liệu seed/fixture.
- `frontend/src/components/` chứa giao diện theo phân hệ; `composables/`, `services/` và `utils/` chứa logic dùng chung; `data/` chứa dữ liệu nền/fixture.
- `backend/tests/` chứa kiểm thử backend; `e2e/` chứa kiểm thử đầu-cuối Playwright. Danh sách và số lượng ca có thể thay đổi; xem `backend/package.json`, `playwright.config.js` và `docs/audit/Test_Matrix.md` để biết lệnh/phạm vi hiện tại.
