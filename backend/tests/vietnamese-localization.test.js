// Kiểm thử tự động Việt hóa giao diện, đồng bộ chú thích mã nguồn và Tài liệu hướng dẫn ETC LegalHub.
// Phân biệt rõ:
// - Mã kỹ thuật nội bộ (Loại A) vẫn được bảo toàn trong DB/API/Logic.
// - Nội dung hiển thị trên giao diện (Loại B) tuyệt đối không hiển thị nguyên mã kỹ thuật tiếng Anh.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { toVietnameseErrorMessage } = require('../utils/error-messages');
const {
  readCssWithImports,
  readVueWithImports,
  listFrontendVueFiles,
} = require('./helpers/read-source');

async function loadLegalLabels() {
  const fileUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/utils/legalLabels.js')
  ).href;
  return import(fileUrl);
}

test('Từ điển legalLabels.js ánh xạ đầy đủ mọi mã trạng thái, hành động và nguồn dữ liệu sang tiếng Việt', async () => {
  const labels = await loadLegalLabels();

  const statusCodes = [
    'PENDING_REVIEW',
    'PENDING_VERIFICATION',
    'NEEDS_LEGAL_VERIFICATION',
    'NEEDS_REVIEW',
    'VERIFIED',
    'APPROVED',
    'REJECTED',
    'NEED_MORE_INFO',
    'EXPIRED',
    'DRAFT',
    'ACTIVE',
    'INACTIVE',
    'SUCCESS',
    'FAILED',
    'OPEN',
    'RESOLVED',
    'IGNORED',
  ];

  for (const code of statusCodes) {
    const vi = labels.getAdminStatusLabel(code);
    assert.ok(vi && typeof vi === 'string', `Thiếu nhãn tiếng Việt cho trạng thái ${code}`);
    assert.notEqual(vi, code, `Trạng thái ${code} không được hiển thị nguyên mã tiếng Anh`);
    assert.ok(!/^[A-Z0-9_]+$/.test(vi), `Nhãn của ${code} vẫn là mã kỹ thuật: ${vi}`);
  }

  const eventActions = [
    'AUTO_CRAWL_CREATE',
    'AUTO_CRAWL_UPDATE',
    'AUTO_CRAWL_EXPIRE',
    'MANUAL_LEGAL_OVERRIDE',
    'THRESHOLD_CHANGE',
    'TRANSITIONAL_RULE_APPLIED',
    'REVIEW_LAW',
    'REVIEW_RULE',
    'REVIEW_QCVN',
    'RESOLVE_LAW_IMPACT',
  ];

  for (const act of eventActions) {
    const vi = labels.getAdminEventActionLabel(act);
    assert.ok(vi && typeof vi === 'string', `Thiếu nhãn tiếng Việt cho hành động ${act}`);
    assert.notEqual(vi, act, `Hành động ${act} không được hiển thị nguyên mã tiếng Anh`);
    assert.ok(!/^[A-Z0-9_]+$/.test(vi), `Nhãn của ${act} vẫn là mã kỹ thuật: ${vi}`);
  }

  // Kiểm tra nguồn dữ liệu
  assert.equal(labels.getRuleSourceLabel('DATABASE'), 'Dữ liệu quy chuẩn hệ thống');
  assert.equal(labels.getRuleSourceLabel('FALLBACK_UNVERIFIED'), 'Dữ liệu dự phòng chưa xác minh');
  assert.equal(labels.getRuleSourceLabel('STATIC_FIXTURE'), 'Dữ liệu mẫu mặc định');
  assert.equal(labels.getAuditSourceLabel('audit_logs'), 'Nhật ký kiểm toán hệ thống');
  assert.equal(
    labels.getAuditSourceLabel('law_update_history'),
    'Lịch sử cập nhật văn bản pháp lý'
  );

  // Kiểm tra dự phòng an toàn khi gặp mã kỹ thuật mới chưa có trong từ điển
  const unknownAction = labels.getAdminEventActionLabel('SOME_FUTURE_ACTION_CODE');
  assert.notEqual(unknownAction, 'SOME_FUTURE_ACTION_CODE');
  assert.ok(!/^[A-Z0-9_]+$/.test(unknownAction));
  assert.ok(labels.getUnmappedLocalizationCodes().includes('action:SOME_FUTURE_ACTION_CODE'));
});

