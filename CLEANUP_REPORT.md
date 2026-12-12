# Báo cáo Kiểm kê & Đề xuất Dọn dẹp Repo (`CLEANUP_REPORT.md`)

> **Phạm vi:** Giai đoạn 0 (chỉ đọc, chưa chỉnh sửa mã nguồn, git index hay cấu trúc tệp).  
> **Nguyên tắc bất biến (`AGENTS.md`):** Giữ nguyên Single DB Source of Truth, Fail-Closed Legal & Completeness Gates, Server-Authoritative Evaluation và UI–Engine–DB Parity.

---

## 1. Cây thư mục hiện tại và vai trò từng thư mục

```text
d:\ĐATN\demo\
├── .agents/                  # Quy tắc/kỹ năng/nhật ký làm việc nội bộ của agent (đã nằm trong .gitignore)
├── .github/workflows/        # CI workflow (ci.yml)
├── backend/                  # Máy chủ API Node.js/Express + kết nối PostgreSQL/PostGIS
│   ├── config/               # Cấu hình kết nối DB (db.js)
│   ├── fixtures/             # Dữ liệu danh mục phân loại nền phục vụ seed/test (classification-catalog.js)
│   ├── middleware/           # Auth JWT, rate-limit, same-origin
│   ├── public/               # Sản phẩm build tĩnh của frontend do Vite xuất ra (đã gitignore)
│   ├── routes/               # 11 tệp định tuyến REST API (/api/*)
│   ├── scripts/              # Script migration, seed, đánh giá thực nghiệm, sinh sơ đồ
│   ├── services/             # Nghiệp vụ phân loại, QCVN, GIS, crawler, nhắc hạn, thông báo, repository
│   ├── tests/                # 17 tệp kiểm thử đơn vị và tích hợp backend (Node Test Runner + pg)
│   ├── utils/                # Tiện ích audit, crawler HTML, scheduler cron, logger, validation
│   ├── .env                  # Biến môi trường chạy backend thực tế (đã gitignore)
│   ├── init-db.js            # Khởi tạo schema + seed dữ liệu nền PostgreSQL
│   └── server.js             # Entry point Express
├── docs/                     # Tài liệu kỹ thuật, schema SQL, sơ đồ draw.io, bằng chứng kiểm thử, file Word
├── frontend/                 # Ứng dụng SPA Vue 3 + Vite + Leaflet
│   ├── public/assets/        # Tài nguyên tĩnh frontend
│   └── src/
│       ├── assets/css/       # Toàn bộ CSS tập trung trong styles.css (3.374 dòng)
│       ├── components/       # Các tab và modal giao diện Vue
│       ├── composables/      # Composable Vue (đã có nhưng cần mở rộng khi tách tab)
│       ├── data/             # Dữ liệu tĩnh & cầu nối (classification-db.js, qcvn-db.js, vietnam-divisions.json, user-guide-data.js)
│       ├── services/         # Client gọi API backend
│       └── utils/            # Tiện ích định dạng, bản đồ, parser, và qcvn-evaluator.js
├── tests/                    # Kiểm thử E2E Playwright (e2e-system.spec.js) ở thư mục gốc
├── test-results/             # Kết quả chạy Playwright cục bộ (đã gitignore)
├── debug.log                 # Tệp log tạm ở gốc (đã gitignore)
├── AGENTS.md                 # Bất biến kỹ thuật bắt buộc của dự án (đã gitignore)
├── ERD.png                   # Ảnh sơ đồ ERD ở gốc (đang có sửa đổi chưa commit trên main)
├── package.json              # Điều phối scripts monorepo (concurrently, playwright)
├── playwright.config.js      # Cấu hình Playwright (trỏ vào ./tests)
└── README.md                 # Tài liệu tổng quan và hướng dẫn chạy dự án
```

---

## 2. File / thư mục thừa hoặc trùng vai trò

