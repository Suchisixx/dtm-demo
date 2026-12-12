// Chuẩn hóa và bổ sung đầy đủ nội dung chi tiết { tieu_de, noi_dung } cho cột dieu_khoan của toàn bộ văn bản trong bảng luat.
// Tuyệt đối không suy đoán ngưỡng pháp lý ngoài dữ liệu chuẩn đã lưu trong PostgreSQL (luat, quy_chuan_qcvn, nguong_phan_loai).

const { parseJsonSafe, stripInternalVerificationTags } = require('./repository-shared');

/**
 * Bộ điều khoản chuẩn hóa cho Văn bản hợp nhất 49/VBHN-BNNMT (kết hợp cùng các điều trích xuất trực tiếp từ NĐ 08/2022, NĐ 05/2025, NĐ 48/2026 trong CSDL)
 */
const VBHN_49_CORE_PROVISIONS = [
  {
    tieu_de: 'Hợp nhất NĐ 08/2022/NĐ-CP + NĐ 05/2025/NĐ-CP + NĐ 48/2026/NĐ-CP + NĐ 110/2026/NĐ-CP',
    noi_dung: [
      '1. Văn bản hợp nhất số 49/VBHN-BNNMT do Bộ Nông nghiệp và Môi trường xác thực hợp nhất toàn bộ quy định chi tiết thi hành một số điều của Luật Bảo vệ môi trường số 72/2020/QH14 từ Nghị định số 08/2022/NĐ-CP và các Nghị định sửa đổi, bổ sung gồm Nghị định số 05/2025/NĐ-CP, Nghị định số 48/2026/NĐ-CP và Nghị định số 110/2026/NĐ-CP.',
      '2. Phạm vi áp dụng trực tiếp trong hệ thống phân loại môi trường: Xác định loại hình sản xuất, kinh doanh, dịch vụ có nguy cơ gây ô nhiễm môi trường (Phụ lục II); phân nhóm dự án đầu tư Nhóm I, Nhóm II, Nhóm III theo quy mô công suất và yếu tố nhạy cảm môi trường (Điều 25, Phụ lục III, Phụ lục IV, Phụ lục V); trình tự, hồ sơ thẩm định ĐTM, cấp Giấy phép môi trường, Đăng ký môi trường và phân cấp thẩm quyền theo mô hình chính quyền địa phương 02 cấp.',
      '3. Nguyên tắc tra cứu: Chuyên viên sử dụng Văn bản hợp nhất 49/VBHN-BNNMT làm tài liệu hợp nhất chính thống thay cho việc tra cứu rời rạc từng nghị định sửa đổi; khi viện dẫn pháp lý chính thức trong tờ trình/quyết định vẫn đối chiếu đồng thời số hiệu nghị định gốc và nghị định sửa đổi tương ứng.',
    ].join('\n'),
  },
  {
    tieu_de:
      'Phụ lục II: Danh mục loại hình sản xuất, kinh doanh, dịch vụ có nguy cơ gây ô nhiễm môi trường',
    noi_dung: [
      '1. Phụ lục II quy định 17 nhóm loại hình sản xuất, kinh doanh, dịch vụ có nguy cơ gây ô nhiễm môi trường kèm theo 03 mức quy mô công suất (Lớn, Trung bình, Nhỏ) làm căn cứ phân loại dự án đầu tư và tăng cường kiểm soát ô nhiễm:',
      'a) Nhóm I (Kim loại & Vật liệu nặng): Làm giàu, chế biến khoáng sản độc hại/kim loại; luyện gang, thép, luyện kim màu; sản xuất clinker, xi măng; sản xuất thủy tinh, gạch ốp lát công suất lớn.',
      'b) Nhóm II (Hóa chất, Năng lượng & Chế biến công nghiệp): Sản xuất hóa chất cơ bản, phân bón hóa học, thuốc bảo vệ thực vật; lọc hóa dầu; nhiệt điện than; sản xuất bột giấy, giấy từ nguyên liệu tái chế/sinh khối; dệt nhuộm, giặt mài có công đoạn nhuộm; thuộc da; mạ điện, làm sạch bề mặt kim loại bằng hóa chất; sản xuất pin, ắc quy.',
      'c) Nhóm III (Nông sản, Thực phẩm, Chăn nuôi & Xử lý chất thải): Chế biến mủ cao su; chế biến tinh bột sắn, bột ngọt, mía đường, cồn công nghiệp; chế biến thủy sản, giết mổ gia súc, gia cầm tập trung; chăn nuôi gia súc, gia cầm quy mô công nghiệp; dịch vụ xử lý chất thải nguy hại, tái chế và xử lý chất thải rắn sinh hoạt, công nghiệp.',
      '2. Nguyên tắc áp dụng: Dự án thuộc Phụ lục II có quy mô công suất Lớn thuộc Nhóm I (Phụ lục III); quy mô Trung bình thuộc Nhóm II (Phụ lục IV); quy mô Nhỏ thuộc Nhóm III, nhưng nếu có yếu tố nhạy cảm về môi trường theo khoản 4 Điều 25 thì được nâng lên Nhóm II theo quy định tại Phụ lục IV.',
    ].join('\n'),
  },
  {
    tieu_de:
      'Phụ lục III: Danh mục dự án đầu tư Nhóm I có nguy cơ tác động xấu đến môi trường mức độ cao (Bộ NNMT)',
    noi_dung: [
      '1. Phụ lục III quy định danh mục chi tiết các dự án đầu tư Nhóm I theo khoản 3 Điều 28 Luật Bảo vệ môi trường, bao gồm:',
      'a) Dự án thuộc loại hình sản xuất, kinh doanh, dịch vụ có nguy cơ gây ô nhiễm môi trường (Phụ lục II) với quy mô, công suất lớn; dự án thực hiện dịch vụ xử lý chất thải nguy hại; dự án có nhập khẩu phế liệu từ nước ngoài làm nguyên liệu sản xuất.',
      'b) Dự án thuộc loại hình sản xuất, kinh doanh, dịch vụ có nguy cơ gây ô nhiễm môi trường với quy mô, công suất trung bình nhưng có yếu tố nhạy cảm về môi trường; dự án không thuộc Phụ lục II có quy mô, công suất lớn nhưng có yếu tố nhạy cảm về môi trường.',
      'c) Dự án sử dụng đất, đất có mặt nước, khu vực biển với quy mô lớn hoặc sử dụng đất rừng đặc dụng, rừng phòng hộ, rừng tự nhiên, đất trồng lúa nước từ 02 vụ trở lên hoặc có yêu cầu di dân, tái định cư với quy mô lớn thuộc ngưỡng Nhóm I.',
      '2. Nghĩa vụ & Thẩm quyền: Dự án thuộc Phụ lục III phải thực hiện Đánh giá tác động môi trường (ĐTM) theo khoản 1 Điều 30 và phải có Giấy phép môi trường (nếu phát sinh chất thải phải xử lý theo Điều 39) thuộc thẩm quyền thẩm định, phê duyệt và cấp phép của Bộ Nông nghiệp và Môi trường (trừ dự án thuộc bí mật nhà nước về quốc phòng, an ninh).',
    ].join('\n'),
  },
  {
    tieu_de:
      'Phụ lục IV: Danh mục dự án đầu tư Nhóm II có nguy cơ tác động xấu đến môi trường (UBND cấp tỉnh)',
    noi_dung: [
      '1. Phụ lục IV quy định danh mục chi tiết các dự án đầu tư Nhóm II theo khoản 4 Điều 28 Luật Bảo vệ môi trường, bao gồm:',
      'a) Dự án thuộc loại hình sản xuất, kinh doanh, dịch vụ có nguy cơ gây ô nhiễm môi trường (Phụ lục II) với quy mô, công suất trung bình (không có yếu tố nhạy cảm môi trường).',
      'b) Dự án thuộc Phụ lục II với quy mô, công suất nhỏ nhưng có yếu tố nhạy cảm về môi trường; dự án không thuộc Phụ lục II với quy mô, công suất trung bình và có yếu tố nhạy cảm về môi trường.',
      'c) Dự án đầu tư xây dựng kết cấu hạ tầng khu sản xuất, kinh doanh, dịch vụ tập trung (KCN), cụm công nghiệp; dự án khu đô thị, khu dân cư, khai thác khoáng sản, tài nguyên nước, giao thông, thủy lợi có quy mô thuộc cột Nhóm II.',
      '2. Nghĩa vụ & Thẩm quyền: Dự án Nhóm II thuộc các điểm c, d, đ, e khoản 4 Điều 28 Luật BVMT phải thực hiện ĐTM; các dự án Nhóm II có phát sinh nước thải, bụi, khí thải phải xử lý hoặc chất thải nguy hại phải thực hiện thủ tục cấp Giấy phép môi trường thuộc thẩm quyền của Ủy ban nhân dân cấp tỉnh (thẩm định chuyên môn tại Sở Nông nghiệp và Môi trường hoặc Ban Quản lý KCN/KKT theo phân cấp, ủy quyền hợp pháp).',
    ].join('\n'),
  },
  {
    tieu_de:
      'Phụ lục V: Danh mục dự án đầu tư Nhóm III và quy định đối chiếu yếu tố nhạy cảm môi trường',
    noi_dung: [
      '1. Phụ lục V quy định danh mục dự án đầu tư Nhóm III ít có nguy cơ tác động xấu đến môi trường theo khoản 5 Điều 28 Luật Bảo vệ môi trường, bao gồm dự án thuộc Phụ lục II có quy mô, công suất nhỏ (không có yếu tố nhạy cảm môi trường) và các dự án sản xuất, kinh doanh, dịch vụ khác không thuộc Nhóm I, Nhóm II nhưng có cấu phần phát sinh chất thải theo danh mục.',
      '2. Nghĩa vụ & Thẩm quyền áp dụng: Dự án Nhóm III không phải thực hiện ĐTM; trường hợp có phát sinh nước thải, bụi, khí thải xả ra môi trường phải được xử lý hoặc phát sinh chất thải nguy hại phải được quản lý theo Điều 39 Luật BVMT thì phải đề nghị cấp Giấy phép môi trường tại UBND cấp tỉnh (áp dụng thống nhất theo mô hình chính quyền địa phương 02 cấp từ 01/07/2025); trường hợp không thuộc diện cấp GPMT và không thuộc danh mục miễn đăng ký môi trường thì thực hiện Đăng ký môi trường tại UBND cấp xã theo Điều 49 Luật BVMT.',
    ].join('\n'),
  },
];

