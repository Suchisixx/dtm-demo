// Kiểm thử toàn trình luồng Web Crawler -> Chuẩn hóa số hiệu / điều khoản -> Bảo toàn dữ liệu đã xác minh -> Cổng lọc API công khai.

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const db = require('../config/db');
const { JWT_SECRET, COOKIE_NAME } = require('../utils/constants');
const lawsRouter = require('../routes/laws');
const {
  getLawIdFromSlug,
  extractStandardizedSoAndYear,
  crawlDocument,
  runCrawler,
} = require('../utils/crawler');

test('Chuẩn hóa slug và số hiệu văn bản từ Crawler chính xác cho QCVN, VBHN, QĐ-TTg và NQ-HĐND', () => {
  assert.equal(getLawIdFromSlug('nghi-dinh-83-2026-nd-cp'), 'nd_83_2026');
  assert.equal(getLawIdFromSlug('quyet-dinh-1788-qd-ttg'), 'qd_1788');
  assert.equal(getLawIdFromSlug('nghi-quyet-61-2026-nq-hdnd'), 'nq_61_2026');
  assert.equal(getLawIdFromSlug('van-ban-hop-nhat-49-vbhn-bnnmt'), 'vbhn_49');

  const qcvn = extractStandardizedSoAndYear(
    'qcvn-40-2025-btnmt',
    'Quy chuẩn kỹ thuật quốc gia QCVN 40:2025/BTNMT về nước thải công nghiệp'
  );
  assert.equal(qcvn.so, 'QCVN 40:2025/BTNMT');
  assert.equal(qcvn.year, 2025);

  const qd = extractStandardizedSoAndYear(
    'quyet-dinh-1788-qd-ttg',
    'Quyết định 1788/QĐ-TTg xử lý cơ sở ô nhiễm nghiêm trọng'
  );
  assert.equal(qd.so, '1788/QĐ-TTg');

  const vbhn = extractStandardizedSoAndYear(
    'van-ban-hop-nhat-49-vbhn-bnnmt',
    'Văn bản hợp nhất 49/VBHN-BNNMT'
  );
  assert.equal(vbhn.so, '49/VBHN-BNNMT');
});

