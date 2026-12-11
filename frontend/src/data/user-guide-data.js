// Nội dung hướng dẫn theo các quy trình hiện có dành cho Chuyên viên nghiệp vụ và Quản trị viên.

export const STAFF_WORKFLOW_STEPS = [
  {
    step: 1,
    sectionId: 'staff-overview',
    shortTitle: 'Đăng nhập & Khởi đầu',
    caption: 'Nhận diện giao diện & quyền hạn',
    icon: 'ti-user-check',
  },
  {
    step: 2,
    sectionId: 'staff-laws',
    shortTitle: 'Tra cứu pháp luật',
    caption: 'Đọc văn bản & điều khoản chuẩn',
    icon: 'ti-scale',
  },
  {
    step: 3,
    sectionId: 'staff-classify',
    shortTitle: 'Phân loại dự án',
    caption: 'Xác định Nhóm, hồ sơ & thẩm quyền',
    icon: 'ti-file-analytics',
  },
  {
    step: 4,
    sectionId: 'staff-gis',
    shortTitle: 'Định vị bản đồ GIS',
    caption: 'Kiểm tra KCN & vùng nhạy cảm',
    icon: 'ti-map-2',
  },
  {
    step: 5,
    sectionId: 'staff-qcvn',
    shortTitle: 'Đối chiếu mẫu QCVN',
    caption: 'Đánh giá thông số quan trắc',
    icon: 'ti-flask-2',
  },
  {
    step: 6,
    sectionId: 'staff-dashboard',
    shortTitle: 'Theo dõi nhắc hạn',
    caption: 'Giám sát KPI & nghĩa vụ định kỳ',
    icon: 'ti-bell-ringing',
  },
];

export const ADMIN_WORKFLOW_STEPS = [
  {
    step: 1,
    sectionId: 'admin-crawler',
    shortTitle: 'Đồng bộ pháp lý',
    caption: 'Kiểm tra theo yêu cầu & bảo toàn bản gốc',
    icon: 'ti-refresh',
  },
  {
    step: 2,
    sectionId: 'admin-moderation',
    shortTitle: 'Kiểm duyệt 5 bước',
    caption: 'Xem xét văn bản, quy tắc & QCVN',
    icon: 'ti-shield-check',
  },
  {
    step: 3,
    sectionId: 'admin-sensitive',
    shortTitle: 'Xác minh nhạy cảm',
    caption: 'Duyệt chứng cứ nâng nhóm dự án',
    icon: 'ti-map-pin-check',
  },
  {
    step: 4,
    sectionId: 'admin-catalog',
    shortTitle: 'Quản trị quy tắc',
    caption: 'Tạo đề xuất ngưỡng & QCVN chuyển tiếp',
    icon: 'ti-adjustments-horizontal',
  },
  {
    step: 5,
    sectionId: 'admin-users-audit',
    shortTitle: 'Nhân viên & Truy vết',
    caption: 'Phân quyền & nhật ký hệ thống',
    icon: 'ti-history',
  },
];