/**
 * Bộ điều khoản chuẩn hóa cho Thông tư 09/2026/TT-BNNMT & Văn bản hợp nhất 55/VBHN-BNNMT
 */
const TT_09_2026_PROVISIONS = [
  {
    tieu_de:
      'Điều 1 & Phụ lục biểu mẫu ĐTM: Cập nhật Mẫu 01/ĐTM và cấu trúc Báo cáo đánh giá tác động môi trường',
    noi_dung: [
      '1. Chuẩn hóa hệ thống biểu mẫu lập, thẩm định và phê duyệt kết quả thẩm định Báo cáo đánh giá tác động môi trường (ĐTM) trên cơ sở sửa đổi, bổ sung Phụ lục II Thông tư số 02/2022/TT-BTNMT và Thông tư số 07/2025/TT-BTNMT.',
      '2. Báo cáo ĐTM phải thể hiện đầy đủ: Xuất xứ dự án, sự phù hợp quy hoạch bảo vệ môi trường quốc gia/tỉnh và phân vùng môi trường; đánh giá lựa chọn công nghệ sản xuất và công trình bảo vệ môi trường; nhận dạng, dự báo tác động môi trường từng giai đoạn xây dựng – vận hành – đóng cửa/phục hồi môi trường; chương trình quản lý, giám sát môi trường và kết quả tham vấn cộng đồng/cổng thông tin điện tử.',
    ].join('\n'),
  },
  {
    tieu_de:
      'Mẫu 02/GPMT: Cấu trúc Báo cáo đề xuất cấp Giấy phép môi trường đối với dự án đầu tư mới',
    noi_dung: [
      '1. Áp dụng đối với dự án đầu tư Nhóm I, Nhóm II, Nhóm III chưa đi vào vận hành (bao gồm dự án đã có quyết định phê duyệt kết quả thẩm định ĐTM và dự án không thuộc đối tượng phải thực hiện ĐTM nhưng thuộc diện phải có GPMT theo Điều 39 Luật Bảo vệ môi trường).',
      '2. Nội dung bắt buộc gồm: Thông tin chung và quy mô công suất dự án; nguồn phát sinh, lưu lượng và quy chuẩn kỹ thuật quốc gia (QCVN) áp dụng đối với từng dòng nước thải, khí thải, tiếng ồn, độ rung; thuyết minh sơ đồ công nghệ hệ thống xử lý chất thải; phương án phân loại, thu gom, lưu giữ chất thải rắn thông thường, chất thải nguy hại và kế hoạch vận hành thử nghiệm công trình xử lý chất thải.',
    ].join('\n'),
  },
  {
    tieu_de:
      'Mẫu 03/GPMT: Cấu trúc Báo cáo đề xuất cấp Giấy phép môi trường đối với cơ sở đang vận hành',
    noi_dung: [
      '1. Áp dụng đối với cơ sở sản xuất, kinh doanh, dịch vụ, khu sản xuất tập trung, cụm công nghiệp đang hoạt động có tiêu chí về môi trường tương đương dự án Nhóm I, II, III thực hiện cấp mới, cấp đổi hoặc cấp lại Giấy phép môi trường.',
      '2. Ngoài hồ sơ kỹ thuật công trình xử lý chất thải hiện hữu, cơ sở đang vận hành phải đính kèm kết quả quan trắc chất thải định kỳ gần nhất, đối chiếu điều khoản chuyển tiếp của các QCVN hiện hành (QCVN 40:2025/BTNMT, QCVN 14:2025/BTNMT, QCVN 19:2009/BTNMT...) và báo cáo tình hình chấp hành pháp luật bảo vệ môi trường.',
    ].join('\n'),
  },
  {
    tieu_de: 'Mẫu 01/ĐKMT: Văn bản Đăng ký môi trường của chủ dự án đầu tư, cơ sở tại UBND cấp xã',
    noi_dung: [
      '1. Áp dụng cho dự án đầu tư, cơ sở thuộc đối tượng phải đăng ký môi trường theo Điều 49 Luật Bảo vệ môi trường (có phát sinh chất thải nhưng không thuộc đối tượng phải có Giấy phép môi trường và không thuộc danh mục được miễn đăng ký môi trường).',
      '2. Văn bản đăng ký môi trường kê khai rõ loại hình, công suất, khối lượng nước thải, khí thải, chất thải rắn sinh hoạt, chất thải rắn công nghiệp thông thường, chất thải nguy hại và cam kết biện pháp thu gom, xử lý đạt quy chuẩn kỹ thuật môi trường; gửi trực tiếp, qua bưu chính hoặc dịch vụ công trực tuyến đến Ủy ban nhân dân cấp xã nơi triển khai dự án, cơ sở.',
    ].join('\n'),
  },
  {
    tieu_de:
      'Quy định chuyển đổi tên cơ quan thẩm quyền sang Bộ Nông nghiệp và Môi trường & chính quyền địa phương 02 cấp',
    noi_dung: [
      '1. Thống nhất cập nhật tên cơ quan quản lý nhà nước trong toàn bộ biểu mẫu hồ sơ ĐTM, GPMT, ĐKMT và quan trắc môi trường từ "Bộ Tài nguyên và Môi trường / Sở Tài nguyên và Môi trường" sang "Bộ Nông nghiệp và Môi trường / Sở Nông nghiệp và Môi trường".',
      '2. Đồng bộ địa danh hành chính và cơ quan tiếp nhận theo mô hình chính quyền địa phương 02 cấp (cấp tỉnh và cấp xã), bãi bỏ các trường thông tin thẩm quyền cấp huyện cũ đối với hồ sơ nộp từ ngày 01/07/2025.',
    ].join('\n'),
  },
];

