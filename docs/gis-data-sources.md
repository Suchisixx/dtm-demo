# Nguồn Dữ liệu Không gian GIS & Tham số Bán kính (`gis-data-sources.md`)

> Tài liệu thống kê toàn bộ **57 lớp dữ liệu không gian** hiện có trong mã nguồn (`backend/services/spatial-gis-service.js` & bảng `gis_layers`) và cấu hình bán kính kiểm tra tập trung tại [gis-constants.js](../backend/config/gis-constants.js).

## 1. Cấu hình bán kính kiểm tra không gian (`backend/config/gis-constants.js`)

> **Phân biệt vai trò các tham số bán kính (T6):**
> - **Bán kính từng lớp tâm–bán kính (`zone.radiusKm`):** 53 lớp tâm–bán kính **không** dùng một hằng số mặc định toàn cục; mỗi lớp tự lưu `radiusKm` riêng trong danh mục (`VIETNAM_SENSITIVE_ZONES`: `4–20 km`; `VIETNAM_INDUSTRIAL_PARKS`: `1.8–4.5 km`).
> - **Vùng đệm kiểm tra lân cận (`SENSITIVE_BUFFER_KM = 5 km`):** Khoảng cách cộng thêm ra ngoài lõi (`zone.radiusKm + 5 km` với lớp tâm–bán kính, hoặc `5 km` quanh biên đối với 4 lớp đa giác Polygon).
> - **Bán kính tìm kiếm lân cận (`NEARBY_PROJECTS_RADIUS_KM = 15 km`, `NEAREST_KCN_RADIUS_KM = 15 km`):** Chỉ dùng để lọc các dự án đầu tư lân cận và gợi ý KCN gần nhất tính từ tọa độ dự án, **không** phải bán kính mặc định của lớp nhạy cảm.

| Hằng số | Giá trị | Vai trò | Ý nghĩa & Lý do kỹ thuật | Trạng thái xác minh |
| :--- | :---: | :--- | :--- | :--- |
| `NEARBY_PROJECTS_RADIUS_KM` | 15 km | Tìm dự án lân cận | Lọc các dự án đầu tư lân cận trên kết quả phân loại theo địa bàn cấp huyện/vùng phụ cận (`routes/classification.js`) | `TODO-VERIFY`: Cần xác nhận cơ sở pháp lý/kỹ thuật chính thức |
| `NEAREST_KCN_RADIUS_KM` | 15 km | Tìm KCN gần nhất | Tìm KCN gần nhất để gợi ý ngữ cảnh hạ tầng xử lý nước thải tập trung (`spatial-gis-service.js`) | `TODO-VERIFY`: Cần xác nhận cơ sở chọn ngưỡng 15 km |
| `SENSITIVE_BUFFER_KM` | 5 km | Vùng đệm nhạy cảm | Phạm vi kiểm tra lân cận xung quanh khu vực nhạy cảm (`ST_DWithin` 5 km quanh Polygon hoặc `zone.radiusKm + 5 km`) | `TODO-VERIFY`: Cần xác nhận căn cứ pháp lý khoảng cách tối thiểu 5 km |
| `COASTLINE_PROXIMITY_KM` | 5 km | Tham chiếu ven biển | Cảnh báo tham khảo dự án gần đường bờ biển để đối chiếu hành lang bảo vệ bờ biển | `TODO-VERIFY`: Cần đối chiếu ranh giới hành lang bảo vệ bờ biển từng tỉnh |
| `LAND_BORDER_PROXIMITY_KM` | 50 km | Tham chiếu biên giới | Cảnh báo tham khảo khu vực gần đường biên giới đất liền | `TODO-VERIFY`: Cần xác nhận cơ sở chọn ngưỡng 50 km |

## 2. Thống kê tổng quan 57 lớp dữ liệu không gian

