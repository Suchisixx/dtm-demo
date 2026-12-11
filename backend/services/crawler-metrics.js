// Ghi nhận chỉ số vận hành (metrics) mỗi lần chạy crawler và đánh giá tỷ lệ thành công trên danh sách chuẩn.

const fs = require('fs');
const path = require('path');

const DEFAULT_METRICS_LOG_PATH = path.join(__dirname, '../crawler-metrics.log');

function buildCrawlRunMetrics(stats = {}) {
  const foundCount = Number(stats.totalMainDocs || 0);
  const extractedCount = Number(stats.extractedCount || 0);
  const missedCount = Number(stats.missedCount || 0);
  const errorCount = Number(stats.errorCount || 0);
  const skippedExistingCount = Number(stats.skippedExistingCount || 0);

  // Tỷ lệ bóc tách thành công tính trên các tài liệu mới/cần xử lý (loại trừ bỏ qua do không đổi)
  const attemptedCount = Math.max(
    0,
    foundCount - skippedExistingCount - Number(stats.skippedExpiredCount || 0)
  );
  const successRatePct =
    attemptedCount > 0 ? Number(((extractedCount / attemptedCount) * 100).toFixed(2)) : 100;

  return {
    scannedAt: stats.scannedAt || new Date().toISOString(),
    foundCount,
    attemptedCount,
    extractedCount,
    missedCount,
    errorCount,
    createdCount: Number(stats.createdCount || 0),
    updatedCount: Number(stats.updatedCount || 0),
    expiredUpdatedCount: Number(stats.expiredUpdatedCount || 0),
    protectedVerifiedCount: Number(stats.protectedVerifiedCount || 0),
    skippedExistingCount,
    durationMs: Number(stats.durationMs || 0),
    successRatePct,
  };
}

function recordCrawlRunMetrics(metrics, { logFilePath } = {}) {
  if (process.env.NODE_ENV === 'test' && !logFilePath) {
    return null;
  }
  const targetPath = logFilePath || DEFAULT_METRICS_LOG_PATH;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.appendFileSync(targetPath, `${JSON.stringify(metrics)}\n`, 'utf8');
  return targetPath;
}

function normalizeMatchKey(item = {}) {
  return String(item.so || item.id || item.link || '')
    .trim()
    .toLowerCase();
}

function evaluateCrawlerBenchmark({ benchmarkLaws = [], crawledLaws = [] } = {}) {
  const expected = Array.isArray(benchmarkLaws) ? benchmarkLaws : [];
  const actualSet = new Set(
    (Array.isArray(crawledLaws) ? crawledLaws : []).map(normalizeMatchKey).filter(Boolean)
  );

  const matched = [];
  const missed = [];
  for (const item of expected) {
    const key = normalizeMatchKey(item);
    if (key && actualSet.has(key)) {
      matched.push(item);
    } else {
      missed.push(item);
    }
  }

  const totalExpected = expected.length;
  const matchedCount = matched.length;
  const missedCount = missed.length;
  const successRatePct =
    totalExpected > 0 ? Number(((matchedCount / totalExpected) * 100).toFixed(2)) : null;

  return {
    totalExpected,
    matchedCount,
    missedCount,
    successRatePct,
    missedLaws: missed,
    todoVerify:
      totalExpected === 0
        ? 'TODO-VERIFY: Danh sách văn bản chuẩn trong backend/fixtures/crawler-benchmark-laws.json hiện đang rỗng.'
        : null,
  };
}

module.exports = {
  DEFAULT_METRICS_LOG_PATH,
  buildCrawlRunMetrics,
  recordCrawlRunMetrics,
  evaluateCrawlerBenchmark,
};