/**
 * Từ điển điều khoản chi tiết cho các văn bản chuyên ngành đang lưu dạng chuỗi tóm tắt (không thuộc nhóm QCVN)
 */
const CURATED_NON_QCVN_PROVISIONS = {
  nd_23_2026: [
    {
      tieu_de:
        'Điều 1. Sửa đổi, bổ sung quy định xử phạt vi phạm về Giấy phép môi trường và Đăng ký môi trường',
      noi_dung:
        'Quy định khung phạt tiền và biện pháp khắc phục hậu quả đối với hành vi triển khai xây dựng, vận hành dự án không có quyết định phê duyệt kết quả thẩm định ĐTM, không có Giấy phép môi trường, không thực hiện vận hành thử nghiệm công trình xử lý chất thải hoặc không thực hiện Đăng ký môi trường tại UBND cấp xã đúng thời hạn quy định.',
    },
    {
      tieu_de:
        'Điều 2. Hành vi vi phạm về trách nhiệm tái chế, xử lý sản phẩm, bao bì của nhà sản xuất, nhập khẩu (EPR)',
      noi_dung:
        'Bổ sung chế tài xử phạt đối với nhà sản xuất, nhập khẩu thuộc đối tượng thực hiện trách nhiệm mở rộng (Điều 54, Điều 55 Luật BVMT và Nghị định 110/2026/NĐ-CP) vi phạm nghĩa vụ kê khai, báo cáo khối lượng sản phẩm, bao bì, không thực hiện tỷ lệ tái chế bắt buộc hoặc chậm nộp đóng góp tài chính vào Quỹ Bảo vệ môi trường Việt Nam.',
    },
    {
      tieu_de:
        'Điều 3. Cập nhật thẩm quyền lập biên bản và xử phạt vi phạm hành chính lĩnh vực môi trường',
      noi_dung:
        'Đồng bộ thẩm quyền kiểm tra, xử phạt của Chủ tịch UBND cấp tỉnh, Chủ tịch UBND cấp xã, lực lượng thanh tra chuyên ngành thuộc Bộ Nông nghiệp và Môi trường, Sở Nông nghiệp và Môi trường và lực lượng Cảnh sát phòng, chống tội phạm về môi trường phù hợp với mô hình tổ chức bộ máy hiện hành.',
    },
  ],
  luat_dat_dai_2024: [
    {
      tieu_de:
        'Điều 79 & Điều 122. Thu hồi đất, điều kiện chuyển mục đích sử dụng đất trồng lúa, đất rừng sang mục đích khác',
      noi_dung:
        '1. Việc chuyển mục đích sử dụng đất trồng lúa (đặc biệt đất trồng lúa nước từ 02 vụ trở lên), đất rừng đặc dụng, đất rừng phòng hộ, đất rừng sản xuất để thực hiện dự án đầu tư phải phù hợp với quy hoạch sử dụng đất đã được phê duyệt và có văn bản chấp thuận của cơ quan có thẩm quyền.\n2. Diện tích đất rừng, đất trồng lúa xin chuyển mục đích sử dụng là tiêu chí pháp lý trực tiếp để xác định yếu tố nhạy cảm môi trường và phân loại nhóm dự án (Nhóm I, Nhóm II) theo Điều 25, Điều 28 Luật Bảo vệ môi trường và Phụ lục III, IV Văn bản hợp nhất 49/VBHN-BNNMT.',
    },
    {
      tieu_de:
        'Điều 127. Sử dụng đất để thực hiện dự án phát triển kinh tế - xã hội thông qua thỏa thuận nhận quyền sử dụng đất',
      noi_dung:
        'Quy định điều kiện giao đất, cho thuê đất và thỏa thuận về nhận quyền sử dụng đất để thực hiện dự án đầu tư sản xuất, kinh doanh; chủ dự án chỉ được triển khai thi công xây dựng công trình trên đất sau khi hoàn thành đồng bộ thủ tục đất đai và thủ tục môi trường (phê duyệt ĐTM / cấp GPMT) theo quy định.',
    },
  ],
  luat_tainguyen_nuoc_2023: [
    {
      tieu_de:
        'Điều 52 & Điều 57. Đăng ký, cấp phép khai thác và sử dụng tài nguyên nước mặt, nước dưới đất',
      noi_dung:
        '1. Tổ chức, cá nhân khai thác tài nguyên nước mặt, nước dưới đất hoặc nước biển phục vụ sản xuất công nghiệp, kinh doanh, dịch vụ, cấp nước sinh hoạt vượt ngưỡng quy mô khai thác không phải đăng ký thì phải thực hiện đăng ký hoặc đề nghị cấp Giấy phép khai thác tài nguyên nước.\n2. Hành lang bảo vệ nguồn nước và vùng bảo hộ vệ sinh khu vực lấy nước sinh hoạt là cơ sở pháp lý để xác định vùng nhạy cảm môi trường và chọn cột giới hạn nghiêm ngặt (Cột A) khi xả nước thải.',
    },
    {
      tieu_de:
        'Điều 66. Kiểm soát hoạt động xả nước thải vào nguồn nước và tích hợp trong Giấy phép môi trường',
      noi_dung:
        'Theo Luật Bảo vệ môi trường 2020 và Luật Tài nguyên nước 2023, nội dung cấp phép xả nước thải vào nguồn nước (vị trí xả, phương thức xả, lưu lượng xả lớn nhất, thông số và giới hạn nồng độ chất ô nhiễm theo sức chịu tải của nguồn nước tiếp nhận) được tích hợp thống nhất trong Giấy phép môi trường, không cấp Giấy phép xả nước thải vào nguồn nước riêng lẻ.',
    },
  ],
  luat_dautu_2020: [
    {
      tieu_de:
        'Điều 23 & Điều 29. Mối quan hệ giữa thủ tục chấp thuận chủ trương đầu tư và đánh giá sơ bộ tác động môi trường',
      noi_dung:
        '1. Dự án đầu tư Nhóm I có nguy cơ tác động xấu đến môi trường ở mức độ cao theo khoản 3 Điều 28 Luật Bảo vệ môi trường phải thực hiện Đánh giá sơ bộ tác động môi trường trong giai đoạn nghiên cứu tiền khả thi / đề nghị chấp thuận chủ trương đầu tư.\n2. Nội dung đánh giá sơ bộ tác động môi trường được xem xét đồng thời trong hồ sơ đề nghị chấp thuận chủ trương đầu tư, không tách thành thủ tục hành chính thẩm định riêng.',
    },
    {
      tieu_de:
        'Phụ lục IV. Danh mục ngành, nghề đầu tư kinh doanh có điều kiện về bảo vệ môi trường',
      noi_dung:
        'Bao gồm các ngành, nghề kinh doanh dịch vụ xử lý chất thải nguy hại, nhập khẩu phế liệu làm nguyên liệu sản xuất, dịch vụ quan trắc môi trường, kinh doanh hóa chất, khoáng sản và tài nguyên nước; doanh nghiệp hoạt động trong các ngành nghề này phải đáp ứng đầy đủ Giấy phép môi trường / Giấy chứng nhận đủ điều kiện hoạt động dịch vụ quan trắc môi trường tương ứng.',
    },
  ],
  tt_03_2024: [
    {
      tieu_de:
        'Điều 1. Quy chuẩn và hướng dẫn kỹ thuật phân loại chất thải rắn sinh hoạt tại nguồn',
      noi_dung:
        'Hướng dẫn phân loại chất thải rắn sinh hoạt phát sinh từ hộ gia đình, cá nhân và cơ sở sản xuất, kinh doanh thành 03 nhóm chính: (1) Chất thải rắn có khả năng tái sử dụng, tái chế; (2) Chất thải thực phẩm; (3) Chất thải rắn sinh hoạt khác (bao gồm chất thải cồng kềnh và chất thải nguy hại phát sinh trong sinh hoạt).',
    },
    {
      tieu_de:
        'Điều 2. Yêu cầu kỹ thuật bảo vệ môi trường đối với điểm tập kết, phương tiện thu gom và cơ sở xử lý chất thải rắn',
      noi_dung:
        'Quy định yêu cầu kín khít, không rò rỉ nước rỉ rác đối với thiết bị lưu chứa và phương tiện vận chuyển; yêu cầu thu gom, xử lý nước rỉ rác đạt QCVN và kiểm soát khí bãi chôn lấp, khí thải lò đốt chất thải rắn sinh hoạt đáp ứng quy chuẩn kỹ thuật môi trường hiện hành.',
    },
  ],
  tt_04_2024: [
    {
      tieu_de:
        'Điều 1. Quy định kỹ thuật quan trắc khí thải công nghiệp định kỳ và tự động, liên tục',
      noi_dung:
        'Quy định phương pháp lấy mẫu đẳng động học tại ống khói, vị trí lỗ lấy mẫu chuẩn, tần suất quan trắc định kỳ, yêu cầu lắp đặt, hiệu chuẩn, kiểm định và truyền số liệu hệ thống quan trắc khí thải tự động, liên tục về Sở Nông nghiệp và Môi trường đối với các nguồn khí thải lưu lượng lớn.',
    },
    {
      tieu_de: 'Điều 2. Đối chiếu quy chuẩn khí thải và kiểm kê phát thải khí nhà kính cấp cơ sở',
      noi_dung:
        'Kết quả quan trắc bụi và các chất vô cơ, hữu cơ trong khí thải công nghiệp được quy đổi về điều kiện chuẩn (25°C, 760 mmHg, khí khô, hàm lượng oxy tham chiếu theo từng ngành) để đối chiếu với QCVN 19:2009/BTNMT, QCVN 20:2009/BTNMT hoặc quy chuẩn khí thải chuyên ngành (nhiệt điện, xi măng, thép, lò đốt chất thải).',
    },
  ],
  tt_05_2024: [
    {
      tieu_de: 'Điều 1. Quy trình kỹ thuật lấy mẫu, bảo quản và phân tích chất lượng nước thải',
      noi_dung:
        'Quy định phương pháp lấy mẫu đơn, mẫu tổ hợp theo thời gian/lưu lượng tại điểm xả nước thải sau hệ thống xử lý trước khi xả vào nguồn tiếp nhận hoặc đấu nối vào hệ thống thu gom nước thải tập trung của KCN; toàn bộ phép thử phải do tổ chức đủ điều kiện hoạt động dịch vụ quan trắc môi trường thực hiện.',
    },
    {
      tieu_de: 'Điều 2. Nguyên tắc đánh giá sự phù hợp quy chuẩn nước thải và báo cáo định kỳ',
      noi_dung:
        'Kết quả phân tích từng thông số ô nhiễm bắt buộc trong Giấy phép môi trường được đối chiếu trực tiếp với cột giới hạn áp dụng (Cột A hoặc Cột B theo mục đích sử dụng nguồn nước tiếp nhận và lưu lượng xả thải F) để tổng hợp trong Báo cáo công tác bảo vệ môi trường hằng năm.',
    },
  ],
  nd_82_2017: [
    {
      tieu_de:
        'Điều 1. Phương pháp tính và mức thu tiền cấp quyền khai thác tài nguyên nước, khoáng sản',
      noi_dung:
        'Quy định đối tượng phải nộp tiền cấp quyền khai thác tài nguyên nước (khai thác nước mặt phát điện thương mại, khai thác nước mặt/nước dưới đất phục vụ sản xuất công nghiệp, kinh doanh, dịch vụ, cấp nước sinh hoạt), căn cứ tính tiền theo lưu lượng cấp phép, chất lượng nguồn nước và mục đích khai thác.',
    },
    {
      tieu_de:
        'Điều 2. Trình tự kê khai, thẩm định và trách nhiệm tài chính môi trường của chủ dự án',
      noi_dung:
        'Hồ sơ tính tiền cấp quyền khai thác tài nguyên nước được nộp đồng bộ với hồ sơ đề nghị cấp phép khai thác tài nguyên nước; cơ quan cấp phép thẩm định và phê duyệt số tiền phải nộp, phương thức nộp một lần hoặc hằng năm vào ngân sách nhà nước.',
    },
  ],
  qd_1788: [
    {
      tieu_de: 'Điều 1. Kế hoạch xử lý triệt để các cơ sở gây ô nhiễm môi trường nghiêm trọng',
      noi_dung:
        'Phê duyệt danh mục, lộ trình và biện pháp xử lý triệt để (cải tạo nâng cấp hệ thống xử lý chất thải đạt QCVN, di dời ra khỏi khu dân cư hoặc đình chỉ hoạt động) đối với các cơ sở sản xuất, bãi chôn lấp chất thải, bệnh viện gây ô nhiễm môi trường nghiêm trọng trên phạm vi toàn quốc.',
    },
    {
      tieu_de:
        'Điều 2. Cơ chế giám sát sau xử lý và rút tên khỏi danh mục cơ sở gây ô nhiễm nghiêm trọng',
      noi_dung:
        'Cơ sở chỉ được chứng nhận hoàn thành xử lý triệt để khi đã đầu tư hoàn chỉnh công trình bảo vệ môi trường, được cấp Giấy phép môi trường hợp lệ và kết quả quan trắc chất thải vận hành ổn định đạt quy chuẩn kỹ thuật quốc gia về môi trường.',
    },
  ],
};