export const STAFF_GUIDE_SECTIONS = [
  {
    id: 'staff-overview',
    order: '01',
    icon: 'ti-user-check',
    moduleBadge: 'Tổng quan & Tài khoản',
    targetPage: 'laws',
    targetLabel: 'Mở Văn bản pháp lý',
    title: 'Đăng nhập, phân quyền và nhận diện thanh trạng thái pháp lý',
    summary:
      'Hiểu rõ phạm vi quyền của Chuyên viên, thanh Chuẩn pháp lý hiện hành và huy hiệu nhắc việc trên thanh bên.',
    steps: [
      {
        title: 'Đăng nhập phiên làm việc cá nhân',
        detail:
          'Nhấn nút "Đăng nhập" ở góc trên bên phải và nhập tài khoản do Quản trị viên cấp. Thư viện Văn bản pháp lý mở tra cứu cho khách vãng lai; các phân hệ nghiệp vụ và Tài liệu hướng dẫn nội bộ chỉ mở khi nhân sự đã đăng nhập để bảo mật quy trình và hồ sơ dự án.',
      },
      {
        title: 'Kiểm tra huy hiệu Chuẩn pháp lý hiện hành trên thanh tiêu đề',
        detail:
          'Góc trên màn hình luôn hiển thị chuẩn pháp lý đang áp dụng trực tiếp từ cơ sở dữ liệu (ví dụ: NĐ 48/2026 • 49/VBHN-BNNMT & 55/VBHN-BNNMT) giúp chuyên viên nắm ngay hệ quy chiếu pháp luật hiện hành trước khi tư vấn.',
      },
      {
        title: 'Theo dõi huy hiệu số đỏ tại mục Bảng điều khiển',
        detail:
          'Con số màu đỏ cạnh mục "Bảng điều khiển" trên thanh điều hướng bên trái báo hiệu tổng số nghĩa vụ môi trường của các dự án do bạn phụ trách đang quá hạn hoặc sắp đến hạn nộp.',
      },
      {
        title: 'Phạm vi dữ liệu độc lập theo từng chuyên viên',
        detail:
          'Tài khoản Chuyên viên chỉ xem, chỉnh sửa và xóa các dự án hoặc kết quả mẫu quan trắc do chính mình tạo lập, đảm bảo không chồng chéo hồ sơ giữa các nhóm tư vấn.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Mẹo thu gọn không gian làm việc',
        text: 'Khi làm việc trên bản đồ hoặc bảng thông số QCVN nhiều cột, nhấn nút "Thu gọn menu" ở chân thanh điều hướng bên trái để mở rộng tối đa diện tích màn hình.',
      },
    ],
  },
  {
    id: 'staff-laws',
    order: '02',
    icon: 'ti-scale',
    moduleBadge: 'Văn bản pháp lý',
    targetPage: 'laws',
    targetLabel: 'Mở Văn bản pháp lý',
    title: 'Tra cứu kho văn bản pháp luật và đọc điều khoản chi tiết',
    summary:
      'Tìm kiếm nhanh kho văn bản pháp luật đã xác minh, lọc theo loại hình hoặc hiệu lực và tra cứu từng điều khoản ngay tại chỗ.',
    steps: [
      {
        title: 'Chọn nút lọc theo loại văn bản hoặc tình trạng hiệu lực',
        detail:
          'Sử dụng dải nút lọc nhanh (Tất cả, Luật, Nghị định, VBHN, Thông tư, QCVN) hoặc lọc theo tình trạng hiệu lực (Còn hiệu lực, Đã sửa đổi) để thu hẹp danh sách văn bản.',
      },
      {
        title: 'Tìm kiếm theo số hiệu hoặc từ khóa chuyên môn',
        detail:
          'Gõ số hiệu (ví dụ: 72/2020/QH14, 49/VBHN-BNNMT, 09/2026/TT-BNNMT) hoặc từ khóa tên/mô tả văn bản (đánh giá tác động môi trường, chất thải nguy hại, nước thải công nghiệp) vào ô tìm kiếm.',
      },
      {
        title: 'Xem chi tiết điều khoản trong chế độ Bảng hoặc Thẻ',
        detail:
          'Mặc định danh sách hiển thị ở chế độ "Bảng", nhấn vào dòng văn bản hoặc nút "Chi tiết" (hoặc chuyển sang chế độ "Thẻ" và nhấn "Xem chi tiết") để mở hộp thoại ở giữa màn hình mà không mất vị trí cuộn trang; dùng ô lọc nhanh điều khoản bên trong hộp thoại để tìm Điều 28, Phụ lục II, Phụ lục III...',
      },
      {
        title: 'Đối chiếu toàn văn tại nguồn công bố',
        detail:
          'Khi cần đối chiếu toàn văn hoặc tải biểu mẫu đính kèm gốc, nhấn liên kết mở tài liệu gốc ở phần thông tin văn bản trong hộp thoại.',
      },
    ],
    notes: [
      {
        tone: 'success',
        title: 'Chỉ hiển thị văn bản đã qua kiểm duyệt',
        text: 'Thư viện tra cứu công khai tự động ẩn các văn bản mới thu thập đang ở trạng thái chờ duyệt, từ chối, cần bổ sung hoặc bản nháp, giúp chuyên viên không viện dẫn nhầm văn bản chưa thẩm định.',
      },
    ],
  },
  {
    id: 'staff-classify',
    order: '03',
    icon: 'ti-file-analytics',
    moduleBadge: 'Phân loại dự án',
    targetPage: 'classify',
    targetLabel: 'Mở Phân loại dự án',
    title: 'Lập hồ sơ, phân loại dự án 3 bước và xác định cơ quan thẩm quyền',
    summary:
      'Quy trình chuẩn xác định Nhóm dự án (I, II, III, IV), thủ tục môi trường (ĐTM, GPMT, ĐKMT) và cấp thẩm quyền giải quyết.',
    steps: [
      {
        title: 'Nhập Tên dự án đầu tư và chọn Ngành nghề / Công đoạn sản xuất',
        detail:
          'Nhập "Tên dự án đầu tư *" và chọn ngành từ danh mục 39 ngành chuẩn hóa. Với 6 ngành có phân nhánh quy trình (dệt nhuộm, giấy và bột giấy, hóa chất, luyện kim, nhiệt điện, điện tử), hệ thống sẽ hiển thị thêm ô "Công đoạn / Công nghệ / Nhiên liệu *" bắt buộc phải chọn để không áp nhầm bậc ngưỡng chung.',
      },
      {
        title: 'Nhập quy mô công suất theo đúng đơn vị định danh',
        detail:
          'Nhập con số công suất thiết kế (lớn hơn hoặc bằng 0) theo đúng đơn vị hệ thống gợi ý; kê khai bổ sung lưu lượng nước thải, khí thải và các đặc điểm dự án mở rộng, chất thải nguy hại hoặc trách nhiệm tái chế bao bì nếu có.',
      },
      {
        title: 'Cơ chế áp dụng mốc thời gian đánh giá hồ sơ (chuyển tiếp thẩm quyền)',
        detail:
          'Các hồ sơ lập mới tự động áp dụng ngày hiện hành theo mô hình chính quyền địa phương 02 cấp tỉnh – xã (từ 01/07/2025). Khi mở lại các hồ sơ lịch sử qua ngăn "Dự án đã lưu", hệ thống tự động bảo toàn "Ngày áp dụng đánh giá" gốc của hồ sơ đó (xem tại mục "Chi tiết kỹ thuật & Nguồn dữ liệu quy chuẩn").',
      },
      {
        title: 'Phân loại, lưu hồ sơ, xem căn cứ pháp lý và in kết luận',
        detail:
          'Nhấn nút "Phân loại & Lưu dự án" (hoặc "Cập nhật dự án" khi sửa hồ sơ cũ) để máy chủ tính toán kết quả 3 bước: (1) Nhóm dự án -> (2) Hồ sơ phải lập -> (3) Cơ quan có thẩm quyền. Sau đó nhấn "Xem căn cứ pháp lý" để đọc điều khoản viện dẫn hoặc nhấn "In kết luận chính thức" khi hồ sơ đủ điều kiện.',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Cơ chế khóa an toàn khi thiếu thông tin hoặc chờ xác minh quy định',
        text: 'Hệ thống tuyệt đối không tự gán mặc định Nhóm IV / Đăng ký môi trường khi thiếu công đoạn hoặc sai công suất. Nếu bậc ngưỡng đang ở trạng thái "Chờ xác minh quy định", hệ thống sẽ hiển thị nhãn "Kết quả tham khảo sơ bộ: Chờ xác minh quy định ngành" và chuyển nút in sang "Đã khóa xuất chính thức".',
      },
    ],
  },
  {
    id: 'staff-gis',
    order: '04',
    icon: 'ti-map-2',
    moduleBadge: 'Định vị GIS & Bản đồ',
    targetPage: 'map',
    targetLabel: 'Mở Bản đồ dự án',
    title: 'Định vị tọa độ không gian, kiểm tra KCN và khai báo yếu tố nhạy cảm',
    summary:
      'Ghim tọa độ dự án, tự động nhận diện phường/xã hiện hành và phân tích khoảng cách tới khu bảo tồn, nguồn nước sinh hoạt.',
    steps: [
      {
        title: 'Chọn đơn vị hành chính hoặc ghim trực tiếp trên bản đồ',
        detail:
          'Trong biểu mẫu Phân loại dự án, chọn Tỉnh/Thành phố và Phường/Xã (danh mục 34 tỉnh/thành và 3.321 đơn vị cấp xã hiện hành) để tải ranh giới, hoặc nhấp trực tiếp lên bản đồ thu nhỏ để hệ thống tự động xác định địa danh và tọa độ vĩ độ/kinh độ.',
      },
      {
        title: 'Đọc kết quả phân tích không gian tự động (PostGIS)',
        detail:
          'Ngay khi có tọa độ, máy chủ đối chiếu hình học với các lớp Khu công nghiệp và Vùng nhạy cảm môi trường trong cơ sở dữ liệu để cảnh báo nếu vị trí dự án nằm trong đa giác bảo vệ hoặc vùng đệm ảnh hưởng.',
      },
      {
        title: 'Mở mục khai báo diện tích và văn bản chứng minh vùng nhạy cảm',
        detail:
          'Nếu dự án liên quan yếu tố nhạy cảm, mở mục "Khai báo diện tích & văn bản chứng minh vùng nhạy cảm (nếu có)", tích chọn vùng lõi bảo tồn hoặc nhập diện tích chuyển đổi đất lúa 2 vụ (ha), đất rừng (ha) kèm số văn bản trích lục tọa độ rồi lưu dự án.',
      },
      {
        title: 'Quan sát tổng thể trên phân hệ Bản đồ dự án toàn màn hình',
        detail:
          'Mở mục "Bản đồ dự án" để chuyển đổi nền bản đồ (Phân vùng đất, Tinh gọn, Vệ tinh), bật/tắt các lớp phủ (Ranh giới hành chính, Vùng đệm tác động, Lớp KCN & Vùng bảo tồn), lọc theo Nhóm, Hồ sơ, Quan trắc hoặc Địa phương và nhấn "Mở chi tiết hồ sơ dự án" trên điểm ghim.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Nguyên tắc nâng nhóm dự án do yếu tố nhạy cảm',
        text: 'Khai báo vùng nhạy cảm của chuyên viên được hệ thống gắn nhãn "Chờ quản trị viên xác minh". Dự án chỉ chính thức nâng nhóm trên máy chủ sau khi Quản trị viên kiểm tra chứng cứ và bấm xác minh hợp lệ.',
      },
    ],
  },
  {
    id: 'staff-qcvn',
    order: '05',
    icon: 'ti-flask-2',
    moduleBadge: 'So sánh QCVN',
    targetPage: 'qcvn',
    targetLabel: 'Mở So sánh QCVN',
    title: 'Đối chiếu kết quả quan trắc môi trường với 32 bảng quy chuẩn QCVN',
    summary:
      'Chọn quy chuẩn phù hợp trong 7 lĩnh vực môi trường, dán nhanh số liệu phòng thí nghiệm và kiểm tra từng chỉ tiêu vượt ngưỡng.',
    steps: [
      {
        title: 'Liên kết hồ sơ dự án hoặc chọn Loại hình quy chuẩn (QCVN)',
        detail:
          'Chọn dự án trong ô "Liên kết với hồ sơ dự án (tùy chọn)" để tự suy ngành nghề, hoặc chọn trực tiếp 1 trong 7 lĩnh vực tại ô "Loại hình quy chuẩn (QCVN)" (Nước mặt, Nước thải công nghiệp, Nước thải sinh hoạt & đô thị, Khí thải công nghiệp, Nước dưới đất, Không khí xung quanh, Chất lượng đất). Hệ thống chỉ hiển thị các ô điều kiện đúng theo từng loại quy chuẩn (ví dụ: "Cơ sở hiện hữu / chuyển tiếp" cho Nước thải & Khí thải CN; "Khu đô thị" cho Nước thải sinh hoạt; "Chu kỳ lấy mẫu / trung bình" cho Không khí & Khí thải CN).',
      },
      {
        title:
          'Chọn Cột / Phân vùng, nhập Lưu lượng xả thải F (nếu có) và xác nhận nguồn tiếp nhận',
        detail:
          'Với Nước mặt chọn Mức A/B/C/D; với Nước thải CN chọn Cột A/B/C và nhập "Lưu lượng xả thải F (m³/ngày)" (QCVN 40:2025/BTNMT chia 2 ngưỡng F ≤ 2.000 và F > 2.000 m³/ngày); với Nước thải sinh hoạt chọn Cột A/B/C (không dùng F); với Khí thải CN chọn Cột A/B. Tích "Đã xác nhận nguồn tiếp nhận & Cột áp dụng" (cho nhóm nước) rồi nhấn "Gợi ý / Chọn bảng QCVN theo F & Cột" để máy chủ chọn đúng bảng chuẩn.',
      },
      {
        title: 'Nhập thông số đo hoặc dùng công cụ "Dán nhanh từ Excel / Lab"',
        detail:
          'Nhập giá trị từng chỉ tiêu (hỗ trợ dấu chấm/phẩy thập phân, chọn "Chu kỳ lấy mẫu / trung bình" và tích "Nhập giới hạn GPMT riêng" nếu giấy phép quy định ngưỡng chặt hơn), hoặc nhấn nút "Dán nhanh từ Excel / Lab" -> dán văn bản kết quả thử nghiệm -> nhấn "Tự động nhận diện & điền bảng".',
      },
      {
        title: 'Đối chiếu quy chuẩn, lưu kết quả mẫu và xuất phiếu in',
        detail:
          'Nhấn "Đối chiếu quy chuẩn" để kiểm tra tỷ lệ phần trăm từng chỉ tiêu so với ngưỡng cho phép, nhấn "Lưu kết quả mẫu" để lưu vào cơ sở dữ liệu (xem lại tại ngăn "Mẫu đã lưu") và dùng nút "Xuất PDF / In" hoặc "Xuất Text" khi mẫu đủ điều kiện.',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Phân biệt rõ trạng thái thiếu chỉ tiêu và sai chu kỳ đo',
        text: 'Mẫu khuyết thông số bắt buộc sẽ mang trạng thái "Chưa đủ thông số bắt buộc", còn mẫu lấy sai thời gian trung bình quy định sẽ báo "Sai chu kỳ đo" (trạng thái mẫu "Cần rà soát thêm"), hệ thống tuyệt đối không đếm gộp các mẫu này vào nhóm mẫu Đạt.',
      },
    ],
  },
  {
    id: 'staff-dashboard',
    order: '06',
    icon: 'ti-bell-ringing',
    moduleBadge: 'Bảng điều khiển & Nhắc hạn',
    targetPage: 'dashboard',
    targetLabel: 'Mở Bảng điều khiển',
    title: 'Giám sát chỉ số tuân thủ KPI và quản lý lịch nhắc hạn định kỳ',
    summary:
      'Theo dõi tổng quan tiến độ hồ sơ, tỷ lệ mẫu đạt QCVN và hoàn thành nghĩa vụ báo cáo để tự động sinh kỳ tiếp theo.',
    steps: [
      {
        title: 'Theo dõi 4 thẻ chỉ số KPI và biểu đồ phân bố tuân thủ',
        detail:
          'Xem nhanh 4 thẻ tổng hợp (Tổng số dự án, Dự án Nhóm I & II, Tỷ lệ mẫu đạt QCVN, Tiến độ hoàn thiện hồ sơ) cùng biểu đồ phân bố nhóm dự án và kết quả quan trắc tách bạch 5 nhóm (Đạt, Cảnh báo, Vượt ngưỡng, Thiếu chỉ tiêu, Cần rà soát).',
      },
      {
        title: 'Khởi tạo hoặc bổ sung mốc nghĩa vụ định kỳ cho dự án',
        detail:
          'Khi tạo mới dự án, máy chủ tự động sinh các nghĩa vụ định kỳ tương ứng loại hồ sơ; với dự án đã lưu hoặc cần thêm mốc riêng, mở chi tiết dự án tại màn hình Phân loại và nhấn "Tạo lịch theo hồ sơ" hoặc "Thêm mốc hạn".',
      },
      {
        title: 'Quét cập nhật hạn và lọc nhanh các dự án có cảnh báo',
        detail:
          'Tại khối "Giám sát Nhắc hạn Tuân thủ Môi trường", xem số lượng nghĩa vụ Quá hạn / Sắp đến hạn (có thể nhấn "Quét hạn ngay" để làm mới tức thời), hoặc nhấn nút lọc "Quá hạn / Sắp đến hạn" ở bảng "Danh sách Dự án & Trạng thái Hồ sơ" bên dưới.',
      },
      {
        title: 'Đánh dấu hoàn thành để tự động tạo kỳ báo cáo kế tiếp',
        detail:
          'Sau khi hoàn tất đợt báo cáo hoặc quan trắc, nhấn nút "Hoàn thành" ngay trên dòng nghĩa vụ. Với các nghĩa vụ có chu kỳ lặp lại (Hàng quý, 6 tháng / lần, Hàng năm), máy chủ tự động sinh ngay bản ghi nhắc hạn cho kỳ kế tiếp.',
      },
    ],
    notes: [
      {
        tone: 'success',
        title: 'Tự động quét nhắc hạn lúc 07:00 sáng hằng ngày',
        text: 'Bộ lập lịch chạy ngầm trên máy chủ tự động quét cập nhật mức độ cảnh báo của toàn bộ nghĩa vụ vào lúc 07:00 sáng mỗi ngày để huy hiệu thông báo luôn phản ánh đúng thực tế.',
      },
    ],
  },
];