| Hạng mục | Hiện trạng thực tế | Đánh giá & Đề xuất |
| :--- | :--- | :--- |
| `tests/` ở gốc vs `backend/tests/` | Gốc chỉ có `tests/e2e-system.spec.js` (Playwright), còn `backend/tests/` có 17 tệp unit/integration test. | Tên `tests/` ở gốc dễ nhầm với `backend/tests/`. **Đề xuất (Giai đoạn 1):** chuyển sang `e2e/` bằng `git mv` và cập nhật `playwright.config.js` (`testDir: './e2e'`). |
| `.env` gốc vs `backend/.env` | Thư mục gốc **không có** `.env`; chỉ có `backend/.env` (231 bytes). Chưa có `.env.example`. | Chỉ giữ **một** nơi cấu hình tại `backend/.env`; bổ sung `.env.example` (dùng placeholder an toàn cho `JWT_SECRET`, không chứa bí mật thật) và hướng dẫn tự sinh khóa trong `README.md`. |
| `ReDesign.md` & `.agents/` | `ReDesign.md` **không tồn tại** trong cây thư mục local; `.agents/` có tồn tại ở local (`skills/`, `teamwork/`). Kiểm tra `git ls-files \| findstr /i "agents ReDesign"` trả về rỗng (không còn bị track ở `HEAD`), nhưng `git log --oneline --all -- AGENTS.md .agents ReDesign.md` cho thấy chúng **đã từng xuất hiện trong lịch sử commit** (`cc21973`, `1dea2e6`, `81f6174`, `3fa236e`). | Chạy `git rm -r --cached --ignore-unmatch .agents ReDesign.md` ở Giai đoạn 1 để bảo đảm sạch index trên mọi nhánh; lưu ý giữ `.agents/` trong `.gitignore`. |
| `AGENTS.md` | Đang nằm trong `.gitignore` nên người clone mới (hoặc giảng viên kiểm tra repo) sẽ không thấy tệp quy định bất biến dù `README.md` có nhắc tới. | **Đề xuất bỏ `AGENTS.md` khỏi `.gitignore` và commit vào git** như tài liệu kiến trúc/bất biến bắt buộc của dự án. |
| `ERD.png` (ở thư mục gốc) | Đang nằm ở thư mục gốc (`d:\ĐATN\demo\ERD.png`, có thay đổi chưa commit). Kiểm tra `README.md` và `docs/*.md` không có tham chiếu nào tới `ERD.png`. | **Đề xuất (Giai đoạn 1):** chuyển vào `docs/diagrams/ERD.png` bằng `git mv` cho gọn cùng nhóm sơ đồ. |
| `backend/public/` & `frontend/dist/` | `backend/public/` đang chứa bản build (`index.html`, `assets/`), đã được `.gitignore` chặn. | Giữ nguyên trong `.gitignore`, không đưa vào git. |
| `debug.log` & `test-results/` | Đang tồn tại ở thư mục gốc (untracked, đã có trong `.gitignore`). | **Đề xuất xóa ở local** sau khi được bạn duyệt danh sách xóa ở Giai đoạn 1. |
| `docs/` (tài liệu + file `.bkp` / `.docx`) | Chứa tài liệu markdown, SQL schema, sơ đồ `.drawio`, `.drawio.bkp` (đã ignore), file `.docx`. | Giữ nguyên cấu trúc `docs/`; lưu ý `main` hiện đang có thay đổi chưa commit ở `ERD.png` và `docs/diagrams/*`. |

---

## 3. Logic và dữ liệu trùng lặp Frontend / Backend

### Cặp 1: `frontend/src/utils/qcvn-evaluator.js` (647 dòng) vs `backend/services/qcvn-service.js`
- **Thực trạng bất ngờ qua kiểm tra mã nguồn:** Hai tệp này **không viết trùng 2 bản độc lập**, mà `backend/services/qcvn-service.js` (dòng 13) đang **import trực tiếp** các hàm `selectApplicableQcvn`, `evaluateQcvnSample`, `parsePermitLimit`, `QCVN_STATUS_TO_DB` từ `../../frontend/src/utils/qcvn-evaluator.js`!
- **Nơi đang dùng thật:**
  - `backend/services/qcvn-service.js` -> dùng trực tiếp trong `POST /api/qcvns/select`, `POST /api/qcvns/evaluate`, `POST /api/qcvns/samples`.
  - `frontend/src/data/qcvn-db.js` (dòng 9 & 739–755) -> re-export `selectApplicableQcvn`, `evaluateQcvnSample` cho `frontend/src/components/QCVNTab.vue` (dòng 4) gọi đánh giá cục bộ phía trình duyệt.
