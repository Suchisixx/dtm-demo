# Ma trận Kiểm thử và Đối chiếu Bằng chứng Kiểm chứng (`Test_Matrix.md`)

> **Mục đích tài liệu:** Tổng hợp đầy đủ và minh bạch toàn bộ các bộ kiểm thử tự động trong dự án **ETC LegalHub**, tách bạch rõ giữa số lượng kịch bản trong từng bộ chạy kiểm thử, môi trường cơ sở dữ liệu thực thi và phạm vi chứng minh của từng bài kiểm thử (đồng bộ 100% với nhật ký tại `docs/audit/logs/`).

---

## 1. Tổng quan 4 Bộ Kiểm thử Độc lập trong Dự án

| Nhóm kiểm thử | Lệnh thực thi | Tệp kiểm thử | Số kịch bản | Môi trường thực thi | Kết quả hiện tại |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **A. Kiểm thử Đơn vị & Tích hợp Nội bộ** | `npm test --prefix backend` | 10 tệp trong `backend/tests/` | **53** | Giả lập CSDL trong bộ nhớ + danh mục chuẩn + kiểm tra tĩnh giao diện Vue | **53/53 Đạt** (`01_Unit_And_Coverage.log`) |
| **B. Kiểm thử Tích hợp PostgreSQL + PostGIS Thật** | `npm run test:pg --prefix backend` | `backend/tests/postgres-integration.test.js` | **7** | Cơ sở dữ liệu PostgreSQL thật (`etc_legalhub_test`) bật tiện ích mở rộng `postgis` | **7/7 Đạt** (`02_Postgres_Postgis.log`) |
| **C. Kịch bản Thực nghiệm Nghiệp vụ Chương 3** | `node backend/scripts/run-chapter3-evaluation.js` | `backend/scripts/run-chapter3-evaluation.js` | **32** kịch bản + đo độ trễ **8** tuyến API | Máy chủ Express + PostgreSQL thật (hoặc bộ điều phối dữ liệu dự phòng khi chạy hộp cát) | **32/32 Đạt** (`chapter3-empirical-results.json`) |
| **D. Kiểm thử Đầu-Cuối trên Trình duyệt (E2E)** | `npx playwright test` | `e2e/e2e-system.spec.js` | **6** | Trình duyệt Chromium + Express phục vụ gói giao diện `backend/public` (`03_Frontend_Build.log`) | **6/6 Đạt** (`04_Playwright_E2e.log`) |

> **Lưu ý chống đếm trùng số liệu:**  
> Bốn bộ kiểm thử A (`53`), B (`7`), C (`32`) và D (`6`) được chạy bằng 4 lệnh riêng biệt và không bao hàm lẫn nhau. Khi trích dẫn trong báo cáo tổng kết cần nêu rõ tên từng bộ kiểm thử và môi trường tương ứng.

---

## 2. Chi tiết 10 Tệp Kiểm thử thuộc Bộ A (`npm test --prefix backend` — 53 Kịch bản)

### 2.1. `administrative-boundaries.test.js` (`5` kịch bản)
- Kiểm tra tính toàn vẹn của danh mục **34 tỉnh/thành phố** và **3.321 xã, phường, đặc khu** trong `shared/vietnam-divisions.json` (mã duy nhất, không trùng lặp).
- Kiểm tra chuẩn hóa tọa độ GeoJSON, xác định đúng phường hiện hành sau sáp nhập từ tọa độ trung tâm Quận 1 cũ, chặn tọa độ ngoài phạm vi lãnh thổ và hợp đồng tuyến API ranh giới.

