# 01. Tổng quan Nghiệp vụ và Quy trình Sử dụng — ETC LegalHub

## 1. Mục tiêu của Hệ thống

**ETC LegalHub** giúp doanh nghiệp, chuyên viên môi trường và quản trị viên giải quyết bài toán tra cứu, phân loại thủ tục, đối chiếu quy chuẩn xả thải và theo dõi nghĩa vụ môi trường định kỳ một cách chính xác, minh bạch và có căn cứ pháp lý rõ ràng:

- **Tập trung hóa dữ liệu:** Lưu trữ thống nhất hồ sơ dự án, kết quả phân loại, mẫu quan trắc QCVN, mốc nhắc hạn định kỳ và tọa độ không gian GIS trên một nền tảng duy nhất.
- **Đảm bảo an toàn pháp lý:** Mọi kết luận chính thức của hệ thống đều dựa trên quy tắc đã được xác minh trong cơ sở dữ liệu PostgreSQL. Khi thiếu dữ liệu đầu vào hoặc quy tắc đang chờ rà soát, hệ thống chủ động khóa kết luận chính thức và yêu cầu chuyên viên kiểm tra bổ sung.
- **Giao diện Tiếng Việt thân thiện:** Toàn bộ trạng thái, nhãn hiển thị, thông báo lỗi và nhật ký kiểm toán đều được trình bày bằng tiếng Việt tự nhiên, không để lộ mã kỹ thuật nội bộ ra giao diện người dùng.

---

## 2. Phân quyền Người dùng

Hệ thống xác thực người dùng qua JWT lưu trong cookie `HttpOnly` và phân tách rõ 3 nhóm quyền tại cả giao diện lẫn máy chủ API:

| Vai trò | Phạm vi quyền hạn |
| :--- | :--- |
| **Khách vãng lai (Chưa đăng nhập)** | Tra cứu Thư viện văn bản pháp luật (`/laws`), đọc chi tiết điều khoản và xem chuẩn pháp lý hiện hành. Khi chuyển sang các phân hệ nghiệp vụ nội bộ, hệ thống tự động mở hộp thoại đăng nhập (`AuthModal`). |
| **Chuyên viên môi trường (`staff`)** | Lập và lưu hồ sơ dự án trong phạm vi tài khoản quản lý; thực hiện phân loại dự án, đối chiếu mẫu quan trắc QCVN, theo dõi nhắc hạn tuân thủ, xem Bảng điều khiển thống kê và Bản đồ GIS theo phạm vi được phân quyền. |
| **Quản trị viên (`admin`)** | Toàn quyền của chuyên viên trên phạm vi toàn hệ thống; đồng thời quản lý nhân sự, văn bản pháp luật, xác minh yếu tố nhạy cảm của dự án, kiểm duyệt đề xuất quy tắc/ngưỡng/QCVN, cấu hình trình thu thập văn bản tự động và tra cứu nhật ký kiểm toán. |

---

## 3. Chi tiết các Phân hệ Nghiệp vụ

### 3.1. Thư viện Văn bản Pháp luật (`/laws`)
- Quản lý 140 văn bản quy phạm pháp luật và quy chuẩn kỹ thuật môi trường (Luật BVMT 2020, các Nghị định 08/2022/NĐ-CP, 05/2025/NĐ-CP, 48/2026/NĐ-CP, Văn bản hợp nhất `49/VBHN-BNNMT`, `55/VBHN-BNNMT` và hệ thống QCVN).
- Hỗ trợ tìm kiếm nhanh theo số hiệu, trích yếu, lọc theo loại văn bản hoặc tình trạng hiệu lực.
- Khi người dùng nhấn vào văn bản, cửa sổ chi tiết ở trung tâm màn hình (`LegalDetailModal`) hiển thị rõ các điều khoản được tách dòng mạch lạc, hỗ trợ tìm kiếm từ khóa ngay trong nội dung điều khoản.

### 3.2. Phân loại Dự án & Xác định Thẩm quyền (`/classify`)
- Chuyên viên nhập thông tin dự án gồm: ngành nghề (trong danh mục 39 ngành chuẩn), công đoạn sản xuất hoặc loại nhiên liệu (với 6 ngành có phân nhánh công đoạn đặc thù), công suất thiết kế, ngày áp dụng đánh giá (`evaluationDate`), quy mô sử dụng đất/dân số di dời, vị trí tọa độ và khai báo yếu tố nhạy cảm môi trường.
- Động cơ suy diễn 3 bước trên máy chủ thực hiện:
  1. **Bước 1 — Phân loại quy mô & ngành nghề:** Đối chiếu công suất và công đoạn sản xuất với 143 ngưỡng trong PostgreSQL để xác định nhóm cơ sở ban đầu.
  2. **Bước 2 — Xét yếu tố nhạy cảm môi trường:** Chỉ nâng nhóm dự án khi yếu tố nhạy cảm đã có bản ghi xác minh hợp lệ phía máy chủ (chống giả mạo cờ xác minh gửi từ trình duyệt).
  3. **Bước 3 — Xác định thủ tục & cơ quan có thẩm quyền:** Suy ra loại hồ sơ (`ĐTM`, `GPMT`, `ĐKMT`) và cơ quan giải quyết (Bộ Nông nghiệp và Môi trường, UBND cấp tỉnh hoặc UBND cấp xã theo mốc thời gian trước/từ `01/07/2025`).
