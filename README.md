# Hệ thống Hỗ trợ Quản lý và Giám sát Tuân thủ Pháp lý Môi trường Doanh nghiệp Tích hợp GIS (ETC LegalHub)

**ETC LegalHub** là hệ thống ứng dụng web hỗ trợ doanh nghiệp và đơn vị tư vấn môi trường quản lý tập trung hồ sơ dự án, phân loại thủ tục và xác định cơ quan có thẩm quyền theo quy định hiện hành, đối chiếu kết quả quan trắc với Quy chuẩn kỹ thuật quốc gia (QCVN), tra cứu — kiểm duyệt — đồng bộ văn bản pháp luật, theo dõi thời hạn nghĩa vụ tuân thủ định kỳ và trực quan hóa không gian dự án trên bản đồ số WebGIS.

---

## 1. Các phân hệ chức năng chính

1. **Tra cứu Thư viện Văn bản Pháp luật (`/laws`)**
   - Tra cứu tập trung **140 văn bản pháp lý** môi trường (Luật BVMT 2020, Nghị định `08/2022/NĐ-CP`, `05/2025/NĐ-CP`, `48/2026/NĐ-CP`, `110/2026/NĐ-CP`, Thông tư `02/2022/TT-BTNMT`, Văn bản hợp nhất `49/VBHN-BNNMT`, `55/VBHN-BNNMT`, Quyết định, Nghị quyết, QCVN), lọc theo hiệu lực áp dụng và xem chi tiết từng điều khoản ngay tại cửa sổ trung tâm (`LegalDetailModal`).
   - Tự động tổng hợp căn cứ pháp lý hợp nhất đang có hiệu lực trực tiếp từ cơ sở dữ liệu (`GET /api/laws/active-basis`), hỗ trợ phân trang tùy chọn (`?page=&limit=`) giữ tương thích ngược.

2. **Phân loại Dự án & Xác định Hồ sơ Môi trường (`/classify`)**
   - Hỗ trợ **39 ngành nghề trọng tâm**, **6 ngành phân nhánh theo công đoạn sản xuất** (12 công đoạn đặc thù) và **143 ngưỡng công suất/quy mô**.
   - Động cơ suy diễn 3 bước đọc trực tiếp quy tắc đã xác minh từ PostgreSQL kèm cơ chế **khóa an toàn khi thiếu căn cứ** (*Fail-Closed*) để xác định chính xác:
     - **Nhóm dự án:** Nhóm I, Nhóm II, Nhóm III hoặc Nhóm IV.
     - **Thủ tục hồ sơ:** Đánh giá tác động môi trường (`ĐTM`), Giấy phép môi trường (`GPMT`) hoặc Đăng ký môi trường (`ĐKMT`).
     - **Cơ quan có thẩm quyền:** Bộ Nông nghiệp và Môi trường, UBND cấp tỉnh hoặc UBND cấp xã (hỗ trợ đối chiếu lịch sử thẩm quyền theo mốc hiệu lực `evaluationDate`).
   - Tích hợp tra cứu **34 tỉnh/thành phố** và **3.321 xã, phường, đặc khu** sau sáp nhập, kiểm tra không gian PostGIS (`ST_Covers`) và bán kính ảnh hưởng môi trường.

3. **Đối chiếu Quy chuẩn Kỹ thuật Quốc gia — QCVN (`/qcvn`)**
   - Quản lý **35 bảng giới hạn quy chuẩn** (`QCVN 40:2025/BTNMT`, `QCVN 14:2025/BTNMT`, `QCVN 19:2024/BTNMT`, `QCVN 05:2023/BTNMT`, `QCVN 08:2023/BTNMT`, `QCVN 09:2023/BTNMT`, `QCVN 03:2023/BTNMT`), tự động gợi ý quy chuẩn phù hợp theo ngành nghề, lưu lượng xả thải (`F1/F2/F3`), phân vùng nguồn tiếp nhận (`Cột A/B/C`) và giai đoạn chuyển tiếp.
   - Đánh giá chi tiết từng thông số quan trắc so với cả giới hạn QCVN và giới hạn riêng trong GPMT, cảnh báo sớm thông số tiệm cận ngưỡng, kiểm soát đầy đủ chỉ tiêu bắt buộc và chu kỳ lấy mẫu.