export const ADMIN_GUIDE_SECTIONS = [
  {
    id: 'admin-crawler',
    order: '01',
    icon: 'ti-refresh',
    moduleBadge: 'Quản trị · Đồng bộ pháp lý',
    targetPage: 'admin',
    targetSubpage: 'crawler',
    targetLabel: 'Mở Đồng bộ dữ liệu pháp lý',
    title: 'Vận hành trình kiểm tra & đồng bộ văn bản pháp lý theo yêu cầu',
    summary:
      'Chủ động kích hoạt quét danh mục văn bản từ nguồn pháp luật, đối chiếu bộ nhớ đệm PostgreSQL và bảo toàn bản đã xác minh.',
    steps: [
      {
        title: 'Truy cập Quản trị hệ thống -> Thẻ "Đồng bộ dữ liệu pháp lý"',
        detail:
          'Đăng nhập bằng tài khoản Quản trị viên, chọn mục "Quản trị hệ thống" ở thanh bên trái và chuyển sang thẻ "Đồng bộ dữ liệu pháp lý".',
      },
      {
        title: 'Nắm vững chế độ kích hoạt thủ công theo yêu cầu (không chạy ngầm)',
        detail:
          'Trình thu thập văn bản pháp luật được thiết kế ở chế độ kích hoạt thủ công theo yêu cầu của Quản trị viên (không tự chạy lịch quét ngầm), giúp kiểm soát chặt thời điểm đồng bộ và tránh phát sinh biến động dữ liệu ngoài ý muốn.',
      },
      {
        title: 'Nhấn nút "Chạy kiểm tra & cập nhật ngay" và xác nhận thực thi',
        detail:
          'Nhấn nút "Chạy kiểm tra & cập nhật ngay" để hệ thống đọc sơ đồ trang nguồn (luatmoitruong.vn), bỏ qua nhanh các văn bản không đổi dấu thời gian, bóc tách điều khoản văn bản mới và tự suy cơ quan ban hành. Hệ thống có khóa chống chạy chồng nếu đang có tiến trình đồng bộ khác diễn ra.',
      },
      {
        title: 'Xem 4 thẻ thống kê phiên quét và bảng "Nhật ký cập nhật cơ sở dữ liệu pháp lý"',
        detail:
          'Kiểm tra ngay số liên kết đã quét, số văn bản bỏ qua không đổi, tổng biến động pháp lý ghi nhận (mới / sửa đổi / hết hiệu lực) trong bảng "Nhật ký cập nhật cơ sở dữ liệu pháp lý", sau đó chuyển sang thẻ "Kiểm duyệt dữ liệu pháp lý" để xem xét.',
      },
    ],
    notes: [
      {
        tone: 'success',
        title: 'Chốt chặn bảo toàn tuyệt đối văn bản đã phê duyệt',
        text: 'Văn bản mới thu thập luôn nằm ở trạng thái "Chờ kiểm duyệt" (ẩn khỏi thư viện công khai). Nếu trang nguồn thay đổi đối với một văn bản đã được Quản trị viên phê duyệt trước đó, hệ thống tuyệt đối không tự ý ghi đè xóa điều khoản gốc mà chuyển thành Cảnh báo tác động và Đề xuất quy tắc chờ duyệt.',
      },
    ],
  },
  {
    id: 'admin-moderation',
    order: '02',
    icon: 'ti-shield-check',
    moduleBadge: 'Quản trị · Kiểm duyệt 5 bước',
    targetPage: 'admin',
    targetSubpage: 'rules',
    targetLabel: 'Mở Kiểm duyệt dữ liệu pháp lý',
    title: 'Xem xét hàng đợi Kiểm duyệt văn bản, quy tắc phân loại và QCVN',
    summary:
      'Quy trình đối chiếu 2 cột kèm Danh mục kiểm tra xác minh 5 mục và xác nhận phê duyệt 2 bước trước khi công bố.',
    steps: [
      {
        title: 'Theo dõi 3 thẻ KPI và lọc nhóm dữ liệu trong mục "Cần xử lý"',
        detail:
          'Tại thẻ "Kiểm duyệt dữ liệu pháp lý", quan sát 3 thẻ thống kê (Chờ xử lý, Đã phê duyệt, Đã từ chối; tách rõ Văn bản · Quy tắc · QCVN) và chọn các nút lọc nhóm hàng đợi (Tất cả cần xử lý, Văn bản pháp luật, Quy tắc phân loại, QCVN).',
      },
      {
        title: 'Nhấn nút "Xem xét" để mở hộp thoại kiểm duyệt chi tiết 2 cột',
        detail:
          'Nhấn nút "Xem xét" trên dòng bản ghi để mở hộp thoại đối chiếu trung tâm: cột trái hiển thị thông tin nguồn, điều khoản trích xuất hoặc bảng so sánh trước – sau; cột phải là khu vực danh mục kiểm tra và ra quyết định.',
      },
      {
        title: 'Tích chọn và lưu "Danh mục kiểm tra xác minh (0/5)"',
        detail:
          'Đối chiếu văn bản gốc (nguồn chính thức, số hiệu, điều khoản/phụ lục, ngưỡng & đơn vị tính, thời gian hiệu lực) và tích lần lượt 5 tiêu chí kiểm tra. Mỗi thao tác tích đều được lưu trực tiếp vào PostgreSQL.',
      },
      {
        title: 'Ra quyết định và bấm "Xác nhận phê duyệt chính thức"',
        detail:
          'Nhập căn cứ pháp lý, khoảng hiệu lực và nhận xét kiểm duyệt rồi chọn "Phê duyệt" (hoặc "Yêu cầu bổ sung" / "Từ chối" kèm lý do). Khi chọn "Phê duyệt", kiểm tra lại hộp thoại cảnh báo và nhấn "Xác nhận phê duyệt chính thức" để công bố và lưu vết vào mục "Lịch sử kiểm duyệt -> Lịch sử phiên bản".',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Xử lý Cảnh báo tác động văn bản trong khung Công cụ chuyên sâu',
        text: 'Mở khung thu gọn "Công cụ chuyên sâu: Nhập bảng QCVN chuyển tiếp (40:2011 / 14:2008) & Cảnh báo tác động văn bản" ở cuối trang Kiểm duyệt để rà soát các quy tắc bị ảnh hưởng khi văn bản gốc sửa đổi/hết hiệu lực, nhập ghi chú rồi nhấn "Đã xử lý" hoặc "Bỏ qua".',
      },
    ],
  },
  {
    id: 'admin-sensitive',
    order: '03',
    icon: 'ti-map-pin-check',
    moduleBadge: 'Quản trị · Dự án & Nhạy cảm',
    targetPage: 'admin',
    targetSubpage: 'projects',
    targetLabel: 'Mở Dự án toàn hệ thống',
    title: 'Xác minh yếu tố nhạy cảm môi trường và phê duyệt nâng nhóm dự án',
    summary:
      'Thẩm định chứng cứ vùng lõi bảo tồn, đất rừng, đất lúa 2 vụ trên thẻ Dự án toàn hệ thống để hợp thức hóa kết luận nâng nhóm.',
    steps: [
      {
        title: 'Mở thẻ "Dự án toàn hệ thống" và nhận diện hồ sơ chờ xác minh',
        detail:
          'Trong phân hệ Quản trị hệ thống, chọn thẻ "Dự án toàn hệ thống" để xem danh sách dự án của toàn bộ chuyên viên kèm cột trạng thái xác minh nhạy cảm (nhãn "Chờ quản trị viên xác minh").',
      },
      {
        title: 'Nhấn nút "Xác minh nhạy cảm" để đối chiếu dữ liệu khai báo',
        detail:
          'Nhấn nút "Xác minh nhạy cảm" trên dòng dự án để xem chi tiết các tiêu chí vùng nhạy cảm chuyên viên đã kê khai (phân khu bảo vệ nghiêm ngặt, diện tích chuyển đổi đất lúa 2 vụ, diện tích đất rừng và số hiệu văn bản chứng minh).',
      },
      {
        title: 'Nhập văn bản chứng cứ, ghi chú và chọn quyết định xác minh',
        detail:
          'Cập nhật số hiệu tài liệu chứng cứ đã thẩm tra, nhập ghi chú xác minh rồi nhấn "Xác minh hợp lệ" (hoặc "Từ chối xác minh" nếu chưa đủ điều kiện pháp lý để nâng nhóm).',
      },
      {
        title: 'Máy chủ tự động đánh giá lại kết quả phân loại dự án',
        detail:
          'Ngay khi lưu quyết định, máy chủ tự động chạy lại động cơ phân loại 3 bước cho dự án đó để nâng nhóm chính thức (nếu đủ điều kiện), ghi nhận vào nhật ký kiểm toán và mở khóa xuất kết luận chính thức.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Tự động đặt lại trạng thái nếu chuyên viên sửa lại tọa độ/quy mô',
        text: 'Nếu sau khi đã được duyệt mà chuyên viên chỉnh sửa lại tọa độ vị trí hoặc thông số khai báo nhạy cảm của dự án, máy chủ sẽ tự động đưa hồ sơ về lại trạng thái "Chờ quản trị viên xác minh" để bảo toàn tính toàn vẹn pháp lý.',
      },
    ],
  },
  {
    id: 'admin-catalog',
    order: '04',
    icon: 'ti-adjustments-horizontal',
    moduleBadge: 'Quản trị · Đề xuất & QCVN cũ',
    targetPage: 'admin',
    targetSubpage: 'rules',
    targetLabel: 'Mở Công cụ quy tắc & QCVN',
    title: 'Tạo đề xuất điều chỉnh ngưỡng công suất và nạp bảng QCVN chuyển tiếp',
    summary:
      'Đề xuất cập nhật bậc ngưỡng phân loại vào hàng đợi duyệt và bổ sung quy chuẩn thế hệ cũ cho cơ sở đang vận hành.',
    steps: [
      {
        title: 'Tạo đề xuất điều chỉnh ngưỡng phân loại từ hộp thoại quy tắc',
        detail:
          'Tại thẻ "Kiểm duyệt dữ liệu pháp lý", mở một quy tắc phân loại bằng nút "Xem xét" (hoặc "Xem chi tiết" trong Lịch sử kiểm duyệt), nhấn nút "Tạo đề xuất điều chỉnh mới", điền công đoạn, toán tử (>=, >, <=, <), ngưỡng tối thiểu/tối đa, nhóm dự án, loại hồ sơ, căn cứ pháp lý, ngày hiệu lực, lý do thay đổi rồi nhấn "Gửi đề xuất vào hàng đợi".',
      },
      {
        title: 'Thiết lập khoảng ngày hiệu lực khi phê duyệt quy tắc hoặc QCVN',
        detail:
          'Khi xem xét phê duyệt quy tắc hoặc QCVN trong hộp thoại kiểm duyệt, khai báo rõ "Hiệu lực từ" và "Hiệu lực đến" (nếu có ngày hết hiệu lực) để hệ thống vừa áp dụng quy tắc mới cho hồ sơ hiện hành, vừa bảo toàn quy tắc lịch sử.',
      },
      {
        title: 'Nạp bảng giới hạn QCVN chuyển tiếp (40:2011 / 14:2008)',
        detail:
          'Mở mục thu gọn "Công cụ chuyên sâu: Nhập bảng QCVN chuyển tiếp (40:2011 / 14:2008) & Cảnh báo tác động văn bản" ở cuối trang Kiểm duyệt, chọn mã QCVN chuyển tiếp, nhập số hiệu thông tư ban hành, ngày hiệu lực, danh sách thông số JSON rồi nhấn "Lưu & Xác nhận Bảng Chuyển tiếp".',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Ràng buộc toàn vẹn dữ liệu trực tiếp trên PostgreSQL',
        text: 'Cơ sở dữ liệu tự động kiểm tra và từ chối mọi thao tác nhập ngưỡng tối đa nhỏ hơn ngưỡng tối thiểu hoặc ngày kết thúc hiệu lực nhỏ hơn ngày bắt đầu hiệu lực.',
      },
    ],
  },
  {
    id: 'admin-users-audit',
    order: '05',
    icon: 'ti-history',
    moduleBadge: 'Quản trị · Nhân viên & Truy vết',
    targetPage: 'admin',
    targetSubpage: 'audit',
    targetLabel: 'Mở Truy vết dữ liệu',
    title: 'Quản lý tài khoản nhân viên, phân quyền và tra cứu Truy vết dữ liệu',
    summary:
      'Cấp phát tài khoản Chuyên viên / Quản trị viên và tra cứu nhật ký hợp nhất mọi thao tác trên toàn hệ thống.',
    steps: [
      {
        title: 'Tạo mới tài khoản tại thẻ "Quản lý Nhân viên"',
        detail:
          'Mở thẻ "Quản lý Nhân viên", nhấn nút "Thêm nhân viên", nhập tên đăng nhập duy nhất, họ và tên, mật khẩu khởi tạo (băm bảo mật một chiều), chọn vai trò (Chuyên viên / Quản trị viên) rồi nhấn "Lưu thông tin".',
      },
      {
        title: 'Cập nhật thông tin hoặc đặt lại mật khẩu nhân viên',
        detail:
          'Nhấn nút "Sửa" trên dòng tài khoản để đổi họ tên, vai trò hoặc nhập mật khẩu mới (nếu để trống ô mật khẩu khi sửa, hệ thống giữ nguyên mật khẩu hiện tại của nhân viên).',
      },
      {
        title: 'Lọc và tìm kiếm trên thẻ "Truy vết dữ liệu"',
        detail:
          'Chuyển sang thẻ "Truy vết dữ liệu" để xem dòng thời gian hợp nhất từ bảng nhat_ky_kiem_toan và lich_su_cap_nhat_van_ban; lọc nhanh theo 4 phạm vi (Tất cả thao tác, Văn bản pháp lý & Quy tắc, Hồ sơ dự án & Quan trắc, Tài khoản & Hệ thống).',
      },
      {
        title: 'Nhấn nút "Chi tiết" để xem nguồn ghi nhận, IP và dữ liệu thay đổi',
        detail:
          'Trên từng dòng nhật ký có dữ liệu đính kèm, nhấn nút "Chi tiết" để mở rộng xem nguồn ghi nhận, địa chỉ IP và các trường thông tin chi tiết đã được chuyển đổi sang tiếng Việt rõ ràng.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Bảo vệ tài khoản quản trị đang đăng nhập',
        text: 'Nút "Xóa" tự động bị vô hiệu hóa đối với chính tài khoản Quản trị viên đang đăng nhập để tránh mất quyền quản trị hệ thống ngoài ý muốn.',
      },
    ],
  },
];

