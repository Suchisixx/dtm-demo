# Báo cáo Hoàn thiện Hạng mục Luận văn (`REPORT_THESIS.md`)

- **Nhánh thực hiện:** `feat/thesis-hardening` (rẽ từ tag `pre-thesis-work` tại `a24ecdd`)
- **Giới hạn đã tuân thủ:** 5/8 commit, hoàn thành toàn bộ T1–T4, không `git push` / `git merge` vào `main`, không sửa assertion/regex trong test cũ, không đụng `etc_legalhub` trong các tác vụ test/tải (chỉ chạy trên `etc_legalhub_test`).

---

## 1. Danh sách Commit trên `feat/thesis-hardening`

| STT | Hash                | Commit Message                                                                       |  Tác vụ  |
| :-: | :------------------ | :----------------------------------------------------------------------------------- | :------: |
|  1  | `7b9d223`           | `feat(legal): them module giai quyet xung dot va chong lan hieu luc van ban`         |    T1    |
|  2  | `059edda`           | `feat(gis): gom hang so ban kinh, tai lieu 57 lop va test giao cat 4 polygon`        |    T2    |
|  3  | `269f95a`           | `perf(load-test): them script test tai 10/50/100 CCU va ket qua docs/ket-qua-tai.md` |    T3    |
|  4  | `2f943ff`           | `feat(crawler): ghi nhan metrics moi lan chay va script danh gia ty le thanh cong`   |    T4    |
|  5  | _(commit hiện tại)_ | `docs: tao bao cao tong ket REPORT_THESIS.md`                                        | Tổng kết |

---

## 2. Trạng thái Tác vụ (T1 – T4)

- **Hoàn thành (4/4):**
  - **T1:** Xây dựng `backend/services/legal-conflict-service.js` (facade) + `backend/services/legal-conflict/{conflict-config,conflict-resolver}.js`, 6 unit test (`backend/tests/legal-conflict-resolution.test.js`) và tài liệu `docs/thuat-toan-xung-dot.md` (thuật toán, mã giả, 3 ví dụ từ test). Không đổi golden master hiện có.
  - **T2:** Gom hằng số bán kính (`15 km`, `5 km`, `50 km`) vào `backend/config/gis-constants.js` kèm `TODO-VERIFY`; liệt kê đủ 57 lớp GIS (4 Polygon + 53 Tâm–bán kính) và nguồn trong `docs/gis-data-sources.md`; bổ sung kiểm thử `ST_Intersects` & `ST_DWithin` cho toàn bộ 4 lớp polygon (`vqg_cat_tien`, `kdt_can_gio`, `kcn_hiep_phuoc`, `kcn_vsip_1`) trên `etc_legalhub_test` trong `backend/tests/postgres-integration.test.js`.
  - **T3:** Viết `backend/scripts/load-test.js` kiểm thử 4 endpoint chính (`GET /api/laws`, `POST /api/classification/evaluate`, `GET /api/qcvns`, `POST /api/qcvns/evaluate`) ở 10/50/100 CCU trên `etc_legalhub_test` và ghi kết quả (RPS, p50/p95/p99, 0% lỗi trên cả 12 tổ hợp) kèm cấu hình máy vào `docs/ket-qua-tai.md`.
  - **T4:** Xây dựng `backend/services/crawler-metrics.js` ghi NDJSON metrics mỗi lần chạy (`foundCount`, `extractedCount`, `missedCount`, `errorCount`, `successRatePct`) vào `backend/crawler-metrics.log`, tích hợp vào `backend/utils/crawler.js`, tạo danh sách chuẩn mẫu rỗng `backend/fixtures/crawler-benchmark-laws.json` (gắn `TODO-VERIFY`), script `backend/scripts/evaluate-crawler-benchmark.js` và 2 unit test trong `backend/tests/crawler-metrics.test.js`.
- **Bị chặn:** Không có (`BLOCKED.md` không phát sinh).

---

## 3. Kết quả Kiểm chứng Cuối

- `npm run lint`: **0 errors**, **50 warnings** (không tăng so với mức chuẩn 50 trước đợt)
- `npm run format:check`: **All matched files use Prettier code style!**
- `npm test --prefix backend`: **101/101 pass** (0 failed, 0 skipped — gồm 93 test cũ + 6 test T1 + 2 test T4)
- `npm run test:pg --prefix backend`: **8/8 pass** (0 failed, 0 skipped — gồm 7 test cũ + 1 test T2 cho 4 lớp polygon trên `etc_legalhub_test`)
- `npm run build --prefix frontend`: **thành công**
- `npx playwright test`: **6/6 pass** (E2E-01 đến E2E-06)
- `npx --yes madge --circular backend/services`: **0 circular dependencies** (`40 files`)

---

## 4. Quyết định Kỹ thuật (`DECISIONS.md`)

- **D-01:** Rẽ `feat/thesis-hardening` và gắn tag `pre-thesis-work` từ `chore/cleanup-structure` (`a24ecdd`) thay vì `main` (`7ce8890`) vì `main` chưa merge `chore/cleanup-structure` và bị cấm `git merge` vào `main`.
- **D-02:** Tách module giải quyết xung đột T1 thành facade + config độc lập (`legal-conflict-service.js`) để không làm sai lệch golden master hiện tại.
- **D-03:** Gom hằng số bán kính GIS (`15 km`, `5 km`, `50 km`) vào `backend/config/gis-constants.js` kèm `TODO-VERIFY`, giữ nguyên hành vi runtime.
- **D-04:** Dùng Node.js `http.Agent` Keep-Alive + `perf_hooks` tích hợp sẵn cho `load-test.js` để không thêm dependency ngoài.
- **D-05:** Ghi log metrics crawler dạng NDJSON vào `backend/crawler-metrics.log` (đã được `*.log` trong `.gitignore` chặn) và dùng mẫu benchmark rỗng gắn `TODO-VERIFY` thay vì bịa dữ liệu.

---

## 5. Danh sách Mục Cần Bạn Tự Xác Minh (`VERIFY.md`)

1. **T1 (`backend/services/legal-conflict/conflict-config.js`, `docs/thuat-toan-xung-dot.md`):** Xác nhận thứ bậc pháp lý giữa `vbhn` và Nghị định/Thông tư gốc, quy chuẩn `qcvn`, cùng phạm vi ưu tiên `lex specialis` và điều khoản chuyển tiếp theo Luật Ban hành VBQPPL / Luật BVMT 2020.
2. **T2 (`backend/config/gis-constants.js`, `docs/gis-data-sources.md`):** Xác nhận cơ sở pháp lý/kỹ thuật của các ngưỡng `15 km`, `5 km`, `50 km` và nguồn số hóa ranh giới chính thức cho 57 lớp GIS (đặc biệt 53 lớp hiện dùng tâm–bán kính).
3. **T4 (`backend/fixtures/crawler-benchmark-laws.json`):** Bổ sung danh sách văn bản pháp luật chuẩn (`so`, `id`, `link`) để đo tỷ lệ thu thập thành công thực tế qua `backend/scripts/evaluate-crawler-benchmark.js`.