4. **Bảng điều khiển Thống kê & Nhắc hạn Nghĩa vụ Tuân thủ (`/dashboard`)**
   - Tổng hợp số liệu dự án theo nhóm rủi ro, loại hồ sơ, cơ quan thẩm quyền và tỷ lệ tuân thủ mẫu quan trắc (tách bạch rõ mẫu *Đạt*, *Vượt ngưỡng*, *Chưa đủ thông số*, *Lệch chu kỳ* và *Cần rà soát*).
   - Quản lý nghĩa vụ báo cáo và quan trắc định kỳ của từng dự án; tự động quét hằng ngày lúc `07:00`, phân loại 4 trạng thái (*Quá hạn*, *Sắp đến hạn*, *Trong hạn*, *Đã hoàn thành*) và tự động sinh kỳ tiếp theo khi hoàn tất.

5. **Bản đồ số WebGIS Dự án (`/map`)**
   - Trực quan hóa vị trí các dự án theo màu nhóm rủi ro môi trường, hiển thị lớp Khu công nghiệp, vùng bảo vệ nghiêm ngặt, biên giới/bờ biển và lọc nhanh theo trạng thái tuân thủ.

6. **Quản trị Hệ thống, Kiểm duyệt Pháp lý & Truy vết Kiểm toán (`/admin`)**
   - Quản lý nhân sự (`admin`, `staff`), danh sách dự án toàn hệ thống và kho văn bản pháp luật.
   - **Không gian Kiểm duyệt dữ liệu pháp lý (`ModerationWorkspace`):** Tách rõ hàng đợi *Cần xử lý*, *Lịch sử kiểm duyệt* và *Lịch sử phiên bản quy tắc* kèm danh mục kiểm tra 5 bước lưu trong PostgreSQL.
   - **Đồng bộ văn bản tự động 2 tầng:** Quét Sitemap XML & bóc tách nội dung văn bản mới, phát hiện quy tắc bị ảnh hưởng và tạo đề xuất chờ Quản trị viên phê duyệt (tuyệt đối không tự động ghi đè quy tắc đang hiệu lực).
   - **Truy vết dữ liệu:** Hợp nhất nhật ký thao tác kiểm toán và lịch sử sửa đổi văn bản bằng tiếng Việt rõ ràng, dễ đối chiếu.

---

## 2. Nguyên tắc Thiết kế Cốt lõi

- **Một nguồn dữ liệu chuẩn duy nhất (Single Source of Truth):** Mọi phép phân loại dự án và đối chiếu QCVN ở thời điểm vận hành đều truy vấn trực tiếp các bản ghi đã xác minh và công bố (`da_xac_minh` / `da_cong_bo`) trong PostgreSQL.
- **Khóa an toàn khi thiếu căn cứ (Fail-Closed):** Không bao giờ tự suy đoán giá trị mặc định khi thiếu ngành nghề, công đoạn sản xuất, công suất, lưu lượng xả thải, nguồn tiếp nhận hoặc bảng giới hạn chuyển tiếp. Khi chưa đủ căn cứ pháp lý đã xác minh, hệ thống trả trạng thái `Cần rà soát` và khóa chức năng xuất kết luận chính thức.
- **Đánh giá có thẩm quyền tại máy chủ (Server-Authoritative):** Khi lưu dự án (`POST /api/projects`) hoặc lưu mẫu quan trắc (`POST /api/qcvns/samples`), máy chủ luôn tính toán lại toàn bộ kết quả dựa trên dữ liệu PostgreSQL hiện hành và bản ghi xác minh yếu tố nhạy cảm phía máy chủ, không tin kết quả gửi sẵn từ trình duyệt.
- **Chuẩn hóa Tiếng Việt toàn diện:** Lược đồ 19 bảng vật lý PostgreSQL, thông báo lỗi máy chủ, nhật ký kiểm toán, chú thích mã nguồn và toàn bộ giao diện người dùng được chuẩn hóa tiếng Việt thống nhất, dễ đọc.

