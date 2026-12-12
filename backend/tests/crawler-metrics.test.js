const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  buildCrawlRunMetrics,
  recordCrawlRunMetrics,
  evaluateCrawlerBenchmark,
} = require('../services/crawler-metrics');

test('T4-01: buildCrawlRunMetrics & recordCrawlRunMetrics ghi log JSON đầy đủ chỉ số mỗi lần chạy', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crawler-metrics-'));
  const logFile = path.join(tmpDir, 'crawler-metrics.log');
  try {
    const metrics = buildCrawlRunMetrics({
      totalMainDocs: 12,
      extractedCount: 7,
      missedCount: 1,
      errorCount: 1,
      skippedExistingCount: 3,
      skippedExpiredCount: 0,
      createdCount: 5,
      updatedCount: 2,
      durationMs: 420,
      scannedAt: '2026-12-11T16:00:00.000Z',
    });

    assert.equal(metrics.foundCount, 12);
    assert.equal(metrics.attemptedCount, 9);
    assert.equal(metrics.extractedCount, 7);
    assert.equal(metrics.missedCount, 1);
    assert.equal(metrics.errorCount, 1);
    assert.equal(metrics.successRatePct, 77.78);

    const writtenPath = recordCrawlRunMetrics(metrics, { logFilePath: logFile });
    assert.equal(writtenPath, logFile);
    const lines = fs.readFileSync(logFile, 'utf8').trim().split(/\r?\n/);
    assert.equal(lines.length, 1);
    assert.deepEqual(JSON.parse(lines[0]), metrics);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('T4-02: evaluateCrawlerBenchmark xử lý mẫu rỗng TODO-VERIFY và tính đúng tỷ lệ thành công khi có danh sách chuẩn', () => {
  const emptyRes = evaluateCrawlerBenchmark({ benchmarkLaws: [], crawledLaws: [] });
  assert.equal(emptyRes.totalExpected, 0);
  assert.equal(emptyRes.successRatePct, null);
  assert.ok(String(emptyRes.todoVerify || '').includes('TODO-VERIFY'));

  const populatedRes = evaluateCrawlerBenchmark({
    benchmarkLaws: [{ so: '72/2020/QH14' }, { so: '08/2022/NĐ-CP' }, { so: '02/2022/TT-BTNMT' }],
    crawledLaws: [{ so: '72/2020/QH14' }, { so: '08/2022/NĐ-CP' }],
  });
  assert.equal(populatedRes.totalExpected, 3);
  assert.equal(populatedRes.matchedCount, 2);
  assert.equal(populatedRes.missedCount, 1);
  assert.equal(populatedRes.successRatePct, 66.67);
  assert.equal(populatedRes.missedLaws[0].so, '02/2022/TT-BTNMT');
});