- Người dùng có thể bấm **Xem căn cứ pháp lý** ngay trên thẻ kết quả để mở `LegalDetailModal` đọc điều khoản gốc mà không rời khỏi màn hình nhập liệu.
- Danh sách dự án đã lưu được quản lý gọn trong ngăn trượt (`SavedProjectsDrawer`), hỗ trợ tìm kiếm, nạp lại dự án cũ và đồng bộ bí danh đơn vị hành chính trước sáp nhập.

### 3.3. Đối chiếu Quy chuẩn Kỹ thuật Quốc gia — QCVN (`/qcvn`)
- Hỗ trợ đối chiếu nước thải công nghiệp, nước thải sinh hoạt, nước thải chăn nuôi, khí thải công nghiệp và chất lượng môi trường xung quanh (không khí, nước mặt, nước ngầm, đất) trên **35 bảng giới hạn quy chuẩn**.
- Máy chủ tự động gợi ý quy chuẩn phù hợp (`POST /api/qcvns/select`) theo ngành nghề, lưu lượng xả thải, phân vùng nguồn tiếp nhận và giai đoạn chuyển tiếp của cơ sở.
- Kiểm tra chặt chẽ từng thông số (hỗ trợ cả dấu phẩy và dấu chấm thập phân, đối chiếu đồng thời giới hạn QCVN và giới hạn riêng trong GPMT nếu có, kể cả khoảng giá trị như `pH 6,0 - 9,0`):
  - **Đạt quy chuẩn (`dat`):** Đầy đủ chỉ tiêu bắt buộc, đúng chu kỳ lấy mẫu và mọi thông số đều nằm trong giới hạn cho phép.
  - **Vượt ngưỡng (`vuot_nguong`):** Có ít nhất một thông số vượt giới hạn QCVN hoặc GPMT.
  - **Chưa đủ thông số (`chua_du_thong_so`):** Mẫu đo còn thiếu chỉ tiêu bắt buộc của quy chuẩn.
  - **Lệch chu kỳ lấy mẫu (`period_mismatch`):** Chu kỳ lấy mẫu thực tế không khớp với quy định của thông số (ví dụ: `CO` trung bình 8 giờ so với 24 giờ).
  - **Cần rà soát (`can_ra_soat`):** Chưa nhập lưu lượng xả thải, chưa xác nhận nguồn tiếp nhận hoặc cơ sở chuyển tiếp chưa có bảng giới hạn cũ trong cơ sở dữ liệu.

### 3.4. Bản đồ số WebGIS & Địa giới Hành chính (`/map`)
- Hiển thị trực quan các dự án trên nền bản đồ số theo màu nhóm rủi ro (Nhóm I, II, III, IV và Cần rà soát), kèm các lớp dữ liệu Khu công nghiệp, vùng bảo vệ nghiêm ngặt và đường biên giới/bờ biển.
- Tích hợp danh mục địa giới hành chính Việt Nam hiện hành gồm **34 tỉnh/thành phố** và **3.321 xã, phường, đặc khu**.
- Khi chọn tỉnh/phường trên biểu mẫu, bản đồ tự động di chuyển và tô sáng ranh giới hành chính nhưng **không tự ý ghi đè tọa độ ghim thực tế** của dự án; khi đặt ghim tọa độ, máy chủ xác định đơn vị hành chính bằng giao cắt hình học chính thức thay vì đoán theo tên đường phố gần đúng.

### 3.5. Bảng điều khiển Thống kê & Nhắc hạn Tuân thủ (`/dashboard`)
- Thống kê trực quan số lượng dự án theo nhóm, thủ tục, cơ quan thẩm quyền (bao gồm tách riêng thẩm quyền UBND cấp xã) và tỷ lệ tuân thủ mẫu quan trắc.
- Tuyệt đối không cộng gộp các mẫu *Chưa đủ thông số*, *Cần rà soát* hay *Lệch chu kỳ* vào nhóm mẫu *Đạt*.
- Quản lý danh sách nghĩa vụ định kỳ (báo cáo công tác bảo vệ môi trường hằng năm, quan trắc nước thải/khí thải hằng quý hoặc 6 tháng); bộ lập lịch tự động quét vào `07:00` sáng mỗi ngày để cập nhật trạng thái cảnh báo.

