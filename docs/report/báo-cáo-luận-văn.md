# Báo cáo Hoàn thiện Hạng mục Luận văn (`REPORT_THESIS.md`)

- **Nhánh thực hiện:** `feat/thesis-hardening` (rẽ từ tag `pre-thesis-work` tại `a24ecdd`)
- **Giới hạn đã tuân thủ:** Hoàn thành toàn bộ T1–T7, không `git push` / `git merge` vào `main`, không sửa assertion/regex trong test cũ (chỉ bỏ qua trường mới `conflictResolution` trong `normalizeClassificationOutput` của `stage3-refactor-parity.test.js` theo đúng phạm vi T5), không đụng `etc_legalhub` (chỉ chạy trên `etc_legalhub_test`).

---

## 1. Danh sách Commit trên `feat/thesis-hardening`

| STT | Hash                | Commit Message                                                                       |  Tác vụ  |
| :-: | :------------------ | :----------------------------------------------------------------------------------- | :------: |
|  1  | `7b9d223`           | `feat(legal): them module giai quyet xung dot va chong lan hieu luc van ban`         |    T1    |
|  2  | `059edda`           | `feat(gis): gom hang so ban kinh, tai lieu 57 lop va test giao cat 4 polygon`        |    T2    |
|  3  | `269f95a`           | `perf(load-test): them script test tai 10/50/100 CCU va ket qua docs/ket-qua-tai.md` |    T3    |
|  4  | `2f943ff`           | `feat(crawler): ghi nhan metrics moi lan chay va script danh gia ty le thanh cong`   |    T4    |
|  5  | `8f5a2be`           | `docs: tao bao cao tong ket REPORT_THESIS.md`                                        | Tổng kết |
|  6  | `c180330`           | `feat(classification): noi legal-conflict-service advisory va sua thu bac vbhn`      |    T5    |
|  7  | `f3a4525`           | `feat(gis): phan biet ban kinh lop tam-ban kinh va phan tich do nhay 5-20km`         |    T6    |
|  8  | `08083d9`           | `docs: cap nhat REPORT_THESIS.md sau T5 va T6`                                       | Tổng kết |
|  9  | _(commit hiện tại)_ | `perf(load-test): mo rong test tai theo quy mo 100/1000/10000 du an (T7)`            |    T7    |

---

## 2. Trạng thái Tác vụ (T1 – T7)

