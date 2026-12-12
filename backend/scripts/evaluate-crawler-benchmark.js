// Script tính tỷ lệ thu thập thành công của crawler trên danh sách văn bản chuẩn trong repo.

const fs = require('fs');
const path = require('path');
const { evaluateCrawlerBenchmark } = require('../services/crawler-metrics');

const DEFAULT_BENCHMARK_PATH = path.join(__dirname, '../fixtures/crawler-benchmark-laws.json');

function main() {
  const benchmarkRaw = JSON.parse(fs.readFileSync(DEFAULT_BENCHMARK_PATH, 'utf8'));
  const benchmarkLaws = Array.isArray(benchmarkRaw?.laws) ? benchmarkRaw.laws : [];

  const crawledPathArg = process.argv[2];
  let crawledLaws = [];
  if (crawledPathArg && fs.existsSync(crawledPathArg)) {
    const parsed = JSON.parse(fs.readFileSync(crawledPathArg, 'utf8'));
    crawledLaws = Array.isArray(parsed) ? parsed : parsed?.laws || [];
  }

  const summary = evaluateCrawlerBenchmark({ benchmarkLaws, crawledLaws });
  console.log(JSON.stringify(summary, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { main };
