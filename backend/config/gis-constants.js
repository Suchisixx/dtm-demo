// Cấu hình tập trung các hằng số bán kính kiểm tra không gian GIS (km).
// Lưu ý phân biệt (T6):
// - Các lớp nhạy cảm / KCN dạng tâm–bán kính (53 lớp) KHÔNG dùng một hằng số bán kính mặc định toàn cục ở đây;
//   mỗi lớp tự khai báo `radiusKm` riêng trong `spatial-gis-service.js` / bảng `gis_layers`
//   (vùng nhạy cảm tâm–bán kính: 4–20 km; KCN tâm–bán kính: 1.8–4.5 km).
// - `SENSITIVE_BUFFER_KM` (5 km) là vùng đệm kiểm tra lân cận cộng thêm ngoài lõi (`zone.radiusKm + 5 km` hoặc 5 km quanh Polygon).
// - `NEARBY_PROJECTS_RADIUS_KM` (15 km) và `NEAREST_KCN_RADIUS_KM` (15 km) là bán kính TÌM KIẾM dự án/KCN lân cận, KHÔNG phải bán kính của lớp nhạy cảm.

/**
 * Bán kính lọc các dự án đầu tư lân cận trên bản đồ và kết quả phân loại (km).
 * Lý do kỹ thuật: gom nhóm dự án trong cùng khu vực địa bàn cấp huyện/vùng lân cận để chuyên viên tham khảo.
 * TODO-VERIFY: Xác nhận cơ sở pháp lý hoặc tiêu chuẩn kỹ thuật chính thức cho ngưỡng 15 km.
 */
const NEARBY_PROJECTS_RADIUS_KM = 15;

/**
 * Bán kính tìm kiếm Khu công nghiệp gần nhất tính từ tọa độ dự án (km).
 * TODO-VERIFY: Xác nhận cơ sở lựa chọn ngưỡng 15 km khi gợi ý KCN lân cận.
 */
const NEAREST_KCN_RADIUS_KM = 15;

/**
 * Phạm vi kiểm tra lân cận / vùng đệm xung quanh khu vực nhạy cảm môi trường (km).
 * Đối với lớp đa giác (Polygon), kiểm tra giao cắt trực tiếp hoặc nằm trong vòng đệm 5 km quanh ranh giới;
 * đối với lớp tâm–bán kính, dùng tổng `radiusKm + SENSITIVE_BUFFER_KM`.
 * TODO-VERIFY: Xác nhận căn cứ pháp lý của phạm vi kiểm tra lân cận 5 km (khoảng cách tối thiểu tới khu bảo tồn/nguồn nước).
 */
const SENSITIVE_BUFFER_KM = 5;

/**
 * Khoảng cách kiểm tra gần đường bờ biển để cảnh báo yếu tố nhạy cảm ven biển (km).
 * TODO-VERIFY: Xác nhận căn cứ pháp lý về hành lang bảo vệ bờ biển / vùng ven biển 5 km.
 */
const COASTLINE_PROXIMITY_KM = 5;

/**
 * Khoảng cách kiểm tra gần đường biên giới đất liền (km).
 * TODO-VERIFY: Xác nhận cơ sở chọn ngưỡng cảnh báo biên giới 50 km.
 */
const LAND_BORDER_PROXIMITY_KM = 50;

module.exports = {
  NEARBY_PROJECTS_RADIUS_KM,
  NEAREST_KCN_RADIUS_KM,
  SENSITIVE_BUFFER_KM,
  COASTLINE_PROXIMITY_KM,
  LAND_BORDER_PROXIMITY_KM,
};