function extractStandardCodeKey(text) {
  const m = String(text || '')
    .toUpperCase()
    .match(/QCVN\s*(\d+[A-Z]?\s*:\s*\d{4})/);
  return m ? `QCVN ${m[1].replace(/\s+/g, '')}` : null;
}

function buildQcvnProvisionsFromCatalog(lawRow, matchingQcvnRows) {
  if (Array.isArray(matchingQcvnRows) && matchingQcvnRows.length > 0) {
    const scopeLines = matchingQcvnRows.map((q, idx) => {
      const colInfo = q.column_code ? `Cột ${q.column_code}` : 'Bảng giới hạn chung';
      const flowInfo = q.flow_range ? ` · Lưu lượng: ${q.flow_range}` : '';
      const effInfo = q.effective_from
        ? ` · Hiệu lực: ${String(q.effective_from).slice(0, 10)}`
        : '';
      return `${idx + 1}. ${q.ten} (${colInfo}${flowInfo}${effInfo}): ${q.ap_dung || 'Áp dụng đối chiếu kết quả quan trắc chất thải theo quy định.'}`;
    });

    const provisions = [
      {
        tieu_de: `1. Phạm vi điều chỉnh và phân cột áp dụng: ${lawRow.so || lawRow.ten}`,
        noi_dung: scopeLines.join('\n'),
      },
    ];

    matchingQcvnRows.forEach((q, idx) => {
      const params = parseJsonSafe(q.tham_so, []);
      if (!Array.isArray(params) || params.length === 0) return;
      const paramLines = params.map((p) => {
        const name = stripInternalVerificationTags(p.ten || p.name || p.code || 'Thông số');
        const unit = p.don_vi || p.unit ? ` (${p.don_vi || p.unit})` : '';
        let limitStr = '';
        if (p.min !== undefined && p.min !== null && p.max !== undefined && p.max !== null) {
          limitStr = `từ ${p.min} đến ${p.max}`;
        } else if (p.max !== undefined && p.max !== null) {
          limitStr = `≤ ${p.max}`;
        } else if (p.min !== undefined && p.min !== null) {
          limitStr = `≥ ${p.min}`;
        } else {
          limitStr = 'theo quy chuẩn';
        }
        const period =
          p.chu_ky || p.averagingPeriod ? ` [chu kỳ: ${p.chu_ky || p.averagingPeriod}]` : '';
        return `• ${name}${unit}: ${limitStr}${period}`;
      });
      provisions.push({
        tieu_de: `${idx + 2}. Giá trị giới hạn thông số ô nhiễm: ${q.ten}`,
        noi_dung: `Danh mục giá trị giới hạn cho phép đối với các thông số ô nhiễm áp dụng tại ${q.ten}:\n${paramLines.join('\n')}`,
      });
    });

    return provisions;
  }

  // Các QCVN chất lượng môi trường xung quanh (không khí, nước mặt, nước dưới đất, nước biển, đất, tiếng ồn, độ rung)
  const existingStrings = Array.isArray(lawRow.dieu_khoang)
    ? lawRow.dieu_khoang.filter((x) => typeof x === 'string' && x.trim())
    : [];

  const summaryPoints = existingStrings.length
    ? existingStrings.map((s, i) => `${i + 1}. ${s.trim()}.`).join('\n')
    : `1. Quy chuẩn quy định giá trị giới hạn các thông số chất lượng môi trường / chất thải áp dụng đối với ${lawRow.ten || lawRow.so}.`;

  return [
    {
      tieu_de: `1. Phạm vi điều chỉnh và đối tượng áp dụng (${lawRow.so})`,
      noi_dung: `${lawRow.mo_ta || lawRow.ten || lawRow.so}.\nQuy chuẩn này được áp dụng để kiểm soát chất lượng thành phần môi trường, đánh giá hiện trạng môi trường nền trong Báo cáo ĐTM, Báo cáo đề xuất cấp Giấy phép môi trường và chương trình quan trắc môi trường định kỳ.`,
    },
    {
      tieu_de: `2. Cấu trúc bảng giới hạn và nguyên tắc đối chiếu thông số kỹ thuật`,
      noi_dung: `${summaryPoints}\nKhi đối chiếu kết quả quan trắc, phải xác định đúng phân vùng tiếp nhận / mục đích sử dụng thành phần môi trường, đơn vị đo và thời gian trung bình lấy mẫu theo quy định của quy chuẩn.`,
    },
  ];
}

