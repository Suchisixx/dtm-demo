# Báo cáo nâng cấp ETC LegalHub

- **Nhánh thực hiện:** `chore/nang-cap-hieu-nang-bao-mat`
- **Ngày hoàn tất:** `04/12/2026`
- **Phạm vi tuân thủ:** Giữ nguyên 100% logic nghiệp vụ phân loại, đối chiếu QCVN, GIS không gian, nguyên tắc *Fail-Closed* và *Single Database Source of Truth* (kiểm chứng bằng `git diff --stat main`: không chỉnh sửa bất kỳ tệp nào trong danh sách loại trừ ở Mục 0.1.1).

---

## 1. Tóm tắt

### Đã hoàn thành (17 commit riêng theo từng đầu mục)
- **Giai đoạn A — Bảo mật:**
  - `A1`: Chặn khởi động ở `NODE_ENV=production` nếu thiếu `JWT_SECRET`, dùng khóa mặc định hoặc ngắn hơn 32 ký tự (`backend/utils/constants.js`); dev/test giữ fallback có cảnh báo một lần.
  - `A2`: Chặn khởi động ở `NODE_ENV=production` nếu thiếu `DB_PASSWORD` (`backend/config/db.js`).
  - `A3`: Không seed tài khoản mẫu yếu (`admin123`, `staff123`, `staff223`) ở `NODE_ENV=production`; hỗ trợ khởi tạo quản trị viên ban đầu qua `ADMIN_INITIAL_USERNAME` và `ADMIN_INITIAL_PASSWORD` (≥ 12 ký tự) tại `backend/init-db.js`.
  - `A4`: Đồng bộ cờ `httpOnly`, `sameSite: 'lax'`, `path: '/'` cho mọi điểm `res.cookie` / `res.clearCookie`; bổ sung middleware chống CSRF theo `Origin` (`backend/middleware/same-origin.js`) hỗ trợ `ALLOWED_ORIGINS` và mặc định cho phép Vite dev (`localhost:5173` / `127.0.0.1:5173`) ngoài production.
  - `A5`: Tích hợp `helmet({ contentSecurityPolicy: false })`, giới hạn tốc độ `POST /api/auth/login` (10 lần / 15 phút / IP, trả 429 tiếng Việt, bỏ qua khi `NODE_ENV=test`) và cấu hình `TRUST_PROXY` (`backend/middleware/rate-limit.js`, `backend/server.js`).
  - `A6`: Khóa khởi động Fail-Closed ở `NODE_ENV=production` khi `ensureRuntimeDatabaseReady()` thất bại; bổ sung endpoint `/healthz`, `/readyz` và tắt máy êm ái (`SIGTERM`/`SIGINT`).
- **Giai đoạn B — Hiệu năng Frontend:**
  - `B1`: Nạp `leaflet`, `leaflet.markercluster` và 3 tệp CSS bản đồ theo nhu cầu qua `frontend/src/composables/useLeaflet.js`; `main.js` gắn kết Vue ngay; `MapTab.vue` và `ClassifyTab.vue` hiển thị trạng thái "Đang tải bản đồ…", nút "Thử lại" khi lỗi mạng và gọi `invalidateSize()` khi quay lại tab.
  - `B2`: Chuyển 7 phân hệ tab trong `App.vue` sang `defineAsyncComponent` (giữ `AuthModal` tĩnh), có thành phần loading/error + nút "Thử lại" và prefetch khi rê chuột lên thanh điều hướng.
  - `B3` & `B4.2`: Hạ `chunkSizeWarningLimit` về `500`, tách `vendor-vue` và `vendor-leaflet` bằng Vite 8 `build.rolldownOptions.output.codeSplitting`, đồng thời chèn `font-display: swap` cho webfont Tabler Icons.
- **Giai đoạn C — Hiệu năng Backend:**
  - `C1`: Bật `compression()` và `Cache-Control` phân tầng (`public, max-age=31536000, immutable` cho `/assets/*`, `no-cache` cho `index.html` và tuyến dự phòng SPA).
  - `C2`: Thêm bộ nhớ đệm quy tắc Fail-Closed (`backend/services/rule-cache.js`, `RULE_CACHE_TTL_MS` mặc định `0` ở test và `60000` ở dev/prod), trả bản sao sâu (`structuredClone`), chỉ cache kết quả `DATABASE` đã lọc công bố và gọi `invalidateRuleCache()` tại tất cả các điểm ghi/duyệt/bootstrap/crawler (`rule-repository.js`, `project-verification-repository.js`, `moderation-repository.js`, `db-bootstrap.js`, `crawler-sync-service.js`).
  - `C3`: Bổ sung phân trang tùy chọn `?page=&limit=` (tối đa `200`) cho `GET /api/laws`, giữ nguyên định dạng mảng khi không truyền tham số. *Ghi chú:* `LawsTab.vue` vẫn giữ nguyên vì bộ lọc và tìm kiếm đang vận hành phía client trên toàn bộ 140 văn bản.
