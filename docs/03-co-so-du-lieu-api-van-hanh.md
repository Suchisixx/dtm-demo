# 03. Cơ sở dữ liệu, Danh mục API và Hướng dẫn Vận hành

## 1. Thiết kế Cơ sở dữ liệu PostgreSQL & PostGIS

Hệ thống sử dụng **PostgreSQL** kết hợp tiện ích mở rộng không gian **PostGIS** (`SRID 4326`, chỉ mục không gian `GiST`). Toàn bộ bảng vật lý và cột dữ liệu được chuẩn hóa bằng **tiếng Việt không dấu (`snake_case`)**, đồng thời duy trì hệ thống khung nhìn SQL tương thích qua `backend/services/vietnamese-schema.js`.

### 1.1. Danh sách 19 Bảng Vật lý Nghiệp vụ (+ 1 bảng hệ thống PostGIS `spatial_ref_sys`)

| STT | Tên bảng vật lý | Chức năng lưu trữ chính |
| :---: | :--- | :--- |
| 1 | `nguoi_dung` | Tài khoản đăng nhập, mật khẩu băm (`bcrypt`), họ tên và vai trò (`admin`, `staff`) |
| 2 | `du_an` | Hồ sơ dự án, thông số đầu vào, kết quả phân loại, thẩm quyền, tọa độ và hình học `Point` |
| 3 | `xac_minh_yeu_to_nhay_cam_du_an` | Khai báo yếu tố nhạy cảm môi trường, tài liệu chứng cứ và quyết định xác minh của Quản trị viên |
| 4 | `luat` | Kho 140 văn bản pháp luật, cơ quan ban hành, hiệu lực, điều khoản (`JSONB`) và danh mục kiểm duyệt |
| 5 | `phu_luc_phap_ly` | Danh mục phụ lục văn bản pháp lý, mã mục và nội dung trích yếu |
| 6 | `nganh_nghe` | Danh mục 39 ngành nghề, đơn vị tính, bí danh tìm kiếm và quy tắc phân nhánh công đoạn (`process_rules`) |
| 7 | `nguong_phan_loai` | 143 ngưỡng công suất theo ngành, công đoạn, nhóm dự án, hồ sơ, thẩm quyền và khoảng ngày hiệu lực |
| 8 | `quy_tac` | Tập quy tắc suy diễn tổng quát của hệ thống |
| 9 | `phien_ban_quy_tac` | Lịch sử các phiên bản quy tắc phục vụ đối chiếu và khôi phục khi kiểm duyệt |
| 10 | `quy_chuan_qcvn` | Danh mục 35 bảng giới hạn QCVN, phân loại nguồn thải, cột áp dụng, lưu lượng và danh sách thông số |
| 11 | `mau_quan_trac_qcvn` | Biên bản mẫu quan trắc của dự án, giá trị đo thực tế và kết quả đánh giá từng chỉ tiêu |
| 12 | `lop_ban_do` | Các lớp dữ liệu không gian GIS (Khu công nghiệp, vùng nhạy cảm, biên giới/bờ biển) kèm hình học PostGIS |
| 13 | `nghia_vu_tuan_thu` | Danh sách nghĩa vụ báo cáo/quan trắc định kỳ theo dự án, chu kỳ lặp lại và hạn hoàn thành |
| 14 | `lich_su_cap_nhat_van_ban` | Lịch sử các đợt quét và cập nhật văn bản pháp luật từ trình thu thập tự động |
| 15 | `anh_huong_quy_tac_van_ban` | Bản ghi cảnh báo các quy tắc/ngưỡng bị ảnh hưởng khi văn bản nguồn sửa đổi hoặc hết hiệu lực |
| 16 | `de_xuat_quy_tac` | Các đề xuất quy tắc hoặc ngưỡng bóc tách tự động đang chờ Quản trị viên kiểm duyệt |
| 17 | `nhat_ky_kiem_toan` | Nhật ký kiểm toán ghi vết mọi thao tác thêm, sửa, xóa, phê duyệt của người dùng |
| 18 | `nhat_ky_truy_van` | Nhật ký phục vụ thống kê tra cứu và đánh giá vận hành |
| 19 | `cai_dat_he_thong` | Lưu trữ cấu hình hệ thống (như lịch chạy và trạng thái bật/tắt trình thu thập văn bản) |

