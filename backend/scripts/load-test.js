// Kịch bản kiểm thử chịu tải cục bộ cho các endpoint chính trên DB kiểm thử `etc_legalhub_test`.

const path = require('path');
const http = require('http');
const os = require('os');
const fs = require('fs');
const { performance } = require('perf_hooks');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const testDbName = process.env.PGDATABASE_TEST || 'etc_legalhub_test';
process.env.DB_NAME = testDbName;
process.env.NODE_ENV = 'test';

if (process.env.DB_NAME !== 'etc_legalhub_test') {
  console.error(
    `TỪ CHỐI CHẠY: Chỉ cho phép chạy test tải trên etc_legalhub_test (nhận: ${process.env.DB_NAME})`
  );
  process.exit(1);
}

const express = require('express');
const db = require('../config/db');
const { ensureRuntimeDatabaseReady } = require('../services/db-bootstrap');
const { installSandboxDbFallbackIfNeeded } = require('./sandbox-db-adapter');

const CONCURRENCY_LEVELS = [10, 50, 100];
const DURATION_MS = 3000;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

function sendSingleRequest(agent, port, target) {
  return new Promise((resolve) => {
    const start = performance.now();
    const payload = target.body ? JSON.stringify(target.body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: target.path,
        method: target.method,
        agent,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        res.resume();
        res.on('end', () => {
          const elapsed = performance.now() - start;
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 400, elapsed });
        });
      }
    );
    req.on('error', () => {
      resolve({ ok: false, elapsed: performance.now() - start });
    });
    if (payload) req.write(payload);
    req.end();
  });
}

async function runBenchmarkCase(port, target, connections, durationMs) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: connections });
  const latencies = [];
  let errorCount = 0;
  const deadline = performance.now() + durationMs;
  const wallStart = performance.now();

  const worker = async () => {
    while (performance.now() < deadline) {
      const res = await sendSingleRequest(agent, port, target);
      latencies.push(res.elapsed);
      if (!res.ok) errorCount++;
    }
  };

  await Promise.all(Array.from({ length: connections }, () => worker()));
  const wallSec = (performance.now() - wallStart) / 1000;
  agent.destroy();

  latencies.sort((a, b) => a - b);
  const total = latencies.length;
  return {
    endpoint: `${target.method} ${target.path}`,
    connections,
    totalRequests: total,
    rps: Number((total / wallSec).toFixed(1)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    errorCount,
    errorRatePct: total > 0 ? Number(((errorCount / total) * 100).toFixed(2)) : 0,
  };
}

async function main() {
  console.log(`DB kết nối mục tiêu: ${process.env.DB_NAME}`);
  await installSandboxDbFallbackIfNeeded(db);
  await ensureRuntimeDatabaseReady({ db });

  const app = express();
  app.use(express.json());
  app.use('/api/laws', require('../routes/laws'));
  app.use('/api/classification', require('../routes/classification'));
  app.use('/api/qcvns', require('../routes/qcvns'));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const targets = [
    { method: 'GET', path: '/api/laws' },
    {
      method: 'POST',
      path: '/api/classification/evaluate',
      body: { nganh: 'che_bien_go', capacity: 60000 },
    },
    { method: 'GET', path: '/api/qcvns' },
    {
      method: 'POST',
      path: '/api/qcvns/evaluate',
      body: {
        sub_type: 'qcvn08_b',
        sourceType: 'nuoc_mat',
        receivingWaterClass: 'B',
        receivingWaterConfirmed: true,
        values: { pH: 7.2, DO: 5.8, BOD5: 10, COD: 22, TSS: 18 },
      },
    },
  ];

  // Warm-up nhẹ để ổn định cache/JIT trước khi đo
  for (const target of targets) {
    await runBenchmarkCase(port, target, 4, 300);
  }

  const results = [];
  for (const target of targets) {
    for (const ccu of CONCURRENCY_LEVELS) {
      const row = await runBenchmarkCase(port, target, ccu, DURATION_MS);
      results.push(row);
      console.log(
        `${row.endpoint} | CCU=${row.connections} | RPS=${row.rps} | p50=${row.p50Ms}ms | p95=${row.p95Ms}ms | p99=${row.p99Ms}ms | err=${row.errorRatePct}%`
      );
    }
  }

  await new Promise((resolve) => server.close(resolve));

  const cpus = os.cpus();
  const report = [
    '# Kết quả Kiểm thử Chịu tải API (`docs/ket-qua-tai.md`)',
    '',
    `> **Thời điểm chạy:** ${new Date().toISOString()}  `,
    `> **Cơ sở dữ liệu:** \`${process.env.DB_NAME}\` (PostgreSQL/PostGIS cục bộ)  `,
    `> **Công cụ:** Bộ tạo tải HTTP Keep-Alive tích hợp Node.js (\`backend/scripts/load-test.js\`), ${DURATION_MS / 1000}s mỗi mức đồng thời.`,
    '',
    '## 1. Cấu hình máy thử nghiệm',
    '',
    `- **Hệ điều hành:** ${os.platform()} ${os.release()} (${os.arch()})`,
    `- **Node.js:** ${process.version}`,
    `- **CPU:** ${cpus[0]?.model || 'N/A'} (${cpus.length} luồng)`,
    `- **RAM:** ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB`,
    '',
    '## 2. Kết quả đo ở 10 / 50 / 100 kết nối đồng thời',
    '',
    '| Endpoint | Kết nối (CCU) | Tổng request | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Tỷ lệ lỗi (%) |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
    ...results.map(
      (r) =>
        `| \`${r.endpoint}\` | ${r.connections} | ${r.totalRequests} | ${r.rps} | ${r.p50Ms} | ${r.p95Ms} | ${r.p99Ms} | ${r.errorRatePct}% |`
    ),
    '',
  ].join('\n');

  fs.writeFileSync(path.join(__dirname, '../../docs/ket-qua-tai.md'), report, 'utf8');
  console.log('Đã ghi docs/ket-qua-tai.md');
  if (typeof db.pool?.end === 'function') await db.pool.end();
}

main().catch(async (err) => {
  console.error('Lỗi load-test:', err);
  try {
    if (typeof db.pool?.end === 'function') await db.pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