---

## 3. Công nghệ Sử dụng

| Tầng hệ thống | Công nghệ chính |
| :--- | :--- |
| **Giao diện (Frontend)** | Vue.js 3 (`<script setup>` Composition API), Vite 8, Leaflet.js (WebGIS), CSS3 |
| **Máy chủ (Backend)** | Node.js (20+ / 22 LTS), Express.js 4 |
| **Cơ sở dữ liệu & Không gian** | PostgreSQL + tiện ích mở rộng PostGIS (19 bảng vật lý tiếng Việt + bảng không gian `spatial_ref_sys` + hệ thống View tương thích) |
| **Thu thập & Lập lịch tự động** | Fetch API, Sitemap XML, Cheerio, `node-cron` |
| **Bảo mật & Phân quyền** | JWT lưu trong cookie `HttpOnly` + `SameSite=Lax` (gia hạn phiên trượt khi còn < 6 giờ), chống CSRF theo `Origin`, `helmet`, giới hạn tốc độ đăng nhập (`express-rate-limit`), băm mật khẩu `bcryptjs`, phân quyền theo vai trò (`admin`, `staff`, khách vãng lai) |
| **Hiệu năng & Vận hành** | Tách chunk theo phân hệ (`defineAsyncComponent`) & nạp Leaflet theo nhu cầu, nén `compression`, cache tệp tĩnh phân tầng, cache quy tắc Fail-Closed kèm vô hiệu hóa tức thì, endpoint `/healthz` & `/readyz`, tắt máy êm ái |
| **Kiểm thử & CI** | Node.js Test Runner (`node:test`), Playwright (Chromium E2E), GitHub Actions CI với PostgreSQL/PostGIS (`postgis/postgis:16-3.4`) |

---

## 4. Cấu trúc Thư mục Dự án

```text
├── backend/
│   ├── config/          # Cấu hình nhóm kết nối PostgreSQL (db.js)
│   ├── fixtures/        # Dữ liệu danh mục gốc phục vụ khởi tạo nền và kiểm thử
│   ├── middleware/      # Xác thực JWT & gia hạn trượt (auth.js), chống CSRF theo Origin (same-origin.js), giới hạn tốc độ đăng nhập (rate-limit.js)
│   ├── public/          # Giao diện tĩnh đã đóng gói từ frontend (do Vite xuất ra)
│   ├── routes/          # 10 nhóm tuyến REST API (auth, projects, classification, qcvns, laws, dashboard, reminders, crawler, admin, admin-rules)
│   ├── scripts/         # Kịch bản di cư lược đồ, bật PostGIS, tạo dữ liệu mẫu, xuất sơ đồ Draw.io và chạy thực nghiệm
│   ├── services/        # 16 dịch vụ xử lý nghiệp vụ (phân loại, QCVN, kiểm duyệt, nhắc hạn, GIS, địa giới, đồng bộ văn bản, kho quy tắc, bộ nhớ đệm Fail-Closed...)
│   ├── tests/           # 13 tệp kiểm thử đơn vị/tích hợp/bảo mật (72 kịch bản) + 1 tệp kiểm thử PostgreSQL/PostGIS thực tế (7 kịch bản)
│   ├── utils/           # Tiện ích ghi nhật ký, kiểm toán, thu thập văn bản, lập lịch định kỳ và chuẩn hóa thông báo lỗi tiếng Việt
│   ├── init-db.js       # Khởi tạo cơ sở dữ liệu, lược đồ tiếng Việt và nạp danh mục ban đầu an toàn
│   └── server.js        # Điểm khởi chạy máy chủ Express
├── frontend/
│   ├── src/
│   │   ├── assets/      # Bảng định kiểu giao diện tập trung (styles.css)
│   │   ├── components/  # 13 thành phần Vue (LawsTab, ClassifyTab, QCVNTab, DashboardTab, MapTab, AdminTab, LegalDetailModal, AuthModal, SearchableSelect, classify/*, moderation/*)
│   │   ├── composables/ # Quản lý trạng thái dùng chung (danh mục ngành, đơn vị hành chính, phân trang quản trị)
│   │   ├── data/        # Danh mục 34 tỉnh / 3.321 xã phường và dữ liệu khởi tạo nền
│   │   ├── services/    # Hàm bổ trợ hiển thị nhãn quy mô công suất trên giao diện
│   │   ├── utils/       # Hằng số API, từ điển nhãn tiếng Việt (legalLabels.js), lớp bản đồ, từ khóa và bộ tính nháp QCVN
│   │   ├── App.vue      # Khung điều hướng và quản lý phiên đăng nhập toàn ứng dụng
│   │   └── main.js      # Điểm gắn kết ứng dụng Vue
│   └── vite.config.js   # Cấu hình Vite dev proxy (/api -> localhost:5000) và đóng gói vào backend/public
├── presentation/        # Kịch bản tạo slide thuyết trình tự động (build_slides.js) và tài nguyên hình ảnh
├── tests/               # Bộ kiểm thử đầu-cuối tự động trên trình duyệt Chromium (e2e-system.spec.js)
├── docs/                # Bộ tài liệu kỹ thuật, lược đồ SQL, sơ đồ hệ thống và bằng chứng kiểm thử
│   ├── audit/           # Ma trận kiểm thử (Test_Matrix.md), 18 ca chuẩn pháp lý (Legal_Golden_Cases) và 4 tệp log kiểm thử
│   ├── diagrams/        # Sơ đồ kiến trúc, DFD, ERD, cây quyết định (.drawio, .png, images/*.svg)
│   ├── testing-evidence/# Báo cáo kết quả thực nghiệm Chương 3 và báo cáo JSON của Playwright
│   ├── 01-tong-quan-nghiep-vu.md
│   ├── 02-kien-truc-va-luong-du-lieu.md
│   ├── 03-co-so-du-lieu-api-van-hanh.md
│   └── etc_legalhub_schema.sql
├── .github/workflows/   # Quy trình CI GitHub Actions (PostGIS 16-3.4, Node 20, test + build)
├── package.json         # Các lệnh điều phối chung cho toàn bộ dự án
└── playwright.config.js # Cấu hình chạy kiểm thử Playwright E2E
```

