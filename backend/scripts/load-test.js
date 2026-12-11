// Kịch bản kiểm thử chịu tải cục bộ cho các endpoint chính theo quy mô dữ liệu (100 / 1.000 / 10.000 dự án) trên DB kiểm thử `etc_legalhub_test`.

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
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET, COOKIE_NAME } = require('../utils/constants');
const { ensureRuntimeDatabaseReady } = require('../services/db-bootstrap');
const { installSandboxDbFallbackIfNeeded } = require('./sandbox-db-adapter');
const { RANDOM_SEED, seedSyntheticProjects, cleanSeededProjects } = require('./seed-load-data');

const CONCURRENCY_LEVELS = [10, 50, 100];
const SCALE_LEVELS = [100, 1000, 10000];
const DURATION_MS = 2000;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

function sendSingleRequest(agent, port, target, authCookie) {
  return new Promise((resolve) => {
    const start = performance.now();
    const payload = target.body ? JSON.stringify(target.body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (target.auth && authCookie) {
      headers.Cookie = authCookie;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: target.path,
        method: target.method,
        agent,
        headers,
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

async function runBenchmarkCase(port, target, connections, durationMs, authCookie) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: connections });
  const latencies = [];
  let errorCount = 0;
  const deadline = performance.now() + durationMs;
  const wallStart = performance.now();

  const worker = async () => {
    while (performance.now() < deadline) {
      const res = await sendSingleRequest(agent, port, target, authCookie);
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
    label: target.label,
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

async function collectExplainAnalyze(flaggedRows) {
  if (flaggedRows.length === 0) return [];
  const uniqueEndpoints = [...new Set(flaggedRows.map((r) => r.endpoint))];
  const analyses = [];

  for (const ep of uniqueEndpoints) {
    let sql = null;
    if (ep.includes('/api/projects/geo')) {
      sql = `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT p.id, p.name, p.latitude, p.longitude, p.classification_result, p.form_data,
               u.full_name, latest_qs.created_at, latest_qs.trang_thai_tong_quat
        FROM projects p
        LEFT JOIN users u ON p.user_id = u.id
        LEFT JOIN (
          SELECT DISTINCT ON (project_id) project_id, created_at, trang_thai_tong_quat
          FROM qcvn_samples
          WHERE project_id IS NOT NULL
          ORDER BY project_id, created_at DESC
        ) latest_qs ON latest_qs.project_id = p.id
        WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL
        ORDER BY p.created_at DESC
      `;
    } else if (ep.includes('/api/dashboard/stats')) {
      sql = `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT id, name, form_data, classification_result, created_at, user_id
        FROM projects
        ORDER BY created_at DESC
      `;
    } else if (ep.includes('/api/classification/spatial-check')) {
      sql = `
        EXPLAIN (ANALYZE, BUFFERS)
        SELECT id, name, latitude, longitude, classification_result
        FROM projects
        WHERE latitude IS NOT NULL AND longitude IS NOT NULL
      `;
    }
    if (!sql) continue;
    try {
      const res = await db.query(sql);
      analyses.push({
        endpoint: ep,
        planLines: res.rows.map((r) => r['QUERY PLAN']),
      });
    } catch (err) {
      analyses.push({
        endpoint: ep,
        planLines: [`Lỗi chạy EXPLAIN ANALYZE: ${err.message}`],
      });
    }
  }
  return analyses;
}

async function main() {
  console.log(`DB kết nối mục tiêu: ${process.env.DB_NAME}`);
  await installSandboxDbFallbackIfNeeded(db);
  await ensureRuntimeDatabaseReady({ db });

  const userRes = await db.query(
    `SELECT id, username, full_name, role FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id ASC LIMIT 1`
  );
  const testUser = userRes.rows[0] || {
    id: 1,
    username: 'loadtest_admin',
    fullName: 'Load Test Admin',
    role: 'admin',
  };
  const token = jwt.sign(
    {
      id: testUser.id,
      username: testUser.username,
      fullName: testUser.full_name || 'Load Test Admin',
      role: testUser.role || 'admin',
    },
    JWT_SECRET,
    { expiresIn: '2h' }
  );
  const authCookie = `${COOKIE_NAME}=${token}`;

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/laws', require('../routes/laws'));
  app.use('/api/classification', require('../routes/classification'));
  app.use('/api/qcvns', require('../routes/qcvns'));
  app.use('/api/dashboard', require('../routes/dashboard'));
  app.use('/api/projects', require('../routes/projects'));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const targets = [
    { method: 'GET', path: '/api/laws', label: 'Thư viện văn bản' },
    {
      method: 'POST',
      path: '/api/classification/evaluate',
      label: 'Phân loại hồ sơ',
      body: { nganh: 'che_bien_go', capacity: 60000 },
    },
    { method: 'GET', path: '/api/qcvns', label: 'Danh mục QCVN' },
    {
      method: 'POST',
      path: '/api/qcvns/evaluate',
      label: 'Đối chiếu QCVN',
      body: {
        sub_type: 'qcvn08_b',
        sourceType: 'nuoc_mat',
        receivingWaterClass: 'B',
        receivingWaterConfirmed: true,
        values: { pH: 7.2, DO: 5.8, BOD5: 10, COD: 22, TSS: 18 },
      },
    },
    { method: 'GET', path: '/api/dashboard/stats', label: 'Dashboard thống kê', auth: true },
    { method: 'GET', path: '/api/projects/geo', label: 'Bản đồ (danh sách dự án)', auth: true },
    {
      method: 'POST',
      path: '/api/classification/spatial-check',
      label: 'Truy vấn GIS lân cận',
      body: { latitude: 10.94, longitude: 106.86 },
    },
  ];

  const scaleSections = [];
  const slowOrErrorRows = [];
  let explainAnalyses = [];

  try {
    for (const scale of SCALE_LEVELS) {
      console.log(`\n=== Quy mô dữ liệu: ${scale} dự án ===`);
      const seeded = await seedSyntheticProjects(scale);
      console.log(
        `Đã sinh ${seeded.insertedCount} dự án (xác minh nhạy cảm: ${seeded.verifiedSensitiveCount})`
      );

      for (const target of targets) {
        await runBenchmarkCase(port, target, 4, 250, authCookie);
      }

      const rows = [];
      for (const target of targets) {
        for (const ccu of CONCURRENCY_LEVELS) {
          const row = await runBenchmarkCase(port, target, ccu, DURATION_MS, authCookie);
          rows.push(row);
          if (row.p95Ms > 1000 || row.errorRatePct > 0) {
            slowOrErrorRows.push({ scale, ...row });
          }
          console.log(
            `[${scale}] ${row.endpoint} | CCU=${row.connections} | RPS=${row.rps} | p50=${row.p50Ms}ms | p95=${row.p95Ms}ms | p99=${row.p99Ms}ms | err=${row.errorRatePct}%`
          );
        }
      }
      scaleSections.push({ scale, seeded, rows });
    }

    if (slowOrErrorRows.length > 0) {
      explainAnalyses = await collectExplainAnalyze(slowOrErrorRows);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    const cleaned = await cleanSeededProjects();
    console.log(`\nĐã dọn ${cleaned} dự án giả lập khỏi ${process.env.DB_NAME}.`);
  }

  const cpus = os.cpus();
  const reportLines = [
    '# Kết quả Kiểm thử Chịu tải API theo Quy mô Dữ liệu (`docs/ket-qua-tai.md`)',
    '',
    `> **Thời điểm chạy:** ${new Date().toISOString()}  `,
    `> **Cơ sở dữ liệu:** \`${process.env.DB_NAME}\` (PostgreSQL/PostGIS cục bộ)  `,
    `> **Seed dữ liệu giả lập:** \`${RANDOM_SEED}\` (\`backend/scripts/seed-load-data.js\`)  `,
    `> **Công cụ:** Bộ tạo tải HTTP Keep-Alive tích hợp Node.js (\`backend/scripts/load-test.js\`), ${DURATION_MS / 1000}s mỗi mức đồng thời (10 / 50 / 100 CCU).`,
    '',
    '## 1. Cấu hình máy thử nghiệm',
    '',
    `- **Hệ điều hành:** ${os.platform()} ${os.release()} (${os.arch()})`,
    `- **Node.js:** ${process.version}`,
    `- **CPU:** ${cpus[0]?.model || 'N/A'} (${cpus.length} luồng)`,
    `- **RAM:** ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB`,
    '',
    '## 2. Kết quả đo theo quy mô dự án (100 / 1.000 / 10.000 dự án)',
    '',
  ];

  for (const section of scaleSections) {
    reportLines.push(
      `### Quy mô ${section.scale.toLocaleString('en-US')} dự án (${section.seeded.verifiedSensitiveCount} dự án đã xác minh nhạy cảm)`,
      '',
      '| Endpoint | Nhóm nghiệp vụ | CCU | Tổng request | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi (%) |',
      '| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
      ...section.rows.map(
        (r) =>
          `| \`${r.endpoint}\` | ${r.label} | ${r.connections} | ${r.totalRequests} | ${r.rps} | ${r.p50Ms} | ${r.p95Ms} | ${r.p99Ms} | ${r.errorRatePct}% |`
      ),
      ''
    );
  }

  reportLines.push(
    '## 3. Hạn chế của phép đo',
    '',
    '- **Công cụ tải chạy cùng máy:** Bộ sinh tải, máy chủ Express và PostgreSQL chạy chung trên một máy cục bộ nên cạnh tranh CPU, bộ nhớ và I/O đĩa khi ở mức 100 CCU và 10.000 bản ghi.',
    '- **Tải vòng kín (closed-loop):** Mỗi worker chỉ gửi request kế tiếp sau khi request trước hoàn tất; thông lượng đo được phản ánh mô hình vòng kín thay vì tốc độ đến độc lập ngoài thực tế.',
    '- **Dữ liệu giả lập:** Tọa độ phân cụm trong lãnh thổ Việt Nam, công suất và tỷ lệ xác minh nhạy cảm được sinh theo PRNG seed cố định (`20261212`), chưa phản ánh đầy đủ phân bố hồ sơ thực tế tại cơ quan quản lý.',
    ''
  );

  if (slowOrErrorRows.length > 0) {
    reportLines.push(
      '## 4. Ghi nhận điểm chậm (`p95 > 1.000 ms`) hoặc lỗi (`> 0%`) và `EXPLAIN ANALYZE`',
      '',
      '| Quy mô | Endpoint | CCU | p95 (ms) | Lỗi (%) |',
      '| :---: | :--- | :---: | :---: | :---: |',
      ...slowOrErrorRows.map(
        (r) =>
          `| ${r.scale} | \`${r.endpoint}\` | ${r.connections} | ${r.p95Ms} | ${r.errorRatePct}% |`
      ),
      ''
    );
    for (const item of explainAnalyses) {
      reportLines.push(
        `### \`EXPLAIN (ANALYZE, BUFFERS)\` — \`${item.endpoint}\``,
        '',
        '```text',
        ...item.planLines,
        '```',
        ''
      );
    }
  } else {
    reportLines.push(
      '## 4. Ghi nhận điểm chậm (`p95 > 1.000 ms`) hoặc lỗi (`> 0%`)',
      '',
      '- Không ghi nhận endpoint nào có `p95 > 1.000 ms` hoặc tỷ lệ lỗi `> 0%` trong đợt đo này.',
      ''
    );
  }

  fs.writeFileSync(
    path.join(__dirname, '../../docs/ket-qua-tai.md'),
    reportLines.join('\n'),
    'utf8'
  );
  console.log('Đã ghi docs/ket-qua-tai.md');
  if (typeof db.pool?.end === 'function') await db.pool.end();
}

main().catch(async (err) => {
  console.error('Lỗi load-test:', err);
  try {
    await cleanSeededProjects();
  } catch {
    // ignore
  }
  try {
    if (typeof db.pool?.end === 'function') await db.pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