### 2.2. `boundary-and-temporal.test.js` (`4` kịch bản)
- **Kiểm thử biên 3 điểm (`X - ε`, `X`, `X + ε`):** Đối chiếu chính xác toán tử `>` so với `>=` trên toàn bộ **143 ngưỡng công suất**.
- **Kiểm thử hiệu lực thời gian:** Kiểm tra 5 mốc ngày trước, đúng ngày và sau thời điểm chuyển giao thẩm quyền (`01/07/2025` và quy định năm `2026`).
- **Chính sách khóa chặt khi mất kết nối CSDL:** Khi `ALLOW_STATIC_FALLBACK=false`, hệ thống trả mã lỗi `503` thay vì dùng dữ liệu dự phòng.
- **Đối chiếu độc lập 18 tình huống chuẩn pháp lý (`GLB-01` đến `GLB-18`):** Nạp trực tiếp tệp độc lập `docs/audit/Legal_Golden_Cases.json` để kiểm chứng nhóm dự án, hồ sơ, thẩm quyền và cờ khóa kết luận chính thức *(lưu ý: 18 tình huống trong `Legal_Golden_Cases.csv` hiện giữ trạng thái chờ chuyên gia pháp lý độc lập ký nghiệm thu)*.

### 2.3. `classification-p0.test.js` (`9` kịch bản)
- Khởi tạo an toàn 39 ngành + 6 ngành có quy tắc công đoạn, bảo toàn tuyệt đối các bản ghi đã xác minh (`da_xac_minh`).
- Cổng khóa an toàn khi truyền mã ngành không tồn tại, thiếu công đoạn sản xuất hoặc công suất âm/không phải số.
- Khóa xuất kết luận chính thức đối với quy tắc đang chờ xác minh pháp lý; loại bỏ bản nháp/chờ duyệt khỏi tập quy tắc trực tuyến.
- Chặn hành vi giả mạo cờ `sensitiveCriteriaVerified` từ trình duyệt; chỉ nâng nhóm dự án khi có bản ghi xác minh hợp lệ trên máy chủ.

### 2.4. `compliance-reminder.test.js` (`4` kịch bản)
- Phân loại chính xác 4 trạng thái thời hạn tiếng Việt (`qua_han`, `sap_den_han`, `trong_han`, `da_hoan_thanh`).
- Tính ngày đến hạn kỳ tiếp theo cho chu kỳ hằng quý, 6 tháng, hằng năm; khởi tạo nghĩa vụ mặc định không trùng lặp và kiểm tra phân quyền thao tác.

### 2.5. `exhaustive-catalog-coverage.test.js` (`3` kịch bản)
- Quét độ phủ 100% thuật toán suy diễn trên toàn bộ **39 ngành nghề**, **12 công đoạn sản xuất** và **143 ngưỡng phân loại**.
- Quét độ phủ 100% thuật toán đối chiếu đạt / vượt ngưỡng / thiếu thông số / thiếu nguồn tiếp nhận trên toàn bộ **35 bảng QCVN**.
- Đối chiếu nhanh các ca chuẩn trích dẫn Luật BVMT 2020 và Văn bản hợp nhất `49/VBHN-BNNMT`.

### 2.6. `legal-moderation.test.js` (`1` kịch bản tích hợp chuỗi 12 bước nghiệm thu)
- Kiểm chứng trọn vẹn quy trình kiểm duyệt văn bản pháp luật, phê duyệt/từ chối đề xuất ngưỡng phân loại, xác minh bảng QCVN, lưu danh mục kiểm tra 5 bước, kiểm soát phân quyền Quản trị viên và ghi nhật ký kiểm toán.

### 2.7. `qcvn-p0.test.js` (`7` kịch bản)
- Khóa an toàn khi thiếu lưu lượng xả thải hoặc chưa xác nhận phân vùng nguồn tiếp nhận.
- Chặn áp nhầm bảng QCVN 2025 cho cơ sở thuộc diện chuyển tiếp khi chưa nạp bảng giới hạn cũ (`QCVN 40:2011/BTNMT`, `QCVN 14:2008/BTNMT`).
- Kiểm tra phát hiện thiếu chỉ tiêu bắt buộc, sai lệch chu kỳ lấy mẫu (`CO` 8 giờ so với 24 giờ), khoảng giới hạn `pH` trong GPMT và xử lý số thập phân dấu phẩy.

### 2.8. `routes-and-parity.test.js` (`10` kịch bản)
- Kiểm chứng tính lại kết quả tại máy chủ trên `POST /api/projects`, `POST /api/qcvns/samples`, `GET /api/dashboard/stats`, `GET /api/admin/audit-logs` và `GET /api/laws/active-basis`.
- Kiểm tra đồng bộ 1-1 giữa các tệp giao diện Vue, động cơ xử lý máy chủ và bảng ánh xạ **21 bảng vật lý tiếng Việt** trong PostgreSQL.

