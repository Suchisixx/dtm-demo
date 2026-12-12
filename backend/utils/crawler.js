// Bộ thu thập văn bản pháp luật từ luatmoitruong.vn: đọc sitemap, bóc tách điều khoản, chống trùng lặp, bảo toàn bản đã xác minh và đồng bộ đề xuất rà soát.

const cheerio = require('cheerio');
const defaultDb = require('../config/db');
const logger = require('./logger');
const { syncCrawlerEvents } = require('../services/crawler-sync-service');
const { parseJsonSafe } = require('../services/repository-shared');
const {
  taoMaBamNoiDungVanBan,
  taoThongBaoPhapLy,
} = require('../services/thong-bao-phap-ly-service');
const { buildCrawlRunMetrics, recordCrawlRunMetrics } = require('../services/crawler-metrics');

// Khóa không cho nhiều phiên thu thập dữ liệu chạy chồng nhau
let isCrawlerRunning = false;

function getCrawlerRunningState() {
  return isCrawlerRunning;
}

// Hàm hỗ trợ tải trang có giới hạn thời gian và chuỗi User-Agent nhận diện
async function fetchWithTimeout(url, timeoutMs = 15000, fetchImpl = fetch) {
  return fetchImpl(url, {
    headers: {
      'User-Agent': 'ETC-LegalHub-Crawler/2.0 (Environmental Regulatory Sync Engine)',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

// Chuẩn hóa chuỗi định danh đường dẫn thành mã văn bản dùng trong cơ sở dữ liệu
function getLawIdFromSlug(slug) {
  let id = String(slug || '')
    .trim()
    .toLowerCase()
    .replace(/^nghi-dinh-/, 'nd_')
    .replace(/^thong-tu-/, 'tt_')
    .replace(/^luat-/, 'luat_')
    .replace(/^qcvn-/, 'qcvn_')
    .replace(/^van-ban-hop-nhat-/, 'vbhn_')
    .replace(/^quyet-dinh-/, 'qd_')
    .replace(/^nghi-quyet-/, 'nq_')
    .replace(/-/g, '_');

  // Loại bỏ đầy đủ các hậu tố cơ quan / loại văn bản lặp lại ở cuối slug để tránh sinh bản ghi trùng
  id = id.replace(
    /_(nd_cp|tt_btnmt|tt_bnnmt|tt_bnnptnt|tt_byt|tt_bct|qh15|qh14|qh13|qd_ttg|nq_cp|nq_hdnd|vbhn_bnnmt|vbhn_btnmt|btnmt|bnnmt)$/,
    ''
  );
  return id;
}

// Chuẩn hóa khóa số hiệu để đối chiếu chống trùng văn bản trong CSDL (VD: "49/VBHN-BNNMT" -> "49VBHNBNNMT")
function normalizeLawCodeKey(so) {
  if (!so) return '';
  return String(so)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Z0-9]/g, '');
}

// Chuẩn hóa loại văn bản
function getLawTypeFromSlug(slug) {
  const lower = String(slug || '').toLowerCase();
  if (lower.startsWith('van-ban-hop-nhat-') || /(?:^|-)vbhn(?:-|$)/.test(lower)) return 'vbhn';
  if (lower.startsWith('nghi-dinh-')) return 'nd';
  if (lower.startsWith('thong-tu-')) return 'tt';
  if (lower.startsWith('luat-')) return 'luat';
  if (lower.startsWith('qcvn-')) return 'qcvn';
  if (lower.startsWith('quyet-dinh-')) return 'qd';
  if (lower.startsWith('nghi-quyet-')) return 'nq';
  return 'luat';
}

// Chuẩn hóa số hiệu và năm ban hành từ tiêu đề & slug (hỗ trợ đúng chuẩn QCVN, VBHN, QĐ-TTg, NQ-CP/NQ-HĐND, NĐ-CP, TT)
function extractStandardizedSoAndYear(slug, docTitle = '') {
  const cleanSlug = String(slug || '')
    .trim()
    .toLowerCase();
  const title = String(docTitle || '').trim();
  const id = getLawIdFromSlug(cleanSlug);

  let year = new Date().getFullYear();
  const yearMatch = `${title} ${cleanSlug}`.match(/\b(20[0-9]{2}|19[0-9]{2})\b/);
  if (yearMatch) {
    year = parseInt(yearMatch[1], 10);
  }

  if (id === 'luat_tai_nguyen_nuoc' || title.includes('Tài nguyên nước')) {
    return { so: '28/2023/QH15', year: 2023 };
  }
  if (
    id === 'luat_bvmt_2020' ||
    id === 'luat_bao_ve_moi_truong' ||
    title.includes('Bảo vệ môi trường 2020')
  ) {
    return { so: '72/2020/QH14', year: 2020 };
  }

  // 1. Nhận diện QCVN (VD: QCVN 40:2025/BTNMT hoặc slug qcvn-40-2025-btnmt)
  const qcvnTitleMatch = title.match(
    /\bQCVN\s*([0-9A-Za-z\-]+)\s*:\s*(20[0-9]{2}|19[0-9]{2})(?:\/([A-Za-zĐđ]+))?/i
  );
  if (qcvnTitleMatch) {
    const code = qcvnTitleMatch[1].toUpperCase();
    const yr = parseInt(qcvnTitleMatch[2], 10);
    const agency = (qcvnTitleMatch[3] || 'BTNMT').toUpperCase();
    return { so: `QCVN ${code}:${yr}/${agency}`, year: yr };
  }
  const qcvnSlugMatch = cleanSlug.match(
    /^qcvn-([0-9a-z]+)-(20[0-9]{2}|19[0-9]{2})(?:-([a-z0-9]+))?$/i
  );
  if (qcvnSlugMatch) {
    const code = qcvnSlugMatch[1].toUpperCase();
    const yr = parseInt(qcvnSlugMatch[2], 10);
    const agency = (qcvnSlugMatch[3] || 'BTNMT').toUpperCase();
    return { so: `QCVN ${code}:${yr}/${agency}`, year: yr };
  }

  // 2. Nhận diện Văn bản hợp nhất (VD: 49/VBHN-BNNMT)
  const vbhnMatch = title.match(/\b([0-9]+\/VBHN-[A-Za-z0-9Đđ-]+)\b/i);
  if (vbhnMatch) {
    return { so: vbhnMatch[1].trim().toUpperCase(), year };
  }
  const slugVbhnMatch = cleanSlug.match(/(?:^|-)([0-9]+)-vbhn-([a-z0-9-]+)$/i);
  if (slugVbhnMatch) {
    return {
      so: `${slugVbhnMatch[1]}/VBHN-${slugVbhnMatch[2].replace(/-/g, '').toUpperCase()}`,
      year,
    };
  }

  // 3. Nhận diện số hiệu hành chính trong tiêu đề
  const soMatch = title.match(
    /([0-9]+(?:\.[0-9]+)?(?:\/[0-9]{4})?\/[A-Za-z0-9Đđ\u00C0-\u1EF9\/-]+)/i
  );
  if (soMatch) {
    const normalizedSo = soMatch[1]
      .trim()
      .replace(/\/ND-CP$/i, '/NĐ-CP')
      .replace(/\/QD-TTG$/i, '/QĐ-TTg')
      .replace(/\/QD\/TTG$/i, '/QĐ-TTg')
      .replace(/\/NQ-HDND$/i, '/NQ-HĐND');
    return { so: normalizedSo, year };
  }

  // 4. Phân tích từ slug nếu tiêu đề không chứa số hiệu tường minh
  const slugBody = cleanSlug.replace(
    /^(luat|nghi-dinh|thong-tu|quyet-dinh|qcvn|van-ban-hop-nhat|nghi-quyet)-/,
    ''
  );
  if (slugBody) {
    let formatted = slugBody
      .replace(/-nd-cp$/i, '/NĐ-CP')
      .replace(/-qd-ttg$/i, '/QĐ-TTg')
      .replace(/-nq-cp$/i, '/NQ-CP')
      .replace(/-nq-hdnd$/i, '/NQ-HĐND')
      .replace(/-tt-([a-z0-9]+)$/i, (_, ag) => `/TT-${ag.toUpperCase()}`)
      .replace(/-qh([0-9]+)$/i, '/QH$1')
      .replace(/-/g, '/');
    formatted = formatted.replace(/\/([a-z])/g, (_, ch) => `/${ch.toUpperCase()}`);
    return { so: formatted, year };
  }

  return { so: title || cleanSlug.toUpperCase(), year };
}

function inferIssuingAgency(type, so = '', docTitle = '') {
  const upperSo = String(so || '').toUpperCase();
  const t = String(type || '').toLowerCase();
  if (upperSo.includes('/QH') || t === 'luat') return 'Quốc hội';
  if (
    upperSo.includes('NĐ-CP') ||
    upperSo.includes('ND-CP') ||
    upperSo.includes('NQ-CP') ||
    t === 'nd'
  )
    return 'Chính phủ';
  if (upperSo.includes('QĐ-TTG') || upperSo.includes('QD-TTG')) return 'Thủ tướng Chính phủ';
  if (upperSo.includes('NQ-HĐND')) return 'Hội đồng nhân dân cấp tỉnh';
  if (upperSo.includes('BNNMT') || /nông nghiệp và môi trường/i.test(docTitle))
    return 'Bộ Nông nghiệp và Môi trường';
  if (upperSo.includes('BTNMT') || t === 'tt' || t === 'qcvn' || t === 'vbhn')
    return 'Bộ Tài nguyên và Môi trường';
  return 'Cơ quan nhà nước có thẩm quyền';
}

function cleanProvisionText(raw, docTitle = '', provisionTitle = '') {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.trim();

  // 1. Loại bỏ các chuỗi rác tiếng Anh đầu trang sinh ra từ trang tài liệu
  text = text.replace(/For the complete documentation index, see llms\.txt\.\s*/gi, '');
  text = text.replace(/This page is also available as Markdown\.\s*/gi, '');
  text = text.replace(/CopyOn this page\s*/gi, '');
  text = text.replace(/On this page\s*/gi, '');

  // 2. Loại bỏ thanh điều hướng Trước/Sau và ngày cập nhật ở cuối trang
  text = text.replace(/Previous[\s\S]*?Next[\s\S]*?(Last updated.*ago)?$/i, '');
  text = text.replace(/Previous\s*.*Next\s*.*$/i, '');
  text = text.replace(/Last updated\s+[0-9]+\s+[a-z\s]+ago\s*$/i, '');

  // 3. Loại bỏ đường dẫn điều hướng dính liền tiêu đề ở đầu trang
  const docBase = docTitle
    .replace(/\s*—.*$/, '')
    .replace(/\s*[0-9]{4}.*$/, '')
    .trim();
  if (docBase && text.startsWith(docBase)) {
    text = text.slice(docBase.length).trim();
  }
  if (docTitle && text.startsWith(docTitle.trim())) {
    text = text.slice(docTitle.trim().length).trim();
  }

  // Loại bỏ tiêu đề điều khoản nếu lặp lại ngay đầu nội dung
  if (provisionTitle && text.startsWith(provisionTitle.trim())) {
    text = text.slice(provisionTitle.trim().length).trim();
  }

  // Loại bỏ câu dẫn tải tệp phụ lục rỗng nghĩa trên web nguồn nhưng giữ nguyên cấu trúc xuống dòng
  text = text
    .replace(/Nhấn vào đây để xem hoặc tải Phụ lục\\?/gi, '')
    .replace(/Xem chi tiết hoặc tải xuống Phụ lục[^>\n]*>>?/gi, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

/**
 * Bóc tách điều khoản từ trang chính đối với các văn bản đăng trên 1 trang đơn (không có subpageUrls).
 * Đảm bảo mọi văn bản thu thập hợp lệ đều có mảng { tieu_de, noi_dung } không rỗng.
 */
function extractSinglePageClauses($, docTitle = '', so = '', metaDesc = '') {
  const $clone = cheerio.load($.html());
  $clone(
    '.llms-txt, .vp-doc-footer, .pager, .pager-container, nav, .table-of-contents, .outline, footer, .breadcrumb, script, style'
  ).remove();

  // 1. Thử tách theo các thẻ tiêu đề h2 / h3 nếu trang có chia mục rõ ràng
  const clauses = [];
  const headings = $clone(
    'main h2, main h3, article h2, article h3, .markdown-section h2, .markdown-section h3'
  );
  if (headings.length >= 2) {
    headings.each((_, el) => {
      const headingTitle = $clone(el).text().replace(/\s+/g, ' ').trim();
      if (!headingTitle || /^(mục lục|nội dung chính|tài liệu liên quan)$/i.test(headingTitle))
        return;
      const parts = [];
      let next = $clone(el).next();
      while (next.length && !next.is('h1, h2, h3')) {
        const seg = next.text().replace(/\s+/g, ' ').trim();
        if (seg) parts.push(seg);
        next = next.next();
      }
      const body = cleanProvisionText(parts.join('\n'), docTitle, headingTitle);
      if (body && body.length >= 15) {
        clauses.push({ tieu_de: headingTitle, noi_dung: body });
      }
    });
    if (clauses.length > 0) return clauses;
  }

  // 2. Thử tách theo mốc "Chương", "Mục", "Điều 1.", "Điều 2." trong văn bản thuần của trang chính
  const rawMain = (
    $clone('main').text() ||
    $clone('.markdown-section').text() ||
    $clone('article').text() ||
    $clone('body').text() ||
    ''
  ).replace(/\r\n?/g, '\n');

  const cleanedFull = cleanProvisionText(rawMain, docTitle, '');
  const articleRegex =
    /(?:^|\n)\s*((?:Chương\s+[IVXLCDM0-9]+[^\n]{0,140}|Mục\s+[0-9IVXLCDM]+[^\n]{0,140}|Điều\s+[0-9]+[a-z]?\s*[.:–-][^\n]{0,140}))/gi;
  const matches = [...cleanedFull.matchAll(articleRegex)];

  if (matches.length >= 1) {
    for (let i = 0; i < matches.length; i += 1) {
      const startIdx = matches[i].index;
      const endIdx = i + 1 < matches.length ? matches[i + 1].index : cleanedFull.length;
      const titleLine = matches[i][1].replace(/\s+/g, ' ').trim();
      const rawSlice = cleanedFull.slice(startIdx, endIdx).trim();
      const body = cleanProvisionText(rawSlice, docTitle, titleLine);
      if (titleLine && (body || /^(Chương|Mục)\s+/i.test(titleLine))) {
        clauses.push({ tieu_de: titleLine, noi_dung: body || titleLine });
      }
    }
    if (clauses.length > 0) return clauses;
  }

  // 3. Nếu trang gốc chỉ đăng tóm tắt / toàn văn ngắn không chia Điều: giữ nguyên nội dung thay vì cắt ngắn tùy tiện
  const fallbackBody =
    cleanedFull.length >= 25
      ? cleanedFull
      : metaDesc ||
        `Quy định chi tiết thuộc ${docTitle || so}. Vui lòng mở liên kết văn bản gốc để đối chiếu toàn văn.`;

  return [
    {
      tieu_de: `Điều 1. Phạm vi điều chỉnh và nội dung chính (${so || docTitle})`,
      noi_dung: fallbackBody,
    },
  ];
}

function isLawVerifiedRecord(record) {
  if (!record) return false;
  const st = String(record.verification_status || 'da_xac_minh')
    .trim()
    .toLowerCase();
  return ['da_xac_minh', 'verified', 'approved', 'da_duyet'].includes(st);
}

// 1. Tải sơ đồ trang và lấy địa chỉ trang cùng ngày sửa đổi gần nhất
async function fetchAndParseSitemap(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  logger.info('Đang tải sitemap từ luatmoitruong.vn...');
  const response = await fetchWithTimeout(
    'https://www.luatmoitruong.vn/sitemap-pages.xml',
    15000,
    fetchImpl
  );
  if (!response.ok) {
    throw new Error(`Không thể tải sitemap-pages.xml. HTTP Status: ${response.status}`);
  }
  const xmlText = await response.text();

  const urlRegex = /<url>([\s\S]*?)<\/url>/g;
  let match;
  const entries = [];

  while ((match = urlRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const locMatch = block.match(/<loc>([^<]+)<\/loc>/);
    const lastmodMatch = block.match(/<lastmod>([^<]+)<\/lastmod>/);
    if (locMatch) {
      entries.push({
        loc: locMatch[1].trim(),
        lastmod: lastmodMatch ? lastmodMatch[1].trim() : null,
      });
    }
  }

  logger.info(`Đã phân tích sitemap: Tìm thấy tổng cộng ${entries.length} URLs.`);
  return entries;
}

// 2. Thu thập trang văn bản và kiểm tra hiệu lực trước khi phân tích các trang con
async function crawlDocument(mainUrl, subpageUrls = [], options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const delayMs = options.delayMs !== undefined ? options.delayMs : 150;
  logger.info(`Đang kiểm tra trang gốc: ${mainUrl}`);

  const mainRes = await fetchWithTimeout(mainUrl, 15000, fetchImpl);
  if (!mainRes.ok) {
    throw new Error(`Lỗi khi tải trang gốc ${mainUrl}. HTTP ${mainRes.status}`);
  }
  const mainHtml = await mainRes.text();
  const $ = cheerio.load(mainHtml);

  const titleText = $('title').text() || '';
  const docTitle = titleText.split('|')[0].split(' - ')[0].trim() || $('h1').first().text().trim();
  const metaDesc = $('meta[name="description"]').attr('content') || '';

  const mainIntroText = ($('main').text() || $.text() || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500)
    .toLowerCase();
  const metaText = metaDesc.toLowerCase();
  const titleLower = titleText.toLowerCase();

  const isExpired =
    titleLower.includes('hết hiệu lực') ||
    metaText.includes('hết hiệu lực toàn bộ') ||
    metaText.includes('đã hết hiệu lực') ||
    mainIntroText.includes('tình trạng: hết hiệu lực') ||
    mainIntroText.includes('trạng thái: hết hiệu lực') ||
    mainIntroText.includes('văn bản đã hết hiệu lực');

  const urlObj = new URL(mainUrl);
  const slug = urlObj.pathname.split('/').filter(Boolean)[0] || '';
  const type = getLawTypeFromSlug(slug);
  const id = getLawIdFromSlug(slug);
  const { so, year } = extractStandardizedSoAndYear(slug, docTitle);
  const issuingAgency = inferIssuingAgency(type, so, docTitle);

  if (isExpired) {
    logger.info(
      `[Crawler Notification] Phát hiện văn bản hết hiệu lực: "${docTitle}" (${mainUrl})`
    );
    return { isExpired: true, id, so, year, type, docTitle, mainUrl };
  }

  const clauses = [];
  const sortedSubpages = [...subpageUrls].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );

  for (const subUrl of sortedSubpages) {
    try {
      logger.info(`  -> Quét điều khoản con: ${subUrl}`);
      const subRes = await fetchWithTimeout(subUrl, 15000, fetchImpl);
      if (!subRes.ok) continue;
      const subHtml = await subRes.text();
      const $sub = cheerio.load(subHtml);

      $sub(
        '.llms-txt, .vp-doc-footer, .pager, .pager-container, nav, .table-of-contents, .outline, footer, .breadcrumb'
      ).remove();

      const subTitle =
        $sub('h1').first().text().trim() || $sub('title').text().split('|')[0].trim();

      let subContent = $sub('main').text().trim();
      if (!subContent) {
        subContent = $sub('.markdown-section').text().trim() || $sub('article').text().trim();
      }

      const cleanContent = cleanProvisionText(
        subContent
          .replace(/\r\n?/g, '\n')
          .replace(/[ \t]+/g, ' ')
          .replace(/\n+/g, '\n')
          .trim(),
        docTitle,
        subTitle
      );

      if (subTitle && cleanContent) {
        clauses.push({
          tieu_de: subTitle,
          noi_dung: cleanContent,
        });
      }

      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } catch (err) {
      logger.error(`Lỗi khi quét điều khoản con ${subUrl}:`, err.message);
    }
  }

  // Chốt chặn quan trọng: Nếu văn bản 1 trang không có subpages (hoặc các subpages chỉ là tệp đính kèm), bóc tách trực tiếp từ trang gốc
  const finalClauses =
    clauses.length > 0 ? clauses : extractSinglePageClauses($, docTitle, so, metaDesc);

  return {
    isExpired: false,
    id,
    type,
    year,
    so,
    ten: docTitle || so,
    issuing_agency: issuingAgency,
    hieuluc: 'Đang có hiệu lực',
    status: 'con_hieu_luc',
    mo_ta: metaDesc || `Quy định pháp lý về ${docTitle || so}`,
    dieu_khoang: finalClauses,
    link: mainUrl,
  };
}

// 3. Tác vụ chính: đối chiếu kép (id + số hiệu + link), bảo toàn tuyệt đối bản ghi đã xác minh (da_xac_minh)
async function runCrawler(updatedByUserId = null, options = {}) {
  if (isCrawlerRunning) {
    throw new Error('CRAWLER_BUSY');
  }

  const db = options.db || defaultDb;
  const fetchImpl = options.fetchImpl || fetch;
  const delayMs = options.delayMs !== undefined ? options.delayMs : 150;
  const docDelayMs = options.docDelayMs !== undefined ? options.docDelayMs : 300;

  isCrawlerRunning = true;
  const startTime = Date.now();

  try {
    logger.info(
      '--- Bắt đầu quy trình kiểm tra cập nhật văn bản (Bảo toàn dữ liệu đã xác minh & Chống trùng lặp) ---'
    );

    const existingLawsRes = await db.query(
      'SELECT id, so, ten, status, hieuluc, sort_date, link, dieu_khoang, last_crawled_mod, verification_status FROM laws'
    );
    const lawById = new Map();
    const lawBySoKey = new Map();
    const lawByLink = new Map();

    const registerLawInCache = (rec) => {
      lawById.set(rec.id, rec);
      const soKey = normalizeLawCodeKey(rec.so);
      if (soKey && (!lawBySoKey.has(soKey) || isLawVerifiedRecord(rec))) {
        lawBySoKey.set(soKey, rec);
      }
      if (rec.link) {
        lawByLink.set(String(rec.link).trim().toLowerCase(), rec);
      }
    };

    (existingLawsRes.rows || []).forEach(registerLawInCache);
    logger.info(`[Database Cache] Đã tải ${lawById.size} văn bản hiện có trong cơ sở dữ liệu.`);

    const urls = await fetchAndParseSitemap({ fetchImpl });

    const mainDocs = [];
    const subPages = {};
    let totalSubPagesCount = 0;

    for (const entry of urls) {
      try {
        const urlObj = new URL(entry.loc);
        const segments = urlObj.pathname.split('/').filter(Boolean);
        if (segments.length === 0) continue;

        const firstSegment = segments[0];
        const isLegalPrefix =
          /^(luat|nghi-dinh|thong-tu|quyet-dinh|qcvn|van-ban-hop-nhat|nghi-quyet)-/.test(
            firstSegment
          );
        if (!isLegalPrefix) continue;

        if (segments.length === 1) {
          mainDocs.push(entry);
        } else {
          const parentSlug = firstSegment;
          if (!subPages[parentSlug]) {
            subPages[parentSlug] = [];
          }
          subPages[parentSlug].push(entry.loc);
          totalSubPagesCount++;
        }
      } catch {
        // Bỏ qua địa chỉ không hợp lệ
      }
    }

    logger.info(
      `Đã lọc: Có ${mainDocs.length} tài liệu gốc và ${totalSubPagesCount} trang điều khoản con.`
    );

    let createdCount = 0;
    let updatedCount = 0;
    let expiredUpdatedCount = 0;
    let skippedExistingCount = 0;
    let skippedExpiredCount = 0;
    let protectedVerifiedCount = 0;
    let extractedCount = 0;
    let missedCount = 0;
    let errorCount = 0;
    const crawlEvents = [];

    for (const doc of mainDocs) {
      try {
        const urlObj = new URL(doc.loc);
        const slug = urlObj.pathname.split('/').filter(Boolean)[0];
        const slugId = getLawIdFromSlug(slug);
        const prelimSo = extractStandardizedSoAndYear(slug, '').so;

        let existingRecord =
          lawById.get(slugId) ||
          lawByLink.get(doc.loc.trim().toLowerCase()) ||
          lawBySoKey.get(normalizeLawCodeKey(prelimSo)) ||
          null;

        if (existingRecord) {
          const targetId = existingRecord.id;
          const lastCrawledMod = existingRecord.last_crawled_mod;

          if (!lastCrawledMod && doc.lastmod) {
            await db.query('UPDATE laws SET last_crawled_mod = $1 WHERE id = $2', [
              doc.lastmod,
              targetId,
            ]);
            existingRecord.last_crawled_mod = doc.lastmod;
          }

          if (doc.lastmod && existingRecord.last_crawled_mod === doc.lastmod) {
            skippedExistingCount++;
            continue;
          }
        }

        logger.info(`Phát hiện tài liệu cần kiểm tra: ${doc.loc} (Mới: ${!existingRecord})`);

        const docData = await crawlDocument(doc.loc, subPages[slug] || [], { fetchImpl, delayMs });
        if (
          docData &&
          (docData.isExpired ||
            (Array.isArray(docData.dieu_khoang) && docData.dieu_khoang.length > 0))
        ) {
          extractedCount++;
        } else {
          missedCount++;
        }

        // Sau khi đọc tiêu đề thực tế từ HTML, đối chiếu thêm lần nữa theo số hiệu chuẩn xác để không tạo dòng trùng
        if (!existingRecord && docData.so) {
          existingRecord = lawBySoKey.get(normalizeLawCodeKey(docData.so)) || null;
        }
        const existsInDb = Boolean(existingRecord);
        const targetLawId = existsInDb ? existingRecord.id : docData.id;

        // Xử lý khi văn bản được phát hiện HẾT HIỆU LỰC trên trang nguồn
        if (docData.isExpired) {
          if (
            existsInDb &&
            !['expired', 'het_hieu_luc'].includes(String(existingRecord.status || '').toLowerCase())
          ) {
            if (isLawVerifiedRecord(existingRecord)) {
              // BẢO TOÀN bản ghi đã xác minh: không tự động tắt hiệu lực runtime khi chưa có phê duyệt của Admin
              await db.query('UPDATE laws SET last_crawled_mod = $1 WHERE id = $2', [
                doc.lastmod,
                targetLawId,
              ]);
              await db.query(
                `INSERT INTO law_update_history (law_id, action, updated_by, description)
                 VALUES ($1, 'AUTO_CRAWL_EXPIRE', $2, $3)`,
                [
                  targetLawId,
                  updatedByUserId,
                  `Phát hiện dấu hiệu hết hiệu lực trên trang nguồn đối với "${docData.docTitle || existingRecord.ten}", giữ nguyên bản đã xác minh và chuyển cảnh báo để Quản trị viên thẩm định.`,
                ]
              );
              existingRecord.last_crawled_mod = doc.lastmod;
              protectedVerifiedCount++;
              expiredUpdatedCount++;
              crawlEvents.push({
                lawId: targetLawId,
                lawTitle: docData.docTitle || existingRecord.ten || targetLawId,
                so: existingRecord.so || docData.so || '',
                eventAction: 'AUTO_CRAWL_EXPIRE',
              });
            } else {
              await db.query(
                `UPDATE laws
                 SET status = 'het_hieu_luc', hieuluc = 'Hết hiệu lực', last_crawled_mod = $1
                 WHERE id = $2`,
                [doc.lastmod, targetLawId]
              );
              await db.query(
                `INSERT INTO law_update_history (law_id, action, updated_by, description)
                 VALUES ($1, 'AUTO_CRAWL_EXPIRE', $2, $3)`,
                [
                  targetLawId,
                  updatedByUserId,
                  `Cập nhật trạng thái Hết hiệu lực cho bản chờ duyệt: ${docData.docTitle}`,
                ]
              );
              existingRecord.status = 'het_hieu_luc';
              existingRecord.last_crawled_mod = doc.lastmod;
              expiredUpdatedCount++;
              crawlEvents.push({
                lawId: targetLawId,
                lawTitle: docData.docTitle || existingRecord.ten || targetLawId,
                so: existingRecord.so || docData.so || '',
                eventAction: 'AUTO_CRAWL_EXPIRE',
              });
            }
          } else {
            skippedExpiredCount++;
          }
          continue;
        }

        const defaultSortDate = doc.lastmod ? doc.lastmod.slice(0, 10) : `${docData.year}-01-01`;

        const maBamMoi = taoMaBamNoiDungVanBan(docData);
        if (existsInDb) {
          const maBamCu = taoMaBamNoiDungVanBan(existingRecord);
          if (maBamCu === maBamMoi) {
            if (doc.lastmod && existingRecord.last_crawled_mod !== doc.lastmod) {
              await db.query('UPDATE laws SET last_crawled_mod = $1 WHERE id = $2', [
                doc.lastmod,
                targetLawId,
              ]);
              existingRecord.last_crawled_mod = doc.lastmod;
            }
            skippedExistingCount++;
            continue;
          }
        }

        if (!existsInDb) {
          // Văn bản mới hoàn toàn -> Đưa vào hàng đợi chờ kiểm duyệt (cho_duyet), ẩn khỏi API tra cứu công khai
          try {
            await db.query(
              `INSERT INTO laws (
                 id, type, year, sort_date, so, ten, hieuluc, status, mo_ta, dieu_khoang,
                 link, last_crawled_mod, issuing_agency, detection_source, detected_at, verification_status
               )
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'crawler', CURRENT_TIMESTAMP, 'cho_duyet')`,
              [
                docData.id,
                docData.type,
                docData.year,
                defaultSortDate,
                docData.so,
                docData.ten,
                docData.hieuluc,
                docData.status,
                docData.mo_ta,
                JSON.stringify(docData.dieu_khoang),
                docData.link,
                doc.lastmod,
                docData.issuing_agency,
              ]
            );
          } catch {
            await db.query(
              `INSERT INTO laws (id, type, year, sort_date, so, ten, hieuluc, status, mo_ta, dieu_khoang, link, last_crawled_mod)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
              [
                docData.id,
                docData.type,
                docData.year,
                defaultSortDate,
                docData.so,
                docData.ten,
                docData.hieuluc,
                docData.status,
                docData.mo_ta,
                JSON.stringify(docData.dieu_khoang),
                docData.link,
                doc.lastmod,
              ]
            );
          }

          await db.query(
            `INSERT INTO law_update_history (law_id, action, updated_by, description)
             VALUES ($1, 'AUTO_CRAWL_CREATE', $2, $3)`,
            [
              docData.id,
              updatedByUserId,
              `Tải tự động văn bản mới vào hàng đợi kiểm duyệt: ${docData.ten} (${docData.dieu_khoang.length} điều khoản)`,
            ]
          );

          createdCount++;
          crawlEvents.push({
            lawId: docData.id,
            lawTitle: docData.ten,
            so: docData.so,
            eventAction: 'AUTO_CRAWL_CREATE',
            maBamNoiDung: maBamMoi,
            docData,
          });
          registerLawInCache({
            id: docData.id,
            so: docData.so,
            ten: docData.ten,
            link: docData.link,
            status: docData.status,
            hieuluc: docData.hieuluc,
            sort_date: defaultSortDate,
            last_crawled_mod: doc.lastmod,
            verification_status: 'cho_duyet',
          });
          logger.info(`✔ Đã đưa văn bản mới vào hàng đợi kiểm duyệt: ${docData.ten}`);
        } else if (isLawVerifiedRecord(existingRecord)) {
          // CHỐT CHẶN BẢO TOÀN DỮ LIỆU ĐÃ XÁC MINH (AGENTS.md Rule 1):
          // Tuyệt đối không ghi đè nội dung/điều khoản của văn bản đã được Quản trị viên xác minh!
          await db.query('UPDATE laws SET last_crawled_mod = $1 WHERE id = $2', [
            doc.lastmod,
            targetLawId,
          ]);
          await db.query(
            `INSERT INTO law_update_history (law_id, action, updated_by, description)
             VALUES ($1, 'AUTO_CRAWL_UPDATE', $2, $3)`,
            [
              targetLawId,
              updatedByUserId,
              `Phát hiện thay đổi trên nguồn thu thập đối với văn bản đã xác minh "${existingRecord.so || targetLawId}", giữ nguyên bản chính thức và chuyển cảnh báo/đề xuất rà soát cho Quản trị viên.`,
            ]
          );

          protectedVerifiedCount++;
          updatedCount++;
          existingRecord.last_crawled_mod = doc.lastmod;
          crawlEvents.push({
            lawId: targetLawId,
            lawTitle: existingRecord.ten || docData.ten,
            so: existingRecord.so || docData.so,
            eventAction: 'AUTO_CRAWL_UPDATE',
            maBamNoiDung: maBamMoi,
            docData: { ...docData, id: targetLawId, so: existingRecord.so || docData.so },
          });
          logger.info(
            `✔ Bảo toàn văn bản đã xác minh "${existingRecord.so || targetLawId}" và ghi nhận sự kiện rà soát.`
          );
        } else {
          // Bản ghi đang ở trạng thái chờ duyệt (cho_duyet) -> cập nhật làm mới bản nháp, không xóa mất điều khoản sẵn có
          const existingClauses = parseJsonSafe(existingRecord.dieu_khoang, []);
          const nextClauses =
            Array.isArray(docData.dieu_khoang) && docData.dieu_khoang.length > 0
              ? docData.dieu_khoang
              : Array.isArray(existingClauses)
                ? existingClauses
                : [];

          const preservedHieuluc =
            existingRecord.hieuluc && existingRecord.hieuluc !== 'Đang có hiệu lực'
              ? existingRecord.hieuluc
              : docData.hieuluc;
          const preservedSortDate = existingRecord.sort_date || defaultSortDate;

          await db.query(
            `UPDATE laws
             SET type = $1, year = $2, sort_date = $3, so = $4, ten = $5, hieuluc = $6,
                 status = $7, mo_ta = $8, dieu_khoang = $9, link = $10, last_crawled_mod = $11
             WHERE id = $12`,
            [
              docData.type,
              docData.year,
              preservedSortDate,
              docData.so,
              docData.ten,
              preservedHieuluc,
              docData.status,
              docData.mo_ta,
              JSON.stringify(nextClauses),
              docData.link,
              doc.lastmod,
              targetLawId,
            ]
          );

          await db.query(
            `INSERT INTO law_update_history (law_id, action, updated_by, description)
             VALUES ($1, 'AUTO_CRAWL_UPDATE', $2, $3)`,
            [
              targetLawId,
              updatedByUserId,
              `Làm mới bản nháp chờ duyệt: ${docData.ten} (${nextClauses.length} điều khoản)`,
            ]
          );

          updatedCount++;
          existingRecord.last_crawled_mod = doc.lastmod;
          crawlEvents.push({
            lawId: targetLawId,
            lawTitle: docData.ten,
            so: docData.so,
            eventAction: 'AUTO_CRAWL_UPDATE',
            maBamNoiDung: maBamMoi,
            docData: { ...docData, id: targetLawId },
          });
          logger.info(`✔ Đã cập nhật bản nháp chờ duyệt: ${docData.ten}`);
        }

        if (docDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, docDelayMs));
        }
      } catch (err) {
        errorCount++;
        logger.error(`Lỗi khi xử lý tài liệu ${doc.loc}:`, err.message);
      }
    }

    let syncStats = { impactsCreated: 0, candidatesCreated: 0 };
    if (crawlEvents.length > 0) {
      try {
        syncStats = await syncCrawlerEvents(crawlEvents, { db });
        logger.info(
          `✔ Đồng bộ Crawler -> Rule Engine: ${syncStats.impactsCreated} cảnh báo tác động, ${syncStats.candidatesCreated} đề xuất chờ duyệt.`
        );
      } catch (syncErr) {
        logger.warn('Không thể đồng bộ sự kiện crawler sang Rule Engine:', syncErr.message);
      }

      for (const suKien of crawlEvents) {
        try {
          const laHetHieuLuc = suKien.eventAction === 'AUTO_CRAWL_EXPIRE';
          const laVanBanMoi = suKien.eventAction === 'AUTO_CRAWL_CREATE';
          const maBam = suKien.maBamNoiDung || taoMaBamNoiDungVanBan(suKien.docData || {});
          await taoThongBaoPhapLy({
            db,
            khoaChongTrung: `crawl:${suKien.eventAction}:${suKien.lawId}:${maBam}`,
            loaiThayDoi: laHetHieuLuc
              ? 'thay_the_van_ban'
              : laVanBanMoi
                ? 'van_ban_moi'
                : 'sua_doi_bo_sung',
            trangThaiXacMinh: 'cho_xac_minh',
            doiTuongNhan: 'quan_tri',
            tieuDe: laHetHieuLuc
              ? `[Chờ xác minh] Phát hiện dấu hiệu hết hiệu lực: ${suKien.so || suKien.lawTitle}`
              : laVanBanMoi
                ? `[Chờ xác minh] Phát hiện văn bản mới: ${suKien.so || suKien.lawTitle}`
                : `[Chờ xác minh] Phát hiện cập nhật nội dung: ${suKien.so || suKien.lawTitle}`,
            moTaNgan: laHetHieuLuc
              ? `Trình thu thập phát hiện văn bản "${suKien.lawTitle}" có dấu hiệu hết hiệu lực trên trang nguồn, đang chờ Quản trị viên thẩm định.`
              : `Trình thu thập phát hiện thay đổi nội dung thực tế cho "${suKien.lawTitle}", đang chờ Quản trị viên xác minh trước khi công bố.`,
            maLuat: suKien.lawId,
            soHieuVanBan: suKien.so || null,
            tenVanBanLienQuan: suKien.lawTitle || null,
            lienKetVanBanGoc: suKien.docData?.link || null,
            suKienNguon: suKien.eventAction,
            maBamNoiDung: maBam,
            nguoiTao: updatedByUserId,
          });
        } catch {
          // Bỏ qua nếu môi trường kiểm thử tối giản chưa khởi tạo bảng thông báo
        }
      }
    }

    const durationMs = Date.now() - startTime;
    const stats = {
      totalSitemapUrls: urls.length,
      totalMainDocs: mainDocs.length,
      totalSubPages: totalSubPagesCount,
      createdCount,
      updatedCount,
      expiredUpdatedCount,
      protectedVerifiedCount,
      skippedExistingCount,
      skippedExpiredCount,
      extractedCount,
      missedCount,
      errorCount,
      impactsCreated: syncStats.impactsCreated,
      candidatesCreated: syncStats.candidatesCreated,
      durationMs,
      scannedAt: new Date().toISOString(),
    };
    stats.metrics = buildCrawlRunMetrics(stats);
    try {
      recordCrawlRunMetrics(stats.metrics, { logFilePath: options.metricsLogPath });
    } catch {
      // Không làm gián đoạn phản hồi crawler nếu lỗi ghi tệp log chỉ số cục bộ
    }

    logger.info(
      `--- Hoàn tất quét (${durationMs}ms): Tạo mới ${createdCount}, Cập nhật ${updatedCount} (Bảo toàn đã duyệt: ${protectedVerifiedCount}), Chuyển hết HL ${expiredUpdatedCount}, Bỏ qua không đổi ${skippedExistingCount} ---`
    );
    return stats;
  } finally {
    isCrawlerRunning = false;
  }
}

module.exports = {
  runCrawler,
  crawlDocument,
  fetchAndParseSitemap,
  getCrawlerRunningState,
  getLawIdFromSlug,
  getLawTypeFromSlug,
  normalizeLawCodeKey,
  extractStandardizedSoAndYear,
  inferIssuingAgency,
  extractSinglePageClauses,
  cleanProvisionText,
};
