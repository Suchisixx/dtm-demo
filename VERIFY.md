# Danh sách Mục Cần Tự Xác Minh Pháp lý & Học thuật (`VERIFY.md`)

> Các mục đánh dấu `TODO-VERIFY` dưới đây cần chuyên gia/giảng viên hoặc người thực hiện kiểm tra đối chiếu với văn bản pháp luật gốc trước khi dùng làm căn cứ học thuật chính thức.

| STT | Tác vụ | Vị trí                                                                              | Nội dung cần xác minh (`TODO-VERIFY`)                                                                                                                                                                                    |
| :-: | :----: | :---------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  |   T1   | `backend/services/legal-conflict/conflict-config.js`, `docs/thuat-toan-xung-dot.md` | Xác nhận thứ bậc pháp lý giữa `vbhn` (Văn bản hợp nhất) so với `nghi_dinh` / `thong_tu` gốc và phạm vi ưu tiên `lex specialis` / điều khoản chuyển tiếp theo Luật Ban hành VBQPPL và Luật BVMT 2020.                     |
|  2  |   T2   | `backend/config/gis-constants.js`, `docs/gis-data-sources.md`                       | Xác nhận cơ sở pháp lý/kỹ thuật của các hằng số bán kính (`15 km` lân cận/KCN, `5 km` vùng đệm/bờ biển, `50 km` biên giới) và nguồn số hóa ranh giới chính thức cho 57 lớp GIS (đặc biệt 53 lớp hiện dùng tâm–bán kính). |
