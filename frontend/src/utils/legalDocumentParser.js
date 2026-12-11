import { formatLegalTextLines } from './legalLabels.js';

const CHAPTER_RE = /^Chương\s+[IVXLCDM0-9]+\b/i;
const SECTION_RE = /^Mục\s+[0-9IVXLCDM]+\b/i;
const CLAUSE_RE = /^(\d{1,3}\.)\s+(.+)$/;
const POINT_RE = /^([a-zđ]\))\s+(.+)$/i;

/**
 * Phân tích các dòng nội dung của một điều khoản thành các khối hiển thị có phân cấp.
 * Không suy đoán hoặc viết lại nội dung gốc; giữ nguyên toàn bộ thứ tự và câu chữ.
 */
export function parseClauseBodyBlocks(rawText) {
  const lines = formatLegalTextLines(rawText);
  if (!lines.length) return [];

  return lines.map((line) => {
    if (CHAPTER_RE.test(line)) {
      return { type: 'chapter_inline', text: line };
    }
    if (SECTION_RE.test(line)) {
      return { type: 'section', text: line };
    }
    const pointMatch = line.match(POINT_RE);
    if (pointMatch) {
      return { type: 'point', marker: pointMatch[1], text: pointMatch[2] };
    }
    const clauseMatch = line.match(CLAUSE_RE);
    if (clauseMatch) {
      return { type: 'clause', marker: clauseMatch[1], text: clauseMatch[2] };
    }
    return { type: 'paragraph', text: line };
  });
}

/**
 * Chuyển đổi mảng `dieu_khoang` (hỗ trợ cả object `{ tieu_de, noi_dung }` và string thuần)
 * thành cây hiển thị Chương -> Mục -> Điều -> Khoản -> Điểm mà không làm thay đổi dữ liệu gốc.
 */
const cleanLegalDash = (text) => {
  const str = String(text || '').trim();
  if (!str || str === '—') return str;
  return str
    .replace(/\s*—\s*/g, ': ')
    .replace(/:\s*:/g, ':')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

export function parseLegalDocumentStructure(provisions = []) {
  const list = Array.isArray(provisions) ? provisions : [];
  if (list.length === 0) {
    return { hasChapters: false, chapters: [], flatArticles: [] };
  }

  const normalizedItems = list.map((item, idx) => {
    const isObj = item && typeof item === 'object';
    const rawTitle = isObj ? cleanLegalDash(item.tieu_de || '') : '';
    const rawBody = isObj ? String(item.noi_dung || '').trim() : String(item || '').trim();
    const cited = Boolean(isObj && item.cited);
    const title =
      rawTitle ||
      (rawBody.length > 110
        ? `${cleanLegalDash(rawBody.slice(0, 110))}...`
        : cleanLegalDash(rawBody)) ||
      `Mục #${idx + 1}`;
    const body = rawTitle ? rawBody : rawBody.length > 110 ? rawBody : '';
    return {
      id: `art-${idx}`,
      originalIndex: isObj && Number.isInteger(item.originalIndex) ? item.originalIndex : idx,
      title,
      body,
      cited,
      blocks: body ? parseClauseBodyBlocks(body) : [],
    };
  });

  const hasExplicitChapters = normalizedItems.some((item) => CHAPTER_RE.test(item.title));
  if (!hasExplicitChapters) {
    return {
      hasChapters: false,
      chapters: [],
      flatArticles: normalizedItems,
    };
  }

  const chapters = [];
  let currentChapter = null;
  let currentSectionTitle = '';

  for (const item of normalizedItems) {
    if (CHAPTER_RE.test(item.title)) {
      currentChapter = {
        id: `chap-${chapters.length}`,
        title: item.title,
        introBlocks: item.body && item.body !== item.title ? item.blocks : [],
        items: [],
      };
      currentSectionTitle = '';
      chapters.push(currentChapter);
      continue;
    }

    if (SECTION_RE.test(item.title)) {
      currentSectionTitle = item.title;
      if (!currentChapter) {
        currentChapter = { id: 'chap-preamble', title: 'Phần mở đầu', introBlocks: [], items: [] };
        chapters.push(currentChapter);
      }
      if (item.body && item.body !== item.title) {
        currentChapter.items.push({ ...item, sectionTitle: currentSectionTitle });
        currentSectionTitle = '';
      }
      continue;
    }

    if (!currentChapter) {
      currentChapter = { id: 'chap-preamble', title: 'Phần mở đầu', introBlocks: [], items: [] };
      chapters.push(currentChapter);
    }

    currentChapter.items.push({
      ...item,
      sectionTitle: currentSectionTitle,
    });
    currentSectionTitle = '';
  }

  return {
    hasChapters: true,
    chapters,
    flatArticles: normalizedItems,
  };
}