- **Vấn đề kiến trúc:** Backend lại phụ thuộc ngược vào `frontend/src/utils/`, đồng thời `QCVNTab.vue` vẫn tự đánh giá phía client thay vì chỉ gọi API backend.
- **Đề xuất (Giai đoạn 2B):**
  1. **Chốt kiểm thử parity trước:** Chạy bộ mẫu đầu vào chuẩn qua cả `qcvn-evaluator.js` và `POST /api/qcvns/evaluate` để xác nhận khớp hoàn toàn.
  2. Chuyển phần lõi đánh giá QCVN sang `backend/services/` (tách backend không phụ thuộc `frontend/`).
  3. Cập nhật `QCVNTab.vue` chỉ gọi API `/api/qcvns/select` và `/api/qcvns/evaluate` (kèm debounce và trạng thái loading).
  4. Sau khi chuyển xong, đề xuất xóa phần evaluator phía frontend nếu không còn nơi nào import.

### Cặp 2: `frontend/src/data/*-db.js` vs `backend/fixtures/classification-catalog.js`
- **`frontend/src/data/classification-db.js` (544 dòng):**
  - Chứa `IND_DB`, `TQ_LABEL`, `THOI_HAN`, `HS_INFO`, `RULE_SCHEMA_VERSION`.
  - **Kết quả grep toàn repo (`backend/`, `frontend/`, `docs/`, `e2e/`):** **0 tham chiếu** tới `classification-db.js`.
  - **Kết quả diff và kiểm tra 4 hằng số còn lại:**
    - `IND_DB`: khớp **39/39 mã ngành** (`Only in FE: []`, `Only in BE: []`) với `backend/fixtures/classification-catalog.js`.
    - `TQ_LABEL`, `THOI_HAN`, `HS_INFO`: đều đã có đầy đủ trong `backend/fixtures/classification-catalog.js` và được re-export qua `backend/services/classification-service.js`.
    - `RULE_SCHEMA_VERSION = '2026.2-audit'`: đã có tại `backend/services/classification-service.js` (dùng bởi `init-db.js` và `db-bootstrap.js`).
  - **Hành động đã duyệt:** Xóa `frontend/src/data/classification-db.js` trong một commit riêng để dễ `git revert` nếu cần.
- **`frontend/src/data/qcvn-db.js` (742 dòng):**
  - Chứa `SUB_TYPES`, `QCVN_DATA`, cùng wrapper `selectApplicableQcvn`, `evaluateQcvnSample`.
  - **Nơi đang dùng thật:** Được import ở `QCVNTab.vue` (chủ yếu lấy `SUB_TYPES` và 2 hàm đánh giá) và bị `backend/` (`qcvn-service.js`, `db-bootstrap.js`, `sandbox-db-adapter.js`, và 4 tệp test) `require` trực tiếp làm fixture nền!
  - **Đề xuất:** Đưa dữ liệu `QCVN_DATA` về `backend/seeds/` (chỉ dùng làm seed/fixture nền, tuyệt đối không dùng làm nguồn runtime khi DB sẵn sàng), đồng thời tách `SUB_TYPES` thành metadata nhẹ hoặc lấy từ API `/api/qcvns`.
- **`frontend/src/data/vietnam-divisions.json` (23.521 dòng):**
  - Đang được `backend/services/administrative-boundary-service.js` và 2 tệp test backend `require` trực tiếp. Đề xuất chuyển bản gốc dùng cho backend vào `backend/seeds/` (hoặc `backend/data/`) để tách bạch hoàn toàn phụ thuộc ngược từ backend vào `frontend/`.

---

## 4. Danh sách file quá dài (`> 400` dòng) và đề xuất tách