test('crawlDocument tự động bóc tách điều khoản từ trang chính khi văn bản 1 trang không có subpageUrls', async () => {
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Quyết định 42/2026/QĐ-TTg quy định lộ trình áp dụng quy chuẩn khí thải | Luật Môi Trường</title>
        <meta name="description" content="Quy định lộ trình áp dụng quy chuẩn khí thải phương tiện giao thông." />
      </head>
      <body>
        <main>
          <h1>Quyết định 42/2026/QĐ-TTg</h1>
          Điều 1. Phạm vi điều chỉnh và đối tượng áp dụng
          Quyết định này quy định lộ trình áp dụng quy chuẩn kỹ thuật quốc gia về khí thải đối với phương tiện cơ giới.
          Điều 2. Lộ trình áp dụng
          Áp dụng mức khí thải theo từng giai đoạn kiểm định môi trường từ năm 2026.
        </main>
      </body>
    </html>
  `;

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => html,
  });

  const doc = await crawlDocument('https://www.luatmoitruong.vn/quyet-dinh-42-2026-qd-ttg', [], {
    fetchImpl: mockFetch,
    delayMs: 0,
  });

  assert.equal(doc.isExpired, false);
  assert.equal(doc.so, '42/2026/QĐ-TTg');
  assert.equal(doc.issuing_agency, 'Thủ tướng Chính phủ');
  assert.ok(Array.isArray(doc.dieu_khoang) && doc.dieu_khoang.length >= 2);
  assert.ok(doc.dieu_khoang[0].tieu_de.includes('Điều 1'));
  assert.ok(doc.dieu_khoang[0].noi_dung.includes('phương tiện cơ giới'));
});

test('runCrawler bảo toàn văn bản đã xác minh (da_xac_minh), chống tạo trùng theo số hiệu và ẩn văn bản cho_duyet khỏi API công khai', async () => {
  const memLaws = [
    {
      id: 'vbhn_49_2026',
      type: 'vbhn',
      year: 2026,
      sort_date: '2026-01-29',
      so: '49/VBHN-BNNMT',
      ten: 'Văn bản hợp nhất 49/VBHN-BNNMT chuẩn đã duyệt',
      hieuluc: 'Đang có hiệu lực',
      status: 'con_hieu_luc',
      mo_ta: 'Bản hợp nhất chuẩn đã được Quản trị viên xác minh',
      dieu_khoang: [
        {
          tieu_de: 'Phụ lục III — Nhóm I',
          noi_dung: 'Nội dung Phụ lục III đã xác minh không được phép bị xóa trắng.',
        },
      ],
      link: 'https://www.luatmoitruong.vn/vbhn-49-cu',
      last_crawled_mod: '2026-01-01',
      verification_status: 'da_xac_minh',
    },
  ];
  const memHistory = [];
  const memImpacts = [];
  const memCandidates = [];

  const mockDb = {
    async query(sql, params = []) {
      if (sql.includes('FROM laws')) {
        return { rows: memLaws.map((r) => ({ ...r })) };
      }
      if (sql.startsWith('UPDATE laws SET last_crawled_mod')) {
        const [mod, id] = params;
        const target = memLaws.find((l) => l.id === id);
        if (target) target.last_crawled_mod = mod;
        return { rowCount: target ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO laws')) {
        memLaws.push({
          id: params[0],
          type: params[1],
          year: params[2],
          sort_date: params[3],
          so: params[4],
          ten: params[5],
          hieuluc: params[6],
          status: params[7],
          mo_ta: params[8],
          dieu_khoang: JSON.parse(params[9]),
          link: params[10],
          last_crawled_mod: params[11],
          issuing_agency: params[12] || null,
          detection_source: 'crawler',
          verification_status: 'cho_duyet',
        });
        return { rowCount: 1 };
      }
      if (sql.includes('INSERT INTO law_update_history')) {
        memHistory.push({ law_id: params[0], action: params[1], description: params[3] });
        return { rowCount: 1 };
      }
      if (sql.includes('FROM classification_thresholds')) {
        return {
          rows: [
            {
              id: 1,
              industry_code: 'xi_mang',
              process_stage: '',
              project_group: 'Nhóm I',
              legal_doc_required: 'DTM',
              legal_ref: 'Phụ lục III VBHN 49/VBHN-BNNMT',
            },
          ],
        };
      }
      if (sql.includes('FROM qcvns')) return { rows: [] };
      if (sql.includes('SELECT id FROM law_rule_impacts')) return { rowCount: 0, rows: [] };
      if (sql.includes('INSERT INTO law_rule_impacts')) {
        const row = { id: memImpacts.length + 1, law_id: params[0], status: 'dang_mo' };
        memImpacts.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('SELECT id FROM rule_candidates')) return { rowCount: 0, rows: [] };
      if (sql.includes('INSERT INTO rule_candidates')) {
        const row = { id: memCandidates.length + 1, law_id: params[0], status: 'cho_duyet' };
        memCandidates.push(row);
        return { rows: [row], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const sitemapXml = `
    <urlset>
      <url>
        <loc>https://www.luatmoitruong.vn/van-ban-hop-nhat-49-vbhn-bnnmt</loc>
        <lastmod>2026-05-10</lastmod>
      </url>
      <url>
        <loc>https://www.luatmoitruong.vn/thong-tu-88-2026-tt-bnnmt</loc>
        <lastmod>2026-05-12</lastmod>
      </url>
    </urlset>
  `;

  const mockFetch = async (url) => {
    if (url.includes('sitemap-pages.xml')) {
      return { ok: true, status: 200, text: async () => sitemapXml };
    }
    if (url.includes('van-ban-hop-nhat-49-vbhn-bnnmt')) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          `<html><head><title>Văn bản hợp nhất 49/VBHN-BNNMT</title></head><body><main>Nội dung trang ngoài rút gọn</main></body></html>`,
      };
    }
    return {
      ok: true,
      status: 200,
      text: async () =>
        `<html><head><title>Thông tư 88/2026/TT-BNNMT quy định đánh giá tác động môi trường mới</title></head><body><main>Điều 1. Phạm vi điều chỉnh\nHướng dẫn mới về đánh giá tác động môi trường và giấy phép môi trường.</main></body></html>`,
    };
  };

  const stats = await runCrawler(null, {
    db: mockDb,
    fetchImpl: mockFetch,
    delayMs: 0,
    docDelayMs: 0,
  });

  // 1. Đối chiếu theo số hiệu 49/VBHN-BNNMT: không tạo dòng trùng vbhn_49, bảo toàn nguyên vẹn điều khoản đã duyệt của vbhn_49_2026!
  assert.equal(stats.createdCount, 1);
  assert.equal(stats.protectedVerifiedCount, 1);
  assert.equal(memLaws.length, 2);
  const preservedVb49 = memLaws.find((l) => l.id === 'vbhn_49_2026');
  assert.equal(
    preservedVb49.dieu_khoang[0].noi_dung,
    'Nội dung Phụ lục III đã xác minh không được phép bị xóa trắng.'
  );
  assert.ok(
    memImpacts.length >= 1,
    'Phải tạo cảnh báo tác động khi văn bản đã duyệt có thay đổi trên nguồn'
  );
  assert.ok(memCandidates.length >= 1, 'Phải tạo đề xuất chờ kiểm duyệt cho văn bản mới/cập nhật');

  // 2. Kiểm tra cổng lọc trên GET /api/laws công khai vs Admin (?includeUnverified=1)
  const origQuery = db.query.bind(db);
  db.query = mockDb.query;
  const app = express();
  app.use(cookieParser());
  app.use('/api/laws', lawsRouter);
  const server = app.listen(0);
  const { port } = server.address();

  try {
    const pubRes = await fetch(`http://127.0.0.1:${port}/api/laws`);
    const pubLaws = await pubRes.json();
    assert.equal(
      pubLaws.length,
      1,
      'API công khai chỉ được trả văn bản da_xac_minh, ẩn văn bản cho_duyet mới crawl'
    );
    assert.equal(pubLaws[0].id, 'vbhn_49_2026');

    const adminToken = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, JWT_SECRET, {
      expiresIn: '1h',
    });
    const admRes = await fetch(`http://127.0.0.1:${port}/api/laws?includeUnverified=1`, {
      headers: { Cookie: `${COOKIE_NAME}=${adminToken}` },
    });
    const admLaws = await admRes.json();
    assert.equal(
      admLaws.length,
      2,
      'Admin truyền includeUnverified=1 phải xem được cả văn bản cho_duyet'
    );
  } finally {
    db.query = origQuery;
    await new Promise((resolve) => server.close(resolve));
  }
});