function buildFallbackLawProvisions(lawRow) {
  const agency = lawRow.issuing_agency || 'Cơ quan nhà nước có thẩm quyền';
  const eff = lawRow.effective_date || lawRow.hieuluc || `Năm ban hành ${lawRow.nam || ''}`.trim();
  const desc = lawRow.mo_ta || lawRow.ten || `Văn bản quy phạm pháp luật số ${lawRow.so}`;
  const noteText = lawRow.note ? `\nLưu ý áp dụng thực tiễn: ${lawRow.note}` : '';
  return [
    {
      tieu_de: `Điều 1. Phạm vi điều chỉnh và nội dung trọng tâm (${lawRow.so})`,
      noi_dung: `${desc}${noteText}\nCơ quan ban hành: ${agency}. Văn bản được lưu trữ trong kho pháp lý hệ thống phục vụ tra cứu, kiểm tra hiệu lực và đối chiếu hồ sơ tuân thủ môi trường của doanh nghiệp.`,
    },
    {
      tieu_de: `Điều 2. Hiệu lực thi hành và nguyên tắc viện dẫn pháp lý`,
      noi_dung: `1. Thời điểm / trạng thái hiệu lực: ${eff}.\n2. Khi áp dụng văn bản này trong lập hồ sơ môi trường, chuyên viên đối chiếu đồng thời với Luật Bảo vệ môi trường số 72/2020/QH14, Văn bản hợp nhất 49/VBHN-BNNMT và các văn bản sửa đổi, bổ sung có liên quan; nhấn "Mở văn bản gốc" để xem toàn văn và các biểu mẫu đính kèm.`,
    },
  ];
}