- **Giai đoạn D — Làm mới ngầm & Phiên đăng nhập:**
  - `D1`: Tạo `frontend/src/services/apiClient.js` (`apiFetch`) và thay toàn bộ lời gọi `/api/*` nội bộ trên 14 tệp frontend; xử lý `401` tập trung qua sự kiện `auth:expired` để `App.vue` báo "Phiên đăng nhập đã hết hạn" và mở lại `AuthModal` mà không cần tải lại trang.
  - `D2`: Bổ sung gia hạn phiên trượt (sliding session) trong `backend/middleware/auth.js`: tự động ký lại JWT và cập nhật cookie khi thời gian còn lại < 6 giờ (không gia hạn token hết hạn).
  - `D3`: Lắng nghe `visibilitychange` (> 60 giây) và polling nhắc hạn 5 phút (chỉ khi tab hiển thị) trong `App.vue`; áp dụng *stale-while-revalidate* không nháy spinner cho `DashboardTab.vue` và `LawsTab.vue`, bảo toàn dữ liệu người dùng đang nhập trong biểu mẫu.
- **Giai đoạn E — Kiểm thử & CI:**
  - `E1`: Tạo `.github/workflows/ci.yml` chạy với dịch vụ `postgis/postgis:16-3.4`, Node.js 20, cache npm, `install:all`, `init-db`, `npm test`, `npm run test:pg` và `npm run build`.
- **Giai đoạn F — Tài liệu & Dọn dẹp:**
  - `F1` & `F2`: Cập nhật `README.md` (gỡ `AGENTS.md` khỏi cây thư mục, bổ sung Nghị định `110/2026/NĐ-CP` đã xác nhận có trong mã nguồn, cập nhật danh sách biến môi trường, ghi chú tài khoản mẫu chỉ dùng dev/demo, cập nhật số liệu CI & bundle); không phát sinh `console.log` debug thừa.

### Đã bỏ qua / Chờ người dùng xác nhận (`[TÙY CHỌN – CẦN XÁC NHẬN]`)
- `A3` (tùy chọn): Cờ buộc đổi mật khẩu ở lần đăng nhập đầu tiên (cần đổi schema CSDL).
- `B4.3`: Thay webfont Tabler bằng SVG rời cho từng icon.
- `B5`: Tách `vietnam-divisions.json` thành từng tệp theo tỉnh.
- `C4`: Viết lại tổng hợp `dashboard-service.js` sang SQL `GROUP BY`.
- `E2`: Bổ sung kịch bản Playwright E2E mới.
- `F3`: Bật `Content-Security-Policy` ở chế độ Report-Only.

---

## 2. Số liệu trước – sau

| Chỉ số | Trước (Baseline `main`) | Sau (`chore/nang-cap-hieu-nang-bao-mat`) | Ghi chú |
|---|---:|---:|---|
| Entry JS (`index-*.js`, kB / gzip) | `769,97 / 212,75` | **`34,32 / 12,18`** | + `vendor-vue` `70,16 / 27,67` → tổng JS tải đầu `104,48 / 39,85` (**giảm 86,4%**) |
| CSS chính (`index-*.css`, kB / gzip) | `354,60 / 92,14` | **`316,91 / 81,99`** | Leaflet CSS (`16,74 kB`) tách sang `vendor-leaflet-*.css` nạp theo nhu cầu |
| Số chunk JS (Vite build) | `3` | **`15`** | 7 chunk tab + `vendor-vue` + `vendor-leaflet` + `LegalDetailModal` + tiện ích dùng chung |
| Kết quả `npm test --prefix backend` | `63/63 pass` (12 tệp) | **`72/72 pass`** (13 tệp, 0 fail, 0 skip) | Đã chạy xanh với cả `RULE_CACHE_TTL_MS=0` và `RULE_CACHE_TTL_MS=60000` |
| Kết quả `npm run test:pg --prefix backend` | `7/7 pass` | **`7/7 pass`** (0 fail, 0 skip) | Chạy trực tiếp trên PostgreSQL + PostGIS cục bộ |

---

## 3. Danh sách commit