---

## 5. Hướng dẫn Cài đặt và Khởi chạy

### 5.1. Yêu cầu môi trường
- **Node.js:** Phiên bản `20.x` hoặc `22.x LTS` trở lên.
- **PostgreSQL:** Phiên bản `14+` đang hoạt động (khuyến nghị cài đặt kèm tiện ích mở rộng **PostGIS** để sử dụng đầy đủ tính năng kiểm tra đa giác không gian).

### 5.2. Các bước cài đặt
1. **Tạo tệp cấu hình `backend/.env`:**
   ```dotenv
   DB_HOST=localhost
   DB_PORT=5432
   DB_USER=postgres
   DB_PASSWORD=mat_khau_postgres_cua_ban
   DB_NAME=etc_legalhub
   DB_POOL_MAX=20
   JWT_SECRET=chuoi_bi_mat_xac_thuc_jwt_toi_thieu_32_ky_tu
   PORT=5000
   NODE_ENV=development
   ALLOW_STATIC_FALLBACK=false
   ALLOWED_ORIGINS=
   TRUST_PROXY=false
   RULE_CACHE_TTL_MS=60000
   ADMIN_INITIAL_USERNAME=
   ADMIN_INITIAL_PASSWORD=
   ```

   **Lưu ý bảo mật khi triển khai Production (`NODE_ENV=production`):**
   - `JWT_SECRET` (**bắt buộc**, tối thiểu 32 ký tự và khác khóa mặc định) và `DB_PASSWORD` (**bắt buộc**, không được để trống); nếu thiếu hoặc không hợp lệ, máy chủ sẽ từ chối khởi động theo nguyên tắc *Fail-Closed*.
   - `ALLOWED_ORIGINS`: danh sách các origin bổ sung (phân tách bằng dấu phẩy) được phép gọi API ghi dữ liệu (`POST/PUT/PATCH/DELETE`).
   - `TRUST_PROXY`: đặt `true` hoặc `1` khi chạy sau reverse proxy (Nginx/Caddy/Cloudflare) để giới hạn tốc độ đăng nhập nhận đúng IP người dùng.
   - `RULE_CACHE_TTL_MS`: thời gian sống bộ nhớ đệm quy tắc Fail-Closed (ms); mặc định `60000` ở dev/production và `0` (tắt) ở `NODE_ENV=test`.
   - `DB_POOL_MAX`: số kết nối tối đa trong nhóm kết nối PostgreSQL (mặc định `20`).
   - `ADMIN_INITIAL_USERNAME` và `ADMIN_INITIAL_PASSWORD` (tối thiểu 12 ký tự): dùng để tạo tài khoản quản trị viên đầu tiên khi chạy `init-db` ở production. Các tài khoản mẫu `admin/admin123`, `staff1/staff123`, `staff2/staff223` **chỉ dành cho môi trường phát triển/demo** và tuyệt đối không được tạo tự động ở production.

