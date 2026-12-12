const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const {
  sendValidationError,
  isPlainObject,
  isNonEmptyString,
  parsePositiveInt,
  parseFiniteNumber,
  isValidDateIso,
  isValidHttpUrl,
} = require('../utils/validation');

test('Backend validation helpers kiểm tra chặt kiểu dữ liệu, khoảng số, ngày ISO và URL', () => {
  assert.equal(isNonEmptyString('   '), false);
  assert.equal(isNonEmptyString('Dự án A'), true);
  assert.equal(isPlainObject({ a: 1 }), true);
  assert.equal(isPlainObject([]), false);

  assert.equal(parsePositiveInt('42'), 42);
  assert.equal(parsePositiveInt('0'), null);
  assert.equal(parsePositiveInt('-5'), null);
  assert.equal(parsePositiveInt('abc'), null);
  assert.equal(parsePositiveInt('12abc'), null);

  assert.deepEqual(parseFiniteNumber('10,5', { min: 0, max: 100 }), { ok: true, value: 10.5 });
  assert.deepEqual(parseFiniteNumber('-1', { min: 0 }), { ok: false, value: null });
  assert.deepEqual(parseFiniteNumber('abc', { min: 0 }), { ok: false, value: null });
  assert.deepEqual(parseFiniteNumber('', { allowNull: true }), { ok: true, value: null });

  assert.equal(isValidDateIso('2026-02-28'), true);
  assert.equal(isValidDateIso('2026-02-30'), false);
  assert.equal(isValidDateIso('28/02/2026'), false);

  assert.equal(isValidHttpUrl('https://luatmoitruong.vn/vbhn-49'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);

  let statusCode = null;
  let body = null;
  const mockRes = {
    status(s) {
      statusCode = s;
      return this;
    },
    json(b) {
      body = b;
      return this;
    },
  };
  sendValidationError(mockRes, 'Dữ liệu chưa hợp lệ', { name: 'Vui lòng nhập tên dự án.' }, 400);
  assert.equal(statusCode, 400);
  assert.equal(body.error, 'Dữ liệu chưa hợp lệ');
  assert.equal(body.fieldErrors.name, 'Vui lòng nhập tên dự án.');
});

test('Frontend formValidation & legalDocumentParser phân tích đúng 5 cấp Chương -> Mục -> Điều -> Khoản -> Điểm và bảo toàn nguyên văn', async () => {
  const parserMod = await import(
    pathToFileURL(path.join(__dirname, '../../frontend/src/utils/legalDocumentParser.js')).href
  );
  const valMod = await import(
    pathToFileURL(path.join(__dirname, '../../frontend/src/utils/formValidation.js')).href
  );

  // 1. Form validation helpers
  assert.ok(valMod.validateRequired('   ', 'tên dự án').includes('tên dự án'));
  assert.equal(valMod.validateRequired('Nhà máy X', 'tên dự án'), '');
  assert.ok(valMod.validateNumber(-5, { min: 0, label: 'Công suất' }).includes('nhỏ hơn 0'));
  assert.ok(valMod.validateDateOrder('2026-05-01', '2026-04-01').includes('nhỏ hơn'));
  assert.ok(valMod.validateVietnamCoords(99, 106).lat.includes('Vĩ độ'));

  // 2. Legal document parser — 5 cấp
  const structured = parserMod.parseLegalDocumentStructure([
    { tieu_de: 'Chương I. QUY ĐỊNH CHUNG', noi_dung: '' },
    { tieu_de: 'Mục 1. Phạm vi và đối tượng', noi_dung: '' },
    {
      tieu_de: 'Điều 1. Phạm vi điều chỉnh',
      noi_dung:
        '1. Quy định chung về bảo vệ môi trường.\n2. Chi tiết áp dụng:\na) Đối với dự án Nhóm I.\nb) Đối với dự án Nhóm II.',
    },
  ]);

  assert.equal(structured.hasChapters, true);
  assert.equal(structured.chapters.length, 1);
  assert.equal(structured.chapters[0].title, 'Chương I. QUY ĐỊNH CHUNG');
  assert.equal(structured.chapters[0].items.length, 1);
  assert.equal(structured.chapters[0].items[0].sectionTitle, 'Mục 1. Phạm vi và đối tượng');
  assert.equal(structured.chapters[0].items[0].title, 'Điều 1. Phạm vi điều chỉnh');
  const types = structured.chapters[0].items[0].blocks.map((b) => b.type);
  assert.deepEqual(types, ['clause', 'clause', 'point', 'point']);

  // 3. Văn bản không có Chương vẫn giữ nguyên nội dung gốc không tự suy đoán Chương
  const plain = parserMod.parseLegalDocumentStructure([
    { tieu_de: 'Điều 28. Tiêu chí phân loại', noi_dung: 'Nội dung nguyên bản không bị cắt xén.' },
  ]);
  assert.equal(plain.hasChapters, false);
  assert.equal(plain.flatArticles[0].blocks[0].text, 'Nội dung nguyên bản không bị cắt xén.');

  // 4. Tách dòng khi tiêu đề Điều ở phần giới thiệu chương bị dính sát nhau (không có khoảng trắng ở giữa)
  const stuckChapter = parserMod.parseLegalDocumentStructure([
    {
      tieu_de: 'Chương I. QUY ĐỊNH CHUNG',
      noi_dung: 'Điều 1. Phạm vi điều chỉnhĐiều 2. Đối tượng áp dụngĐiều 3. Giải thích từ ngữ',
    },
  ]);
  assert.equal(stuckChapter.chapters[0].introBlocks.length, 3);
  assert.deepEqual(
    stuckChapter.chapters[0].introBlocks.map((b) => b.text),
    ['Điều 1. Phạm vi điều chỉnh', 'Điều 2. Đối tượng áp dụng', 'Điều 3. Giải thích từ ngữ']
  );
});