*(Lược đồ định nghĩa chi tiết các bảng, khóa ngoại, ràng buộc và chỉ mục được lưu tại tệp [docs/etc_legalhub_schema.sql](etc_legalhub_schema.sql)).*

### 1.2. Khởi tạo An toàn và Bảo toàn Dữ liệu Đã Xác minh
- Khi chạy `npm run init-db --prefix backend` hoặc khởi động máy chủ qua `db-bootstrap.js`, hệ thống chỉ bổ sung bảng/cột còn thiếu và nạp dữ liệu nền cho các mục chưa có.
- Tuyệt đối **không chạy `TRUNCATE`** và **không ghi đè** bất kỳ bản ghi nào đã được Quản trị viên xác minh (`da_xac_minh` / `da_cong_bo`).

---

## 2. Danh mục Tuyến REST API (`/api/*`)

Tất cả các tuyến API trao đổi dữ liệu định dạng JSON và kiểm tra phiên đăng nhập qua cookie `HttpOnly`:

| Nhóm tuyến API | Các điểm cuối (Endpoints) tiêu biểu | Phân quyền & Chức năng |
| :--- | :--- | :--- |
| **`/api/auth`** | `POST /login`, `POST /logout`, `GET /me` | Đăng nhập, đăng xuất và kiểm tra phiên làm việc hiện tại |
| **`/api/laws`** | `GET /`, `GET /active-basis`, `POST /`, `PUT /:id`, `DELETE /:id` | Tra cứu văn bản & chuẩn pháp lý hợp nhất (công khai); thêm/sửa/xóa văn bản (`admin`) |
| **`/api/classification`** | `GET /metadata`, `POST /evaluate`, `POST /spatial-check`, `GET /gis-layers` | Nạp danh mục ngành, phân loại dự án 3 bước và phân tích không gian GIS |
| **`/api/classification`** | `GET /administrative-units/:code/boundary`, `GET /administrative-units/locate` | Tải ranh giới GeoJSON theo mã đơn vị và xác định phường/xã từ tọa độ ghim |
| **`/api/projects`** | `GET /`, `POST /`, `GET /geo`, `GET /:id`, `PATCH /:id/location`, `DELETE /:id` | Quản lý hồ sơ dự án (máy chủ tự tính toán lại phân loại khi lưu) và dữ liệu tọa độ bản đồ |
| **`/api/projects`** | `GET /:id/qcvn-samples`, `PUT /:id/sensitive-verification` | Xem mẫu QCVN của dự án; Quản trị viên xác minh yếu tố nhạy cảm môi trường (`admin`) |
| **`/api/qcvns`** | `GET /`, `POST /select`, `POST /evaluate`, `GET/POST /samples`, `DELETE /samples/:id` | Nạp danh mục QCVN, gợi ý quy chuẩn, đánh giá thông số và lưu biên bản mẫu quan trắc |
| **`/api/dashboard`** | `GET /stats` | Tổng hợp chỉ số KPI dự án, thẩm quyền và mẫu quan trắc theo phạm vi quyền |
| **`/api/reminders`** | `GET /`, `POST /`, `POST /projects/:projectId/sync`, `PATCH /:id/complete`, `POST /scan` | Quản lý nghĩa vụ định kỳ, đánh dấu hoàn thành (tự sinh kỳ mới) và quét nhắc hạn |
| **`/api/admin`** | `GET/POST/PUT/DELETE /users`, `GET/DELETE /projects`, `GET /audit-logs` | Quản trị tài khoản nhân sự, quản lý dự án toàn cục và truy vết nhật ký kiểm toán (`admin`) |
| **`/api/admin/rules`** | `GET /moderation-overview`, `GET /moderation-history`, `PUT /checklist`, `PUT /laws/:id/review` | Tổng quan hàng đợi kiểm duyệt, lịch sử phiên bản, lưu danh mục kiểm tra 5 bước và duyệt văn bản (`admin`) |
| **`/api/admin/rules`** | `GET/PUT /impacts`, `GET/POST /candidates`, `GET /catalog`, `GET/POST/PUT /thresholds`, `POST /qcvns/transitional` | Kiểm duyệt tác động văn bản, phê duyệt đề xuất quy tắc, cập nhật ngưỡng và QCVN chuyển tiếp (`admin`) |
| **`/api/crawler`** | `GET/PUT /settings`, `POST /run`, `GET /history` | Cấu hình lịch quét, kích hoạt thu thập văn bản thủ công và xem lịch sử đồng bộ (`admin`) |

