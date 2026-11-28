// Kịch bản sinh bộ Slide bảo vệ Đồ án Tốt nghiệp (12 slide tinh gọn + Ghi chú lời dẫn thuyết trình)
// Tập trung: Bài toán nghiên cứu -> Phương pháp giải quyết -> Quá trình triển khai -> Thực nghiệm & Demo -> Đánh giá & Giá trị đóng góp.

const fs = require('fs');
const path = require('path');
const PptxGenJS = require('pptxgenjs');

const ASSETS_DIR = path.join(__dirname, 'assets');
const OUTPUT_PATH = path.resolve(__dirname, '..', 'Bao_cao_bao_ve_do_an_tot_nghiep_FINAL.pptx');

const TOTAL_SLIDES = 12;
const FONT = 'Arial';
const MARGIN_X = 0.68;
const CONTENT_W = 13.333 - MARGIN_X * 2; // 11.973 in

const COLORS = {
  greenDark: '162920',
  greenMain: '246348',
  greenSoft: 'EAF5EF',
  greenBorder: '86EFAC',
  blueDark: '1E3A8A',
  blueMain: '2563EB',
  blueSoft: 'EFF6FF',
  blueBorder: '93C5FD',
  amberBg: 'FEF3C7',
  amberBorder: 'F59E0B',
  amberText: '92400E',
  redSoft: 'FEF2F2',
  redBorder: 'FCA5A5',
  redText: '991B1B',
  white: 'FFFFFF',
  bgLight: 'F8FAFC',
  border: 'CBD5E1',
  textDark: '0F172A',
  textMuted: '475569',
};

function getPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    w: buf.readUInt32BE(16),
    h: buf.readUInt32BE(20),
  };
}

