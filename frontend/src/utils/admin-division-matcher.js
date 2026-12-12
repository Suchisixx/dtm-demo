// Tiện ích chuẩn hóa và ánh xạ đơn vị hành chính theo tên hiện hành & alias (tên cũ sau sáp nhập).
// Quy tắc: không dùng phép includes() tùy tiện; nếu trùng lặp mơ hồ thì trả về trạng thái AMBIGUOUS.

export function normalizeAdminText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[-–—/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripAdminPrefixes(value, level = 'any') {
  let text = normalizeAdminText(value)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  if (level === 'province' || level === 'any') {
    text = text.replace(/^(tinh|thanh pho|tp\.|tp)\s+/i, '').trim();
  }
  if (level === 'ward' || level === 'any') {
    text = text.replace(/^(phuong|xa|thi tran|dac khu|huyen|quan|thi xa|tx\.|tx)\s+/i, '').trim();
  }

  return text.replace(/\s+/g, ' ').trim();
}

export function extractAliasCandidates(aliasStr, level = 'any') {
  if (!aliasStr || typeof aliasStr !== 'string') return [];
  // Bỏ phần câu ghi chú giải thích bắt đầu sau dấu chấm (ví dụ: ". Từ ngày 30/04/2026...")
  const mainPart = aliasStr.split('.')[0] || '';
  const rawParts = mainPart
    .split(/(?:[,;]+|\s+và\s+|\s+va\s+)/i)
    .map((part) => stripAdminPrefixes(part, level))
    .filter(Boolean);

  return Array.from(new Set(rawParts));
}

function collectUniqueMatches(items, matcherFn) {
  const matched = [];
  const seenCodes = new Set();
  for (const item of items || []) {
    if (!item || item.code === undefined || item.code === null) continue;
    const codeKey = String(item.code);
    if (seenCodes.has(codeKey)) continue;
    if (matcherFn(item)) {
      seenCodes.add(codeKey);
      matched.push(item);
    }
  }
  return matched;
}

export function matchProvinceByNameOrAlias(divisions, provinceName) {
  const target = stripAdminPrefixes(provinceName, 'province');
  if (!target || !Array.isArray(divisions) || divisions.length === 0) {
    return { status: 'NOT_FOUND', match: null };
  }

  // 1. Ưu tiên khớp chính xác tên hiện hành
  const exactCurrent = collectUniqueMatches(
    divisions,
    (p) => stripAdminPrefixes(p.name, 'province') === target
  );
  if (exactCurrent.length === 1) {
    return { status: 'MATCHED_CURRENT', match: exactCurrent[0] };
  }
  if (exactCurrent.length > 1) {
    return { status: 'AMBIGUOUS', match: null, candidates: exactCurrent };
  }

  // 2. Đối chiếu danh sách tên cũ trong trường alias (khớp chính xác từng phần tử)
  const aliasMatches = collectUniqueMatches(divisions, (p) => {
    const candidates = extractAliasCandidates(p.alias, 'province');
    return candidates.includes(target);
  });
  if (aliasMatches.length === 1) {
    return { status: 'MATCHED_ALIAS', match: aliasMatches[0] };
  }
  if (aliasMatches.length > 1) {
    return { status: 'AMBIGUOUS', match: null, candidates: aliasMatches };
  }

  return { status: 'NOT_FOUND', match: null };
}

export function matchWardByNameOrAlias(province, wardName) {
  const wards = province?.wards || [];
  const target = stripAdminPrefixes(wardName, 'ward');
  if (!target || wards.length === 0) {
    return { status: 'NOT_FOUND', match: null };
  }

  // 1. Ưu tiên khớp chính xác tên hiện hành trong đúng tỉnh cha
  const exactCurrent = collectUniqueMatches(wards, (w) => {
    const n1 = stripAdminPrefixes(w.name, 'ward');
    const n2 = stripAdminPrefixes(w.wardName, 'ward');
    return (n1 && n1 === target) || (n2 && n2 === target);
  });
  if (exactCurrent.length === 1) {
    return { status: 'MATCHED_CURRENT', match: exactCurrent[0] };
  }
  if (exactCurrent.length > 1) {
    return { status: 'AMBIGUOUS', match: null, candidates: exactCurrent };
  }

  // 2. Đối chiếu tên cũ trong trường alias của xã/phường thuộc đúng tỉnh cha
  const aliasMatches = collectUniqueMatches(wards, (w) => {
    const candidates = extractAliasCandidates(w.alias, 'ward');
    return candidates.includes(target);
  });
  if (aliasMatches.length === 1) {
    return { status: 'MATCHED_ALIAS', match: aliasMatches[0] };
  }
  if (aliasMatches.length > 1) {
    return { status: 'AMBIGUOUS', match: null, candidates: aliasMatches };
  }

  return { status: 'NOT_FOUND', match: null };
}