---

## 3. Cấu hình, Vận hành & Các Kịch bản Tiện ích

### 3.1. Biến môi trường (`backend/.env`)
```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=mat_khau_cua_ban
DB_NAME=etc_legalhub
JWT_SECRET=chuoi_bi_mat_jwt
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

### 3.3. Tác vụ chạy ngầm định kỳ (`backend/utils/scheduler.js`)
- **Quét nhắc hạn nghĩa vụ tuân thủ:** Tự động kích hoạt lúc `07:00` hằng ngày.
- **Thu thập văn bản pháp luật tự động:** Chạy theo biểu thức lịch do Quản trị viên cấu hình khi tùy chọn chạy tự động được bật trong `cai_dat_he_thong`.

---

## 4. Danh mục Toàn bộ Tệp Mã nguồn và Trách nhiệm

### 4.1. Khởi chạy & Điều phối Chung
| Tệp | Trách nhiệm |
| :--- | :--- |
| `package.json` | Quản lý lệnh cài đặt (`install:all`), chạy đồng thời (`dev`) và đóng gói giao diện (`build:frontend`) |
| `playwright.config.js` | Cấu hình kiểm thử tự động trình duyệt Chromium đầu-cuối |
| `AGENTS.md` | Các quy tắc bất biến về nguồn dữ liệu, khóa an toàn pháp lý và kiểm thử bắt buộc |
| `backend/server.js` | Khởi tạo máy chủ Express, gắn kết middleware, định tuyến API, khởi động CSDL và bộ lập lịch |
| `backend/init-db.js` | Tạo cơ sở dữ liệu, lược đồ tiếng Việt và nạp danh mục ban đầu an toàn |
| `backend/config/db.js` | Quản lý nhóm kết nối (`pg.Pool`) tới PostgreSQL |
| `backend/middleware/auth.js` | Xác thực cookie JWT (`requireAuth`) và kiểm tra quyền quản trị (`requireAdmin`) |

### 4.2. Tầng Máy chủ (`backend/`)
| Tệp | Trách nhiệm |
| :--- | :--- |
| `backend/routes/auth.js` | Tuyến API đăng nhập, đăng xuất và lấy thông tin người dùng hiện tại |
| `backend/routes/laws.js` | Tuyến API tra cứu 140 văn bản, tổng hợp chuẩn pháp lý hiện hành và quản trị văn bản |
| `backend/routes/classification.js` | Tuyến API danh mục ngành, phân loại dự án, kiểm tra không gian GIS và địa giới hành chính |
| `backend/routes/projects.js` | Tuyến API quản lý dự án, xác minh yếu tố nhạy cảm và đồng bộ nghĩa vụ mặc định |
| `backend/routes/qcvns.js` | Tuyến API danh mục quy chuẩn, chọn quy chuẩn, đánh giá và lưu mẫu quan trắc |
| `backend/routes/dashboard.js` | Tuyến API tổng hợp số liệu thống kê toàn hệ thống theo quyền người dùng |
| `backend/routes/reminders.js` | Tuyến API quản lý, hoàn thành và quét nhắc hạn nghĩa vụ môi trường |
| `backend/routes/admin.js` | Tuyến API quản trị nhân sự, dự án toàn hệ thống và nhật ký kiểm toán hợp nhất |
| `backend/routes/admin-rules.js` | Tuyến API kiểm duyệt văn bản, tác động quy tắc, đề xuất ngưỡng và QCVN chuyển tiếp |
| `backend/routes/crawler.js` | Tuyến API cấu hình, kích hoạt và tra cứu lịch sử trình thu thập văn bản |
| `backend/services/classification-service.js` | Động cơ phân loại dự án 3 bước, xác định thẩm quyền và kiểm soát kết luận chính thức |
| `backend/services/classification-rule-helpers.js` | Các hàm bổ trợ so khớp công suất, công đoạn sản xuất và khoảng hiệu lực thời gian |
| `backend/services/qcvn-service.js` | Động cơ chọn bảng QCVN và đối chiếu chi tiết từng thông số quan trắc |
| `backend/services/rule-repository.js` | Truy vấn và khởi tạo an toàn danh mục ngành, ngưỡng phân loại và bảng QCVN |
| `backend/services/moderation-repository.js` | Xử lý hàng đợi kiểm duyệt 2 tầng, lưu danh mục kiểm tra 5 bước và lịch sử phiên bản |
| `backend/services/project-verification-repository.js` | Lưu trữ xác minh yếu tố nhạy cảm của dự án và truy vấn lớp bản đồ GIS |
| `backend/services/repository-shared.js` | Chuyển đổi mã trạng thái hai chiều Việt – Anh và các hàm truy cập CSDL dùng chung |
| `backend/services/runtime-policy.js` | Kiểm soát chính sách khóa an toàn khi cơ sở dữ liệu gặp sự cố |
| `backend/services/spatial-gis-service.js` | Phân tích giao cắt đa giác `ST_Covers` và tính khoảng cách địa lý PostGIS |
| `backend/services/administrative-boundary-service.js` | Tải, lưu đệm ranh giới GeoJSON và nhận diện đơn vị hành chính theo tọa độ |
| `backend/services/dashboard-service.js` | Tính toán các chỉ số thống kê KPI dự án và mẫu quan trắc |
| `backend/services/compliance-reminder-service.js` | Tính hạn nộp, phân loại 4 mức cảnh báo và tự sinh kỳ nghĩa vụ tiếp theo |
| `backend/services/crawler-sync-service.js` | Đối chiếu văn bản mới thu thập, ghi nhận tác động và sinh đề xuất quy tắc |
| `backend/services/db-bootstrap.js` | Đảm bảo lược đồ và danh mục dữ liệu sẵn sàng khi khởi động máy chủ |
| `backend/services/vietnamese-schema.js` | Định nghĩa ánh xạ 19 bảng vật lý tiếng Việt và tạo khung nhìn tương thích |
| `backend/utils/error-messages.js` | Chuyển đổi toàn bộ mã lỗi kỹ thuật sang câu thông báo tiếng Việt dễ hiểu |
| `backend/utils/audit.js`, `crawler.js`, `scheduler.js`, `helpers.js`, `logger.js`, `constants.js` | Các tiện ích ghi vết kiểm toán, thu thập dữ liệu, lập lịch và ghi nhật ký hệ thống |

### 4.3. Tầng Giao diện (`frontend/src/`)
| Tệp | Trách nhiệm |
| :--- | :--- |
| `frontend/src/App.vue` & `main.js` | Khung ứng dụng chính, điều hướng phân hệ, kiểm soát phiên đăng nhập và huy hiệu nhắc hạn |
| `frontend/src/components/LawsTab.vue` | Giao diện tra cứu văn bản pháp luật và hiển thị chuẩn pháp lý hợp nhất |
| `frontend/src/components/ClassifyTab.vue` | Giao diện lập hồ sơ, phân loại dự án, bản đồ vị trí và cảnh báo không gian |
| `frontend/src/components/classify/SavedProjectsDrawer.vue` | Ngăn trượt quản lý, tìm kiếm và chọn nạp các dự án đã lưu |
| `frontend/src/components/QCVNTab.vue` | Giao diện chọn quy chuẩn, dán nhanh kết quả phân tích và đối chiếu mẫu quan trắc |
| `frontend/src/components/DashboardTab.vue` | Giao diện thống kê tổng quan, biểu đồ tuân thủ và danh sách nhắc hạn nghĩa vụ |
| `frontend/src/components/MapTab.vue` | Giao diện bản đồ số WebGIS toàn màn hình và bộ lọc lớp không gian |
| `frontend/src/components/AdminTab.vue` | Giao diện quản trị nhân sự, dự án, văn bản, đồng bộ tự động và nhật ký kiểm toán |
| `frontend/src/components/moderation/ModerationWorkspace.vue` | Không gian làm việc kiểm duyệt dữ liệu pháp lý (Cần xử lý, Lịch sử, Phiên bản) |
| `frontend/src/components/moderation/ModerationDetailDrawer.vue` | Giao diện thẩm định chi tiết 2 cột kèm danh mục kiểm tra xác minh 5 bước |
| `frontend/src/components/LegalDetailModal.vue` | Cửa sổ trung tâm dùng chung hiển thị văn bản, căn cứ pháp lý và chi tiết quy chuẩn |
| `frontend/src/components/AuthModal.vue` & `SearchableSelect.vue` | Hộp thoại đăng nhập và ô chọn danh mục có tìm kiếm thông minh |
| `frontend/src/composables/*` | 3 composable quản lý danh mục ngành, địa giới hành chính và phân trang quản trị |
| `frontend/src/utils/legalLabels.js` | Từ điển ánh xạ nhãn tiếng Việt thống nhất và hàm tách dòng văn bản pháp lý |
| `frontend/src/utils/*` & `services/classification-rules.js` | Hằng số API, lớp bản đồ, từ khóa nhận diện QCVN và hàm hỗ trợ hiển thị |
| `frontend/src/data/*` | Danh mục `vietnam-divisions.json` (34 tỉnh, 3.321 đơn vị cấp xã) và dữ liệu hạt giống ban đầu |
| `frontend/src/assets/css/styles.css` | Hệ thống biến thiết kế và định kiểu giao diện cho toàn bộ ứng dụng |

### 4.4. Bộ Kiểm thử Tự động (`backend/tests/` & `tests/`)
| Tệp kiểm thử | Số kịch bản | Nội dung kiểm chứng |
| :--- | :---: | :--- |
| `backend/tests/administrative-boundaries.test.js` | 5 | Toàn vẹn 34 tỉnh / 3.321 xã phường, tra cứu GeoJSON và định vị tọa độ sau sáp nhập |
| `backend/tests/boundary-and-temporal.test.js` | 4 | Kiểm thử biên 3 điểm (`X - ε`, `X`, `X + ε`), mốc hiệu lực thời gian, khóa `503` và 18 ca chuẩn pháp lý |
| `backend/tests/classification-p0.test.js` | 9 | Động cơ phân loại 3 bước, khóa an toàn khi thiếu dữ liệu và chống giả mạo xác minh nhạy cảm |
| `backend/tests/compliance-reminder.test.js` | 4 | Phân loại 4 trạng thái hạn nộp, tự sinh kỳ tiếp theo và phân quyền nhắc hạn |
| `backend/tests/exhaustive-catalog-coverage.test.js` | 3 | Độ phủ 100% trên 39 ngành, 12 công đoạn, 143 ngưỡng phân loại và 35 bảng QCVN |
| `backend/tests/legal-moderation.test.js` | 1 | Chu trình 12 bước nghiệm thu kiểm duyệt văn bản, quy tắc, QCVN, phân quyền và nhật ký |
| `backend/tests/qcvn-p0.test.js` | 7 | Cổng an toàn lưu lượng/nguồn tiếp nhận, quy chuẩn chuyển tiếp, chu kỳ lấy mẫu và khoảng GPMT |
| `backend/tests/routes-and-parity.test.js` | 10 | Đánh giá lại tại máy chủ trên các tuyến API, đồng bộ giao diện – máy chủ – lược đồ 19 bảng tiếng Việt |
| `backend/tests/spatial-postgis.test.js` | 4 | Truy vấn đa giác PostGIS (`ST_Covers`), khoảng cách địa lý và chế độ dự phòng an toàn |
| `backend/tests/vietnamese-localization.test.js` | 6 | Kiểm chứng 100% nhãn tiếng Việt, thông báo lỗi, tách dòng điều khoản và hộp thoại trung tâm |
| `backend/tests/postgres-integration.test.js` | 7 | Kiểm thử tích hợp trực tiếp trên PostgreSQL + PostGIS thật, bao gồm ràng buộc `CHECK`, `FOREIGN KEY` và chỉ mục (`npm run test:pg --prefix backend`) |
| `tests/e2e-system.spec.js` | 6 | Kiểm thử đầu-cuối trên trình duyệt Chromium qua toàn bộ 6 phân hệ giao diện (`npx playwright test`) |