function addFittedImage(slide, fileName, box, options = {}) {
  const imgPath = path.join(ASSETS_DIR, fileName);
  const { w: imgW, h: imgH } = getPngDimensions(imgPath);
  const pad = options.frame === false ? 0 : 0.06;
  const availW = box.w - pad * 2;
  const availH = box.h - pad * 2;
  const scale = Math.min(availW / imgW, availH / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const drawX = box.x + (box.w - drawW) / 2;
  const drawY = box.y + (box.h - drawH) / 2;

  if (options.frame !== false) {
    slide.addShape('roundRect', {
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      fill: { color: COLORS.white },
      line: { color: COLORS.border, width: 1 },
      rectRadius: 0.08,
    });
  }

  slide.addImage({
    path: imgPath,
    x: drawX,
    y: drawY,
    w: drawW,
    h: drawH,
  });

  if (options.caption) {
    slide.addText(options.caption, {
      x: box.x,
      y: box.y + box.h + 0.04,
      w: box.w,
      h: 0.26,
      fontFace: FONT,
      fontSize: 13,
      italic: true,
      color: COLORS.textMuted,
      align: 'center',
      valign: 'top',
    });
  }
}

function addChrome(slide, sectionLabel, title, slideNum) {
  slide.background = { color: COLORS.bgLight };

  slide.addShape('rect', {
    x: 0,
    y: 0,
    w: 9.0,
    h: 0.08,
    fill: { color: COLORS.greenMain },
    line: { color: COLORS.greenMain, width: 0 },
  });
  slide.addShape('rect', {
    x: 9.0,
    y: 0,
    w: 4.333,
    h: 0.08,
    fill: { color: COLORS.blueDark },
    line: { color: COLORS.blueDark, width: 0 },
  });

  slide.addText(sectionLabel.toUpperCase(), {
    x: MARGIN_X,
    y: 0.2,
    w: 9.5,
    h: 0.26,
    fontFace: FONT,
    fontSize: 13,
    bold: true,
    color: COLORS.greenMain,
    valign: 'middle',
  });

  slide.addText(title, {
    x: MARGIN_X,
    y: 0.48,
    w: CONTENT_W,
    h: 0.52,
    fontFace: FONT,
    fontSize: 27,
    bold: true,
    color: COLORS.greenDark,
    valign: 'middle',
  });

  slide.addShape('line', {
    x: MARGIN_X,
    y: 1.06,
    w: CONTENT_W,
    h: 0,
    line: { color: COLORS.border, width: 1 },
  });

  slide.addText('Hệ thống Quản lý & Giám sát Tuân thủ Pháp lý Môi trường Doanh nghiệp Tích hợp GIS', {
    x: MARGIN_X,
    y: 7.06,
    w: 9.8,
    h: 0.28,
    fontFace: FONT,
    fontSize: 12,
    color: COLORS.textMuted,
    valign: 'middle',
  });

  slide.addText(`${slideNum} / ${TOTAL_SLIDES}`, {
    x: 11.2,
    y: 7.06,
    w: 1.45,
    h: 0.28,
    fontFace: FONT,
    fontSize: 13,
    bold: true,
    color: COLORS.blueDark,
    align: 'right',
    valign: 'middle',
  });
}

function addCard(slide, { x, y, w, h, fill = COLORS.white, border = COLORS.border, radius = 0.1, borderWidth = 1 }) {
  slide.addShape('roundRect', {
    x,
    y,
    w,
    h,
    fill: { color: fill },
    line: { color: border, width: borderWidth },
    rectRadius: radius,
  });
}

function addBadge(slide, { x, y, w, h = 0.34, text, fill = COLORS.greenMain, color = COLORS.white, fontSize = 13 }) {
  slide.addShape('roundRect', {
    x,
    y,
    w,
    h,
    fill: { color: fill },
    line: { color: fill, width: 0 },
    rectRadius: 0.06,
  });
  slide.addText(text, {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize,
    bold: true,
    color,
    align: 'center',
    valign: 'middle',
  });
}

function buildPresentation() {
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pres.author = 'Vũ Bá Lực';
  pres.company = 'Trường Đại học Tài nguyên và Môi trường TP.HCM';
  pres.title = 'Xây dựng hệ thống hỗ trợ quản lý và giám sát tuân thủ pháp lý môi trường doanh nghiệp tích hợp GIS';

  // =========================================================================
  // SLIDE 1 — TRANG BÌA (~20 giây)
  // =========================================================================
  {
    const s = pres.addSlide();
    s.background = { color: COLORS.white };

    s.addShape('rect', { x: 0, y: 0, w: 0.46, h: 7.5, fill: { color: COLORS.greenMain }, line: { color: COLORS.greenMain, width: 0 } });
    s.addShape('rect', { x: 0.46, y: 0, w: 0.12, h: 7.5, fill: { color: COLORS.blueDark }, line: { color: COLORS.blueDark, width: 0 } });

    addFittedImage(s, 'image1.png', { x: 1.0, y: 0.5, w: 1.05, h: 1.05 }, { frame: false });
    s.addText(
      [
        { text: 'TRƯỜNG ĐẠI HỌC TÀI NGUYÊN VÀ MÔI TRƯỜNG TP. HỒ CHÍ MINH\n', options: { fontSize: 18, bold: true, color: COLORS.blueDark } },
        { text: 'KHOA CÔNG NGHỆ THÔNG TIN', options: { fontSize: 15, bold: true, color: COLORS.greenMain } },
      ],
      { x: 2.25, y: 0.6, w: 10.3, h: 0.85, fontFace: FONT, valign: 'middle' }
    );

    addBadge(s, { x: 1.0, y: 1.88, w: 3.1, h: 0.38, text: 'BÁO CÁO ĐỒ ÁN TỐT NGHIỆP', fill: COLORS.greenSoft, color: COLORS.greenMain, fontSize: 13 });

    s.addText(
      'XÂY DỰNG HỆ THỐNG HỖ TRỢ QUẢN LÝ VÀ GIÁM SÁT\nTUÂN THỦ PHÁP LÝ MÔI TRƯỜNG DOANH NGHIỆP TÍCH HỢP GIS',
      {
        x: 1.0,
        y: 2.42,
        w: 11.5,
        h: 1.65,
        fontFace: FONT,
        fontSize: 30,
        bold: true,
        color: COLORS.greenDark,
        valign: 'middle',
        lineSpacingMultiple: 1.18,
      }
    );

    s.addShape('line', { x: 1.0, y: 4.25, w: 6.2, h: 0, line: { color: COLORS.greenMain, width: 2.5 } });

    addCard(s, { x: 1.0, y: 4.58, w: 8.2, h: 1.95, fill: COLORS.bgLight, border: COLORS.border });
    s.addText(
      [
        { text: 'Sinh viên thực hiện: ', options: { bold: true, color: COLORS.textMuted } },
        { text: 'Vũ Bá Lực   |   MSSV: 1150080104\n', options: { bold: true, color: COLORS.textDark } },
        { text: 'Lớp / Khóa đào tạo: ', options: { bold: true, color: COLORS.textMuted } },
        { text: '11_ĐH_THMT (Niên khóa 2022 – 2026)\n', options: { color: COLORS.textDark } },
        { text: 'Giảng viên hướng dẫn: ', options: { bold: true, color: COLORS.textMuted } },
        { text: 'ThS. Từ Thanh Trí', options: { bold: true, color: COLORS.blueDark } },
      ],
      {
        x: 1.3,
        y: 4.76,
        w: 7.7,
        h: 1.6,
        fontFace: FONT,
        fontSize: 18,
        lineSpacingMultiple: 1.35,
        valign: 'middle',
      }
    );

    s.addText('TP. Hồ Chí Minh, năm 2026', {
      x: 1.0,
      y: 6.82,
      w: 11.5,
      h: 0.35,
      fontFace: FONT,
      fontSize: 14,
      italic: true,
      color: COLORS.textMuted,
    });

    s.addNotes(
      '[Thời lượng: ~20 giây]\n' +
      'Kính chào Quý Thầy Cô trong Hội đồng chấm khóa luận tốt nghiệp. Em là Vũ Bá Lực, dưới sự hướng dẫn của ThS. Từ Thanh Trí, hôm nay em xin trình bày đề tài: "Xây dựng hệ thống hỗ trợ quản lý và giám sát tuân thủ pháp lý môi trường doanh nghiệp tích hợp GIS".\n' +
      'Phần trình bày của em tập trung vào 5 trọng tâm: Bài toán thực tiễn, Phương pháp giải quyết, Quá trình triển khai, Demo trực tiếp các chức năng tâm đắc và Kết quả đánh giá - đóng góp của đề tài.'
    );
  }

  // =========================================================================
  // SLIDE 2 — BÀI TOÁN NGHIÊN CỨU & THÁCH THỨC THỰC TIỄN (~1 phút 30 giây)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '1. Bài toán nghiên cứu', 'Thực trạng & Thách thức tuân thủ pháp lý môi trường 2025–2026', 2);

    const problems = [
      {
        badge: 'THÁCH THỨC 01',
        title: 'Khung pháp lý biến động & phân cấp mới',
        fill: COLORS.redSoft,
        border: COLORS.redBorder,
        badgeFill: COLORS.redText,
        items: [
          'Hợp nhất nhiều nghị định, thông tư (VBHN 49 & 55/VBHN-BNNMT năm 2026).',
          'Chuyển giao thẩm quyền từ cấp huyện về UBND cấp xã từ ngày 01/07/2025.',
          'Loạt QCVN nước thải, khí thải mới (2025) kèm lộ trình chuyển tiếp phức tạp.',
        ],
      },
      {
        badge: 'THÁCH THỨC 02',
        title: 'Dễ sai lệch khi phân loại thủ công',
        fill: COLORS.amberBg,
        border: COLORS.amberBorder,
        badgeFill: COLORS.amberText,
        items: [
          'Cùng ngành nhưng khác công đoạn sản xuất làm thay đổi hẳn nhóm dự án (III → I).',
          'Chưa gắn vị trí tọa độ với vùng nhạy cảm không gian và địa giới sau sáp nhập.',
          'Nguy cơ nộp sai cơ quan thẩm quyền hoặc áp sai cột giới hạn xả thải.',
        ],
      },
      {
        badge: 'THÁCH THỨC 03',
        title: 'Đứt gãy giám sát sau khi cấp phép',
        fill: COLORS.blueSoft,
        border: COLORS.blueBorder,
        badgeFill: COLORS.blueDark,
        items: [
          'Hồ sơ dự án, phiếu quan trắc và lịch báo cáo định kỳ nằm rời rạc trên tệp lẻ.',
          'Dễ bỏ sót chỉ tiêu quan trắc bắt buộc hoặc trễ hạn nộp báo cáo hằng năm.',
          'Thiếu cơ chế khóa an toàn khi dữ liệu đầu vào chưa đủ căn cứ kết luận.',
        ],
      },
    ];

    const cardW = 3.82;
    const gap = 0.255;
    problems.forEach((p, idx) => {
      const x = MARGIN_X + idx * (cardW + gap);
      addCard(s, { x, y: 1.28, w: cardW, h: 4.15, fill: COLORS.white, border: p.border, borderWidth: 1.5 });
      s.addShape('rect', { x, y: 1.28, w: cardW, h: 0.1, fill: { color: p.badgeFill }, line: { color: p.badgeFill, width: 0 } });
      addBadge(s, { x: x + 0.2, y: 1.52, w: 1.65, h: 0.32, text: p.badge, fill: p.fill, color: p.badgeFill, fontSize: 12 });
      s.addText(p.title, {
        x: x + 0.2,
        y: 1.94,
        w: cardW - 0.4,
        h: 0.62,
        fontFace: FONT,
        fontSize: 18,
        bold: true,
        color: COLORS.textDark,
        valign: 'top',
      });
      s.addText(
        p.items.map(line => ({ text: line, options: { bullet: true, breakLine: true } })),
        {
          x: x + 0.2,
          y: 2.62,
          w: cardW - 0.4,
          h: 2.65,
          fontFace: FONT,
          fontSize: 15.5,
          color: COLORS.textDark,
          lineSpacingMultiple: 1.25,
          valign: 'top',
        }
      );
    });

    addCard(s, { x: MARGIN_X, y: 5.65, w: CONTENT_W, h: 1.18, fill: COLORS.greenDark, border: COLORS.greenDark });
    s.addText(
      [
        { text: 'MỤC TIÊU ĐỀ TÀI: ', options: { bold: true, color: COLORS.greenBorder, fontSize: 17 } },
        {
          text: 'Xây dựng nền tảng tập trung giúp phân loại thủ tục môi trường chính xác theo thời điểm hiệu lực, đối chiếu tự động QCVN, kiểm chứng không gian GIS và giám sát nghĩa vụ định kỳ trên nguyên tắc có căn cứ pháp lý minh bạch.',
          options: { color: COLORS.white, fontSize: 16.5 },
        },
      ],
      {
        x: MARGIN_X + 0.28,
        y: 5.75,
        w: CONTENT_W - 0.56,
        h: 0.98,
        fontFace: FONT,
        valign: 'middle',
        lineSpacingMultiple: 1.22,
      }
    );

    s.addNotes(
      '[Thời lượng: ~1 phút 30 giây]\n' +
      '- Thưa Hội đồng, bài toán xuất phát từ thực tế tư vấn môi trường giai đoạn 2025-2026 đang có 3 điểm nghẽn rất lớn:\n' +
      '  1. Thứ nhất là biến động pháp lý: chính quyền 2 cấp làm thẩm quyền Đăng ký môi trường chuyển từ cấp huyện về UBND cấp xã từ 01/07/2025; đồng thời loạt QCVN nước thải, khí thải 2025 có lộ trình chuyển tiếp riêng cho cơ sở cũ và dự án mới.\n' +
      '  2. Thứ hai là rủi ro sai sót khi tra cứu thủ công: nhiều ngành như Dệt nhuộm, Luyện thép, Giấy... chỉ cần khác công đoạn sản xuất hoặc nằm gần vùng nhạy cảm là thay đổi hoàn toàn từ Nhóm III lên Nhóm I, kéo theo đổi từ GPMT sang ĐTM cấp Bộ.\n' +
      '  3. Thứ ba là quản lý rời rạc sau cấp phép dẫn đến đánh giá nhầm mẫu thiếu thông số thành mẫu Đạt hoặc trễ hạn báo cáo định kỳ.\n' +
      '- Từ đó, đề tài đặt mục tiêu giải quyết trọn vẹn vòng đời này trên một hệ thống có kiểm chứng căn cứ chặt chẽ.'
    );
  }

  // =========================================================================
  // SLIDE 3 — PHƯƠNG PHÁP GIẢI QUYẾT (1): SUY DIỄN 3 BƯỚC & KHÓA AN TOÀN (~1p30s)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '2. Phương pháp giải quyết cốt lõi', 'Động cơ suy diễn 3 bước theo thời gian & Cơ chế khóa an toàn', 3);

    const steps = [
      {
        num: '1',
        title: 'Suy diễn 3 bước gắn mốc thời gian hiệu lực',
        desc: '(B1) Đối chiếu công suất & công đoạn sản xuất đặc thù → (B2) Xét yếu tố nhạy cảm đã xác minh → (B3) Định danh hồ sơ (ĐTM / GPMT / ĐKMT) và thẩm quyền theo ngày áp dụng (trước / từ 01/07/2025).',
        fill: COLORS.greenSoft,
        accent: COLORS.greenMain,
      },
      {
        num: '2',
        title: 'Cơ chế “Khóa an toàn khi thiếu căn cứ” (Không suy đoán)',
        desc: 'Khi thiếu công đoạn bắt buộc, thiếu lưu lượng xả thải, chưa xác nhận nguồn tiếp nhận hoặc thiếu bảng QCVN chuyển tiếp → tự động chuyển trạng thái Cần rà soát và khóa xuất kết luận chính thức.',
        fill: COLORS.amberBg,
        accent: COLORS.amberText,
      },
      {
        num: '3',
        title: 'Đánh giá lại độc lập tại máy chủ khi lưu trữ',
        desc: 'Máy chủ không tin kết quả gửi sẵn từ trình duyệt; luôn truy vấn lại quy tắc đã công bố trong PostgreSQL và kiểm tra bản ghi xác minh chứng cứ nhạy cảm trước khi ghi nhận.',
        fill: COLORS.blueSoft,
        accent: COLORS.blueDark,
      },
    ];

    steps.forEach((st, idx) => {
      const y = 1.28 + idx * 1.88;
      addCard(s, { x: MARGIN_X, y, w: 7.35, h: 1.72, fill: COLORS.white, border: COLORS.border });
      addBadge(s, { x: MARGIN_X + 0.18, y: y + 0.22, w: 0.48, h: 0.48, text: st.num, fill: st.accent, color: COLORS.white, fontSize: 18 });
      s.addText(st.title, {
        x: MARGIN_X + 0.8,
        y: y + 0.16,
        w: 6.38,
        h: 0.42,
        fontFace: FONT,
        fontSize: 17.5,
        bold: true,
        color: st.accent,
        valign: 'middle',
      });
      s.addText(st.desc, {
        x: MARGIN_X + 0.8,
        y: y + 0.6,
        w: 6.38,
        h: 1.0,
        fontFace: FONT,
        fontSize: 14.8,
        color: COLORS.textDark,
        lineSpacingMultiple: 1.2,
        valign: 'top',
      });
    });

    addFittedImage(
      s,
      'image7.png',
      { x: 8.25, y: 1.28, w: 4.4, h: 5.26 },
      { caption: 'Sơ đồ cây quyết định phân loại 3 bước' }
    );

    s.addNotes(
      '[Thời lượng: ~1 phút 30 giây]\n' +
      '- Để giải quyết bài toán trên mà không phải mã hóa cứng câu lệnh điều kiện trong code, em đề xuất 3 cơ chế kỹ thuật trọng tâm:\n' +
      '  1. Một là động cơ suy diễn 3 bước đọc trực tiếp ngưỡng quy tắc từ CSDL và gắn khoảng ngày hiệu lực (effective_from / effective_to), nhờ đó xử lý chính xác cả hồ sơ lịch sử lẫn phân cấp UBND cấp xã hiện hành.\n' +
      '  2. Hai là nguyên tắc Khóa an toàn khi thiếu căn cứ: khác với các công cụ tính nhẩm dễ trả về kết quả mặc định sai luật, hệ thống chủ động chặn kết luận chính thức ngay khi thiếu công đoạn, thiếu nguồn tiếp nhận hoặc thiếu bảng quy chuẩn chuyển tiếp.\n' +
      '  3. Ba là mọi kết luận lưu hồ sơ đều do máy chủ tự tính toán lại từ CSDL chuẩn và đối chiếu chứng cứ xác minh vùng nhạy cảm.'
    );
  }

  // =========================================================================
  // SLIDE 4 — PHƯƠNG PHÁP GIẢI QUYẾT (2): KHÔNG GIAN GIS & KIỂM DUYỆT 2 TẦNG (~1p30s)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '2. Phương pháp giải quyết cốt lõi', 'Kiểm chứng không gian GIS & Chu trình cập nhật luật có kiểm duyệt', 4);

    // Left column: Spatial GIS & Post-merger boundaries
    addCard(s, { x: MARGIN_X, y: 1.28, w: 5.82, h: 5.52, fill: COLORS.white, border: COLORS.greenMain, borderWidth: 1.5 });
    addBadge(s, { x: MARGIN_X + 0.24, y: 1.5, w: 5.34, h: 0.42, text: 'PHƯƠNG PHÁP A — PHÂN TÍCH KHÔNG GIAN & ĐỊA GIỚI MỚI', fill: COLORS.greenMain, color: COLORS.white, fontSize: 13.5 });

    const gisPoints = [
      {
        h: 'Giao cắt hình học PostGIS thực địa (SRID 4326)',
        b: 'Kiểm tra điểm dự án nằm trong/trên biên vùng bảo vệ bằng hàm ST_Covers và đo khoảng cách mặt cầu chính xác tới Khu công nghiệp, khu bảo tồn.',
      },
      {
        h: 'Đồng bộ 34 tỉnh/thành & 3.321 xã, phường, đặc khu',
        b: 'Nhận diện đơn vị hành chính sau sáp nhập qua giao cắt ranh giới GeoJSON chính thức; giữ nguyên tọa độ ghim thực tế của dự án.',
      },
      {
        h: 'Phân tách rõ cảnh báo tham khảo & ranh giới pháp lý',
        b: 'Tách biệt lớp đa giác chính thức với lớp bán kính ước lượng; chỉ nâng nhóm dự án khi Quản trị viên đã xác minh tài liệu chứng cứ.',
      },
    ];
    gisPoints.forEach((pt, i) => {
      const py = 2.12 + i * 1.48;
      addCard(s, { x: MARGIN_X + 0.24, y: py, w: 5.34, h: 1.32, fill: COLORS.greenSoft, border: COLORS.border });
      s.addText(pt.h, { x: MARGIN_X + 0.4, y: py + 0.1, w: 5.0, h: 0.36, fontFace: FONT, fontSize: 15.5, bold: true, color: COLORS.greenDark });
      s.addText(pt.b, { x: MARGIN_X + 0.4, y: py + 0.46, w: 5.0, h: 0.78, fontFace: FONT, fontSize: 14, color: COLORS.textDark, lineSpacingMultiple: 1.18 });
    });

    // Right column: 2-tier Legal Sync & Human-in-the-loop Moderation
    const rightX = MARGIN_X + 6.15;
    addCard(s, { x: rightX, y: 1.28, w: 5.82, h: 5.52, fill: COLORS.white, border: COLORS.blueDark, borderWidth: 1.5 });
    addBadge(s, { x: rightX + 0.24, y: 1.5, w: 5.34, h: 0.42, text: 'PHƯƠNG PHÁP B — ĐỒNG BỘ & KIỂM DUYỆT PHÁP LÝ 2 TẦNG', fill: COLORS.blueDark, color: COLORS.white, fontSize: 13.5 });

    const flowBoxes = [
      { step: 'Tầng 1 — Thu thập & Phát hiện tác động tự động', desc: 'Quét Sitemap XML văn bản mới → đối chiếu số hiệu sửa đổi/thay thế → tự động gắn cờ các ngành, ngưỡng và QCVN bị ảnh hưởng.' },
      { step: 'Hàng đợi đề xuất tách biệt (Chờ kiểm duyệt)', desc: 'Mọi ngưỡng bóc tách mới đều lưu ở trạng thái Chờ kiểm duyệt, tuyệt đối không tự động ghi đè tập quy tắc đang vận hành.' },
      { step: 'Tầng 2 — Quản trị viên thẩm định 5 bước & Lưu phiên bản', desc: 'Kiểm tra 5 tiêu chí xác minh trên giao diện 2 cột → khi phê duyệt mới công bố áp dụng và lưu bản chụp vào lịch sử phiên bản.' },
    ];
    flowBoxes.forEach((fb, i) => {
      const py = 2.12 + i * 1.48;
      addCard(s, { x: rightX + 0.24, y: py, w: 5.34, h: 1.32, fill: COLORS.blueSoft, border: COLORS.border });
      s.addText(fb.step, { x: rightX + 0.4, y: py + 0.1, w: 5.0, h: 0.36, fontFace: FONT, fontSize: 15.5, bold: true, color: COLORS.blueDark });
      s.addText(fb.desc, { x: rightX + 0.4, y: py + 0.46, w: 5.0, h: 0.78, fontFace: FONT, fontSize: 14, color: COLORS.textDark, lineSpacingMultiple: 1.18 });
    });

    s.addNotes(
      '[Thời lượng: ~1 phút 30 giây]\n' +
      '- Hai bài toán khó tiếp theo là yếu tố vị trí địa lý và sự thay đổi liên tục của văn bản pháp luật:\n' +
      '  + Về không gian (cột trái): Hệ thống sử dụng PostGIS để kiểm tra giao cắt đa giác thực địa kết hợp danh mục 34 tỉnh và 3.321 đơn vị cấp xã sau sáp nhập. Đặc biệt, hệ thống phân biệt rõ đâu là đa giác ranh giới chính thức, đâu là bán kính cảnh báo sơ bộ.\n' +
      '  + Về cập nhật văn bản (cột phải): Thay vì để trình thu thập tự động sửa quy tắc gây rủi ro sai luật, em thiết kế mô hình kiểm duyệt 2 tầng: máy tự động phát hiện văn bản mới và khoanh vùng quy tắc bị ảnh hưởng, còn Quản trị viên rà soát qua danh mục 5 bước trước khi phê duyệt công bố.'
    );
  }

  // =========================================================================
  // SLIDE 5 — QUÁ TRÌNH TRIỂN KHAI & CHUẨN HÓA CSDL PHÁP LÝ (~1p30s)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '3. Quá trình triển khai hệ thống', 'Chuẩn hóa kho dữ liệu pháp lý & Thiết kế cơ sở dữ liệu chặt chẽ', 5);

    const kpis = [
      { num: '140', label: 'Văn bản pháp luật & VBHN', sub: 'Cấu trúc hóa điều khoản & hiệu lực' },
      { num: '39 / 143', label: 'Ngành nghề / Ngưỡng quy mô', sub: 'Gồm 6 ngành phân nhánh 12 công đoạn' },
      { num: '35', label: 'Bảng giới hạn quy chuẩn QCVN', sub: 'Nước thải, khí thải, nền & chuyển tiếp' },
      { num: '57', label: 'Lớp bản đồ KCN & Vùng nhạy cảm', sub: 'Tích hợp chỉ mục không gian GiST' },
    ];

    kpis.forEach((k, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = MARGIN_X + col * 2.72;
      const y = 1.28 + row * 1.62;
      addCard(s, { x, y, w: 2.58, h: 1.48, fill: COLORS.white, border: COLORS.border });
      s.addText(k.num, { x: x + 0.14, y: y + 0.12, w: 2.3, h: 0.52, fontFace: FONT, fontSize: 25, bold: true, color: COLORS.greenMain });
      s.addText(k.label, { x: x + 0.14, y: y + 0.66, w: 2.3, h: 0.36, fontFace: FONT, fontSize: 13.8, bold: true, color: COLORS.textDark });
      s.addText(k.sub, { x: x + 0.14, y: y + 1.02, w: 2.3, h: 0.36, fontFace: FONT, fontSize: 12.2, color: COLORS.textMuted });
    });

    addCard(s, { x: MARGIN_X, y: 4.58, w: 5.3, h: 2.22, fill: COLORS.greenSoft, border: COLORS.greenMain });
    s.addText('Độ chặt chẽ của Cơ sở dữ liệu PostgreSQL + PostGIS', {
      x: MARGIN_X + 0.2,
      y: 4.7,
      w: 4.9,
      h: 0.38,
      fontFace: FONT,
      fontSize: 15.5,
      bold: true,
      color: COLORS.greenDark,
    });
    s.addText(
      [
        { text: '19 bảng vật lý tiếng Việt + PostGIS (spatial_ref_sys) & 19 View tương thích.', options: { bullet: true, breakLine: true } },
        { text: '22 khóa ngoại (FK) & 10 ràng buộc miền giá trị (CHECK tọa độ, ngưỡng, ngày).', options: { bullet: true, breakLine: true } },
        { text: '35 chỉ mục truy vấn (B-Tree & GiST) + 4 Trigger tự động đồng bộ hình học.', options: { bullet: true, breakLine: true } },
        { text: 'Bảo toàn tuyệt đối dữ liệu đã xác minh khi khởi động, không xóa ghi đè.', options: { bullet: true } },
      ],
      {
        x: MARGIN_X + 0.2,
        y: 5.1,
        w: 4.9,
        h: 1.62,
        fontFace: FONT,
        fontSize: 13.5,
        color: COLORS.textDark,
        lineSpacingMultiple: 1.18,
      }
    );

    addFittedImage(
      s,
      'image6.png',
      { x: 6.18, y: 1.28, w: 6.47, h: 5.22 },
      { caption: 'Sơ đồ quan hệ thực thể (ERD) — 20 bảng trong PostgreSQL & PostGIS' }
    );

    s.addNotes(
      '[Thời lượng: ~1 phút 20 giây]\n' +
      '- Trong quá trình triển khai, khối lượng công việc lớn nhất là chuẩn hóa tri thức pháp lý sang dữ liệu có cấu trúc trong PostgreSQL:\n' +
      '  + Đã số hóa 140 văn bản, 39 ngành nghề với 12 công đoạn sản xuất đặc thù, 143 ngưỡng phân loại, 35 bảng giới hạn QCVN và 57 lớp dữ liệu không gian.\n' +
      '  + Lược đồ gồm 19 bảng nghiệp vụ tiếng Việt kết hợp PostGIS, được gia cố chặt chẽ bằng 22 khóa ngoại, 10 ràng buộc miền giá trị CHECK ngay tại tầng CSDL, 35 chỉ mục truy vấn và 4 Trigger tự động đồng bộ tọa độ hình học.'
    );
  }

  // =========================================================================
  // SLIDE 6 — KẾT QUẢ TRIỂN KHAI (1): PHÂN LOẠI DỰ ÁN & ĐỐI CHIẾU QCVN (~1p)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '3. Kết quả triển khai các phân hệ trọng tâm', 'Phân loại hồ sơ môi trường & Đối chiếu quy chuẩn QCVN', 6);

    addCard(s, { x: MARGIN_X, y: 1.24, w: CONTENT_W, h: 1.05, fill: COLORS.white, border: COLORS.border });
    s.addText(
      [
        { text: '• Phân loại & thẩm quyền: ', options: { bold: true, color: COLORS.greenMain } },
        { text: 'Xác định Nhóm dự án, thủ tục (ĐTM/GPMT/ĐKMT), cơ quan giải quyết và mở xem điều khoản gốc ngay giữa màn hình.\n', options: { color: COLORS.textDark } },
        { text: '• Đối chiếu QCVN thông minh: ', options: { bold: true, color: COLORS.blueDark } },
        { text: 'Tự chọn quy chuẩn theo ngành, lưu lượng (F1/F2/F3), nguồn tiếp nhận (A/B/C); so sánh đồng thời ngưỡng QCVN & GPMT.', options: { color: COLORS.textDark } },
      ],
      {
        x: MARGIN_X + 0.22,
        y: 1.32,
        w: CONTENT_W - 0.44,
        h: 0.9,
        fontFace: FONT,
        fontSize: 15,
        lineSpacingMultiple: 1.25,
        valign: 'middle',
      }
    );

    addFittedImage(
      s,
      'image18.png',
      { x: MARGIN_X, y: 2.45, w: 5.45, h: 4.18 },
      { caption: 'Kết quả phân loại dự án và trích dẫn điều khoản pháp lý' }
    );

    addFittedImage(
      s,
      'image24.png',
      { x: 6.32, y: 2.45, w: 6.33, h: 1.92 },
      { caption: 'Tự động xác định bảng QCVN áp dụng theo lưu lượng & nguồn tiếp nhận' }
    );

    addFittedImage(
      s,
      'image25.png',
      { x: 6.32, y: 4.72, w: 6.33, h: 1.91 },
      { caption: 'Đối chiếu từng thông số quan trắc và cảnh báo tiệm cận / vượt ngưỡng' }
    );

    s.addNotes(
      '[Thời lượng: ~1 phút]\n' +
      '- Trên giao diện nghiệp vụ cốt lõi:\n' +
      '  + Bên trái là phân hệ Phân loại dự án: trả về rõ nhóm dự án, hồ sơ cần lập, cơ quan thẩm quyền và cho phép mở xem trực tiếp điều khoản gốc mà không rời biểu mẫu.\n' +
      '  + Bên phải là phân hệ Đối chiếu QCVN: tự động gợi ý đúng bảng giới hạn theo ngành nghề, lưu lượng, phân vùng tiếp nhận; tính tỷ lệ phần trăm từng chỉ tiêu và chặn rạch ròi các mẫu thiếu thông số bắt buộc.'
    );
  }

  // =========================================================================
  // SLIDE 7 — KẾT QUẢ TRIỂN KHAI (2): WEBGIS, NHẮC HẠN & KIỂM DUYỆT (~1p)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '3. Kết quả triển khai các phân hệ trọng tâm', 'Bản đồ số WebGIS, Giám sát nhắc hạn & Không gian kiểm duyệt', 7);

    addFittedImage(
      s,
      'image26.png',
      { x: MARGIN_X, y: 1.28, w: 6.45, h: 3.65 },
      { caption: 'Bản đồ số WebGIS hiển thị nhóm rủi ro dự án, KCN và vùng nhạy cảm' }
    );

    addFittedImage(
      s,
      'image28.png',
      { x: 7.32, y: 1.28, w: 5.33, h: 3.65 },
      { caption: 'Bảng điều khiển thống kê tuân thủ & theo dõi nhắc hạn định kỳ' }
    );

    const highlights = [
      {
        title: 'Bản đồ số WebGIS trực quan',
        desc: 'Phân màu dự án theo nhóm rủi ro, tra cứu ranh giới phường/xã mới và hiển thị vòng đệm bán kính tác động môi trường.',
        fill: COLORS.greenSoft,
        color: COLORS.greenDark,
      },
      {
        title: 'Nhắc hạn nghĩa vụ tự động (07:00)',
        desc: 'Tự khởi tạo kỳ báo cáo/quan trắc theo hồ sơ, phân 4 mức cảnh báo và tự sinh kỳ tiếp theo ngay khi hoàn thành.',
        fill: COLORS.blueSoft,
        color: COLORS.blueDark,
      },
      {
        title: 'Kiểm duyệt & Truy vết tiếng Việt',
        desc: 'Tách rõ hàng đợi Cần xử lý – Lịch sử phiên bản – Nhật ký kiểm toán hợp nhất, không lộ mã kỹ thuật thô ra giao diện.',
        fill: COLORS.amberBg,
        color: COLORS.amberText,
      },
    ];

    highlights.forEach((h, idx) => {
      const w = 3.84;
      const x = MARGIN_X + idx * (w + 0.225);
      addCard(s, { x, y: 5.32, w, h: 1.52, fill: h.fill, border: COLORS.border });
      s.addText(h.title, { x: x + 0.18, y: 5.42, w: w - 0.36, h: 0.36, fontFace: FONT, fontSize: 15.5, bold: true, color: h.color });
      s.addText(h.desc, { x: x + 0.18, y: 5.8, w: w - 0.36, h: 0.96, fontFace: FONT, fontSize: 13.6, color: COLORS.textDark, lineSpacingMultiple: 1.18 });
    });

    s.addNotes(
      '[Thời lượng: ~1 phút]\n' +
      '- Tiếp nối phân loại và QCVN là vòng đời giám sát không gian và định kỳ:\n' +
      '  + Bản đồ WebGIS giúp nhìn tổng thể phân bố rủi ro môi trường của các dự án so với Khu công nghiệp và vùng bảo tồn.\n' +
      '  + Bảng điều khiển thống kê tách bạch tuyệt đối mẫu Đạt với mẫu Chưa đủ thông số hay Cần rà soát, kèm bộ lập lịch quét nhắc hạn nghĩa vụ hằng ngày và không gian Kiểm duyệt dành cho Quản trị viên.'
    );
  }

  // =========================================================================
  // SLIDE 8 — KỊCH BẢN DEMO TRỰC TIẾP 3 CHỨC NĂNG TÂM ĐẮC NHẤT (~4 phút Demo)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '4. Trình diễn thực nghiệm trực tiếp (Live Demo)', 'Ba kịch bản nghiệp vụ trọng tâm & tâm đắc nhất (4 phút)', 8);

    const demos = [
      {
        tag: 'DEMO 01  •  ~1 PHÚT 30 GIÂY',
        title: 'Phân loại dự án phân nhánh công đoạn, mốc thời gian & GIS',
        accent: COLORS.greenMain,
        soft: COLORS.greenSoft,
        bullets: [
          'Thử nghiệm ngành Dệt nhuộm: đổi giữa "Có nhuộm" và "Chỉ dệt may" → kết quả đổi tức thì nhóm dự án & loại hồ sơ.',
          'Đặt vị trí trên bản đồ nhận diện xã/phường sau sáp nhập & kiểm tra cảnh báo không gian.',
          'Nhấn "Xem căn cứ pháp lý" mở trực tiếp điều khoản gốc ngay tại trung tâm màn hình.',
        ],
      },
      {
        tag: 'DEMO 02  •  ~1 PHÚT 30 GIÂY',
        title: 'Đối chiếu mẫu quan trắc QCVN & Cổng khóa an toàn pháp lý',
        accent: COLORS.blueDark,
        soft: COLORS.blueSoft,
        bullets: [
          'Chuyển dự án vừa lưu sang phân hệ QCVN → máy chủ tự gợi ý bảng QCVN 40:2025 theo lưu lượng & nguồn tiếp nhận.',
          'Thử thiếu nguồn tiếp nhận / thiếu thông số bắt buộc → hệ thống chặn kết luận Đạt giả tạo.',
          'Nhập đủ số liệu đo → đối chiếu chi tiết tỷ lệ % từng thông số so với ngưỡng QCVN & GPMT.',
        ],
      },
      {
        tag: 'DEMO 03  •  ~1 PHÚT',
        title: 'Giám sát tuân thủ định kỳ & Kiểm duyệt đề xuất quy tắc 5 bước',
        accent: COLORS.amberText,
        soft: COLORS.amberBg,
        bullets: [
          'Xem Bảng điều khiển tổng hợp KPI tuân thủ và mốc nhắc hạn báo cáo định kỳ vừa tự động khởi tạo.',
          'Mở Không gian Kiểm duyệt Admin: rà soát đề xuất quy tắc qua danh mục 5 bước và xem lịch sử phiên bản.',
        ],
      },
    ];

    demos.forEach((d, idx) => {
      const y = 1.28 + idx * 1.88;
      addCard(s, { x: MARGIN_X, y, w: CONTENT_W, h: 1.72, fill: COLORS.white, border: d.accent, borderWidth: 1.5 });
      addBadge(s, { x: MARGIN_X + 0.22, y: y + 0.18, w: 3.15, h: 0.34, text: d.tag, fill: d.soft, color: d.accent, fontSize: 12.5 });
      s.addText(d.title, {
        x: MARGIN_X + 3.52,
        y: y + 0.14,
        w: CONTENT_W - 3.75,
        h: 0.42,
        fontFace: FONT,
        fontSize: 17.5,
        bold: true,
        color: COLORS.textDark,
        valign: 'middle',
      });
      s.addText(
        d.bullets.map(b => ({ text: b, options: { bullet: true, breakLine: true } })),
        {
          x: MARGIN_X + 0.28,
          y: y + 0.62,
          w: CONTENT_W - 0.56,
          h: 1.02,
          fontFace: FONT,
          fontSize: 14.5,
          color: COLORS.textDark,
          lineSpacingMultiple: 1.18,
          valign: 'top',
        }
      );
    });

    s.addNotes(
      '[Thời lượng chuyển sang trình duyệt Demo: ~4 phút]\n' +
      '- Thay vì đi dàn trải tất cả màn hình, em xin phép chuyển sang trình duyệt để demo trực tiếp 3 chức năng tâm đắc nhất trên cùng một luồng hồ sơ xuyên suốt:\n' +
      '  + Bước 1 (1p30s): Tại trang Phân loại, chọn ngành Dệt nhuộm để thấy sự phân nhánh theo công đoạn sản xuất, ghim vị trí bản đồ và mở cửa sổ điều khoản gốc tại chỗ, sau đó lưu hồ sơ.\n' +
      '  + Bước 2 (1p30s): Chuyển sang Đối chiếu QCVN trên chính dự án vừa lưu, chứng minh cổng khóa an toàn khi chưa xác nhận nguồn tiếp nhận và bảng tính tỷ lệ vượt ngưỡng từng thông số.\n' +
      '  + Bước 3 (1p): Mở nhanh Bảng điều khiển xem nghĩa vụ định kỳ tự sinh và màn hình Kiểm duyệt 5 bước của Quản trị viên.'
    );
  }

  // =========================================================================
  // SLIDE 9 — KẾT QUẢ ĐÁNH GIÁ THỰC NGHIỆM & HIỆU NĂNG (~1p30s)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '5. Kết quả đánh giá thực nghiệm', 'Đánh giá độ chính xác nghiệp vụ, Kiểm thử tự động & Hiệu năng', 9);

    const metrics = [
      { val: '53 / 53', title: 'Kịch bản đơn vị & nghiệp vụ', desc: 'Độ phủ 100% trên 39 ngành, 12 công đoạn, 143 ngưỡng (biên 3 điểm) & 35 bảng QCVN', color: COLORS.greenMain },
      { val: '18 / 18', title: 'Ca chuẩn pháp lý độc lập', desc: 'Khớp 100% nhóm dự án, hồ sơ, thẩm quyền & trạng thái khóa kết luận (GLB-01 → 18)', color: COLORS.blueDark },
      { val: '7/7 & 6/6', title: 'Tích hợp CSDL thật & E2E', desc: '7/7 ca PostgreSQL + PostGIS thật (ràng buộc & ST_Covers) và 6/6 ca trình duyệt Chromium', color: COLORS.greenMain },
      { val: '< 20 ms', title: 'Độ trễ phản hồi suy diễn (P95)', desc: 'Phân loại 3 bước: 16,44 ms • Đối chiếu QCVN: 16,64 ms • Không gian GIS: 16,05 ms', color: COLORS.blueDark },
    ];

    metrics.forEach((m, i) => {
      const w = 2.82;
      const x = MARGIN_X + i * (w + 0.23);
      addCard(s, { x, y: 1.28, w, h: 2.38, fill: COLORS.white, border: m.color, borderWidth: 1.5 });
      s.addText(m.val, { x: x + 0.14, y: 1.42, w: w - 0.28, h: 0.62, fontFace: FONT, fontSize: 28, bold: true, color: m.color, align: 'center' });
      s.addText(m.title, { x: x + 0.14, y: 2.08, w: w - 0.28, h: 0.42, fontFace: FONT, fontSize: 15, bold: true, color: COLORS.textDark, align: 'center' });
      s.addText(m.desc, { x: x + 0.14, y: 2.54, w: w - 0.28, h: 1.0, fontFace: FONT, fontSize: 13, color: COLORS.textMuted, align: 'center', lineSpacingMultiple: 1.18 });
    });

    // Summary evaluation table
    const rows = [
      [
        { text: 'Hạng mục đánh giá thực nghiệm', options: { bold: true, fill: COLORS.greenDark, color: COLORS.white } },
        { text: 'Phạm vi / Dữ liệu kiểm chứng', options: { bold: true, fill: COLORS.greenDark, color: COLORS.white } },
        { text: 'Kết quả thực tế', options: { bold: true, fill: COLORS.greenDark, color: COLORS.white, align: 'center' } },
      ],
      [
        'Kiểm thử cổng khóa an toàn khi dữ liệu biên / lỗi',
        'Ngành không tồn tại, công suất âm/chữ, sai công đoạn, thiếu nguồn tiếp nhận, QCVN chuyển tiếp',
        { text: 'Đạt 100% (Chặn kết luận giả)', options: { bold: true, color: COLORS.greenMain, align: 'center' } },
      ],
      [
        'Kiểm thử mốc hiệu lực lịch sử & phân cấp mới',
        '5 mốc thời gian quanh ngày 01/07/2025 (cấp huyện → cấp xã) và hiệu lực VBHN 2026',
        { text: 'Khớp chính xác 100%', options: { bold: true, color: COLORS.greenMain, align: 'center' } },
      ],
      [
        'Kiểm thử bảo mật & toàn vẹn dữ liệu máy chủ',
        'Chống giả mạo xác minh nhạy cảm từ trình duyệt, phân quyền vai trò & ràng buộc PostgreSQL',
        { text: 'Đạt 100% (An toàn)', options: { bold: true, color: COLORS.greenMain, align: 'center' } },
      ],
      [
        'Đo hiệu năng thực tế trên 8 tuyến API trọng tâm',
        '7/8 tuyến suy diễn & thống kê đạt P95 < 20 ms; tải danh sách 140 văn bản đạt P95 = 157,81 ms',
        { text: 'Đáp ứng tức thì', options: { bold: true, color: COLORS.blueDark, align: 'center' } },
      ],
    ];

    s.addTable(rows, {
      x: MARGIN_X,
      y: 3.9,
      w: CONTENT_W,
      colW: [3.65, 5.72, 2.6],
      rowH: [0.46, 0.56, 0.54, 0.54, 0.54],
      fontFace: FONT,
      fontSize: 13.5,
      color: COLORS.textDark,
      border: { type: 'solid', pt: 0.75, color: COLORS.border },
      fill: COLORS.white,
      valign: 'middle',
      margin: [4, 8, 4, 8],
    });

    s.addNotes(
      '[Thời lượng: ~1 phút 30 giây]\n' +
      '- Về kết quả đánh giá định lượng sau khi triển khai:\n' +
      '  + Hệ thống vượt qua 53/53 bài kiểm thử đơn vị và tích hợp, quét 100% các điểm biên X - epsilon, X, X + epsilon trên toàn bộ 143 ngưỡng và 35 bảng QCVN.\n' +
      '  + Trên bộ 18 tình huống chuẩn pháp lý độc lập trích lục từ Luật BVMT 2020, Nghị định 08/2022, Nghị định 48/2026 và VBHN 49, động cơ khớp 18/18 trường hợp.\n' +
      '  + Đạt 7/7 kịch bản tích hợp trực tiếp với PostgreSQL + PostGIS thật và 6/6 kịch bản trình duyệt tự động; thời gian phản hồi P95 của các phép suy diễn đều dưới 20 mili-giây.'
    );
  }

  // =========================================================================
  // SLIDE 10 — GIÁ TRỊ THỰC TIỄN, TÍNH ỨNG DỤNG & ĐÓNG GÓP CỦA ĐỀ TÀI (~1p15s)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '5. Giá trị & Đóng góp của đề tài', 'Giá trị thực tiễn, Tính ứng dụng và Đóng góp nổi bật', 10);

    const cols = [
      {
        badge: 'GIÁ TRỊ ỨNG DỤNG THỰC TIỄN',
        title: 'Hỗ trợ trực tiếp Doanh nghiệp & Đơn vị tư vấn',
        border: COLORS.greenMain,
        soft: COLORS.greenSoft,
        items: [
          'Rút ngắn thời gian rà soát ban đầu từ hàng giờ tra cứu chéo nhiều văn bản xuống còn vài giây kèm điều khoản minh bạch.',
          'Giảm thiểu rủi ro nộp sai cơ quan thẩm quyền (đặc biệt sau mốc phân cấp cấp xã 01/07/2025) và áp nhầm cột QCVN.',
          'Chuyển đổi quản lý tuân thủ từ bị động, rời rạc sang theo dõi tập trung có cảnh báo sớm trước hạn nộp.',
        ],
      },
      {
        badge: 'ĐÓNG GÓP VỀ PHƯƠNG PHÁP & KỸ THUẬT',
        title: 'Mô hình hóa tri thức pháp lý an toàn & linh hoạt',
        border: COLORS.blueDark,
        soft: COLORS.blueSoft,
        items: [
          'Chuẩn hóa thành công quy tắc môi trường đa chiều (ngành – công đoạn – công suất – thời gian – không gian GIS) vào CSDL quan hệ.',
          'Thiết lập kiến trúc Hỗ trợ quyết định có khóa an toàn, loại bỏ triệt để lỗi kết luận Đạt giả tạo khi thiếu thông số.',
          'Kết hợp hài hòa giữa tự động hóa thu thập văn bản và quy trình thẩm định 5 bước có con người kiểm soát.',
        ],
      },
      {
        badge: 'KHẢ NĂNG VẬN HÀNH & THÍCH ỨNG',
        title: 'Dễ dàng bảo trì khi chính sách thay đổi',
        border: COLORS.amberBorder,
        soft: COLORS.amberBg,
        items: [
          'Khi ban hành Nghị định hoặc QCVN mới, Quản trị viên cập nhật và công bố ngưỡng ngay trên giao diện mà không cần sửa mã nguồn.',
          'Lưu vết đầy đủ lịch sử phiên bản quy tắc và nhật ký kiểm toán, đáp ứng yêu cầu giải trình trong công tác tư vấn pháp lý.',
          'Toàn bộ giao diện, báo cáo và lược đồ dữ liệu thuần Việt, sát thực tế nghiệp vụ tại Việt Nam.',
        ],
      },
    ];

    const cardW = 3.82;
    const gap = 0.255;
    cols.forEach((c, idx) => {
      const x = MARGIN_X + idx * (cardW + gap);
      addCard(s, { x, y: 1.28, w: cardW, h: 5.5, fill: COLORS.white, border: c.border, borderWidth: 1.5 });
      addBadge(s, { x: x + 0.2, y: 1.5, w: cardW - 0.4, h: 0.36, text: c.badge, fill: c.soft, color: idx === 2 ? COLORS.amberText : c.border, fontSize: 12 });
      s.addText(c.title, {
        x: x + 0.2,
        y: 2.0,
        w: cardW - 0.4,
        h: 0.62,
        fontFace: FONT,
        fontSize: 17.5,
        bold: true,
        color: COLORS.textDark,
      });
      s.addText(
        c.items.map(line => ({ text: line, options: { bullet: true, breakLine: true } })),
        {
          x: x + 0.2,
          y: 2.72,
          w: cardW - 0.4,
          h: 3.9,
          fontFace: FONT,
          fontSize: 14.8,
          color: COLORS.textDark,
          lineSpacingMultiple: 1.25,
          valign: 'top',
        }
      );
    });

    s.addNotes(
      '[Thời lượng: ~1 phút 15 giây]\n' +
      '- Nhìn tổng thể, đề tài mang lại 3 nhóm giá trị và đóng góp rõ rệt:\n' +
      '  1. Về ứng dụng thực tiễn: giúp cán bộ môi trường doanh nghiệp và chuyên viên tư vấn tra cứu nhanh, đúng thẩm quyền mới sau sáp nhập, đối chiếu chuẩn xác QCVN và không bỏ lỡ kỳ báo cáo định kỳ.\n' +
      '  2. Về mặt kỹ thuật: đóng góp cách mô hình hóa quy tắc pháp lý đa điều kiện gắn mốc hiệu lực thời gian và không gian GIS vào CSDL, đi kèm cơ chế khóa an toàn để không bao giờ đưa ra kết luận sai khi thiếu dữ liệu.\n' +
      '  3. Về khả năng vận hành lâu dài: tách biệt hoàn toàn dữ liệu quy tắc khỏi mã nguồn, giúp hệ thống thích ứng ngay khi Nhà nước ban hành quy chuẩn hoặc nghị định sửa đổi mới.'
    );
  }

  // =========================================================================
  // SLIDE 11 — GIỚI HẠN TRUNG THỰC & HƯỚNG PHÁT TRIỂN (~45 giây)
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(s, '6. Đánh giá khách quan & Mở rộng', 'Giới hạn hiện tại của đề tài & Hướng phát triển thực tế', 11);

    // Left: Honest Limitations
    addCard(s, { x: MARGIN_X, y: 1.28, w: 5.82, h: 5.48, fill: COLORS.white, border: COLORS.amberBorder, borderWidth: 1.5 });
    addBadge(s, { x: MARGIN_X + 0.24, y: 1.5, w: 5.34, h: 0.42, text: 'GIỚI HẠN HIỆN TẠI (NHÌN NHẬN KHÁCH QUAN)', fill: COLORS.amberBg, color: COLORS.amberText, fontSize: 13.5 });

    const limits = [
      {
        t: '1. Thẩm định độc lập từ chuyên gia pháp lý',
        d: 'Bộ 143 ngưỡng ngành nghề và 18 tình huống chuẩn hiện do sinh viên trực tiếp trích lục từ văn bản pháp luật; cần bước ký nghiệm thu của chuyên gia pháp lý môi trường trước khi đưa vào khai thác thương mại.',
      },
      {
        t: '2. Độ phủ ranh giới đa giác bản đồ chuyên ngành',
        d: 'Trong 57 lớp dữ liệu không gian hiện có 4 lớp có đa giác GeoJSON chi tiết (kiểm tra ST_Covers chính xác), 53 lớp còn lại đang sử dụng tọa độ tâm và bán kính cảnh báo sơ bộ.',
      },
      {
        t: '3. Mức độ bóc tách văn bản phức tạp',
        d: 'Trình thu thập tự động hiệu quả với cấu trúc điều khoản chuẩn, nhưng với các bảng phụ lục PDF quét ảnh vẫn cần Quản trị viên nhập và kiểm duyệt thủ công.',
      },
    ];
    limits.forEach((l, i) => {
      const py = 2.12 + i * 1.48;
      s.addText(l.t, { x: MARGIN_X + 0.28, y: py, w: 5.26, h: 0.36, fontFace: FONT, fontSize: 15.5, bold: true, color: COLORS.amberText });
      s.addText(l.d, { x: MARGIN_X + 0.28, y: py + 0.38, w: 5.26, h: 1.0, fontFace: FONT, fontSize: 14, color: COLORS.textDark, lineSpacingMultiple: 1.18 });
    });

    // Right: Practical Future Work
    const rightX = MARGIN_X + 6.15;
    addCard(s, { x: rightX, y: 1.28, w: 5.82, h: 5.48, fill: COLORS.white, border: COLORS.greenMain, borderWidth: 1.5 });
    addBadge(s, { x: rightX + 0.24, y: 1.5, w: 5.34, h: 0.42, text: 'HƯỚNG PHÁT TRIỂN TIẾP THEO', fill: COLORS.greenSoft, color: COLORS.greenMain, fontSize: 13.5 });

    const futures = [
      {
        t: '1. Hoàn thiện bộ dữ liệu chuẩn có ký duyệt chuyên gia',
        d: 'Phối hợp với đơn vị tư vấn môi trường rà soát, ký xác nhận độc lập toàn bộ bảng ngưỡng Phụ lục II, III, IV và bổ sung đầy đủ các bảng QCVN lịch sử.',
      },
      {
        t: '2. Mở rộng dữ liệu đa giác quy hoạch & phân vùng tiếp nhận',
        d: 'Tích hợp lớp bản đồ phân vùng chất lượng nguồn nước mặt tiếp nhận và ranh giới đa giác chính thức của toàn bộ Khu công nghiệp, khu bảo tồn.',
      },
      {
        t: '3. Tự động hóa số hóa phiếu kết quả quan trắc (OCR)',
        d: 'Nhận diện trực tiếp bảng kết quả thử nghiệm từ tệp PDF phòng thí nghiệm và bổ sung kênh gửi thông báo nhắc hạn tự động qua thư điện tử.',
      },
    ];
    futures.forEach((f, i) => {
      const py = 2.12 + i * 1.48;
      s.addText(f.t, { x: rightX + 0.28, y: py, w: 5.26, h: 0.36, fontFace: FONT, fontSize: 15.5, bold: true, color: COLORS.greenMain });
      s.addText(f.d, { x: rightX + 0.28, y: py + 0.38, w: 5.26, h: 1.0, fontFace: FONT, fontSize: 14, color: COLORS.textDark, lineSpacingMultiple: 1.18 });
    });

    s.addNotes(
      '[Thời lượng: ~45 giây]\n' +
      '- Trên tinh thần trung thực khoa học, em cũng nhìn nhận rõ 3 giới hạn hiện tại: bộ ngưỡng do sinh viên trích lục cần thêm chữ ký thẩm định chuyên gia độc lập trước khi thương mại hóa; 53/57 lớp GIS đang ở mức tâm - bán kính cảnh báo sơ bộ; và các phụ lục PDF ảnh quét vẫn cần Quản trị viên kiểm duyệt.\n' +
      '- Đây cũng là cơ sở trực tiếp cho 3 hướng phát triển tiếp theo: chuẩn hóa ký duyệt chuyên gia, tích hợp bản đồ phân vùng nguồn nước tiếp nhận chính thức và nhận diện tự động phiếu thử nghiệm quan trắc.'
    );
  }

  // =========================================================================
  // SLIDE 12 — KẾT LUẬN & TRÂN TRỌNG CẢM ƠN (~15 giây)
  // =========================================================================
  {
    const s = pres.addSlide();
    s.background = { color: COLORS.greenDark };

    s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 0.12, fill: { color: COLORS.greenBorder }, line: { color: COLORS.greenBorder, width: 0 } });

    s.addText('TRÂN TRỌNG CẢM ƠN QUÝ THẦY CÔ HỘI ĐỒNG!', {
      x: 1.0,
      y: 1.65,
      w: 11.333,
      h: 0.9,
      fontFace: FONT,
      fontSize: 32,
      bold: true,
      color: COLORS.white,
      align: 'center',
      valign: 'middle',
    });

    addCard(s, { x: 1.55, y: 2.85, w: 10.233, h: 1.95, fill: '1F3A2D', border: COLORS.greenMain, borderWidth: 1.5 });
    s.addText(
      'Đề tài đã hoàn thiện chu trình khép kín từ Phân loại thủ tục — Đối chiếu QCVN — Phân tích không gian GIS đến Giám sát nghĩa vụ định kỳ trên nền tảng dữ liệu chuẩn hóa, an toàn pháp lý và sẵn sàng ứng dụng thực tế.',
      {
        x: 1.95,
        y: 3.05,
        w: 9.433,
        h: 1.55,
        fontFace: FONT,
        fontSize: 18,
        color: COLORS.greenSoft,
        align: 'center',
        valign: 'middle',
        lineSpacingMultiple: 1.3,
      }
    );

    s.addText(
      'Em rất mong nhận được ý kiến đóng góp và câu hỏi từ Quý Thầy Cô Hội đồng.\nSinh viên thực hiện: Vũ Bá Lực (1150080104)  •  GVHD: ThS. Từ Thanh Trí',
      {
        x: 1.0,
        y: 5.35,
        w: 11.333,
        h: 1.0,
        fontFace: FONT,
        fontSize: 16,
        color: COLORS.border,
        align: 'center',
        valign: 'middle',
        lineSpacingMultiple: 1.4,
      }
    );

    s.addText(`12 / ${TOTAL_SLIDES}`, {
      x: 11.2,
      y: 7.04,
      w: 1.45,
      h: 0.28,
      fontFace: FONT,
      fontSize: 13,
      bold: true,
      color: COLORS.greenBorder,
      align: 'right',
    });

    s.addNotes(
      '[Thời lượng: ~15 giây]\n' +
      'Phần trình bày và demo của em đến đây là kết thúc. Em xin trân trọng cảm ơn Thầy hướng dẫn ThS. Từ Thanh Trí cùng Quý Thầy Cô trong Hội đồng đã lắng nghe. Em xin phép lắng nghe câu hỏi và ý kiến đóng góp của Hội đồng ạ!'
    );
  }

  return pres.writeFile({ fileName: OUTPUT_PATH });
}

buildPresentation()
  .then(() => {
    console.log('✔ Đã tạo thành công bộ slide bảo vệ 12 trang tại:', OUTPUT_PATH);
  })
  .catch((err) => {
    console.error('❌ Lỗi tạo slide:', err);
    process.exit(1);
  });