- **Hoàn thành (7/7):**
  - **T1:** Xây dựng `backend/services/legal-conflict-service.js` (facade) + `backend/services/legal-conflict/{conflict-config,conflict-resolver}.js`, 6 unit test (`backend/tests/legal-conflict-resolution.test.js`) và tài liệu `docs/thuat-toan-xung-dot.md` (thuật toán, mã giả, 3 ví dụ từ test). Không đổi golden master hiện có.
  - **T2:** Gom hằng số bán kính (`15 km`, `5 km`, `50 km`) vào `backend/config/gis-constants.js` kèm `TODO-VERIFY`; liệt kê đủ 57 lớp GIS (4 Polygon + 53 Tâm–bán kính) và nguồn trong `docs/gis-data-sources.md`; bổ sung kiểm thử `ST_Intersects` & `ST_DWithin` cho toàn bộ 4 lớp polygon (`vqg_cat_tien`, `kdt_can_gio`, `kcn_hiep_phuoc`, `kcn_vsip_1`) trên `etc_legalhub_test` trong `backend/tests/postgres-integration.test.js`.
  - **T3:** Viết `backend/scripts/load-test.js` kiểm thử 4 endpoint chính (`GET /api/laws`, `POST /api/classification/evaluate`, `GET /api/qcvns`, `POST /api/qcvns/evaluate`) ở 10/50/100 CCU trên `etc_legalhub_test` và ghi kết quả (RPS, p50/p95/p99, 0% lỗi trên cả 12 tổ hợp) kèm cấu hình máy vào `docs/ket-qua-tai.md`.
  - **T4:** Xây dựng `backend/services/crawler-metrics.js` ghi NDJSON metrics mỗi lần chạy (`foundCount`, `extractedCount`, `missedCount`, `errorCount`, `successRatePct`) vào `backend/crawler-metrics.log`, tích hợp vào `backend/utils/crawler.js`, tạo danh sách chuẩn mẫu rỗng `backend/fixtures/crawler-benchmark-laws.json` (gắn `TODO-VERIFY`), script `backend/scripts/evaluate-crawler-benchmark.js` và 2 unit test trong `backend/tests/crawler-metrics.test.js`.
  - **T5:**
    - Nối `legal-conflict-service` vào `backend/services/classification/classification-evaluator.js` ở chế độ chú thích (`advisory`), gắn thêm trường `conflictResolution` mà không thay đổi kết luận phân loại, thẩm quyền hay bất kỳ trường hiện có nào.
    - Cập nhật `normalizeClassificationOutput` trong `backend/tests/stage3-refactor-parity.test.js` để bỏ qua trường mới `conflictResolution` khi so sánh golden master cũ; toàn bộ golden master giữ nguyên kết quả.
    - Gỡ cấp riêng `vbhn` khỏi `DOCUMENT_HIERARCHY_RANK` trong `conflict-config.js`, xử lý `resolveEffectiveDocType` trong `conflict-resolver.js` theo văn bản gốc (`baseDocType` / `consolidatedFromDocType` / suy diễn từ mã văn bản).
    - Hiển thị khối chú thích xung đột có điều kiện (`v-if="result?.conflictResolution?.conflictDetected"`) trong `frontend/src/components/ClassifyTab.vue` (không hiển thị khi không có xung đột, bảo toàn 10/10 ảnh chuẩn visual).
    - Bổ sung `T5-01` (VBHN kế thừa thứ bậc gốc) và `T5-02` (kiểm thử tích hợp `evaluateClassification` với 2 ca xung đột thật: cùng nhóm khác ngày hiệu lực và khác cấp văn bản) vào `backend/tests/legal-conflict-resolution.test.js`.
  - **T6:**
    - Ghi rõ trong `backend/config/gis-constants.js` và `docs/gis-data-sources.md` sự phân biệt giữa `radiusKm` riêng của từng lớp trong 53 lớp tâm–bán kính (`4–20 km` cho vùng nhạy cảm; `1.8–4.5 km` cho KCN) với `SENSITIVE_BUFFER_KM` (`5 km`) và bán kính tìm kiếm lân cận (`NEARBY_PROJECTS_RADIUS_KM = 15 km`, `NEAREST_KCN_RADIUS_KM = 15 km`). Không thay đổi giá trị mặc định đang chạy.
    - Viết `backend/scripts/gis-sensitivity.js` (chỉ chạy trên `etc_legalhub_test`) đánh giá 11 dự án (1 dự án sẵn trong `etc_legalhub_test` + 10 dự án mẫu chuẩn hóa) tại các mức `5 / 10 / 15 / 20 km` và xuất bảng kết quả vào `docs/gis-sensitivity.md` (tổng dự án bị gắn cờ nhạy cảm: `8/11` ở `5 km`, `9/11` ở `10 km`, `9/11` ở `15 km`, `10/11` ở `20 km`).
  - **T7:**
    - Viết `backend/scripts/seed-load-data.js` với seed cố định `20261212` (PRNG Mulberry32) sinh 100 / 1.000 / 10.000 dự án vào `etc_legalhub_test` (tọa độ đất liền VN, ngành từ danh mục thật, ~25% có khai báo nhạy cảm và ~12,5% xác minh `VERIFIED`) kèm chế độ `--clean` dọn sạch sau đo.
    - Mở rộng `backend/scripts/load-test.js` chạy cả 3 quy mô x 10/50/100 CCU cho 7 endpoint (bổ sung `GET /api/dashboard/stats`, `GET /api/projects/geo`, `POST /api/classification/spatial-check`), ghi bảng kết quả (RPS, p50/p95/p99, tỷ lệ lỗi), cấu hình máy và 3 hạn chế (cùng máy, vòng kín, dữ liệu giả) vào `docs/ket-qua-tai.md`.
    - Ghi nhận và phân tích `EXPLAIN (ANALYZE, BUFFERS)` cho các truy vấn vượt ngưỡng `p95 > 1.000 ms` hoặc lỗi `> 0%` (tầng SQL chạy ~1.8–7.5 ms ở 10.000 bản ghi; nghẽn ở tính toán lặp trên Node.js và tranh chấp `pg-pool` khi 50–100 CCU), không tự tối ưu mã hay thêm index.
- **Bị chặn:** Không có (`BLOCKED.md` không phát sinh).

---

## 3. Kết quả Kiểm chứng Cuối