### 2.9. `spatial-postgis.test.js` (`4` kịch bản)
- Kiểm chứng truy vấn kiểm tra điểm nằm trong đa giác bằng `ST_Covers`, đo khoảng cách mặt cầu `geography`, từ chối đa giác lỗi hình học và chuyển về chế độ dự phòng an toàn khi môi trường thiếu PostGIS.

### 2.10. `vietnamese-localization.test.js` (`6` kịch bản)
- Kiểm chứng từ điển `legalLabels.js`, bộ dịch chi tiết nhật ký kiểm toán sang tiếng Việt, bộ chuyển đổi thông báo lỗi máy chủ `error-messages.js`, hàm tách dòng điều khoản pháp lý `formatLegalTextLines`, cơ chế hiển thị hộp thoại trung tâm `LegalDetailModal` và quét toàn bộ `<template>` của các tệp Vue để đảm bảo không lộ mã kỹ thuật tiếng Anh hay JSON thô lên giao diện.

---

## 3. Chi tiết Bộ B (`postgres-integration.test.js` — 7 Kịch bản trên PostgreSQL + PostGIS Thật)

1. Khởi tạo danh mục trên PostgreSQL thật bảo toàn nguyên vẹn các bản ghi đã xác minh, không xóa dữ liệu hiện hữu.
2. So sánh kiểu `DATE` trực tiếp trong SQL cho kết quả thẩm quyền chính xác trước và từ ngày `01/07/2025` (`cap_huyen` so với `cap_xa`) và chặn ngày chưa có quy tắc hiệu lực.
3. Thực thi hàm không gian PostGIS `ST_Covers` thật cho điểm nằm trong, nằm trên biên và nằm ngoài đa giác; kiểm tra trigger tự động đồng bộ cột hình học `vi_tri_khong_gian`.
4. Kiểm chứng vòng đời xác minh yếu tố nhạy cảm trên PostgreSQL và cơ chế tự động đặt lại trạng thái xác minh khi thông số dự án thay đổi.
5. Kiểm chứng chu trình đồng bộ văn bản mới từ trình thu thập, sinh đề xuất chờ duyệt, Quản trị viên phê duyệt cập nhật ngưỡng và nạp bảng QCVN chuyển tiếp.
6. Kiểm chứng các ràng buộc toàn vẹn ở tầng PostgreSQL (`CHECK` tọa độ, khoảng ngưỡng, ngày hiệu lực, `FOREIGN KEY` văn bản và 11 chỉ mục `B-Tree`).
7. Kiểm chứng lưu trữ danh mục kiểm tra 5 bước và lịch sử phiên bản quy tắc trong quy trình kiểm duyệt dữ liệu pháp lý.

---

## 4. Chi tiết Bộ D (`e2e/e2e-system.spec.js` — 6 Kịch bản Trình duyệt Playwright)

1. **E2E-01:** Khách vãng lai mở Thư viện văn bản pháp luật, tìm kiếm và xem chuẩn pháp lý hợp nhất tải động từ cơ sở dữ liệu.
2. **E2E-02:** Khách vãng lai truy cập phân hệ nội bộ bị chặn và tự động hiển thị hộp thoại Đăng nhập.
3. **E2E-03:** Đăng nhập tài khoản nội bộ, truy cập phân hệ Phân loại dự án và thực hiện đánh giá hồ sơ môi trường.
4. **E2E-04:** Truy cập phân hệ Đối chiếu QCVN, nạp danh mục 35 bảng quy chuẩn từ máy chủ và kiểm tra giao diện đánh giá thông số.
5. **E2E-05:** Truy cập Bảng điều khiển thống kê và Bản đồ số WebGIS dự án.
6. **E2E-06:** Quản trị viên truy cập Quản trị hệ thống, Không gian kiểm duyệt pháp lý, Đồng bộ dữ liệu và Truy vết lịch sử kiểm toán.