- Tổng số lớp dữ liệu: **57** (25 lớp Vùng nhạy cảm + 32 lớp KCN/KCX).
- Lớp có ranh giới đa giác mẫu (**Polygon**): **4** lớp (`vqg_cat_tien`, `kdt_can_gio`, `kcn_hiep_phuoc`, `kcn_vsip_1`).
- Lớp dùng tọa độ tâm và bán kính tham khảo (**Tâm–bán kính**): **53** lớp. *(TODO-VERIFY: Cần bổ sung ranh giới đa giác chính thức từ cơ quan tài nguyên môi trường cho 53 lớp còn lại thay cho ước lượng tròn).*

## 3. Bảng danh mục 57 lớp dữ liệu không gian

| STT | Mã lớp (`id`) | Tên lớp | Nhóm | Loại hình học | Bán kính (km) | Nguồn / Căn cứ (`ref`) |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| 1 | `vqg_cat_tien` | Vườn Quốc gia Cát Tiên | Vùng nhạy cảm môi trường | Polygon | 18 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 2 | `kdt_can_gio` | Khu Dự trữ Sinh quyển Rừng ngập mặn Cần Giờ | Vùng nhạy cảm môi trường | Polygon | 16 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 3 | `vqg_cuc_phuong` | Vườn Quốc gia Cúc Phương | Vùng nhạy cảm môi trường | Tâm–bán kính | 14 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 4 | `vqg_ba_vi` | Vườn Quốc gia Ba Vì | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 5 | `vqg_tam_dao` | Vườn Quốc gia Tam Đảo | Vùng nhạy cảm môi trường | Tâm–bán kính | 14 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 6 | `vqg_bach_ma` | Vườn Quốc gia Bạch Mã | Vùng nhạy cảm môi trường | Tâm–bán kính | 14 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 7 | `kbt_son_tra` | Khu Bảo tồn Thiên nhiên Sơn Trà | Vùng nhạy cảm môi trường | Tâm–bán kính | 6 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 8 | `vqg_lo_go_xa_mat` | Vườn Quốc gia Lò Gò - Xa Mát | Vùng nhạy cảm môi trường | Tâm–bán kính | 12 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 9 | `vqg_bu_gia_map` | Vườn Quốc gia Bù Gia Mập | Vùng nhạy cảm môi trường | Tâm–bán kính | 14 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 10 | `kbt_binh_chau` | Khu Bảo tồn Thiên nhiên Bình Châu - Phước Bửu | Vùng nhạy cảm môi trường | Tâm–bán kính | 9 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 11 | `vqg_phu_quoc` | Vườn Quốc gia Phú Quốc | Vùng nhạy cảm môi trường | Tâm–bán kính | 14 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 12 | `vqg_u_minh_thuong` | Vườn Quốc gia U Minh Thượng | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 13 | `vqg_u_minh_ha` | Vườn Quốc gia U Minh Hạ | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 14 | `ds_ha_long` | Di sản Thiên nhiên Thế giới Vịnh Hạ Long - Quần đảo Cát Bà | Vùng nhạy cảm môi trường | Tâm–bán kính | 18 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 15 | `ds_trang_an` | Quần thể Danh thắng Tràng An (UNESCO) | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 16 | `ds_phong_nha` | Vườn Quốc gia Phong Nha - Kẻ Bàng (UNESCO) | Vùng nhạy cảm môi trường | Tâm–bán kính | 20 | Điểm a, Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 17 | `ramsar_tram_chim` | Khu Ramsar Vườn Quốc gia Tràm Chim | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 18 | `ramsar_lang_sen` | Khu Bảo tồn Đất ngập nước Láng Sen (Ramsar) | Vùng nhạy cảm môi trường | Tâm–bán kính | 8 | Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 19 | `ramsar_xuan_thuy` | Khu Ramsar Vườn Quốc gia Xuân Thủy | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 20 | `ramsar_mui_ca_mau` | Khu Ramsar Vườn Quốc gia Mũi Cà Mau | Vùng nhạy cảm môi trường | Tâm–bán kính | 12 | Khoản 1, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 21 | `nc_ho_tri_an` | Hồ Trị An & Thượng nguồn Sông Đồng Nai (Cấp nước sinh hoạt vùng ĐNB) | Vùng nhạy cảm môi trường | Tâm–bán kính | 12 | Khoản 3, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 22 | `nc_ho_dau_tieng` | Hồ Dầu Tiếng (Nguồn nước cấp sinh hoạt & nông nghiệp liên tỉnh) | Vùng nhạy cảm môi trường | Tâm–bán kính | 14 | Khoản 3, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 23 | `nc_tram_bom_hoa_an` | Khu vực thu nước mặt Hóa An - Sông Đồng Nai (Cấp nước TP.HCM & Biên Hòa) | Vùng nhạy cảm môi trường | Tâm–bán kính | 4 | Khoản 3, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 24 | `nc_ho_da_den` | Hồ Đá Đen (Nguồn cấp nước sinh hoạt chính tỉnh Bà Rịa - Vũng Tàu) | Vùng nhạy cảm môi trường | Tâm–bán kính | 6 | Khoản 3, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 25 | `nc_ho_hoa_binh` | Hồ Hòa Bình & Sông Đà (Nguồn cấp nước sinh hoạt Thủ đô Hà Nội) | Vùng nhạy cảm môi trường | Tâm–bán kính | 10 | Khoản 3, Điều 25 Luật BVMT 2020 (TODO-VERIFY tọa độ số hóa) |
| 26 | `kcn_tan_tao` | Khu công nghiệp Tân Tạo | Khu công nghiệp / KCX | Tâm–bán kính | 2.2 | TODO-VERIFY: Chưa ghi nguồn |
| 27 | `kcn_hiep_phuoc` | Khu công nghiệp Hiệp Phước | Khu công nghiệp / KCX | Polygon | 3.5 | TODO-VERIFY: Chưa ghi nguồn |
| 28 | `kcn_tan_binh` | Khu công nghiệp Tân Bình | Khu công nghiệp / KCX | Tâm–bán kính | 1.8 | TODO-VERIFY: Chưa ghi nguồn |
| 29 | `kcn_vinh_loc` | Khu công nghiệp Vĩnh Lộc | Khu công nghiệp / KCX | Tâm–bán kính | 2 | TODO-VERIFY: Chưa ghi nguồn |
| 30 | `kcn_shtp` | Khu Công nghệ cao TP. Hồ Chí Minh (SHTP) | Khu công nghiệp / KCX | Tâm–bán kính | 2.8 | TODO-VERIFY: Chưa ghi nguồn |
| 31 | `kcn_tay_bac_cu_chi` | Khu công nghiệp Tây Bắc Củ Chi | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 32 | `kcn_dong_nam` | Khu công nghiệp Đông Nam Củ Chi | Khu công nghiệp / KCX | Tâm–bán kính | 2.2 | TODO-VERIFY: Chưa ghi nguồn |
| 33 | `kcn_cat_lai` | Khu công nghiệp Cát Lái | Khu công nghiệp / KCX | Tâm–bán kính | 1.8 | TODO-VERIFY: Chưa ghi nguồn |
| 34 | `kcn_vsip_1` | Khu công nghiệp VSIP I Bình Dương | Khu công nghiệp / KCX | Polygon | 2.8 | TODO-VERIFY: Chưa ghi nguồn |
| 35 | `kcn_vsip_2` | Khu công nghiệp VSIP II Bình Dương | Khu công nghiệp / KCX | Tâm–bán kính | 3.5 | TODO-VERIFY: Chưa ghi nguồn |
| 36 | `kcn_my_phuoc` | Khu công nghiệp Mỹ Phước 1 - 2 - 3 | Khu công nghiệp / KCX | Tâm–bán kính | 4.5 | TODO-VERIFY: Chưa ghi nguồn |
| 37 | `kcn_song_than` | Khu công nghiệp Sóng Thần 1 - 2 - 3 | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 38 | `kcn_bau_bang` | Khu công nghiệp Bàu Bàng | Khu công nghiệp / KCX | Tâm–bán kính | 3.5 | TODO-VERIFY: Chưa ghi nguồn |
| 39 | `kcn_amata` | Khu công nghiệp Amata Biên Hòa | Khu công nghiệp / KCX | Tâm–bán kính | 2.8 | TODO-VERIFY: Chưa ghi nguồn |
| 40 | `kcn_bien_hoa_2` | Khu công nghiệp Biên Hòa II | Khu công nghiệp / KCX | Tâm–bán kính | 2.2 | TODO-VERIFY: Chưa ghi nguồn |
| 41 | `kcn_nhon_trach` | Tổ hợp Khu công nghiệp Nhơn Trạch 1 - 2 - 3 - 5 - 6 | Khu công nghiệp / KCX | Tâm–bán kính | 4.5 | TODO-VERIFY: Chưa ghi nguồn |
| 42 | `kcn_long_thanh` | Khu công nghiệp Long Thành | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 43 | `kcn_giang_dien` | Khu công nghiệp Giang Điền | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 44 | `kcn_phu_my` | Khu công nghiệp Phú Mỹ 1 - 2 - 3 & Cái Mép | Khu công nghiệp / KCX | Tâm–bán kính | 4.2 | TODO-VERIFY: Chưa ghi nguồn |
| 45 | `kcn_chau_duc` | Khu công nghiệp Sonadezi Châu Đức | Khu công nghiệp / KCX | Tâm–bán kính | 3.8 | TODO-VERIFY: Chưa ghi nguồn |
| 46 | `kcn_long_hau` | Khu công nghiệp Long Hậu | Khu công nghiệp / KCX | Tâm–bán kính | 2.2 | TODO-VERIFY: Chưa ghi nguồn |
| 47 | `kcn_duc_hoa_3` | Khu công nghiệp Đức Hòa III / Xuyên Á | Khu công nghiệp / KCX | Tâm–bán kính | 3.2 | TODO-VERIFY: Chưa ghi nguồn |
| 48 | `kcn_tra_noc` | Khu công nghiệp Trà Nóc 1 & 2 | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 49 | `kcn_hung_phu` | Khu công nghiệp Hưng Phú 1 & 2 | Khu công nghiệp / KCX | Tâm–bán kính | 2.2 | TODO-VERIFY: Chưa ghi nguồn |
| 50 | `kcn_long_giang` | Khu công nghiệp Long Giang | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 51 | `kcn_giao_long` | Khu công nghiệp Giao Long | Khu công nghiệp / KCX | Tâm–bán kính | 2 | TODO-VERIFY: Chưa ghi nguồn |
| 52 | `kcn_hoa_khanh` | Khu công nghiệp Hòa Khánh & Liên Chiểu | Khu công nghiệp / KCX | Tâm–bán kính | 2.8 | TODO-VERIFY: Chưa ghi nguồn |
| 53 | `kcn_dinh_vu` | Khu kinh tế - KCN Đình Vũ - Cát Hải | Khu công nghiệp / KCX | Tâm–bán kính | 4 | TODO-VERIFY: Chưa ghi nguồn |
| 54 | `kcn_vsip_hai_phong` | Khu công nghiệp VSIP Hải Phòng | Khu công nghiệp / KCX | Tâm–bán kính | 2.8 | TODO-VERIFY: Chưa ghi nguồn |
| 55 | `kcn_bac_thang_long` | Khu công nghiệp Bắc Thăng Long | Khu công nghiệp / KCX | Tâm–bán kính | 2.5 | TODO-VERIFY: Chưa ghi nguồn |
| 56 | `kcn_yen_phong` | Khu công nghiệp Yên Phong I & II | Khu công nghiệp / KCX | Tâm–bán kính | 3.5 | TODO-VERIFY: Chưa ghi nguồn |
| 57 | `kcn_que_vo` | Khu công nghiệp Quế Võ I - II - III | Khu công nghiệp / KCX | Tâm–bán kính | 3.2 | TODO-VERIFY: Chưa ghi nguồn |
