# Tiến độ Thực hiện (`feat/thesis-hardening`)

- Nhánh gốc tham chiếu: `chore/cleanup-structure` (`a24ecdd`, tag `pre-thesis-work`)
- Ngưỡng giới hạn: tối đa 2 giờ hoặc 8 commit.

| Tác vụ | Mô tả                                                                                                                          | Trạng thái |  Commit   | Ghi chú                                                        |
| :----- | :----------------------------------------------------------------------------------------------------------------------------- | :--------: | :-------: | :------------------------------------------------------------- |
| T1     | Module giải quyết xung đột & chồng lấn hiệu lực văn bản + `docs/thuat-toan-xung-dot.md`                                        | Hoàn thành | `7b9d223` | 6/6 test T1 + 93/93 test cũ (99/99)                            |
| T2     | Cấu hình bán kính GIS `15 km` / `5 km`, danh mục 57 lớp (`docs/gis-data-sources.md`), test giao cắt 4 lớp polygon trên DB test | Hoàn thành | `059edda` | 8/8 `test:pg` gồm `ST_Intersects` & `ST_DWithin` cho 4 polygon |
| T3     | Script test tải `backend/scripts/load-test.js` (10/50/100 CCU) & kết quả `docs/ket-qua-tai.md`                                 | Hoàn thành | `269f95a` | 0% lỗi ở 10/50/100 CCU trên `etc_legalhub_test`                |
| T4     | Metrics crawler (log mỗi lần chạy) & script tính tỷ lệ thành công trên danh sách chuẩn                                         | Hoàn thành | Commit 4  | `101/101` unit test, mẫu rỗng `TODO-VERIFY`                    |
| T5     | Nối `legal-conflict-service` vào `classification-service` (advisory), sửa `vbhn` theo văn bản gốc, hiển thị trên `ClassifyTab` | Hoàn thành | Commit 5  | 103/103 unit, 8/8 PG, 6/6 E2E, 10/10 visual                    |
| T6     | Xác định rõ bán kính mặc định lớp tâm–bán kính vs tìm dự án lân cận & viết `gis-sensitivity.js` (5/10/15/20 km)                | Hoàn thành | Commit 6  | 11 dự án trên `etc_legalhub_test`; không đổi mặc định runtime  |
| T7     | Test tải theo quy mô dữ liệu (`100` / `1.000` / `10.000` dự án), dashboard/bản đồ/GIS lân cận & `EXPLAIN ANALYZE` nếu chậm     | Hoàn thành | Commit 9  | Đã đo đủ 3 quy mô x 7 endpoint, dọn sạch dữ liệu giả sau đo    |