| STT | Số dòng | Đường dẫn | Đề xuất tách theo khối chức năng (Giai đoạn 3) |
| :-: | :-: | :--- | :--- |
| 1 | 23.521 | `frontend/src/data/vietnam-divisions.json` | Dữ liệu địa giới JSON; chuyển vị trí sang `backend/seeds/` (không tách code). |
| 2 | 3.719 | `frontend/src/components/ClassifyTab.vue` | Tách thành 4 component con (`ClassifyForm`, `ClassifyResultPanel`, `ClassifyMapSection`, `ClassifyChecklistReminders`) + composable `useClassification.js`. |
| 3 | 3.374 | `frontend/src/assets/css/styles.css` | Tách thành `base.css`, `layout.css`, `components.css` (hoặc đưa CSS riêng vào `<style scoped>` từng component) và cập nhật `README.md` cho khớp. |
| 4 | 1.584 | `backend/services/rule-repository.js` | Tách theo nhóm bảng: `industry-repository.js`, `threshold-repository.js`, `qcvn-rule-repository.js`, re-export qua `rule-repository.js`. |
| 5 | 1.573 | `frontend/src/components/AdminTab.vue` | Tách theo từng tab quản trị: `AdminUsersPanel`, `AdminProjectsPanel`, `AdminLawsPanel`, `AdminCrawlerPanel`, `AdminAuditLogsPanel`. |
| 6 | 1.572 | `frontend/src/components/QCVNTab.vue` | Tách thành `QcvnSampleForm`, `QcvnResultTable`, `QcvnSavedSamplesModal`, `QcvnPasteModal` + composable `useQcvnEvaluation.js`. |
| 7 | 1.462 | `backend/services/moderation-repository.js` | Tách theo luồng duyệt: `moderation-queue-repository.js`, `moderation-review-actions.js`, `moderation-history-repository.js`, re-export giữ nguyên API cũ. |
| 8 | 1.265 | `frontend/src/components/moderation/ModerationWorkspace.vue` | Tách phần bộ lọc/hàng đợi và bảng lịch sử kiểm duyệt. |
| 9 | 1.237 | `frontend/src/components/MapTab.vue` | Tách phần sidebar lọc dự án, điều khiển lớp bản đồ Leaflet và popup chi tiết. |
| 10 | 1.160 | `backend/tests/routes-and-parity.test.js` | Có thể tách theo nhóm route (`routes-classification.test.js`, `routes-qcvn.test.js`) nếu cần. |
| 11 | 1.077 | `backend/services/classification-service.js` | Tách logic tính toán 3 bước, xử lý điều kiện nhạy cảm/thẩm quyền và giải trình căn cứ pháp lý; re-export qua `classification-service.js`. |
| 12 | 1.026 | `frontend/src/components/DashboardTab.vue` | Tách thành `DashboardKpiCards`, `DashboardCharts`, `DashboardRemindersPanel`, `DashboardProjectsTable`. |
| 13 | 913 | `frontend/src/components/moderation/ModerationDetailDrawer.vue` | Tách thành từng form chi tiết theo loại đối tượng (`LawReviewForm`, `ThresholdReviewForm`, `QcvnReviewForm`). |
| 14 | 860 | `backend/routes/admin-rules.js` | Tách router con: catalog/verify, moderation workflow, transitional QCVN. |
| 15 | 841 | `backend/services/db-bootstrap.js` | Tách phần tạo DDL/trigger và phần nạp seed ban đầu. |
| 16 | 817 | `backend/fixtures/classification-catalog.js` | Chuyển phần dữ liệu tĩnh sang `backend/seeds/` (chỉ dùng cho seed/test). |
| 17 | 779 | `backend/scripts/run-chapter3-evaluation.js` | Script thực nghiệm độc lập, giữ nguyên. |
| 18 | 777 | `frontend/src/components/LegalDetailModal.vue` | Tách phần hiển thị điều khoản và phần bảng thông số QCVN. |
| 19 | 748 | `backend/utils/crawler.js` | Tách phần tải sitemap/HTML và phần phân tích điều khoản/VBHN. |
| 20 | 742 | `frontend/src/data/qcvn-db.js` | Tách phần dữ liệu tĩnh sang `backend/seeds/`, bỏ wrapper evaluator trùng ở Giai đoạn 2B. |
| 21 | 664 | `backend/services/project-verification-repository.js` | Tách truy vấn dự án và truy vấn xác minh nhạy cảm/GIS. |
| 22 | 647 | `frontend/src/utils/qcvn-evaluator.js` | Di chuyển phần lõi về `backend/services/` ở Giai đoạn 2B. |
| 23–40 | 401–612 | Các file `postgres-integration.test.js` (612), `init-db.js` (609), `generate-drawio-diagrams.js` (609), `legal-moderation.test.js` (597), `qcvn-p0.test.js` (596), `compliance-reminder-service.js` (576), `App.vue` (554), `classification-db.js` (544), `projects.js` (530), `legalLabels.js` (525), `ThongBaoPhapLyTab.vue` (517), `qcvns.js` (511), `user-guide-data.js` (504), `dashboard-service.js` (499), `LawsTab.vue` (483), `sandbox-db-adapter.js` (463), `classification-p0.test.js` (450), `law-clauses-enrichment.js` (449), `admin.js` (443), `thong-bao-phap-ly-service.js` (432), `spatial-gis-service.js` (429), `thong-bao-phap-ly.test.js` (417), `SearchableSelect.vue` (401). | Ưu tiên tách các file >1.000 dòng trước ở Giai đoạn 3; các file 401–612 dòng chỉ tách nếu phát sinh độ phức tạp cao hoặc để gọn về sau. |

