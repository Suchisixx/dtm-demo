// Bộ nhớ đệm ngắn hạn (Fail-Closed) cho danh mục quy tắc đã công bố (ngành nghề, ngưỡng, QCVN, lớp GIS).
// Quy tắc an toàn:
// - Mặc định tắt (TTL = 0) khi NODE_ENV=test; mặc định 60.000 ms ở môi trường khác (cấu hình qua RULE_CACHE_TTL_MS).
// - Chỉ lưu kết quả đọc thành công từ CSDL (đã lọc bản ghi VERIFIED/PUBLISHED), không bao giờ lưu bản ghi nháp/lỗi.
// - Luôn trả về bản sao sâu (structuredClone) để lời gọi bên ngoài không làm biến đổi dữ liệu cache.
// - Vô hiệu hóa toàn bộ ngay lập tức qua invalidateRuleCache() mỗi khi có thao tác ghi/duyệt/bootstrap.

const DEFAULT_RUNTIME_TTL_MS = 60000;
const cacheByDb = new WeakMap();
let cacheGeneration = 1;

function getRuleCacheTtlMs() {
  const raw = process.env.RULE_CACHE_TTL_MS;
  if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
    const parsed = Number.parseInt(String(raw).trim(), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  return process.env.NODE_ENV === 'test' ? 0 : DEFAULT_RUNTIME_TTL_MS;
}

function getBucket(db) {
  if (!db || (typeof db !== 'object' && typeof db !== 'function')) {
    return null;
  }
  let bucket = cacheByDb.get(db);
  if (!bucket) {
    bucket = new Map();
    cacheByDb.set(db, bucket);
  }
  return bucket;
}

function getCachedRuleValue(db, cacheKey) {
  if (getRuleCacheTtlMs() <= 0) return undefined;
  const bucket = getBucket(db);
  if (!bucket) return undefined;

  const entry = bucket.get(cacheKey);
  if (!entry) return undefined;

  if (entry.generation !== cacheGeneration || Date.now() >= entry.expiresAt) {
    bucket.delete(cacheKey);
    return undefined;
  }

  return structuredClone(entry.value);
}

function setCachedRuleValue(db, cacheKey, value) {
  const ttlMs = getRuleCacheTtlMs();
  if (ttlMs <= 0) return;
  if (!value || value.ok !== true) return;
  if (value.ruleSource !== 'DATABASE' && value.gisSource !== 'DATABASE') return;

  const bucket = getBucket(db);
  if (!bucket) return;

  bucket.set(cacheKey, {
    value: structuredClone(value),
    expiresAt: Date.now() + ttlMs,
    generation: cacheGeneration,
  });
}

function invalidateRuleCache() {
  cacheGeneration += 1;
}

module.exports = {
  getRuleCacheTtlMs,
  getCachedRuleValue,
  setCachedRuleValue,
  invalidateRuleCache,
};