test('formatAuditDetailsForUser chuyển đổi chi tiết nhật ký kiểm toán sang tiếng Việt, không lộ mã kỹ thuật', async () => {
  const { formatAuditDetailsForUser } = await loadLegalLabels();
  const rows = formatAuditDetailsForUser({
    targetType: 'CLASSIFICATION_THRESHOLD',
    decision: 'VERIFIED',
    verification_status: 'NEEDS_LEGAL_VERIFICATION',
    tq: 'cap_bo',
    legal_doc_required: 'DTM',
    reason: 'Đã đối chiếu Phụ lục III',
    before: { verification_status: 'PENDING_REVIEW', min_value: 50000 },
    after: { verification_status: 'VERIFIED', min_value: 100000 },
  });

  assert.ok(rows.length >= 6);
  const renderedText = rows.map((r) => `${r.label}: ${r.value}`).join('\n');
  for (const forbidden of [
    'VERIFIED',
    'PENDING_REVIEW',
    'NEEDS_LEGAL_VERIFICATION',
    'CLASSIFICATION_THRESHOLD',
    'AUTO_CRAWL_UPDATE',
  ]) {
    assert.ok(
      !renderedText.includes(forbidden),
      `Chi tiết nhật ký kiểm toán không được lộ mã ${forbidden}`
    );
  }
  assert.ok(renderedText.includes('ĐTM'));
  assert.ok(renderedText.includes('Bộ NN&MT'));
});

test('Bộ chuyển đổi lỗi backend error-messages.js không trả nguyên mã lỗi nội bộ cho người dùng', () => {
  const errorCodes = [
    'LAW_NOT_FOUND',
    'RECORD_NOT_FOUND',
    'RULE_NOT_FOUND',
    'CRAWLER_BUSY',
    'DATABASE_UNAVAILABLE',
    'SERVER_UNREACHABLE',
    'INVALID_REVIEW_DECISION',
    'REVIEW_REASON_REQUIRED',
    'SOURCE_DOCUMENT_REQUIRED',
    'LEGAL_REF_AND_EFFECTIVE_DATE_REQUIRED',
    'QCVN_PARAMETERS_REQUIRED',
    'QCVN_PARAMETER_LIMIT_REQUIRED:COD',
    'CANDIDATE_ALREADY_PROCESSED:da_duyet',
    'UNKNOWN_INTERNAL_ERROR_999',
  ];

  for (const code of errorCodes) {
    const msg = toVietnameseErrorMessage(code);
    assert.ok(msg && typeof msg === 'string');
    assert.ok(
      !msg.includes(code),
      `Thông báo lỗi không được chứa nguyên mã kỹ thuật ${code}: ${msg}`
    );
  }
});