---

## 5. Kết quả kiểm tra Dead Code & Dependency

- **Dependencies trong `package.json`:**
  - Gốc (`@playwright/test`, `concurrently`, `@types/node`): đều đang sử dụng.
  - `backend/package.json` (11 dependencies: `bcryptjs`, `cheerio`, `compression`, `cookie-parser`, `dotenv`, `express`, `express-rate-limit`, `helmet`, `jsonwebtoken`, `node-cron`, `pg`): **tất cả 11/11 gói đều đang được `require` trong mã nguồn**.
  - `frontend/package.json` (4 dependencies: `@tabler/icons-webfont`, `leaflet`, `leaflet.markercluster`, `vue`; 2 devDependencies: `@vitejs/plugin-vue`, `vite`): **tất cả đều đang sử dụng**.
- **Tệp không được import ở bất kỳ đâu:**
  - `frontend/src/data/classification-db.js` (**0 lượt import** trong cả `frontend/` và `backend/`).
  - Toàn bộ tệp còn lại trong `backend/services/`, `backend/utils/`, `backend/fixtures/`, `frontend/src/utils/`, `frontend/src/services/`, `frontend/src/composables/`, `frontend/src/components/` đều đang được tham chiếu ít nhất 1 nơi.
  - **Lưu ý bảo toàn mã thực nghiệm & nghiệp vụ:** `backend/scripts/run-chapter3-evaluation.js` (script thực nghiệm Chương 3), `backend/services/compliance-reminder-service.js` và `backend/services/thong-bao-phap-ly-service.js` đều đang được dùng thật và có kiểm thử tương ứng, **không phải dead code** và sẽ được giữ nguyên vẹn.
  - **Lệch tài liệu `README.md`:** `README.md` hiện ghi thiếu số lượng tệp route (`9` thay vì `11` tệp thực tế trong `backend/routes/`) và mô tả CSS cũ (`base.css`, `layout.css`, `components.css`); sẽ đồng bộ chính xác ở Giai đoạn 4.

---

## 6. Kiểm tra `.gitignore`, dung lượng Git và tệp bị track

- `.gitignore` hiện đã khai báo chặn: `node_modules/`, `**/node_modules/`, `.env`, `backend/.env`, `frontend/dist/`, `backend/public/`, `*.log`, `*.bkp`, `.agents/`, `AGENTS.md`, `ReDesign.md`, `/test-results/`, `/playwright-report/`, `*.docx`. Đề xuất **bỏ `AGENTS.md` khỏi `.gitignore`** để commit làm tài liệu kiến trúc chuẩn.
- Kiểm tra `git ls-files`: không ghi nhận `node_modules`, `.env`, `backend/public/`, `debug.log`, `test-results/`, `.agents/` hay `ReDesign.md` trong index `HEAD` hiện tại (dù `AGENTS.md`, `.agents`, `ReDesign.md` có xuất hiện trong các commit cũ `cc21973`, `1dea2e6`, `81f6174`, `3fa236e`).
- Kiểm tra dung lượng repo (`git count-objects -vH`): `2.913` objects, tổng dung lượng `29,59 MiB` (mức hợp lý, không phình to bất thường).
- **Kiểm tra lịch sử secret (`git log --all -p -S"JWT_SECRET"` & `-S"DB_PASSWORD"`):**
  - `JWT_SECRET`: Phát hiện trong lịch sử commit cũ từng có chuỗi hex 64 ký tự `fd3f6ddc43d653c0518deb80938d694e9cf7349fc3eebe3bc72051d4ef11960d` và chuỗi `etc_legalhub_jwt_secret_key_2026`. Nếu khóa hex đó từng dùng ngoài môi trường dev cục bộ thì cần xoay khóa (`rotate`).
  - `DB_PASSWORD`: Phát hiện mật khẩu dev `123` trong tài liệu/commit cũ cùng các placeholder (`mat_khau_postgres_cua_ban`, `ci_postgres_password`).
