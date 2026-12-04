# Báo cáo Task 2: Hoàn thiện Vòng đời Component, GIS, API Cache & Bảo mật DB

- **Nhánh thực hiện:** `feat/task2-lifecycle-gis-cache` (tách từ `origin/main` `0092b64`)
- **Ngày hoàn tất:** `04/12/2026`
- **Phạm vi tuân thủ:** Không thay đổi bất kỳ logic nghiệp vụ pháp lý, phân loại dự án (`classification-service.js`), đối chiếu QCVN (`qcvn-service.js`, `qcvn-evaluator.js`) hay dữ liệu chuẩn nền.

---

## 1. Danh sách File đã sửa / tạo mới

### Backend
- `backend/config/db.js` — Siết chặt `resolveDbPassword()` ở `NODE_ENV=production`: từ chối giá trị rỗng, mật khẩu mặc định (`admin`, `postgres`, `password`, `root`, `123456`, `12345678`, `admin123`, `etc_legalhub`) và mật khẩu ngắn hơn 8 ký tự; giữ nguyên fallback `'admin'` cho `development`/`test`.
- `backend/tests/security-and-session.test.js` — Bổ sung unit test cho `resolveDbPassword()` ở production và dev.
- `backend/tests/task2-frontend-cache-gis.test.js` *(mới)* — Unit test cho tầng cache API (`apiClient.js`) và thuật toán diff marker GIS (`map-markers.js`).
- `backend/package.json` — Đăng ký `tests/task2-frontend-cache-gis.test.js` vào script `npm test`.

### Frontend
- `frontend/src/services/apiClient.js` — Nâng cấp với:
  - `cachedGetJson`: chống request `GET` trùng lặp đồng thời (dedup), cache theo `scopeKey::url`, TTL phân loại (`10 phút` cho dữ liệu pháp lý ít đổi, `60 giây` cho dữ liệu nghiệp vụ, `30 giây` cho nhắc hạn), *stale-while-revalidate* giữ dữ liệu cũ khi tải nền.
  - `apiFetch`: hỗ trợ `abortKey` (`AbortController`) hủy request cũ khi lọc/tìm kiếm liên tiếp; tự động vô hiệu hóa cache liên quan và phát `data:invalidated` sau CRUD (`POST/PUT/PATCH/DELETE`); tự xóa toàn bộ cache khi gặp `401`.
  - `setApiCacheUserScope` / `clearApiCache`: cô lập cache theo từng tài khoản (`user:<id>` / `guest`), tránh lẫn dữ liệu khi đăng xuất hoặc đổi tài khoản.
- `frontend/src/utils/map-markers.js` *(mới)* — Tính chữ ký (`buildProjectMarkerSignature`) và so sánh vi sai (`diffProjectMarkers`) theo `projectId`.
- `frontend/src/components/MapTab.vue` — Debounce ô tìm kiếm `300 ms`; tái sử dụng marker theo `projectId` và chỉ thêm/sửa/xóa marker thay đổi; bảo vệ `initMap()` không tạo nhiều instance bản đồ; xử lý `onActivated`/`onDeactivated`/`onUnmounted` với `invalidateSize()` và dọn sạch listener/timer.
- `frontend/src/App.vue` — Áp dụng `<KeepAlive :include="KEEP_ALIVE_TABS" :max="5">` (`LawsTab`, `DashboardTab`, `ClassifyTab`, `QCVNTab`, `MapTab`, loại trừ `AdminTab` và `GuideTab`), gắn `:key="sessionCacheKey"` tự hủy instance KeepAlive khi đổi tài khoản/đăng xuất; phân tầng `visibilitychange` silent refresh chỉ báo cho phân hệ đang active.
- `frontend/src/components/LawsTab.vue`, `DashboardTab.vue`, `ClassifyTab.vue`, `QCVNTab.vue`, `AdminTab.vue`, `GuideTab.vue`, `frontend/src/composables/useClassificationCatalog.js` — Bổ sung `defineOptions({ name })`, vòng đời `onActivated`/`onDeactivated`, dùng `cachedGetJson` theo TTL phân loại và đánh dấu `isDirty` khi có `data:invalidated` mà không làm mất dữ liệu biểu mẫu đang nhập.

---

## 2. Kết quả Kiểm thử