test('Quét toàn bộ <template> của các tệp Vue: không lộ mã kỹ thuật tiếng Anh hay JSON thô lên giao diện', () => {
  const vueFiles = listFrontendVueFiles();

  const FORBIDDEN_VISIBLE_CODES =
    /\b(AUTO_CRAWL_UPDATE|AUTO_CRAWL_CREATE|MANUAL_LEGAL_OVERRIDE|THRESHOLD_CHANGE|PENDING_REVIEW|NEEDS_LEGAL_VERIFICATION|FALLBACK_UNVERIFIED|STATIC_FIXTURE|Fast Cache Skip|On-demand|Human-in-the-loop|JSON Array)\b/;

  for (const rel of vueFiles) {
    const content = fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');
    const tplMatch = content.match(/<template>([\s\S]*?)<\/template>/);
    if (!tplMatch) continue;
    const tpl = tplMatch[1].replace(/<!--[\s\S]*?-->/g, '');

    // 1. Không đổ JSON.stringify thô trực tiếp trong template
    assert.ok(
      !tpl.includes('JSON.stringify('),
      `${rel} không được dùng JSON.stringify trực tiếp trong <template>`
    );

    // 2. Không hiển thị trực tiếp các mã kỹ thuật bị cấm trong text hiển thị
    const visibleText = tpl
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{\{[\s\S]*?\}\}/g, ' ')
      .replace(/\s+/g, ' ');
    const match = visibleText.match(FORBIDDEN_VISIBLE_CODES);
    assert.equal(
      match,
      null,
      `${rel} để lộ mã kỹ thuật / chuỗi tiếng Anh trong giao diện: ${match?.[0]}`
    );
  }
});

test('Cơ chế hiển thị chi tiết pháp lý dùng chung ở trung tâm màn hình và không điều hướng mất ngữ cảnh', () => {
  const modalVue = readVueWithImports(
    path.join(__dirname, '../../frontend/src/components/LegalDetailModal.vue')
  );
  const modDrawerVue = readVueWithImports(
    path.join(__dirname, '../../frontend/src/components/moderation/ModerationDetailDrawer.vue')
  );
  const lawsVue = readVueWithImports(
    path.join(__dirname, '../../frontend/src/components/LawsTab.vue')
  );
  const classifyVue = readVueWithImports(
    path.join(__dirname, '../../frontend/src/components/ClassifyTab.vue')
  );
  const qcvnVue = readVueWithImports(
    path.join(__dirname, '../../frontend/src/components/QCVNTab.vue')
  );
  const css = readCssWithImports(path.join(__dirname, '../../frontend/src/assets/css/styles.css'));

  // 1. Modal dùng chung hỗ trợ Escape, khóa cuộn nền, căn giữa màn hình
  assert.ok(modalVue.includes('legal-modal-overlay') && modalVue.includes('legal-modal-card'));
  assert.ok(
    modalVue.includes("e.key === 'Escape'"),
    'LegalDetailModal phải hỗ trợ đóng bằng phím Escape'
  );
  assert.ok(
    modalVue.includes("document.body.style.overflow = isOpen ? 'hidden' : ''"),
    'LegalDetailModal phải giữ nguyên vị trí cuộn trang nền'
  );
  assert.ok(
    css.includes('align-items: center;') && css.includes('justify-content: center;'),
    'CSS .legal-modal-overlay phải căn giữa cả 2 chiều'
  );

  // 2. Kiểm duyệt Admin & Thư viện văn bản dùng LegalDetailModal, không còn drawer lệch góc phải
  assert.ok(
    modDrawerVue.includes('<LegalDetailModal') && !modDrawerVue.includes('mod-drawer-overlay')
  );
  assert.ok(lawsVue.includes('<LegalDetailModal') && !lawsVue.includes('class="drawer-overlay"'));

  // 3. Phân loại dự án mở modal căn cứ tại chỗ, không emit('view-law') điều hướng sang trang khác
  assert.ok(
    classifyVue.includes('<LegalDetailModal') && classifyVue.includes('openLegalBasisModal')
  );
  assert.ok(
    !classifyVue.includes("emit('view-law'"),
    'ClassifyTab không được điều hướng sang /laws khi xem căn cứ pháp lý'
  );

  // 4. QCVNTab hỗ trợ mở chi tiết quy chuẩn qua LegalDetailModal
  assert.ok(qcvnVue.includes('<LegalDetailModal') && qcvnVue.includes('mode="qcvn"'));
  assert.ok(
    modDrawerVue.includes('isReviewAlertCandidate'),
    'ModerationDetailDrawer phải phân biệt đề xuất rà soát với đề xuất sửa ngưỡng'
  );
});