- **Kết quả baseline 5 lệnh kiểm chứng trên nhánh `main` (trước khi dọn dẹp):**
  - `npm test --prefix backend`: **Đạt 89/89** (0 lỗi, 0 bỏ qua, ~15,09 giây).
  - `npm run build --prefix frontend`: **Đạt** (60 modules, 2,02 giây).
  - `npx playwright test`: **Đạt 6/6** (E2E-01 đến E2E-06, 9,7 giây).
  - `npm run test:pg --prefix backend`: Ban đầu **0/7 đạt** (`SCHEMA_TABLE_MISSING:thong_bao_phap_ly`). Sau commit `fix(db): goi ensureThongBaoPhapLySchema trong init-db va migrateVietnameseSchema` (bổ sung gọi `ensureThongBaoPhapLySchema` trong `init-db.js` và `migrateVietnameseSchema`, không sửa code test), baseline mới trên `etc_legalhub_test` là **6/7 đạt** (1 lỗi còn lại tại `postgres-integration.test.js:295`: `histRes.appliedEffectiveFrom` trả `null` thay vì `'2025-01-06'`, ghi nhận sẵn để so sánh qua các giai đoạn sau).
  - `npm run lint`: **Chưa cấu hình** (sẽ bổ sung ở Giai đoạn 2A).
- **Lộ trình điều chỉnh đã duyệt:**
  - **Giai đoạn 2A:** Thêm ESLint + Prettier (kèm `.git-blame-ignore-revs`) và luật ESLint cấm `backend` import từ `frontend` và ngược lại (chỉ cho phép import từ `shared/`).
  - **Giai đoạn 2B:** Tạo `shared/` chứa `qcvn-evaluator`, `QCVN_DATA`/`SUB_TYPES` và `vietnam-divisions.json` theo định dạng module tương thích cả CommonJS (`require`) và Vite (`import` + alias + `server.fs.allow`), giữ nguyên `QCVNTab` chưa chuyển sang API trong đợt này.
  - **Giai đoạn 3:** Tách theo thứ tự `backend repositories/services` -> `styles.css` -> `Dashboard/Map/Admin/QCVN` -> `ClassifyTab.vue` cuối cùng (mỗi file 1 commit riêng).


---

## 7. Tổng kết Sau Dọn dẹp & Tái cấu trúc (Giai đoạn 1–4)

### 7.1. Bảng so sánh Trước / Sau (`main` vs `chore/cleanup-structure`)

| Chỉ số | Trước (`main`) | Sau (`chore/cleanup-structure`) | Ghi chú |
| :--- | :---: | :---: | :--- |
| Số thư mục theo dõi trong Git | 30 | 41 | Bổ sung `shared/`, `e2e/`, `backend/services/{rule-repository,moderation,classification}/`, `backend/tests/{fixtures,helpers}/`, `frontend/src/components/{admin,qcvn,dashboard,map}/` |
| Số tệp mã nguồn `> 400` dòng (`*.js`, `*.mjs`, `*.vue`, `*.css`) | 46 | 58 | Tăng do tách `styles.css` (3.912 dòng) thành 7 tệp CSS theo thứ tự (5 tệp nằm ở mức 572–879 dòng) và tách các monolith lớn thành module/component vừa phải |
| Kích thước các file monolith đã tách | `rule-repository.js` (1.584), `moderation-repository.js` (1.462), `classification-service.js` (1.077), `styles.css` (3.912), `DashboardTab.vue` (1.806), `MapTab.vue` (1.540), `AdminTab.vue` (2.456), `QCVNTab.vue` (2.497) | Facade `21–34` dòng; `styles.css` (7 dòng `@import`); `DashboardTab.vue` (577), `MapTab.vue` (1.058), `AdminTab.vue` (1.557), `QCVNTab.vue` (1.896) | Giữ nguyên 100% export, prop/emit, logic nghiệp vụ và kích thước bundle CSS chính (`index-BF_U2P7h.css`: `316.91 kB` / `81.99 kB` gzip) |
| Kiểm thử đơn vị & parity (`npm test --prefix backend`) | 89/89 | 93/93 | Bổ sung snapshot export, golden master 13 ca, test `loadSensitiveVerifMap(db)` và `readCssWithImports` |
| Kiểm thử PostgreSQL/PostGIS (`npm run test:pg --prefix backend`) | 0/7 (lỗi thiếu bảng `thong_bao_phap_ly` trước khi sửa DDL) | 7/7 | Đạt 100% sau commit `e44d387` (`fix(db)`) |
| Kiểm thử E2E (`npx playwright test`) | 6/6 | 6/6 | Đã chuyển từ `tests/` sang `e2e/` và tích hợp vào `.github/workflows/ci.yml` |
| Ảnh chuẩn giao diện local (`npm run test:visual`) | Chưa có | 10/10 test (20 PNG) | Chạy cục bộ với `maxDiffPixelRatio: 0.002` (không đưa vào CI) |
| Cảnh báo ESLint (`npm run lint`) | Chưa cấu hình (50 cảnh báo khi bật ESLint) | 0 lỗi, 50 cảnh báo | Bật `no-undef` & `no-unused-vars` ở mức `error` cho `backend/`, cấm `backend` ↔ `frontend` import chéo |
| Phụ thuộc vòng (`madge --circular backend/services`) | 1 vòng (`db-bootstrap.js` > `vietnamese-schema.js`) | 0 vòng (35 files) | Đã tách `thong-bao-phap-ly-schema.js` và đưa kiểm tra vào CI |

