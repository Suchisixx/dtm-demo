# Phân tích Độ nhạy Tham số Bán kính GIS (`gis-sensitivity.md`)

- **Cơ sở dữ liệu kiểm thử:** `etc_legalhub_test`
- **Số dự án có tọa độ sẵn trong DB test:** 1
- **Số dự án mẫu chuẩn hóa đưa vào đánh giá:** 10 (tổng tập chạy: 11)
- **Tham số mặc định hiện hành (giữ nguyên, không thay đổi):**
  - `SENSITIVE_BUFFER_KM` = `5 km` (vùng đệm quanh ranh giới đa giác hoặc cộng thêm `zone.radiusKm + 5 km`)
  - `NEARBY_PROJECTS_RADIUS_KM` = `15 km` (bán kính lọc dự án lân cận)
  - `NEAREST_KCN_RADIUS_KM` = `15 km` (bán kính tìm KCN gần nhất)
  - 53 lớp tâm–bán kính dùng `radiusKm` riêng theo từng lớp (`4–20 km` cho vùng nhạy cảm; `1.8–4.5 km` cho KCN).

## Kết quả theo mức bán kính thử nghiệm (5 / 10 / 15 / 20 km)

| Mức bán kính (`R`) | Dự án trong lõi nhạy cảm | Dự án chỉ nằm trong vùng đệm `R` | Tổng dự án bị gắn cờ nhạy cảm (Lõi + Đệm `R`) | Giả định lớp tâm–bán kính đồng nhất `R` (+ đệm 5 km) | Dự án có KCN trong phạm vi `R` | Dự án có dự án lân cận trong phạm vi `R` |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **5 km** | 6/11 | 2/11 | **8/11** | 6/11 | 1/11 | 0/11 |
| **10 km** | 6/11 | 3/11 | **9/11** | 9/11 | 4/11 | 0/11 |
| **15 km** | 6/11 | 3/11 | **9/11** | 9/11 | 4/11 | 3/11 |
| **20 km** | 6/11 | 4/11 | **10/11** | 10/11 | 5/11 | 3/11 |

## Nhận xét độ nhạy

- Khi tăng vùng đệm kiểm tra lân cận `SENSITIVE_BUFFER_KM` từ `5 km` (mặc định) lên `10 km`, `15 km`, `20 km`, số dự án bị gắn cờ cảnh báo nhạy cảm tăng dần do các dự án ở vành đai xa hơn bắt đầu giao với ngưỡng `zone.radiusKm + R`.
- Ngược lại, ngưỡng mặc định `SENSITIVE_BUFFER_KM = 5 km` giữ số cảnh báo tập trung vào các dự án thực sự tiếp giáp vùng nhạy cảm, tránh gắn cờ dư thừa trên diện rộng.
- Bán kính `NEARBY_PROJECTS_RADIUS_KM = 15 km` và `NEAREST_KCN_RADIUS_KM = 15 km` là tham số tìm kiếm ngữ cảnh (dự án lân cận / KCN gần nhất), tách biệt hoàn toàn với `zone.radiusKm` của từng lớp nhạy cảm.