| Hạng mục kiểm thử | Kết quả | Chi tiết |
|---|---|---|
| `npm test --prefix backend` | **76/76 pass** (14 tệp, 0 fail, 0 skip) | Bao gồm 3 test mới cho `apiClient` (dedup, TTL, CRUD invalidation, `AbortController`, cô lập tài khoản), `diffProjectMarkers` và 1 test mới cho `DB_PASSWORD` |
| `npm run test:pg --prefix backend` | **7/7 pass** (0 fail, 0 skip) | Chạy trực tiếp trên PostgreSQL + PostGIS cục bộ |
| `npm run build --prefix frontend` | **Thành công (753 ms)** | Entry JS `index-*.js` `39,02 kB` (`13,75 kB` gzip) + `vendor-vue` `72,50 kB` (`28,57 kB` gzip); `vendor-leaflet` `183,00 kB` nạp theo nhu cầu |
| Kiểm thử luồng thực tế trên Chromium (Playwright + Express + PostgreSQL cục bộ) | **Đạt** | Kiểm chứng `Dashboard → GIS → Dashboard`, `Laws → Classify → Laws` (giữ bộ lọc `'49/VBHN'`), tìm kiếm GIS liên tục (`3 → 1` marker), đăng xuất về `/laws` |

---

## 3. Số liệu Đo hiệu năng Thực tế (Chromium Headless)

| Chỉ số | Lần mở đầu (chưa cache / chưa KeepAlive) | Quay lại phân hệ (đã KeepAlive + API Cache) | Ghi chú |
|---|---:|---:|---|
| Thời gian tải lần đầu (`/laws`) | **878 ms** | — | Đo từ `page.goto` đến `networkidle` |
| Chuyển sang `Dashboard` (thời gian / số API request) | `358 ms` / `1 request` | **`60 ms` / `0 request`** | Giảm 100% HTTP request thừa khi quay lại |
| Chuyển sang `GIS MapTab` (thời gian / số API request) | `474 ms` / `2 requests` | **`57 ms` / `0 request`** | Bản đồ Leaflet giữ nguyên 1 instance, chỉ gọi `invalidateSize()` |
| Quay lại `Tra cứu văn bản` sau khi mở `Phân loại` | — | **`40 ms` / `0 request`** | Giữ nguyên từ khóa tìm kiếm `'49/VBHN'` trên giao diện |
| Kích thước bundle JS ban đầu (`index + vendor-vue`) | `111,52 kB` (`42,32 kB` gzip) | — | Tương đương sau Task 1 (Leaflet & 7 tab tách chunk riêng) |
| Số lần khởi tạo Leaflet map khi chuyển `Dashboard ↔ GIS` | `1 lần` (mở GIS lần đầu) | **`0 lần`** khi quay lại | Kiểm soát bằng `KeepAlive` + cờ `if (map \|\| isMapInitializing) return` |
| Số marker tạo/cập nhật khi lọc GIS | Chưa đo riêng bộ đếm DOM nội bộ trên trình duyệt; **đã kiểm chứng qua unit test `diffProjectMarkers`** | Tạo `0`, giữ nguyên `1`, xóa `1` khi lọc danh sách | Tìm kiếm trên Chromium lọc từ `3` xuống `1` marker sau debounce `300 ms` |

---

## 4. Hạn chế còn tồn tại & Lưu ý

- **Chưa đo tự động bằng kịch bản riêng cho CRUD dự án + đổi tài khoản thứ 2 trên Chromium:** Luồng *đăng xuất → xóa KeepAlive/cache* đã kiểm chứng trên Chromium và luồng *đổi user scope + CRUD invalidation* đã kiểm chứng bằng unit test (`task2-frontend-cache-gis.test.js`), tuy nhiên chưa chạy kịch bản E2E tạo mới dự án từ UI rồi chuyển qua Dashboard/GIS trên trình duyệt.
- **Chunk `vietnam-divisions-*.js` (`589,15 kB`):** Vẫn giữ nguyên chế độ nạp động khi vào màn hình địa giới (không thuộc phạm vi Task 2).
- **Thay đổi cục bộ có sẵn trước Task 2:** Tệp `frontend/index.html` có sẵn một chỉnh sửa nhỏ (`ETCL:` → `ETCL :`) trong working tree trước khi tách nhánh và được giữ nguyên không gộp vào commit của Task 2.