test('formatLegalTextLines tách dòng rõ ràng tại các mục đánh số và câu viết hoa đầu dòng', async () => {
  const { pathToFileURL } = require('url');
  const labels = await import(
    pathToFileURL(path.join(__dirname, '../../frontend/src/utils/legalLabels.js')).href
  );

  const sample =
    'Điều 84. Hiệu lực thi hành: 1. Thông tư này có hiệu lực thi hành kể từ ngày 10 tháng 01 năm 2022.2. Kể từ ngày Thông tư này có hiệu lực thi hành, các thông tư sau hết hiệu lực thi hành:a) Thông tư số 19/2015/TT-BTNMT ngày 23 tháng 4 năm 2015;b) Thông tư số 22/2015/TT-BTNMT ngày 28 tháng 5 năm 2015.';
  const lines = labels.formatLegalTextLines(sample);

  assert.ok(lines.length >= 5, `Phải tách được tối thiểu 5 dòng rõ ràng, thực tế: ${lines.length}`);
  assert.ok(lines.some((l) => l.startsWith('1. Thông tư này')));
  assert.ok(lines.some((l) => l.startsWith('2. Kể từ ngày')));
  assert.ok(lines.some((l) => l.startsWith('a) Thông tư số 19/2015/TT-BTNMT')));
  assert.ok(lines.some((l) => l.startsWith('b) Thông tư số 22/2015/TT-BTNMT')));
  assert.equal(
    labels.getRuleVersionTargetLabel('#rule_qcvn_monitoring_check'),
    'Bộ quy tắc đối chiếu QCVN'
  );
  assert.equal(
    labels.getRuleVersionTargetLabel('#rule_project_classification'),
    'Bộ quy tắc phân loại dự án'
  );
});