2. **Cài đặt thư viện cho cả thư mục gốc, Backend và Frontend:**
   ```powershell
   npm run install:all
   ```

3. **Khởi tạo cơ sở dữ liệu PostgreSQL và nạp danh mục chuẩn ban đầu:**
   ```powershell
   npm run init-db --prefix backend
   ```

4. **Khởi chạy môi trường phát triển (chạy đồng thời Backend và Frontend):**
   ```powershell
   npm run dev
   ```
   - Giao diện phát triển (Vite): `http://localhost:5173`
   - Máy chủ API (Express): `http://localhost:5000`

5. **Đóng gói bản triển khai (Production Build) phục vụ trực tiếp qua Express:**
   ```powershell
   npm run build:frontend
   npm run dev:backend
   ```
   Sau khi đóng gói, truy cập toàn bộ ứng dụng tại địa chỉ duy nhất: `http://localhost:5000`.

---

## 6. Kiểm thử Tự động, CI và Số liệu Đóng gói

Hệ thống được kiểm chứng tự động qua GitHub Actions (`.github/workflows/ci.yml` với PostgreSQL/PostGIS `16-3.4` và Node.js `20`) cùng 4 lớp kiểm thử độc lập:

```powershell
# 1. Kiểm thử đơn vị, nghiệp vụ phân loại, QCVN, kiểm duyệt, địa giới, Việt hóa & bảo mật (72 kịch bản trên 13 tệp)
npm test --prefix backend

# 2. Kiểm thử tích hợp trực tiếp trên PostgreSQL + PostGIS thật (7 kịch bản)
npm run test:pg --prefix backend

# 3. Kiểm tra biên dịch và đóng gói giao diện Frontend
npm run build --prefix frontend

# 4. Kiểm thử hệ thống đầu-cuối (E2E) trên trình duyệt Chromium với Playwright (6 kịch bản)
npx playwright test
```

**Số liệu gói đóng gói Frontend (Vite 8 sau tối ưu tách chunk):**
- `index-*.js` (entry shell): **34,32 kB** (gzip `12,18 kB`) + `vendor-vue-*.js`: **70,16 kB** (gzip `27,67 kB`) — giảm **86,6%** so với mức gốc `769,97 kB`.
- `index-*.css` (CSS lõi): **316,91 kB** (gzip `81,99 kB`); CSS Leaflet (`16,74 kB`) và thư viện `vendor-leaflet-*.js` (`183,00 kB`) chỉ tải theo nhu cầu khi mở bản đồ.

---

## 7. Danh mục Tài liệu Chi tiết

- [01. Tổng quan nghiệp vụ và quy trình sử dụng](docs/01-tong-quan-nghiep-vu.md)
- [02. Kiến trúc hệ thống và luồng xử lý dữ liệu](docs/02-kien-truc-va-luong-du-lieu.md)
- [03. Thiết kế Cơ sở dữ liệu, Danh mục API và Vận hành](docs/03-co-so-du-lieu-api-van-hanh.md)
- [Lược đồ SQL PostgreSQL chuẩn hóa tiếng Việt](docs/etc_legalhub_schema.sql)
- [Ma trận kiểm thử và đối chiếu bằng chứng kiểm chứng](docs/audit/Test_Matrix.md)