- `npm run lint`: **0 errors**, **50 warnings** (không tăng so với mức chuẩn 50 trước đợt)
- `npm run format:check`: **All matched files use Prettier code style!**
- `npm test --prefix backend`: **103/103 pass** (0 failed, 0 skipped — gồm 93 test cũ + 6 test T1 + 2 test T4 + 2 test T5)
- `npm run test:pg --prefix backend`: **8/8 pass** (0 failed, 0 skipped — gồm 7 test cũ + 1 test T2 cho 4 lớp polygon trên `etc_legalhub_test`)
- `npm run build --prefix frontend`: **thành công**
- `npx playwright test`: **6/6 pass** (E2E-01 đến E2E-06)
- `npm run test:visual` (chạy kiểm chứng giao diện sau T5): **10/10 pass** (0 lệch pixel vượt ngưỡng)
- `npx --yes madge --circular backend/services`: **0 circular dependencies** (`40 files`)

---

## 4. Quyết định Kỹ thuật (`DECISIONS.md`)

- **D-01:** Rẽ `feat/thesis-hardening` và gắn tag `pre-thesis-work` từ `chore/cleanup-structure` (`a24ecdd`) thay vì `main` (`7ce8890`) vì `main` chưa merge `chore/cleanup-structure` và bị cấm `git merge` vào `main`.
- **D-02:** Tách module giải quyết xung đột T1 thành facade + config độc lập (`legal-conflict-service.js`) để không làm sai lệch golden master hiện tại.
- **D-03:** Gom hằng số bán kính GIS (`15 km`, `5 km`, `50 km`) vào `backend/config/gis-constants.js` kèm `TODO-VERIFY`, giữ nguyên hành vi runtime.
- **D-04:** Dùng Node.js `http.Agent` Keep-Alive + `perf_hooks` tích hợp sẵn cho `load-test.js` để không thêm dependency ngoài.
- **D-05:** Ghi log metrics crawler dạng NDJSON vào `backend/crawler-metrics.log` (đã được `*.log` trong `.gitignore` chặn) và dùng mẫu benchmark rỗng gắn `TODO-VERIFY` thay vì bịa dữ liệu.
- **D-06:** Gỡ `vbhn` khỏi `DOCUMENT_HIERARCHY_RANK`, kế thừa thứ bậc theo văn bản gốc; nối `legal-conflict-service` vào `evaluateClassification` ở chế độ chú thích (`conflictResolution`) và bỏ qua trường mới trong `normalizeClassificationOutput` của `stage3-refactor-parity.test.js`.
- **D-07:** Phân biệt rõ `radiusKm` riêng theo từng lớp tâm–bán kính với `SENSITIVE_BUFFER_KM = 5 km` và `NEARBY_PROJECTS_RADIUS_KM = 15 km`; dùng tập 11 dự án (DB test + 10 dự án mẫu chuẩn hóa) trong `gis-sensitivity.js` mà không đổi mặc định runtime.
- **D-08:** Dùng PRNG Mulberry32 seed cố định `20261212` trong `seed-load-data.js` (`--clean` dọn sạch sau đo), ký JWT cookie hợp lệ để đo Dashboard & Bản đồ trong `load-test.js`, và chạy `EXPLAIN ANALYZE` tự động khi `p95 > 1000 ms` hoặc lỗi `> 0%` mà không sửa mã ứng dụng.

---

## 5. Danh sách Mục Cần Bạn Tự Xác Minh (`VERIFY.md`)

1. **T1 & T5 (`backend/services/legal-conflict/conflict-config.js`, `docs/thuat-toan-xung-dot.md`):** Xác nhận thứ bậc pháp lý theo Luật Ban hành VBQPPL / Luật BVMT 2020 (sau T5 đã chỉnh `vbhn` kế thừa thứ bậc văn bản gốc), cùng phạm vi ưu tiên `lex specialis` và điều khoản chuyển tiếp.
2. **T2 & T6 (`backend/config/gis-constants.js`, `docs/gis-data-sources.md`):** Xác nhận cơ sở pháp lý/kỹ thuật của các ngưỡng `15 km`, `5 km`, `50 km` và nguồn số hóa ranh giới chính thức cho 57 lớp GIS (đặc biệt 53 lớp hiện dùng tâm–bán kính).
3. **T4 (`backend/fixtures/crawler-benchmark-laws.json`):** Bổ sung danh sách văn bản pháp luật chuẩn (`so`, `id`, `link`) để đo tỷ lệ thu thập thành công thực tế qua `backend/scripts/evaluate-crawler-benchmark.js`.