test('Chuẩn hóa điều khoản văn bản pháp luật: Không còn phần tử chuỗi thô, đầy đủ Phụ lục II-V VBHN 49 và gộp thẻ căn cứ trùng lặp', async () => {
  const { ensureLawClausesEnriched } = require('../services/law-clauses-enrichment');
  const mockLaws = new Map([
    [
      'vbhn_49_2026',
      {
        id: 'vbhn_49_2026',
        type: 'vbhn',
        year: 2026,
        so: '49/VBHN-BNNMT',
        ten: 'Văn bản hợp nhất 49/VBHN-BNNMT',
        dieu_khoang: [
          'Hợp nhất NĐ 08/2022',
          'Phụ lục III — Nhóm I (Bộ NNMT)',
          'Phụ lục II — Ngành nghề nguy cơ ô nhiễm cao',
        ],
      },
    ],
    [
      'tt_09_2026',
      {
        id: 'tt_09_2026',
        type: 'tt',
        year: 2026,
        so: '09/2026/TT-BNNMT',
        ten: 'Thông tư 09/2026/TT-BNNMT',
        dieu_khoang: ['Cập nhật Mẫu 01/ĐTM', 'Cập nhật Mẫu 02/GPMT'],
      },
    ],
    [
      'tt_55_vbhn_bnnmt',
      {
        id: 'tt_55_vbhn_bnnmt',
        type: 'vbhn',
        year: 2026,
        so: '55/VBHN-BNNMT',
        ten: 'Văn bản hợp nhất 55/VBHN-BNNMT',
        dieu_khoang: [],
      },
    ],
    [
      'qcvn_40_2025',
      {
        id: 'qcvn_40_2025',
        type: 'qcvn',
        year: 2025,
        so: 'QCVN 40:2025/BTNMT',
        ten: 'Quy chuẩn nước thải công nghiệp',
        dieu_khoang: ['Cột A — Nguồn cấp nước sinh hoạt'],
      },
    ],
  ]);

  const fakeDb = {
    async query(sql, params = []) {
      if (sql.includes('FROM laws')) return { rows: [...mockLaws.values()] };
      if (sql.includes('FROM qcvns')) {
        return {
          rows: [
            {
              id: 'qcvn40_2025_a',
              ten: 'QCVN 40:2025/BTNMT - Cột A',
              ap_dung: 'Nguồn tiếp nhận dùng cho cấp nước sinh hoạt',
              standard_code: 'QCVN 40:2025/BTNMT',
              column_code: 'A',
              tham_so: [{ ten: 'COD', don_vi: 'mg/L', max: 50 }],
            },
          ],
        };
      }
      if (sql.startsWith('UPDATE laws SET dieu_khoang')) {
        const [jsonStr, id] = params;
        mockLaws.get(id).dieu_khoang = JSON.parse(jsonStr);
        return { rowCount: 1 };
      }
      return { rows: [] };
    },
  };

  const res = await ensureLawClausesEnriched(fakeDb);
  assert.equal(res.updated, 4);
  for (const law of mockLaws.values()) {
    assert.ok(
      Array.isArray(law.dieu_khoang) && law.dieu_khoang.length >= 2,
      `${law.id} phải có danh sách điều khoản chi tiết`
    );
    for (const clause of law.dieu_khoang) {
      assert.equal(typeof clause, 'object');
      assert.ok(String(clause.tieu_de || '').trim().length > 0);
      assert.ok(
        String(clause.noi_dung || '').trim().length > 30,
        `${law.id} điều khoản "${clause.tieu_de}" không được thiếu nội dung`
      );
    }
  }

  const vb49Titles = mockLaws
    .get('vbhn_49_2026')
    .dieu_khoang.map((x) => x.tieu_de)
    .join(' | ');
  assert.ok(
    vb49Titles.includes('Phụ lục II') &&
      vb49Titles.includes('Phụ lục III') &&
      vb49Titles.includes('Phụ lục IV')
  );

  const modalVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/LegalDetailModal.vue'),
    'utf8'
  );
  assert.ok(
    modalVue.includes('addOrMergeBasis') && modalVue.includes('byDocKey'),
    'LegalDetailModal phải gộp các căn cứ trùng văn bản ở cột trái'
  );
  assert.ok(
    modalVue.includes('a.cited ? -1 : 1'),
    'LegalDetailModal phải đưa các điều khoản viện dẫn trực tiếp lên đầu'
  );
});

test('Phân hệ Tài liệu hướng dẫn (/guide) tích hợp đầy đủ quy trình cho Chuyên viên, Quản trị viên và cơ chế đóng/mở tối giản', async () => {
  const appVue = fs.readFileSync(path.join(__dirname, '../../frontend/src/App.vue'), 'utf8');
  const guideVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/GuideTab.vue'),
    'utf8'
  );
  const constantsJs = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/utils/constants.js'),
    'utf8'
  );
  const guideDataUrl = pathToFileURL(
    path.join(__dirname, '../../frontend/src/data/user-guide-data.js')
  ).href;
  const guideData = await import(guideDataUrl);

  assert.ok(constantsJs.includes("'guide'"), 'PAGES và PRIVATE_PAGES phải khai báo tuyến guide');
  assert.ok(
    /PRIVATE_PAGES\s*=\s*\[[^\]]*'guide'/.test(constantsJs),
    'Tuyến guide phải nằm trong PRIVATE_PAGES để chặn khách vãng lai'
  );
  assert.ok(
    appVue.includes('v-if="currentUser" href="/guide"') && appVue.includes('Tài liệu hướng dẫn'),
    'App.vue phải ẩn mục Tài liệu hướng dẫn đối với khách vãng lai'
  );
  assert.ok(
    appVue.includes('<GuideTab v-else-if="activePage === \'guide\' && currentUser"'),
    'App.vue chỉ kết xuất GuideTab khi đã đăng nhập'
  );
  assert.ok(
    guideVue.includes('toggleExpandAll') && guideVue.includes('jumpToWorkflowStep'),
    'GuideTab phải hỗ trợ đóng/mở từng mục và nhảy theo bước quy trình'
  );
  assert.equal(
    guideData.STAFF_GUIDE_SECTIONS.length,
    6,
    'Phải có đủ 6 quy trình hướng dẫn chi tiết cho Chuyên viên'
  );
  assert.equal(
    guideData.ADMIN_GUIDE_SECTIONS.length,
    5,
    'Phải có đủ 5 quy trình hướng dẫn chi tiết cho Quản trị viên'
  );
  assert.ok(guideData.GUIDE_FAQS.length >= 5, 'Phải có danh sách giải đáp tình huống thường gặp');
});

