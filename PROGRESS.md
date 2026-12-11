# Tiến độ Thực hiện (`feat/thesis-hardening`)

- Nhánh gốc tham chiếu: `chore/cleanup-structure` (`a24ecdd`, tag `pre-thesis-work`)
- Ngưỡng giới hạn: tối đa 2 giờ hoặc 8 commit.

| Tác vụ | Mô tả                                                                                                                          |        Trạng thái        |  Commit   | Ghi chú                                                        |
| :----- | :----------------------------------------------------------------------------------------------------------------------------- | :----------------------: | :-------: | :------------------------------------------------------------- |
| T1     | Module giải quyết xung đột & chồng lấn hiệu lực văn bản + `docs/thuat-toan-xung-dot.md`                                        |        Hoàn thành        | `7b9d223` | 6/6 test T1 + 93/93 test cũ (99/99)                            |
| T2     | Cấu hình bán kính GIS `15 km` / `5 km`, danh mục 57 lớp (`docs/gis-data-sources.md`), test giao cắt 4 lớp polygon trên DB test |        Hoàn thành        | `059edda` | 8/8 `test:pg` gồm `ST_Intersects` & `ST_DWithin` cho 4 polygon |
| T3     | Script test tải `backend/scripts/load-test.js` (10/50/100 CCU) & kết quả `docs/ket-qua-tai.md`                                 | Đang thực hiện (Bắt đầu) |     —     | —                                                              |
| T4     | Metrics crawler (log mỗi lần chạy) & script tính tỷ lệ thành công trên danh sách chuẩn                                         |           Chờ            |     —     | —                                                              |