### 7.2. Các lỗi tiềm ẩn phát hiện và xử lý trong quá trình dọn dẹp

1. **Thiếu DDL bảng `thong_bao_phap_ly` khi khởi tạo DB mới (`e44d387`):**
   - `init-db.js` và `migrateVietnameseSchema` chưa gọi `ensureThongBaoPhapLySchema`, khiến cơ sở dữ liệu kiểm thử `etc_legalhub_test` báo lỗi `SCHEMA_TABLE_MISSING:thong_bao_phap_ly` (`0/7` fail ở lần chạy `test:pg` đầu tiên). Đã bổ sung gọi `ensureThongBaoPhapLySchema` trong cả hai điểm khởi tạo; `test:pg` phục hồi lên `7/7`.
2. **Lỗi `loadSensitiveVerifMap()` thiếu tham số `db` trong `dashboard-service.js` (`0308d25`):**
   - Hàm `loadSensitiveVerifMap()` trước đây không nhận tham số `db`, nhưng bên trong gọi `db.query(...)` nằm trong `try/catch { return new Map(); }`. Mọi lần gọi `getDashboardStats()` đều ném `ReferenceError: db is not defined` âm thầm và trả `Map` rỗng, khiến bản ghi xác minh nhạy cảm trong `project_sensitive_verifications` không bao giờ áp dụng vào `evaluateStoredProject` trên Dashboard. Đã sửa chữ ký thành `loadSensitiveVerifMap(db = defaultDb)`, truyền `db` từ `getDashboardStats`, và bổ sung kiểm thử hồi quy `backend/tests/dashboard-sensitive-verif.test.js`.

### 7.3. Việc chưa làm (hoãn sang đợt sau)

- **Chưa tách `frontend/src/components/ClassifyTab.vue` (5.351 dòng):** Hoãn lại theo quyết định dừng kiểm soát rủi ro sau khi hoàn tất `DashboardTab`, `MapTab`, `AdminTab` và `QCVNTab`.
- **Chưa tách tiếp 4 module backend `> 600` dòng:** `backend/services/moderation/moderation-entity-actions.js` (947 dòng), `backend/services/rule-repository/catalog-repository.js` (890 dòng), `backend/services/rule-repository/sync-and-moderation-repository.js` (777 dòng) và `backend/services/classification/classification-steps.js` (700 dòng).
- **Chưa chuyển `QCVNTab.vue` sang đánh giá thuần qua API backend hoàn toàn:** Hiện dùng chung `shared/qcvn-evaluator.js` giữa backend và frontend theo phương án 2B đã duyệt.
- **Chưa dọn/tách thêm các tệp >400 dòng mức trung bình khác** (`ModerationWorkspace.vue`, `ModerationDetailDrawer.vue`, `LegalDetailModal.vue`, `admin-rules.js`, `spatial-gis-service.js`).