export const GUIDE_FAQS = [
  {
    id: 'faq-1',
    question:
      'Vì sao kết quả phân loại dự án hiện nhãn "Chờ xác minh quy định" và nút in chuyển sang "Đã khóa xuất chính thức"?',
    answer:
      'Theo nguyên tắc an toàn pháp lý của hệ thống, bất kỳ ngành nghề, bậc ngưỡng công suất hoặc khai báo vùng nhạy cảm nào chưa được Quản trị viên hoàn tất kiểm duyệt đều chỉ trả về "Kết quả tham khảo sơ bộ: Chờ xác minh quy định ngành". Sau khi Quản trị viên đối chiếu phụ lục gốc và nhấn "Xác nhận phê duyệt chính thức" trong mục Kiểm duyệt dữ liệu pháp lý, hồ sơ thuộc bậc ngưỡng đó sẽ tự động mở khóa nút "In kết luận chính thức".',
  },
  {
    id: 'faq-2',
    question:
      'Vì sao khi để trống công đoạn sản xuất hoặc lưu lượng nước thải, hệ thống không tự chọn giá trị mặc định?',
    answer:
      'Hệ thống áp dụng cơ chế chặn an toàn khi thiếu dữ liệu đầu vào: không tự ý rơi về Nhóm IV / Đăng ký môi trường khi thiếu "Công đoạn / Công nghệ / Nhiên liệu", không tự giả định lưu lượng 100 m³/ngày và không tự gán Cột B khi chưa tích xác nhận nguồn tiếp nhận. Cách thiết kế này ngăn chặn triệt để sai sót tư vấn do dùng giá trị ngầm định.',
  },
  {
    id: 'faq-3',
    question:
      'Khi nào khai báo vùng nhạy cảm môi trường mới thực sự làm nâng nhóm dự án (ví dụ từ Nhóm II lên Nhóm I)?',
    answer:
      'Việc chuyên viên kê khai vùng nhạy cảm trên biểu mẫu mới tạo bản ghi ở trạng thái "Chờ quản trị viên xác minh". Dự án chỉ được nâng nhóm chính thức trên máy chủ khi Quản trị viên vào thẻ "Dự án toàn hệ thống", kiểm tra tọa độ không gian PostGIS cùng số hiệu văn bản chứng cứ (đất rừng, đất lúa 2 vụ, vùng lõi bảo tồn) và nhấn "Xác minh hợp lệ".',
  },
  {
    id: 'faq-4',
    question:
      'Mẫu quan trắc có tất cả chỉ tiêu đã đo đều nằm dưới ngưỡng giới hạn nhưng vì sao vẫn không được tính là "Đạt"?',
    answer:
      'Nếu mẫu quan trắc còn khuyết bất kỳ chỉ tiêu bắt buộc nào của quy chuẩn đang chọn (trạng thái "Chưa đủ thông số bắt buộc") hoặc có chỉ tiêu lấy sai thời gian trung bình quy định như đo 24 giờ thay vì 1 giờ (báo "Sai chu kỳ đo", trạng thái mẫu "Cần rà soát thêm"), hệ thống sẽ tách riêng để yêu cầu bổ sung chứ không đếm gộp vào số mẫu Đạt trên Bảng điều khiển.',
  },
  {
    id: 'faq-5',
    question:
      'Văn bản mới từ trình đồng bộ dữ liệu pháp lý (Web Crawler) có tự chạy ngầm hay làm thay đổi ngay kết quả phân loại không?',
    answer:
      'Không. Trình đồng bộ văn bản chỉ chạy khi Quản trị viên chủ động nhấn "Chạy kiểm tra & cập nhật ngay" (không tự chạy lịch ngầm). Mọi văn bản mới tải về đều nằm ở trạng thái "Chờ kiểm duyệt" (ẩn khỏi thư viện công khai); đồng thời với các văn bản đã duyệt trước đó, hệ thống tuyệt đối không tự ghi đè điều khoản mà chỉ tạo Cảnh báo tác động và Đề xuất quy tắc chờ Quản trị viên xét duyệt.',
  },
  {
    id: 'faq-6',
    question:
      'Hệ thống xử lý việc chuyển giao thẩm quyền từ cấp huyện sang chính quyền địa phương 02 cấp (tỉnh – xã) từ 01/07/2025 như thế nào?',
    answer:
      'Động cơ xác định thẩm quyền dựa trên "Ngày áp dụng đánh giá" gắn với từng hồ sơ: mọi hồ sơ dự án lập mới hiện nay tự động áp dụng ngày hiện hành theo mô hình 02 cấp (Bộ NN&MT, UBND cấp tỉnh / Sở NN&MT và UBND cấp xã, không còn cấp huyện); còn các hồ sơ lịch sử tạo trước mốc 01/07/2025 khi mở lại từ ngăn "Dự án đã lưu" vẫn giữ nguyên ngày đánh giá gốc và thẩm quyền lịch sử tương ứng.',
  },
];