### 3.6. Quản trị Hệ thống & Kiểm duyệt Pháp lý (`/admin`)
- Quản trị tài khoản nhân viên, danh sách dự án toàn hệ thống và kho văn bản pháp luật.
- **Không gian Kiểm duyệt Pháp lý (`ModerationWorkspace`):** Quản trị viên rà soát các văn bản mới thu thập, các quy tắc bị ảnh hưởng và các đề xuất ngưỡng phân loại qua hai luồng rõ ràng (*Cần xử lý* và *Lịch sử kiểm duyệt / Phiên bản*), tích hợp danh mục kiểm tra 5 bước trước khi phê duyệt công bố.
- **Nhật ký Truy vết Kiểm toán:** Ghi nhận đầy đủ người thực hiện, thời điểm và nội dung thay đổi đối với dự án, mẫu quan trắc, văn bản và quy tắc pháp lý.

---

## 4. Các Nguyên tắc Kiểm soát Kết luận Pháp lý

1. **Loại trừ dữ liệu chưa công bố:** Mọi bản ghi quy tắc ở trạng thái *Bản nháp*, *Chờ kiểm duyệt*, *Đã trích xuất* hoặc *Từ chối* đều bị loại khỏi động cơ đánh giá trực tuyến.
2. **Không suy đoán mặc định:** Mã ngành không tồn tại, thiếu công đoạn sản xuất bắt buộc, công suất âm/không hợp lệ, thiếu lưu lượng xả thải hoặc chưa xác nhận nguồn tiếp nhận đều trả về trạng thái `Cần rà soát` kèm thông báo hướng dẫn cụ thể.
3. **Khóa xuất báo cáo khi chưa đủ căn cứ:** Khi kết luận chưa đạt trạng thái chính thức (`!isOfficialConclusion`), giao diện hiển thị cảnh báo rõ ràng và vô hiệu hóa chức năng xuất báo cáo kết luận chính thức.
4. **Đầy đủ thông tin truy xuất:** Mọi kết quả lưu vào cơ sở dữ liệu đều đính kèm nguồn quy tắc (`ruleSource`), phiên bản quy tắc (`ruleVersion`), trạng thái xác minh (`verificationStatus`) và ngày hiệu lực đánh giá (`evaluationDate`).

---

## 5. Quy trình Nghiệp vụ Điển hình

1. **Đăng nhập hệ thống** bằng tài khoản Chuyên viên hoặc Quản trị viên.
2. **Lập hồ sơ dự án tại `/classify`:** Chọn ngành nghề, công đoạn (nếu có), nhập công suất, chọn vị trí trên bản đồ và kiểm tra kết quả phân loại cùng điều khoản viện dẫn.
3. **Lưu hồ sơ dự án:** Máy chủ tự động đánh giá lại kết quả từ cơ sở dữ liệu PostgreSQL và khởi tạo các mốc nghĩa vụ tuân thủ định kỳ mặc định cho dự án.
4. *(Nếu dự án có yếu tố nhạy cảm môi trường)* **Quản trị viên xác minh chứng cứ** để hệ thống cập nhật nhóm dự án chính thức.
5. **Nhập và đối chiếu mẫu quan trắc tại `/qcvn`:** Chọn dự án liên kết, xác nhận lưu lượng/nguồn tiếp nhận, nhập kết quả phân tích từng thông số và lưu biên bản đánh giá.
6. **Giám sát định kỳ tại `/dashboard` và `/map`:** Theo dõi tổng quan tuân thủ trên bản đồ GIS và hoàn thành các kỳ báo cáo/quan trắc khi đến hạn.

---

## 6. Bảng Giải nghĩa Thuật ngữ

| Thuật ngữ / Ký hiệu | Ý nghĩa nghiệp vụ |
| :--- | :--- |
| **ĐTM** | Báo cáo đánh giá tác động môi trường |
| **GPMT** | Giấy phép môi trường |
| **ĐKMT** | Đăng ký môi trường |
| **QCVN** | Quy chuẩn kỹ thuật quốc gia về môi trường |
| **VBHN** | Văn bản hợp nhất (ví dụ: `49/VBHN-BNNMT`, `55/VBHN-BNNMT`) |
| **WebGIS / PostGIS** | Hệ thống thông tin địa lý trên nền web và tiện ích truy vấn không gian của PostgreSQL |
| **Đã xác minh / Đã công bố** | Dữ liệu quy tắc pháp lý đã được Quản trị viên thẩm định và đưa vào áp dụng chính thức |
| **Cần rà soát** | Hồ sơ hoặc mẫu quan trắc còn thiếu thông tin đầu vào bắt buộc hoặc quy tắc đang chờ xác minh pháp lý |
| **Chưa đủ thông số** | Mẫu quan trắc chưa nhập đủ các chỉ tiêu bắt buộc theo bảng QCVN áp dụng |
