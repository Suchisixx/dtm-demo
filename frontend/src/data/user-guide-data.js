// Cẩm nang hướng dẫn sử dụng toàn diện hệ thống ETC LegalHub cho Chuyên viên nghiệp vụ và Quản trị viên.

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
    caption: 'Đánh giá thông số nước & khí thải',
    icon: 'ti-flask-2',
  },
  {
    step: 6,
    sectionId: 'staff-dashboard',
    shortTitle: 'Theo dõi nhắc hạn',
    caption: 'Giám sát KPI & nghĩa vụ định kỳ',
    icon: 'ti-bell-ringing',
  },
]

export const ADMIN_WORKFLOW_STEPS = [
  {
    step: 1,
    sectionId: 'admin-crawler',
    shortTitle: 'Đồng bộ văn bản',
    caption: 'Quét tự động & bảo toàn bản gốc',
    icon: 'ti-refresh',
  },
  {
    step: 2,
    sectionId: 'admin-moderation',
    shortTitle: 'Kiểm duyệt 5 bước',
    caption: 'Thẩm định văn bản, quy tắc & QCVN',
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
    caption: 'Cập nhật ngưỡng & QCVN chuyển tiếp',
    icon: 'ti-adjustments-horizontal',
  },
  {
    step: 5,
    sectionId: 'admin-users-audit',
    shortTitle: 'Nhân sự & Nhật ký',
    caption: 'Phân quyền & truy vết kiểm toán',
    icon: 'ti-history',
  },
]