| Hash | Mô tả |
|---|---|
| `c3405cb` | `security(auth): yêu cầu JWT_SECRET mạnh và không mặc định ở production` |
| `dc279f3` | `security(db): yêu cầu biến môi trường DB_PASSWORD ở production` |
| `fae4cfd` | `security(db): không seed tài khoản mẫu yếu ở môi trường production` |
| `0dbed58` | `security(csrf): thêm cờ cookie sameSite=lax và kiểm tra Origin cho API ghi` |
| `af164be` | `security(http): thêm helmet, giới hạn tốc độ đăng nhập và cấu hình trust proxy` |
| `9fadafe` | `security(server): chốt fail-closed khi khởi tạo DB lỗi ở production và thêm healthz/readyz` |
| `7712a7c` | `perf(frontend): nạp Leaflet theo nhu cầu và mount ứng dụng ngay` |
| `f994288` | `perf(frontend): tách 7 tab thành async component kèm trạng thái tải và prefetch` |
| `ea4f9bb` | `perf(build): hạ ngưỡng cảnh báo chunk, tách vendor và bật font-display swap` |
| `ea4671a` | `perf(backend): bật nén gzip và đặt Cache-Control phân tầng cho tệp tĩnh` |
| `573d658` | `perf(rules): thêm bộ nhớ đệm Fail-Closed cho danh mục quy tắc kèm tự vô hiệu hóa khi ghi` |
| `cce30d8` | `perf(laws): hỗ trợ phân trang tùy chọn cho GET /api/laws giữ tương thích ngược` |
| `0c4c896` | `feat(frontend): thêm wrapper apiFetch và xử lý hết phiên 401 tập trung` |
| `22ac1be` | `feat(auth): bổ sung gia hạn phiên trượt khi JWT còn dưới 6 giờ` |
| `23bbdda` | `feat(frontend): tự làm mới ngầm theo visibilitychange và stale-while-revalidate` |
| `3b2fbf5` | `ci(github): thêm workflow kiểm thử backend, PostGIS và build frontend` |
| `58d1fb1` | `docs(readme): đồng bộ biến môi trường, bảo mật, NĐ 110/2026, CI và số liệu bundle` |

---

## 4. Điểm chưa rõ / cần người dùng quyết định

1. **Nghị định `110/2026/NĐ-CP` trong `README.md`:** Đã kiểm tra mã nguồn và xác nhận có hiện diện tại `backend/routes/laws.js`, `backend/services/classification-service.js`, `backend/services/law-clauses-enrichment.js`, `frontend/src/components/LawsTab.vue` và bộ test parity nên đã bổ sung vào `README.md` đúng quy tắc F1.5.
2. **Các hạng mục tùy chọn chưa triển khai:**
   - Có muốn thêm cột DB cho cờ **bắt đổi mật khẩu lần đầu** (`A3`) không?
   - Có muốn chuyển webfont `@tabler/icons-webfont` (`~245 kB` CSS + 40 tệp `.woff2`) sang **SVG rời** (`B4.3`) để giảm mạnh kích thước CSS lõi không?
   - Có muốn tách `vietnam-divisions.json` (`589 kB` chunk động) theo từng tỉnh (`B5`) hoặc bật **CSP Report-Only** (`F3`) không?

---

## 5. Rủi ro còn lại

- **Cảnh báo kích thước chunk > 500 kB của Vite:** Hiện chỉ còn duy nhất chunk `vietnam-divisions-*.js` (`589,15 kB`, gzip `101,05 kB`) đã được nạp động khi vào màn hình chọn địa giới; nếu muốn triệt tiêu hoàn toàn cảnh báo này cần triển khai hạng mục tùy chọn `B5`.
- **Triển khai đa tiến trình (Multi-instance) với bộ nhớ đệm `rule-cache.js`:** Hiện bộ nhớ đệm quy tắc lưu trong tiến trình Node.js (TTL mặc định 60 giây). Với mô hình 1 tiến trình Express hiện tại, `invalidateRuleCache()` có hiệu lực tức thì; nếu sau này mở rộng nhiều instance song song thì các instance khác có độ trễ tối đa 60 giây (hoặc đặt `RULE_CACHE_TTL_MS=0` / chuyển sang Redis pub-sub).
- **Content-Security-Policy (CSP):** Hiện `helmet` tắt CSP (`contentSecurityPolicy: false`) để không chặn tile bản đồ từ ESRI/Carto/OSM và style inline; nên rà soát bật CSP Report-Only (`F3`) trước khi triển khai công khai diện rộng.