test('Đồng bộ 1-1 giữa mã nguồn, chú thích và Tài liệu hướng dẫn (Crawler thủ công, nhãn nút UI, không còn chú thích mẫu dư thừa)', () => {
  const rootDir = path.join(__dirname, '../..');
  const collectCodeFiles = (dir, out = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'dist', '.git', 'coverage'].includes(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        collectCodeFiles(fullPath, out);
      } else if (/\.(js|mjs|vue)$/.test(entry.name) && fullPath !== __filename) {
        out.push(fullPath);
      }
    }
    return out;
  };

  const allFiles = [
    ...collectCodeFiles(path.join(rootDir, 'backend')),
    ...collectCodeFiles(path.join(rootDir, 'frontend/src')),
  ];

  const FORBIDDEN_COMMENTS = [
    '// Mô-đun xử lý nghiệp vụ của hệ thống',
    '/kiểm toán-logs',
    '/thông tin đặc tả',
    '/thêm mới hoặc cập nhật',
  ];

  for (const filePath of allFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const relPath = path.relative(rootDir, filePath);
    for (const bad of FORBIDDEN_COMMENTS) {
      assert.ok(!content.includes(bad), `${relPath} vẫn còn chú thích cũ/lỗi dịch máy: "${bad}"`);
    }
  }

  // 1. Scheduler chỉ lập lịch quét nhắc hạn 07:00, không lập lịch tự động Crawler
  const schedulerJs = fs.readFileSync(path.join(rootDir, 'backend/utils/scheduler.js'), 'utf8');
  assert.ok(
    schedulerJs.includes('runComplianceDeadlineScan'),
    'scheduler.js phải duy trì lịch quét nhắc hạn tuân thủ'
  );
  assert.ok(
    !schedulerJs.includes('runCrawler'),
    'scheduler.js không được chứa mã lập lịch tự động Crawler đã ngưng dùng'
  );

  // 2. Tài liệu hướng dẫn khớp cơ chế kích hoạt thủ công Crawler và nhãn nút thực tế trên giao diện
  const guideDataRaw = fs.readFileSync(
    path.join(rootDir, 'frontend/src/data/user-guide-data.js'),
    'utf8'
  );
  assert.ok(
    !/tự động quét định kỳ|công tắc cấu hình.*chạy ngầm định kỳ|lập lịch tự động theo tuần/i.test(
      guideDataRaw
    ),
    'user-guide-data.js không được mô tả tính năng bật/tắt lịch tự động Crawler không tồn tại trong code'
  );
  assert.ok(
    guideDataRaw.includes('Đồng bộ dữ liệu pháp lý') &&
      guideDataRaw.includes('Chạy kiểm tra & cập nhật ngay'),
    'user-guide-data.js phải hướng dẫn đúng tên thẻ và nút kích hoạt Crawler hiện tại'
  );

  // 3. Đối chiếu các nhãn nút/thẻ cốt lõi giữa Tài liệu hướng dẫn và template Vue thực tế (chuẩn hóa &amp; -> &)
  const decodeHtmlAmp = (s) => s.replace(/&amp;/g, '&');
  const adminVue = decodeHtmlAmp(
    readVueWithImports(path.join(rootDir, 'frontend/src/components/AdminTab.vue'))
  );
  const classifyVue = decodeHtmlAmp(
    readVueWithImports(path.join(rootDir, 'frontend/src/components/ClassifyTab.vue'))
  );
  const qcvnVue = decodeHtmlAmp(
    readVueWithImports(path.join(rootDir, 'frontend/src/components/QCVNTab.vue'))
  );
  const modWorkspaceVue = decodeHtmlAmp(
    readVueWithImports(
      path.join(rootDir, 'frontend/src/components/moderation/ModerationWorkspace.vue')
    )
  );
  const modDrawerVue = decodeHtmlAmp(
    readVueWithImports(
      path.join(rootDir, 'frontend/src/components/moderation/ModerationDetailDrawer.vue')
    )
  );

  for (const label of [
    'Đồng bộ dữ liệu pháp lý',
    'Chạy kiểm tra & cập nhật ngay',
    'Xác minh nhạy cảm',
    'Quản lý Nhân viên',
    'Truy vết dữ liệu',
  ]) {
    assert.ok(
      adminVue.includes(label) && guideDataRaw.includes(label),
      `Nhãn "${label}" phải khớp giữa AdminTab.vue và user-guide-data.js`
    );
  }
  assert.ok(
    classifyVue.includes('Phân loại & Lưu dự án') && guideDataRaw.includes('Phân loại & Lưu dự án')
  );
  assert.ok(qcvnVue.includes('Đối chiếu quy chuẩn') && qcvnVue.includes('Lưu kết quả mẫu'));
  assert.ok(
    qcvnVue.includes('Lưu lượng xả thải F (m³/ngày):') &&
      guideDataRaw.includes('Lưu lượng xả thải F (m³/ngày)')
  );
  assert.ok(
    qcvnVue.includes('Gợi ý / Chọn bảng QCVN theo F & Cột') &&
      guideDataRaw.includes('Gợi ý / Chọn bảng QCVN theo F & Cột')
  );
  assert.ok(modWorkspaceVue.includes('Xem xét') && guideDataRaw.includes('Xem xét'));
  assert.ok(
    modDrawerVue.includes('Xác nhận phê duyệt chính thức') &&
      guideDataRaw.includes('Xác nhận phê duyệt chính thức')
  );

  // Không dùng dấu dash dài (" — ") để ngắt câu/tiêu đề trên giao diện và tài liệu hướng dẫn
  for (const [name, content] of [
    ['AdminTab.vue', adminVue],
    ['ClassifyTab.vue', classifyVue],
    ['QCVNTab.vue', qcvnVue],
    ['ModerationWorkspace.vue', modWorkspaceVue],
    ['ModerationDetailDrawer.vue', modDrawerVue],
    ['user-guide-data.js', guideDataRaw],
  ]) {
    const nonCommentLines = content.split(/\r?\n/).filter((l) => {
      const t = l.trim();
      return t && !t.startsWith('//') && !t.startsWith('<!--') && !t.startsWith('*');
    });
    assert.equal(
      nonCommentLines.some((l) => l.includes(' — ')),
      false,
      `${name} không được chứa dấu dash dài (" — ") trong nội dung hiển thị`
    );
  }
});

test('readCssWithImports ghép đúng thứ tự và trùng khớp byte với nội dung gốc', () => {
  const os = require('node:os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'read-css-test-'));
  try {
    const partA = '/* A */\n.a {\n  color: red;\n}\n';
    const partB = '/* B */\n.b {\n  color: blue;\n}\n';
    fs.writeFileSync(path.join(tmpDir, 'a.css'), partA, 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'b.css'), partB, 'utf8');
    fs.writeFileSync(
      path.join(tmpDir, 'index.css'),
      "@import './a.css';\n@import './b.css';\n",
      'utf8'
    );

    const resolved = readCssWithImports(path.join(tmpDir, 'index.css'));
    assert.equal(resolved, `${partA}\n${partB}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