export const STAFF_GUIDE_SECTIONS = [
  {
    id: 'staff-overview',
    order: '01',
    icon: 'ti-user-check',
    moduleBadge: 'Tổng quan & Tài khoản',
    targetPage: 'laws',
    targetLabel: 'Mở Thư viện văn bản',
    title: 'Đăng nhập, phân quyền và nhận diện thanh trạng thái pháp lý',
    summary: 'Hiểu rõ phạm vi quyền của Chuyên viên, thanh Chuẩn pháp lý hiện hành và huy hiệu nhắc việc trên thanh bên.',
    steps: [
      {
        title: 'Đăng nhập phiên làm việc cá nhân',
        detail: 'Nhấn nút "Đăng nhập" ở góc trên bên phải và nhập tài khoản do Quản trị viên cấp. Các phân hệ tra cứu chung (Văn bản pháp lý, Tài liệu hướng dẫn) mở tự do; các phân hệ nghiệp vụ có biểu tượng ổ khóa yêu cầu đăng nhập để bảo mật hồ sơ dự án.',
      },
      {
        title: 'Kiểm tra huy hiệu Chuẩn pháp lý hiện hành trên thanh tiêu đề',
        detail: 'Góc trên màn hình luôn hiển thị chuẩn pháp lý đang áp dụng từ cơ sở dữ liệu (ví dụ: NĐ 48/2026 • 49/VBHN-BNNMT & 55/VBHN-BNNMT) giúp chuyên viên nắm ngay hệ quy chiếu pháp luật hiện hành trước khi tư vấn.',
      },
      {
        title: 'Theo dõi huy hiệu số đỏ tại mục Bảng điều khiển',
        detail: 'Con số màu đỏ cạnh mục "Bảng điều khiển" trên thanh điều hướng bên trái báo hiệu tổng số nghĩa vụ môi trường của các dự án do bạn phụ trách đang quá hạn hoặc sắp đến hạn nộp.',
      },
      {
        title: 'Phạm vi dữ liệu độc lập theo từng chuyên viên',
        detail: 'Tài khoản Chuyên viên chỉ xem, chỉnh sửa và xóa các dự án hoặc biên bản mẫu quan trắc do chính mình tạo lập, đảm bảo không chồng chéo hồ sơ giữa các nhóm tư vấn.',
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
    summary: 'Tìm kiếm nhanh trong 140 văn bản đã xác minh, lọc theo loại hình và tra cứu từng điều khoản, phụ lục ngay tại chỗ.',
    steps: [
      {
        title: 'Lọc nhanh theo nhóm văn bản quy phạm',
        detail: 'Sử dụng thanh thẻ phân loại (Luật, Nghị định, Văn bản hợp nhất, Thông tư, Quy chuẩn QCVN, Quyết định) kết hợp bộ lọc tình trạng hiệu lực để thu hẹp phạm vi tra cứu.',
      },
      {
        title: 'Tìm kiếm theo số hiệu hoặc từ khóa chuyên môn',
        detail: 'Gõ số hiệu (ví dụ: 72/2020/QH14, 49/VBHN-BNNMT, 09/2026/TT-BNNMT) hoặc từ khóa nghiệp vụ (đánh giá tác động môi trường, chất thải nguy hại, nước thải công nghiệp) vào ô tìm kiếm.',
      },
      {
        title: 'Xem chi tiết điều khoản trong hộp thoại trung tâm',
        detail: 'Nhấn vào thẻ văn bản để mở hộp thoại ở giữa màn hình mà không làm mất vị trí cuộn trang. Sử dụng ô tìm nhanh điều khoản bên trong hộp thoại để lọc tức thời Điều 28, Điều 35, Phụ lục II, Phụ lục III...',
      },
      {
        title: 'Đối chiếu toàn văn và tệp biểu mẫu gốc',
        detail: 'Khi cần tải tệp biểu mẫu đính kèm hoặc đối chiếu bản đăng công báo, nhấn nút "Mở văn bản gốc" ở góc phải hộp thoại.',
      },
    ],
    notes: [
      {
        tone: 'success',
        title: 'Chỉ hiển thị văn bản đã qua kiểm duyệt',
        text: 'Thư viện tra cứu công khai tự động loại bỏ các văn bản mới thu thập chưa được Quản trị viên thẩm định, giúp chuyên viên yên tâm không viện dẫn nhầm dự thảo hoặc văn bản hết hiệu lực.',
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
    summary: 'Quy trình chuẩn xác định Nhóm dự án (I, II, III, IV), thủ tục môi trường (ĐTM, GPMT, ĐKMT) và cấp thẩm quyền giải quyết.',
    steps: [
      {
        title: 'Chọn đúng ngành nghề và công đoạn sản xuất (nếu có)',
        detail: 'Tìm và chọn ngành nghề từ danh mục 39 ngành chuẩn hóa. Với các ngành có phân nhánh quy trình (như dệt nhuộm, chế biến thực phẩm, luyện kim, điện năng...), hệ thống sẽ hiển thị thêm ô "Công đoạn / Loại nhiên liệu" bắt buộc phải chọn để không áp nhầm bậc ngưỡng chung.',
      },
      {
        title: 'Nhập quy mô công suất theo đúng đơn vị định danh',
        detail: 'Nhập con số công suất thiết kế (lớn hơn hoặc bằng 0) theo đúng đơn vị hệ thống gợi ý bên cạnh ô nhập; kê khai bổ sung lưu lượng nước thải, khí thải và các đặc điểm dự án mở rộng, chất thải nguy hại hoặc trách nhiệm tái chế bao bì nếu có.',
      },
      {
        title: 'Kiểm tra Ngày đánh giá hồ sơ (xử lý chuyển tiếp thẩm quyền)',
        detail: 'Mặc định hệ thống lấy ngày hiện tại (áp dụng mô hình chính quyền địa phương 02 cấp tỉnh – xã từ 01/07/2025). Nếu cần tra cứu phục vụ rà soát hồ sơ lịch sử trước 01/07/2025, chọn lại ngày tương ứng để hệ thống đối chiếu đúng quy tắc và thẩm quyền thời kỳ đó.',
      },
      {
        title: 'Đọc kết quả phân loại, xem căn cứ pháp lý và lưu dự án',
        detail: 'Nhấn "Phân loại hồ sơ" để nhận kết quả 3 bước: (1) Nhóm dự án -> (2) Hồ sơ phải lập -> (3) Cơ quan tiếp nhận & thẩm định. Nhấn "Xem căn cứ pháp lý" để mở trực tiếp điều khoản/phụ lục viện dẫn, sau đó đặt tên và nhấn "Lưu dự án" để quản lý lâu dài.',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Cơ chế khóa an toàn khi thiếu thông tin hoặc chờ xác minh',
        text: 'Hệ thống tuyệt đối không tự gán mặc định Nhóm IV / Đăng ký môi trường khi thiếu công đoạn hoặc sai công suất. Nếu bậc ngưỡng đang gắn trạng thái "Cần xác minh pháp lý", kết quả sẽ hiển thị ở chế độ sơ bộ tham khảo và tạm khóa nút xuất báo cáo chính thức cho đến khi Quản trị viên phê duyệt quy tắc.',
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
    summary: 'Ghim tọa độ dự án, tự động nhận diện phường/xã hiện hành và phân tích khoảng cách tới khu bảo tồn, nguồn nước sinh hoạt.',
    steps: [
      {
        title: 'Chọn đơn vị hành chính hoặc ghim trực tiếp trên bản đồ',
        detail: 'Trong biểu mẫu Phân loại dự án, chọn Tỉnh/Thành phố và Phường/Xã (danh mục 34 tỉnh/thành và 3.321 đơn vị cấp xã hiện hành) để tải ranh giới, hoặc nhấp trực tiếp lên bản đồ thu nhỏ để hệ thống tự động xác định địa danh và tọa độ vĩ độ/kinh độ.',
      },
      {
        title: 'Đọc kết quả phân tích không gian tự động (PostGIS)',
        detail: 'Ngay khi có tọa độ, máy chủ đối chiếu hình học với các lớp Khu công nghiệp và Vùng nhạy cảm môi trường trong cơ sở dữ liệu để cảnh báo nếu vị trí dự án nằm trong đa giác bảo vệ hoặc bán kính ảnh hưởng.',
      },
      {
        title: 'Kê khai diện tích đất nhạy cảm và tài liệu chứng minh',
        detail: 'Nếu dự án có sử dụng đất rừng, chuyển đổi đất trồng lúa nước từ 02 vụ trở lên hoặc nằm gần khu bảo tồn, tích chọn tiêu chí tương ứng, nhập số diện tích (ha) và số hiệu văn bản chứng cứ trước khi lưu dự án để gửi Quản trị viên thẩm định.',
      },
      {
        title: 'Quan sát tổng thể trên phân hệ Bản đồ dự án toàn màn hình',
        detail: 'Mở mục "Bản đồ dự án" trên thanh bên để bật/tắt các lớp bản đồ nền (Giao thông, Vệ tinh, Sử dụng đất, Hành chính), lọc dự án theo Nhóm I–IV hoặc cấp thẩm quyền và nhấp vào từng điểm ghim để mở lại hồ sơ gốc.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Nguyên tắc nâng nhóm dự án do yếu tố nhạy cảm',
        text: 'Khai báo vùng nhạy cảm của chuyên viên được hệ thống ghi nhận ở trạng thái "Chờ xác minh". Dự án chỉ chính thức nâng nhóm (ví dụ từ Nhóm II lên Nhóm I, hoặc Nhóm III lên Nhóm II) sau khi Quản trị viên kiểm tra chứng cứ và phê duyệt xác minh trên máy chủ.',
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
    title: 'Đối chiếu kết quả quan trắc nước thải, khí thải với quy chuẩn QCVN',
    summary: 'Tự động chọn quy chuẩn áp dụng, dán nhanh phiếu kết quả thử nghiệm và kiểm tra từng chỉ tiêu vượt ngưỡng.',
    steps: [
      {
        title: 'Chọn dự án liên kết hoặc sử dụng bộ gợi ý QCVN tự động',
        detail: 'Chọn loại mẫu (Nước thải / Khí thải), ngành nghề và giai đoạn vận hành của cơ sở (mới đầu tư hay đang vận hành trong giai đoạn chuyển tiếp) để máy chủ gợi ý đúng quy chuẩn kỹ thuật quốc gia (QCVN 40:2025, QCVN 14:2025, QCVN 19:2009...).',
      },
      {
        title: 'Nhập đầy đủ Lưu lượng xả thải và Xác nhận nguồn tiếp nhận',
        detail: 'Với mẫu nước thải, bắt buộc nhập lưu lượng xả thải thực tế/thiết kế và tích xác nhận mục đích sử dụng nguồn nước tiếp nhận (có dùng cho cấp nước sinh hoạt hay không) để hệ thống xác định chính xác Cột A hay Cột B và hệ số lưu lượng.',
      },
      {
        title: 'Nhập thông số hoặc dùng công cụ "Dán nhanh kết quả phân tích"',
        detail: 'Bạn có thể nhập trực tiếp từng chỉ tiêu (hỗ trợ cả dấu chấm hoặc dấu phẩy thập phân, chu kỳ lấy mẫu 1 giờ / 24 giờ và khoảng pH cấp phép riêng trong GPMT) hoặc sao chép bảng số liệu từ tệp Excel/Word dán vào hộp thoại "Dán nhanh" để điền tự động.',
      },
      {
        title: 'Đối chiếu kết quả, lưu biên bản mẫu và kiểm tra tỷ lệ vượt ngưỡng',
        detail: 'Nhấn "Đánh giá mẫu" để xem bảng kết luận từng chỉ tiêu kèm phần trăm so với giới hạn quy định, sau đó nhấn "Lưu biên bản mẫu" để gắn vào hồ sơ dự án và tổng hợp lên Bảng điều khiển.',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Phân biệt rõ 5 trạng thái đánh giá mẫu quan trắc',
        text: 'Mẫu thiếu thông số bắt buộc sẽ nhận trạng thái "Chưa đủ thông số", mẫu lấy sai thời gian trung bình nhận "Sai lệch chu kỳ đo" — hệ thống tuyệt đối không tính các mẫu chưa hoàn chỉnh này vào nhóm mẫu "Đạt quy chuẩn".',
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
    summary: 'Theo dõi tổng quan tiến độ hồ sơ, tỷ lệ đạt QCVN và hoàn thành nghĩa vụ báo cáo để tự động sinh kỳ tiếp theo.',
    steps: [
      {
        title: 'Theo dõi các thẻ chỉ số KPI và biểu đồ phân bố',
        detail: 'Xem nhanh tổng số dự án theo Nhóm I–IV, tỷ lệ hồ sơ đã đủ điều kiện kết luận chính thức so với hồ sơ cần rà soát, và biểu đồ tỷ lệ mẫu quan trắc Đạt / Vượt ngưỡng / Chưa đủ thông số.',
      },
      {
        title: 'Đồng bộ danh mục nghĩa vụ mặc định cho dự án mới',
        detail: 'Khi dự án được lưu kết quả phân loại (ĐTM, GPMT hoặc ĐKMT), hệ thống tự động tạo các nghĩa vụ định kỳ tương ứng như Báo cáo công tác bảo vệ môi trường hằng năm và Quan trắc chất thải định kỳ.',
      },
      {
        title: 'Lọc các nghĩa vụ Quá hạn và Sắp đến hạn xử lý trước',
        detail: 'Sử dụng bộ lọc trạng thái trong bảng Nhắc hạn tuân thủ để ưu tiên xử lý các hạng mục có nhãn đỏ "Quá hạn" hoặc nhãn vàng "Sắp đến hạn" (trong vòng số ngày cảnh báo trước hạn nộp).',
      },
      {
        title: 'Đánh dấu hoàn thành và tự động tạo kỳ báo cáo kế tiếp',
        detail: 'Sau khi nộp báo cáo hoặc hoàn tất đợt quan trắc, nhấn nút "Hoàn thành" trên dòng nghĩa vụ và nhập ghi chú lưu vết. Với các nghĩa vụ lặp lại (Hàng quý, 6 tháng, Hàng năm), hệ thống tự động sinh ngay bản ghi nhắc hạn cho kỳ kế tiếp.',
      },
    ],
    notes: [
      {
        tone: 'success',
        title: 'Tự động quét nhắc hạn lúc 07:00 sáng hằng ngày',
        text: 'Bộ lập lịch chạy ngầm trên máy chủ tự động cập nhật lại mức độ cảnh báo của toàn bộ nghĩa vụ vào mỗi buổi sáng để huy hiệu thông báo luôn phản ánh đúng thực tế.',
      },
    ],
  },
]

export const ADMIN_GUIDE_SECTIONS = [
  {
    id: 'admin-crawler',
    order: '01',
    icon: 'ti-refresh',
    moduleBadge: 'Quản trị · Đồng bộ tự động',
    targetPage: 'admin',
    targetLabel: 'Mở Quản trị hệ thống',
    title: 'Vận hành trình thu thập văn bản pháp luật tự động (Web Crawler)',
    summary: 'Quét cập nhật văn bản mới từ nguồn pháp luật, kiểm soát lịch chạy định kỳ và bảo toàn dữ liệu đã xác minh.',
    steps: [
      {
        title: 'Truy cập phân hệ Quản trị hệ thống -> Thẻ Đồng bộ tự động',
        detail: 'Đăng nhập bằng tài khoản Quản trị viên, chọn mục "Quản trị hệ thống" ở thanh bên trái và chuyển sang trang con "Đồng bộ tự động (Web Crawler)".',
      },
      {
        title: 'Bật hoặc tắt chế độ tự động quét định kỳ hàng tháng',
        detail: 'Gạt công tắc cấu hình để cho phép hoặc tạm dừng tác vụ chạy ngầm định kỳ (mặc định kích hoạt vào ngày 01 hằng tháng). Mọi thao tác bật/tắt đều được ghi vào Nhật ký kiểm toán.',
      },
      {
        title: 'Kích hoạt quét đồng bộ thủ công khi có đợt ban hành văn bản mới',
        detail: 'Nhấn nút "Chạy quét cập nhật ngay" để hệ thống đọc sơ đồ trang nguồn, đối chiếu dấu thời gian cập nhật, bóc tách điều khoản và tự suy cơ quan ban hành. Hệ thống có khóa chống chạy chồng nếu đang có phiên quét khác diễn ra.',
      },
      {
        title: 'Kiểm tra kết quả tại bảng Lịch sử đồng bộ và chuyển sang Kiểm duyệt',
        detail: 'Xem thống kê số lượng văn bản mới đưa vào hàng đợi duyệt, số văn bản ghi nhận cập nhật và cảnh báo hết hiệu lực, sau đó mở thẻ "Kiểm duyệt dữ liệu pháp lý" để thẩm định.',
      },
    ],
    notes: [
      {
        tone: 'success',
        title: 'Chốt chặn bảo toàn tuyệt đối văn bản đã phê duyệt',
        text: 'Văn bản mới thu thập luôn nằm ở trạng thái "Chờ kiểm duyệt" (ẩn khỏi thư viện công khai). Nếu trang nguồn thay đổi đối với một văn bản đã được Quản trị viên phê duyệt trước đó, hệ thống tuyệt đối không tự ý ghi đè xóa điều khoản gốc mà chuyển thành Cảnh báo tác động và Đề xuất rà soát.',
      },
    ],
  },
  {
    id: 'admin-moderation',
    order: '02',
    icon: 'ti-shield-check',
    moduleBadge: 'Quản trị · Kiểm duyệt 5 bước',
    targetPage: 'admin',
    targetLabel: 'Mở Không gian kiểm duyệt',
    title: 'Thẩm định hàng đợi Kiểm duyệt văn bản, quy tắc phân loại và QCVN',
    summary: 'Quy trình thẩm định 2 cột kèm Danh mục kiểm tra 5 bước trước khi công bố dữ liệu pháp lý vào động cơ suy diễn.',
    steps: [
      {
        title: 'Theo dõi thẻ Cần xử lý trong Không gian kiểm duyệt dữ liệu pháp lý',
        detail: 'Tại mục "Kiểm duyệt dữ liệu pháp lý", xem các thẻ thống kê tổng số mục đang chờ duyệt chia theo 3 nhóm: Văn bản pháp luật, Quy tắc / Đề xuất phân loại, và Quy chuẩn QCVN, cùng các Cảnh báo tác động đang mở.',
      },
      {
        title: 'Mở hộp thoại thẩm định chi tiết 2 cột',
        detail: 'Nhấn "Thẩm định" vào một mục trong danh sách để mở cửa sổ đối chiếu: cột bên trái hiển thị toàn bộ thông tin nguồn, điều khoản trích xuất hoặc bảng thông số QCVN; cột bên phải là khu vực kiểm tra và ra quyết định.',
      },
      {
        title: 'Thực hiện và lưu Danh mục kiểm tra xác minh 5 bước',
        detail: 'Đối chiếu văn bản gốc (số hiệu, ngày hiệu lực, đơn vị đo, toán tử so sánh ngưỡng, điều khoản chuyển tiếp) và tích lần lượt 5 tiêu chí kiểm tra. Trạng thái tích chọn được lưu thật vào PostgreSQL để phục vụ bàn giao giữa các ca rà soát.',
      },
      {
        title: 'Ra quyết định Phê duyệt, Yêu cầu bổ sung hoặc Từ chối kèm lý do',
        detail: 'Nhập căn cứ pháp lý chuẩn, ngày bắt đầu hiệu lực và ghi chú thẩm định rồi chọn quyết định. Khi bấm "Phê duyệt", quy tắc/văn bản lập tức có hiệu lực chính thức và tự động lưu một bản chụp vào thẻ "Phiên bản quy tắc".',
      },
    ],
    notes: [
      {
        tone: 'warn',
        title: 'Xử lý dứt điểm Cảnh báo tác động văn bản',
        text: 'Khi một Nghị định hoặc Thông tư gốc sửa đổi/hết hiệu lực, hệ thống tự liệt kê các ngành nghề và bảng QCVN bị ảnh hưởng trong danh sách Cảnh báo tác động. Quản trị viên cần rà soát cập nhật ngưỡng mới rồi đánh dấu "Đã xử lý" kèm ghi chú.',
      },
    ],
  },
  {
    id: 'admin-sensitive',
    order: '03',
    icon: 'ti-map-pin-check',
    moduleBadge: 'Quản trị · Xác minh dự án',
    targetPage: 'admin',
    targetLabel: 'Mở Quản lý dự án toàn cục',
    title: 'Xác minh yếu tố nhạy cảm môi trường và phê duyệt nâng nhóm dự án',
    summary: 'Thẩm định chứng cứ diện tích rừng, đất lúa 2 vụ và ranh giới bảo tồn để hợp thức hóa kết luận nâng nhóm.',
    steps: [
      {
        title: 'Rà soát danh sách dự án có khai báo yếu tố nhạy cảm',
        detail: 'Trong trang Quản trị dự án (hoặc khi mở chi tiết hồ sơ dự án của chuyên viên), nhận diện các dự án đang gắn nhãn "Chờ xác minh yếu tố nhạy cảm".',
      },
      {
        title: 'Đối chiếu vị trí bản đồ PostGIS và tài liệu chứng cứ kê khai',
        detail: 'Kiểm tra kết quả giao cắt không gian với các vùng bảo tồn/nguồn nước sinh hoạt trên bản đồ, đồng thời rà soát số liệu diện tích chuyển đổi đất lúa 2 vụ, đất rừng và số hiệu văn bản chấp thuận do chuyên viên đính kèm.',
      },
      {
        title: 'Cập nhật quyết định Xác minh hợp lệ hoặc Từ chối xác minh',
        detail: 'Nhập mã văn bản chứng cứ đã thẩm tra và ghi chú thẩm định rồi chọn "Xác minh hợp lệ" (hoặc "Từ chối" nếu dự án không nằm trong vùng lõi nhạy cảm / chưa tới ngưỡng diện tích phải nâng nhóm).',
      },
      {
        title: 'Hệ thống tự động tính toán lại kết quả phân loại trên máy chủ',
        detail: 'Ngay sau khi lưu quyết định xác minh, máy chủ tự động chạy lại động cơ phân loại 3 bước cho dự án đó để nâng nhóm chính thức (nếu đủ điều kiện) và mở khóa xuất báo cáo kết luận.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Tự động đặt lại trạng thái nếu chuyên viên sửa lại tọa độ/quy mô',
        text: 'Nếu sau khi đã được duyệt mà chuyên viên chỉnh sửa lại tọa độ vị trí hoặc thông số nhạy cảm của dự án, hệ thống sẽ tự động đưa hồ sơ về lại trạng thái "Chờ xác minh" để đảm bảo tính toàn vẹn pháp lý.',
      },
    ],
  },
  {
    id: 'admin-catalog',
    order: '04',
    icon: 'ti-adjustments-horizontal',
    moduleBadge: 'Quản trị · Danh mục quy tắc',
    targetPage: 'admin',
    targetLabel: 'Mở Công cụ quy tắc',
    title: 'Cập nhật ngưỡng công suất phân loại và nạp bảng QCVN chuyển tiếp',
    summary: 'Điều chỉnh bậc ngưỡng theo từng thời kỳ hiệu lực và bổ sung quy chuẩn thế hệ cũ cho cơ sở đang vận hành.',
    steps: [
      {
        title: 'Bật Công cụ quản trị quy tắc nâng cao khi cần tạo đề xuất mới',
        detail: 'Trong khu vực Kiểm duyệt dữ liệu pháp lý, sử dụng công cụ tạo đề xuất chỉnh sửa ngưỡng phân loại cho từng ngành nghề, công đoạn sản xuất, toán tử so sánh (>= hoặc >), nhóm dự án và cấp thẩm quyền.',
      },
      {
        title: 'Thiết lập khoảng ngày hiệu lực để giữ lịch sử pháp lý',
        detail: 'Khai báo rõ "Hiệu lực từ ngày" và "Hiệu lực đến ngày" (nếu văn bản hết hiệu lực) để hệ thống vừa áp dụng quy tắc mới cho hồ sơ hiện tại, vừa tra cứu đúng quy tắc lịch sử cho các hồ sơ nộp trước thời điểm sửa đổi.',
      },
      {
        title: 'Nạp bổ sung bảng giới hạn QCVN giai đoạn chuyển tiếp',
        detail: 'Đối với các cơ sở đang vận hành được phép tiếp tục áp dụng QCVN 40:2011/BTNMT hoặc QCVN 14:2008/BTNMT theo lộ trình chuyển tiếp, sử dụng biểu mẫu nạp bảng QCVN chuyển tiếp để cung cấp đủ giới hạn Cột A/B vào cơ sở dữ liệu.',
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
    moduleBadge: 'Quản trị · Nhân sự & Kiểm toán',
    targetPage: 'admin',
    targetLabel: 'Mở Quản trị nhân sự & Nhật ký',
    title: 'Quản lý tài khoản nhân sự, phân quyền và tra cứu Nhật ký kiểm toán',
    summary: 'Cấp phát tài khoản Chuyên viên / Quản trị viên và truy vết đầy đủ mọi thao tác nghiệp vụ trên toàn hệ thống.',
    steps: [
      {
        title: 'Tạo mới tài khoản và gán đúng vai trò (Chuyên viên / Quản trị viên)',
        detail: 'Mở thẻ "Quản lý người dùng", nhập tên đăng nhập duy nhất, họ và tên, mật khẩu khởi tạo (được băm bảo mật một chiều) và chọn vai trò phù hợp. Chỉ cấp quyền Quản trị viên cho cán bộ phụ trách phê duyệt pháp lý.',
      },
      {
        title: 'Cập nhật thông tin hoặc đặt lại mật khẩu khi nhân sự yêu cầu',
        detail: 'Nhấn nút "Sửa" trên dòng nhân sự để cập nhật họ tên, thay đổi vai trò hoặc nhập mật khẩu mới (nếu để trống ô mật khẩu khi sửa, hệ thống sẽ giữ nguyên mật khẩu hiện tại của người dùng).',
      },
      {
        title: 'Tra cứu Nhật ký kiểm toán hợp nhất theo danh mục và từ khóa',
        detail: 'Mở thẻ "Nhật ký kiểm toán" để xem dòng thời gian hợp nhất gồm cả thao tác người dùng, quyết định kiểm duyệt quy tắc và lịch sử quét văn bản tự động; lọc nhanh theo nhóm Hệ thống, Pháp lý hoặc Hồ sơ dự án.',
      },
      {
        title: 'Xem chi tiết dữ liệu trước và sau mỗi thay đổi quan trọng',
        detail: 'Mỗi bản ghi kiểm toán lưu rõ người thực hiện, địa chỉ mạng, thời điểm chính xác và tóm tắt tiếng Việt dễ đọc của dữ liệu trước – sau khi phê duyệt hoặc chỉnh sửa.',
      },
    ],
    notes: [
      {
        tone: 'info',
        title: 'Bảo vệ tài khoản quản trị đang đăng nhập',
        text: 'Hệ thống tự động chặn thao tác tự xóa chính tài khoản Quản trị viên đang trong phiên làm việc để tránh mất quyền quản trị hệ thống ngoài ý muốn.',
      },
    ],
  },
]

export const GUIDE_FAQS = [
  {
    id: 'faq-1',
    question: 'Vì sao kết quả phân loại dự án hiện nhãn "Cần xác minh pháp lý" và khóa nút xuất báo cáo chính thức?',
    answer: 'Theo nguyên tắc an toàn pháp lý của hệ thống, bất kỳ ngành nghề, bậc ngưỡng công suất hoặc khai báo vùng nhạy cảm nào chưa được Quản trị viên hoàn tất thẩm định 5 bước đều chỉ trả về "Kết quả sơ bộ tham khảo". Sau khi Quản trị viên kiểm tra đối chiếu phụ lục gốc và nhấn Phê duyệt trong Không gian kiểm duyệt, các hồ sơ thuộc bậc ngưỡng đó sẽ tự động mở khóa kết luận chính thức.',
  },
  {
    id: 'faq-2',
    question: 'Vì sao khi để trống công đoạn sản xuất hoặc lưu lượng nước thải, hệ thống không tự chọn giá trị mặc định?',
    answer: 'Hệ thống áp dụng cơ chế chặn an toàn khi thiếu dữ liệu đầu vào: không tự ý rơi về Nhóm IV / Đăng ký môi trường khi thiếu công đoạn, không tự giả định lưu lượng 100 m³/ngày và không tự gán Cột B khi chưa xác nhận nguồn nước tiếp nhận. Cách thiết kế này ngăn chặn triệt để sai sót tư vấn do dùng giá trị ngầm định.',
  },
  {
    id: 'faq-3',
    question: 'Khi nào tích chọn vùng nhạy cảm môi trường mới thực sự làm nâng nhóm dự án (ví dụ từ Nhóm II lên Nhóm I)?',
    answer: 'Việc chuyên viên tích chọn cờ vùng nhạy cảm trên biểu mẫu chỉ mới là bước khai báo ban đầu. Dự án chỉ được nâng nhóm chính thức trên máy chủ khi Quản trị viên đã kiểm tra tọa độ không gian PostGIS, đối chiếu văn bản chứng cứ (như diện tích chuyển mục đích đất lúa 2 vụ, đất rừng hoặc vị trí vùng lõi bảo tồn) và bấm xác nhận hợp lệ.',
  },
  {
    id: 'faq-4',
    question: 'Mẫu quan trắc có tất cả chỉ tiêu đã đo đều nằm dưới ngưỡng giới hạn nhưng vì sao vẫn không được tính là "Đạt"?',
    answer: 'Nếu biên bản mẫu còn khuyết bất kỳ thông số bắt buộc nào của quy chuẩn đang chọn (trạng thái "Chưa đủ thông số") hoặc có chỉ tiêu lấy sai thời gian trung bình quy định như đo 24 giờ thay vì 1 giờ (trạng thái "Sai lệch chu kỳ đo"), hệ thống sẽ tách riêng để yêu cầu bổ sung chứ không đếm gộp vào số mẫu Đạt trên Bảng điều khiển.',
  },
  {
    id: 'faq-5',
    question: 'Văn bản mới do trình thu thập tự động (Web Crawler) tải về có làm thay đổi ngay kết quả phân loại đang chạy không?',
    answer: 'Không. Mọi văn bản mới từ trình thu thập đều được đưa vào hàng đợi "Chờ kiểm duyệt" và ẩn khỏi thư viện công khai; đồng thời với các văn bản đã duyệt trước đó, trình thu thập tuyệt đối không tự ghi đè điều khoản mà chỉ tạo Cảnh báo tác động và Đề xuất quy tắc chờ Quản trị viên xét duyệt.',
  },
  {
    id: 'faq-6',
    question: 'Hệ thống xử lý sự thay đổi thẩm quyền từ cấp huyện sang chính quyền địa phương 02 cấp (tỉnh – xã) từ 01/07/2025 như thế nào?',
    answer: 'Động cơ xác định thẩm quyền tự động dựa vào "Ngày đánh giá hồ sơ": mọi hồ sơ từ ngày 01/07/2025 trở đi áp dụng mô hình 02 cấp (Bộ NN&MT, UBND cấp tỉnh / Sở NN&MT và UBND cấp xã, không còn cấp huyện); nếu chuyên viên chọn ngày đánh giá trước 01/07/2025 để rà soát hồ sơ cũ, hệ thống tự động tra cứu thẩm quyền lịch sử tương ứng.',
  },
]