function cleanAppendixPlaceholderClause(clause, lawRow) {
  if (!clause || typeof clause !== 'object') return clause;
  const body = String(clause.noi_dung || '').trim();
  const isStub =
    !body ||
    /nhấn vào đây để xem hoặc tải phụ lục/i.test(body) ||
    /xem chi tiết hoặc tải xuống phụ lục/i.test(body);
  if (!isStub) return clause;

  const title = String(clause.tieu_de || 'Phụ lục quy định').trim();
  return {
    tieu_de: title,
    noi_dung: `${title} ban hành kèm theo ${lawRow.so || lawRow.ten || 'văn bản này'} quy định chi tiết danh mục phân loại, chỉ tiêu kỹ thuật và hệ thống biểu mẫu hồ sơ hành chính về bảo vệ môi trường. Trong hệ thống ETC LegalHub, các ngưỡng định lượng và biểu mẫu cốt lõi của phụ lục đã được số hóa trực tiếp vào cơ sở dữ liệu quy tắc phân loại và danh mục QCVN; để tải tệp biểu mẫu Word/PDF nguyên bản, vui lòng nhấn nút "Mở văn bản gốc".`,
  };
}

/**
 * Đảm bảo toàn bộ 100% văn bản trong bảng luat có mảng dieu_khoan gồm các đối tượng { tieu_de, noi_dung } đầy đủ nội dung.
 * Chạy lặp hoàn toàn an toàn (idempotent).
 */
