# 02. Kiến trúc Hệ thống và Luồng Xử lý Dữ liệu

## 1. Kiến trúc Tổng thể 4 Tầng

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. TẦNG GIAO DIỆN NGƯỜI DÙNG (Vue.js 3 SPA + Leaflet WebGIS)                │
│    • 6 phân hệ chính: LawsTab, ClassifyTab, QCVNTab, DashboardTab,          │
│      MapTab, AdminTab (+ ModerationWorkspace & LegalDetailModal dùng chung) │
│    • Từ điển nhãn tiếng Việt tập trung (legalLabels.js)                     │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Giao tiếp HTTP REST / JSON (/api/*)
                                       │ Xác thực JWT qua Cookie HttpOnly
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 2. TẦNG ĐỊNH TUYẾN & KIỂM SOÁT TRUY CẬP (Express Routes & Middleware)       │
│    • 10 nhóm tuyến API (auth, projects, classification, qcvns, laws,        │
│      dashboard, reminders, crawler, admin, admin-rules)                     │
│    • Kiểm tra phân quyền (requireAuth, requireAdmin) & chuẩn hóa lỗi TV     │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 3. TẦNG DỊCH VỤ NGHIỆP VỤ & ĐỘNG CƠ SUY DIỄN (Backend Services)             │
│    • Động cơ phân loại 3 bước (classification-service.js)                   │
│    • Động cơ chọn & đối chiếu QCVN (qcvn-service.js)                        │
│    • Chính sách khóa an toàn (runtime-policy.js)                            │
│    • Kiểm tra không gian PostGIS & địa giới (spatial-gis-service.js,        │
│      administrative-boundary-service.js)                                    │
│    • Nhắc hạn tuân thủ, kiểm duyệt 2 tầng & đồng bộ văn bản                 │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Truy vấn qua Pool kết nối (pg)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 4. TẦNG LƯU TRỮ DỮ LIỆU & KHÔNG GIAN (PostgreSQL + PostGIS)                 │
│    • 19 bảng vật lý chuẩn hóa tiếng Việt + bảng không gian spatial_ref_sys  │
│    • Hệ thống khung nhìn (SQL Views) tương thích hai chiều                  │
│    • Chỉ mục không gian GiST trên hình học SRID 4326                        │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Nguyên tắc vận hành cốt lõi:** Cơ sở dữ liệu PostgreSQL là nguồn dữ liệu chuẩn duy nhất cho mọi quy tắc phân loại và bảng giới hạn QCVN đã được xác minh/công bố. Các tệp dữ liệu tĩnh phía giao diện chỉ đóng vai trò hạt giống khởi tạo ban đầu hoặc phục vụ kiểm thử; nếu hệ thống chạy ở chế độ dự phòng khi mất kết nối cơ sở dữ liệu trong môi trường phát triển, kết quả luôn được gắn cờ chưa xác minh và chuyển về trạng thái `Cần rà soát`.

---

## 2. Cấu trúc Tổ chức Mã nguồn theo Tầng

### 2.1. Tầng Giao diện (`frontend/src/`)
Toàn bộ các thành phần Vue đều sử dụng `<script setup>` được sắp xếp thống nhất từ trên xuống dưới theo 6 phần (*Khai báo thư viện & hằng số → Props/Emits/Refs → Computed → Hàm bổ trợ → Hàm gọi API & sự kiện → Watch/onMounted*):

- `main.js` & `App.vue`: Điểm khởi tạo ứng dụng, thanh điều hướng trên cùng, quản lý phiên đăng nhập và điều phối chuyển trang giữ ngữ cảnh.
- `components/`:
  - `LawsTab.vue`: Tra cứu 140 văn bản pháp luật và tổng hợp chuẩn pháp lý hiện hành.
  - `ClassifyTab.vue` & `classify/SavedProjectsDrawer.vue`: Biểu mẫu phân loại dự án, bản đồ chọn vị trí, kiểm tra vùng nhạy cảm và ngăn quản lý hồ sơ đã lưu.
  - `QCVNTab.vue`: Biểu mẫu nhập mẫu quan trắc, gợi ý quy chuẩn tự động, dán nhanh số liệu và đối chiếu chi tiết từng thông số.
  - `DashboardTab.vue`: Thống kê KPI, biểu đồ phân bố dự án/mẫu quan trắc và bảng theo dõi nhắc hạn nghĩa vụ định kỳ.
  - `MapTab.vue`: Bản đồ số toàn màn hình hiển thị dự án, lớp Khu công nghiệp/vùng nhạy cảm và bộ lọc đa tiêu chí.
  - `AdminTab.vue` & `moderation/` (`ModerationWorkspace.vue`, `ModerationDetailDrawer.vue`): Quản trị nhân sự, dự án, văn bản, không gian kiểm duyệt pháp lý 2 tầng, đồng bộ văn bản tự động và nhật ký kiểm toán.
  - `LegalDetailModal.vue`: Hộp thoại trung tâm dùng chung trên toàn hệ thống để đọc điều khoản văn bản, căn cứ phân loại, bảng giới hạn QCVN và hồ sơ kiểm duyệt mà không làm mất dữ liệu đang nhập.
  - `AuthModal.vue` & `SearchableSelect.vue`: Hộp thoại đăng nhập và bộ chọn danh mục có tìm kiếm theo nhóm.
- `composables/`: `useClassificationCatalog.js` (nạp danh mục ngành từ API), `useAdministrativeDivisions.js` (nạp 34 tỉnh và 3.321 đơn vị cấp xã), `useAdminPagination.js` (phân trang dùng chung).
- `utils/`: `constants.js` (đường dẫn API và cấu hình chung), `legalLabels.js` (từ điển duy nhất chuyển đổi toàn bộ mã trạng thái, nguồn dữ liệu và nhật ký kiểm toán sang tiếng Việt), `map-layers.js`, `qcvn-keywords.js`, `qcvn-evaluator.js`, `string-helpers.js`, `logger.js`.

### 2.2. Tầng Máy chủ (`backend/`)
Toàn bộ các tệp định tuyến được tổ chức theo trình tự thống nhất (*Thư viện & hằng số → Hàm bổ trợ → Các tuyến API theo nhóm → Xuất mô-đun*):

- `server.js` & `init-db.js`: Khởi tạo Express, nạp cơ sở dữ liệu an toàn qua `db-bootstrap.js`, kích hoạt bộ lập lịch định kỳ và phục vụ giao diện đóng gói tại `backend/public`.
- `routes/`: 10 tệp định tuyến tương ứng 10 miền nghiệp vụ (`auth.js`, `projects.js`, `classification.js`, `qcvns.js`, `laws.js`, `dashboard.js`, `reminders.js`, `crawler.js`, `admin.js`, `admin-rules.js`).
- `services/`:
  - **Động cơ nghiệp vụ:** `classification-service.js`, `classification-rule-helpers.js`, `qcvn-service.js`, `runtime-policy.js`.
  - **Kho dữ liệu & Lược đồ:** `rule-repository.js`, `moderation-repository.js`, `project-verification-repository.js`, `repository-shared.js`, `vietnamese-schema.js`, `db-bootstrap.js`.
  - **Không gian, Địa giới, Thống kê & Nhắc hạn:** `spatial-gis-service.js`, `administrative-boundary-service.js`, `dashboard-service.js`, `compliance-reminder-service.js`, `crawler-sync-service.js`.
- `utils/`: `crawler.js`, `scheduler.js`, `audit.js`, `error-messages.js` (chuyển đổi mã lỗi nội bộ sang thông báo tiếng Việt), `helpers.js`, `logger.js`, `constants.js`.

---

## 3. Các Luồng Xử lý Dữ liệu Trọng tâm

### 3.1. Luồng Phân loại Dự án và Lưu Hồ sơ Có Thẩm quyền tại Máy chủ
```text
ClassifyTab.vue
  ├─ 1. GET /api/classification/metadata  ──► Nạp 39 ngành, công đoạn & đơn vị từ PostgreSQL
  ├─ 2. POST /api/classification/evaluate ──► Đánh giá trực tiếp qua classification-service
  └─ 3. POST /api/projects                ──► Máy chủ tự tính toán lại kết quả phân loại
                                              + đối chiếu xác minh nhạy cảm trong CSDL
                                              + lưu vào bảng du_an & sinh nghĩa vụ mặc định
```
- Khi người dùng gửi yêu cầu lưu dự án, máy chủ **bỏ qua mọi kết quả phân loại tính sẵn từ trình duyệt** và chạy lại `classification-service` trực tiếp trên dữ liệu hiện hành trong PostgreSQL.
- Cờ yếu tố nhạy cảm môi trường chỉ được kích hoạt nâng nhóm dự án khi tồn tại bản ghi xác minh hợp lệ của Quản trị viên trong bảng `xac_minh_yeu_to_nhay_cam_du_an`.

### 3.2. Luồng Chọn và Đối chiếu Quy chuẩn QCVN
```text
QCVNTab.vue
  ├─ 1. GET /api/qcvns           ──► Nạp 35 bảng quy chuẩn đã xác minh từ PostgreSQL
  ├─ 2. POST /api/qcvns/select   ──► Gợi ý mã quy chuẩn & cột giới hạn theo ngành/nguồn thải
  ├─ 3. POST /api/qcvns/evaluate ──► Kiểm tra trước kết quả từng thông số trên máy chủ
  └─ 4. POST /api/qcvns/samples  ──► Máy chủ đánh giá lại toàn bộ thông số & lưu vào mau_quan_trac_qcvn
```
- Máy chủ kiểm tra tuần tự các cổng an toàn: tính hợp lệ của quy chuẩn chuyển tiếp → lưu lượng xả thải → xác nhận phân vùng nguồn tiếp nhận → tính đầy đủ của các chỉ tiêu bắt buộc → sự tương thích chu kỳ lấy mẫu → so sánh giá trị đo với ngưỡng QCVN và GPMT.

### 3.3. Luồng Truy vấn Không gian PostGIS và Ranh giới Hành chính
- **Kiểm tra đa giác không gian (`spatial-gis-service.js`):** Truy vấn trực tiếp PostGIS bằng hàm `ST_Covers` cho các lớp có ranh giới đa giác và `ST_Distance(...::geography)` cho khoảng cách thực địa trên mặt cầu (SRID 4326, chỉ mục GiST). Các lớp chỉ có tâm và bán kính tham khảo được gắn nhãn phân biệt rõ với ranh giới đa giác chính thức.
- **Tra cứu địa giới hành chính (`administrative-boundary-service.js`):**
  - `GET /api/classification/administrative-units/:code/boundary`: Tải và lưu đệm hình học GeoJSON theo mã đơn vị hành chính.
  - `GET /api/classification/administrative-units/locate?lat=...&lng=...`: Xác định xã/phường/đặc khu chứa tọa độ ghim thông qua giao cắt hình học chính thức.

### 3.4. Luồng Thu thập Văn bản Tự động và Kiểm duyệt 2 Tầng
```text
Nguồn văn bản pháp luật (Sitemap XML / HTML)
  └─► crawler.js & crawler-sync-service.js
        ├─ Ghi nhận lịch sử thay đổi vào lich_su_cap_nhat_van_ban
        ├─ Phát hiện quy tắc bị ảnh hưởng vào anh_huong_quy_tac_van_ban
        └─ Sinh đề xuất chờ duyệt vào de_xuat_quy_tac (trạng thái cho_duyet)
              │
              ▼
      ModerationWorkspace.vue (/admin)
        └─ Quản trị viên kiểm tra danh mục 5 bước & phê duyệt
              └─► Chỉ khi được phê duyệt mới cập nhật vào bảng quy tắc đang hiệu lực
                  và lưu bản chụp lịch sử vào phien_ban_quy_tac
```

### 3.5. Luồng Nhắc hạn Nghĩa vụ Tuân thủ Định kỳ
- Khi dự án được tạo hoặc đồng bộ, `compliance-reminder-service.js` khởi tạo các nghĩa vụ định kỳ phù hợp với loại hồ sơ môi trường vào bảng `nghia_vu_tuan_thu`.
- Bộ lập lịch `scheduler.js` tự động chạy tác vụ quét nhắc hạn vào **07:00 sáng hằng ngày** để tính toán trạng thái (`qua_han`, `sap_den_han`, `trong_han`, `da_hoan_thanh`). Khi người dùng đánh dấu hoàn thành một kỳ nghĩa vụ lặp lại, hệ thống tự động sinh bản ghi cho kỳ tiếp theo.

---

## 4. Cơ chế Ánh xạ Lược đồ Tiếng Việt Hai chiều

- Trong PostgreSQL, toàn bộ **19 bảng nghiệp vụ vật lý** và các cột đều được đặt tên tiếng Việt không dấu, chữ thường (`snake_case`) như `nguoi_dung`, `du_an`, `luat`, `nganh_nghe`, `nguong_phan_loai`, `quy_chuan_qcvn`, `mau_quan_trac_qcvn`...
- Mô-đun `backend/services/vietnamese-schema.js` và `repository-shared.js` duy trì lớp khung nhìn SQL tương thích cùng bộ chuyển đổi trạng thái hai chiều, giúp cơ sở dữ liệu thuần Việt 100% trong khi vẫn giữ nguyên cấu trúc khóa JSON ổn định cho toàn bộ REST API và các bài kiểm thử tự động.