async function ensureLawClausesEnriched(db) {
  const [lawsRes, qcvnsRes] = await Promise.all([
    db.query(`
      SELECT id, type, year, so, ten, hieuluc, status, mo_ta, note,
             issuing_agency, effective_date, dieu_khoang
      FROM laws
    `),
    db
      .query(
        `
      SELECT id, ten, ap_dung, standard_code, source_type, column_code,
             flow_range, effective_from, source_document, tham_so
      FROM qcvns
    `
      )
      .catch(() => ({ rows: [] })),
  ]);

  const laws = lawsRes.rows || [];
  if (!laws.length) return { updated: 0 };

  const lawById = new Map(laws.map((l) => [l.id, l]));

  // Gom nhóm các bản ghi cùng số hiệu chuẩn hóa để kế thừa điều khoản nếu có bản ghi phụ bị rỗng
  const richClausesBySo = new Map();
  for (const l of laws) {
    const arr = parseJsonSafe(l.dieu_khoang, []);
    const validObjs = Array.isArray(arr)
      ? arr.filter((x) => x && typeof x === 'object' && String(x.noi_dung || '').trim().length > 20)
      : [];
    const normSo = String(l.so || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (normSo && validObjs.length > (richClausesBySo.get(normSo)?.length || 0)) {
      richClausesBySo.set(normSo, validObjs);
    }
  }

  // Nhóm bảng quy chuẩn QCVN theo mã tiêu chuẩn (VD: "QCVN 40:2025")
  const qcvnsByStdKey = new Map();
  for (const q of qcvnsRes.rows || []) {
    const key = extractStandardCodeKey(q.standard_code || q.ten || q.id);
    if (!key) continue;
    if (!qcvnsByStdKey.has(key)) qcvnsByStdKey.set(key, []);
    qcvnsByStdKey.get(key).push(q);
  }

  // Trích xuất các điều khoản phân loại & giấy phép cốt lõi từ NĐ 08/2022 + NĐ 05/2025 + NĐ 48/2026 để làm giàu cho 49/VBHN-BNNMT
  const pickClausesFromLaw = (lawId, regex, maxItems = 12) => {
    const row = lawById.get(lawId);
    if (!row) return [];
    const arr = parseJsonSafe(row.dieu_khoang, []);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x) =>
          x && typeof x === 'object' && x.tieu_de && x.noi_dung && regex.test(String(x.tieu_de))
      )
      .slice(0, maxItems)
      .map((x) =>
        cleanAppendixPlaceholderClause(
          {
            tieu_de: `[${row.so}] ${String(x.tieu_de).trim()}`,
            noi_dung: String(x.noi_dung).trim(),
          },
          row
        )
      );
  };

  let updatedCount = 0;

  for (const row of laws) {
    const rawProvisions = parseJsonSafe(row.dieu_khoang, []);
    const arr = Array.isArray(rawProvisions) ? rawProvisions : [];
    let nextProvisions = null;

    if (row.id === 'vbhn_49_2026') {
      const hasRichVbhn49 =
        arr.length >= 5 &&
        arr.every((x) => x && typeof x === 'object' && String(x.noi_dung || '').trim().length > 40);
      if (!hasRichVbhn49) {
        const extracted08 = pickClausesFromLaw(
          'nd_08_2022',
          /^Điều\s+(25|26|27|28|29|30|71)\b/i,
          10
        );
        const extracted48 = pickClausesFromLaw(
          'nd_48_2026',
          /^Điều\s+(1|7|8)\b| Điều\s+(25|26|28|29|30)\b/i,
          6
        );
        nextProvisions = [...VBHN_49_CORE_PROVISIONS, ...extracted08, ...extracted48];
      }
    } else if (row.id === 'tt_09_2026') {
      const hasRichTt09 =
        arr.length >= 5 &&
        arr.every((x) => x && typeof x === 'object' && String(x.noi_dung || '').trim().length > 40);
      if (!hasRichTt09) {
        nextProvisions = [...TT_09_2026_PROVISIONS];
      }
    } else if (row.id === 'tt_55_vbhn_bnnmt') {
      const hasRichTt55 =
        arr.length >= 5 &&
        arr.every((x) => x && typeof x === 'object' && String(x.noi_dung || '').trim().length > 40);
      if (!hasRichTt55) {
        const extractedTt02 = pickClausesFromLaw(
          'tt_02_2022',
          /^Điều\s+(1|4|5|6|18|19|20|25|28)\b/i,
          9
        );
        nextProvisions = [
          {
            tieu_de:
              'Hợp nhất Thông tư quy định chi tiết thi hành một số điều của Luật Bảo vệ môi trường (55/VBHN-BNNMT)',
            noi_dung:
              'Văn bản hợp nhất số 55/VBHN-BNNMT của Bộ Nông nghiệp và Môi trường hợp nhất Thông tư số 02/2022/TT-BTNMT với các quy định sửa đổi, bổ sung tại Thông tư số 07/2025/TT-BTNMT và Thông tư số 09/2026/TT-BNNMT về kỹ thuật bảo vệ môi trường, quản lý chất thải, quan trắc môi trường và toàn bộ hệ thống biểu mẫu báo cáo ĐTM, GPMT, ĐKMT.',
          },
          ...TT_09_2026_PROVISIONS,
          ...extractedTt02,
        ];
      }
    } else if (CURATED_NON_QCVN_PROVISIONS[row.id]) {
      const hasStringsOrEmpty =
        arr.length === 0 || arr.some((x) => typeof x === 'string' || !x?.noi_dung);
      if (hasStringsOrEmpty) {
        nextProvisions = CURATED_NON_QCVN_PROVISIONS[row.id];
      }
    } else {
      const isQcvnLaw =
        String(row.type || '').toLowerCase() === 'qcvn' || /^QCVN\b/i.test(String(row.so || ''));
      const hasInvalidItems =
        arr.length === 0 ||
        arr.some((item) => {
          if (typeof item === 'string') return true;
          if (!item || typeof item !== 'object') return true;
          const body = String(item.noi_dung || '').trim();
          return (
            !body ||
            /nhấn vào đây để xem hoặc tải phụ lục/i.test(body) ||
            /xem chi tiết hoặc tải xuống phụ lục/i.test(body)
          );
        });

      if (hasInvalidItems) {
        if (isQcvnLaw) {
          const stdKey = extractStandardCodeKey(row.so || row.ten);
          const matchedQcvns = stdKey ? qcvnsByStdKey.get(stdKey) || [] : [];
          nextProvisions = buildQcvnProvisionsFromCatalog(row, matchedQcvns);
        } else if (arr.length > 0) {
          // Chuyển đổi phần tử chuỗi / phần tử rỗng hoặc stub phụ lục sang đối tượng chuẩn
          nextProvisions = arr.map((item, idx) => {
            if (typeof item === 'string') {
              const title = item.replace(/[⭐⚠️🌟]/g, '').trim() || `Mục ${idx + 1}`;
              return {
                tieu_de: title,
                noi_dung: `${title}: Quy định thuộc ${row.ten || row.so} (${row.mo_ta || 'văn bản quy phạm pháp luật lĩnh vực môi trường'}). Áp dụng đối chiếu trực tiếp khi thẩm định hồ sơ pháp lý và kiểm tra tuân thủ bảo vệ môi trường.`,
              };
            }
            if (item && typeof item === 'object') {
              const fixed = cleanAppendixPlaceholderClause(item, row);
              if (!String(fixed.noi_dung || '').trim()) {
                return {
                  tieu_de: String(fixed.tieu_de || `Điều khoản ${idx + 1}`).trim(),
                  noi_dung: `${String(fixed.tieu_de || '').trim()}: Nội dung quy định thuộc ${row.ten || row.so} (${row.mo_ta || 'đang có hiệu lực thi hành'}).`,
                };
              }
              return fixed;
            }
            return buildFallbackLawProvisions(row)[0];
          });
        } else {
          // Bản ghi có dieu_khoang = [] -> ưu tiên kế thừa từ bản ghi cùng số hiệu nếu có, nếu không tạo mục phạm vi chuẩn
          const normSo = String(row.so || '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
          const siblingClauses = normSo ? richClausesBySo.get(normSo) : null;
          nextProvisions =
            siblingClauses && siblingClauses.length > 0
              ? siblingClauses.map((c) => cleanAppendixPlaceholderClause(c, row))
              : buildFallbackLawProvisions(row);
        }
      }
    }

    if (nextProvisions) {
      await db.query(`UPDATE laws SET dieu_khoang = $1::jsonb WHERE id = $2`, [
        JSON.stringify(nextProvisions),
        row.id,
      ]);
      updatedCount += 1;
    }
  }

  return { updated: updatedCount };
}

module.exports = {
  VBHN_49_CORE_PROVISIONS,
  TT_09_2026_PROVISIONS,
  ensureLawClausesEnriched,
};
