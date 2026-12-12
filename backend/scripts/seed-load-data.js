// Kịch bản sinh dữ liệu dự án giả lập có seed cố định phục vụ test tải theo quy mô (100 / 1.000 / 10.000) trên `etc_legalhub_test`.
// Hỗ trợ chế độ dọn sạch dữ liệu giả (`--clean`).

const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const testDbName = process.env.PGDATABASE_TEST || 'etc_legalhub_test';
process.env.DB_NAME = testDbName;
process.env.NODE_ENV = 'test';

console.log(`[seed-load-data] Cơ sở dữ liệu mục tiêu: ${process.env.DB_NAME}`);
if (process.env.DB_NAME !== 'etc_legalhub_test') {
  console.error(
    `TỪ CHỐI CHẠY: Chỉ cho phép thao tác dữ liệu test tải trên etc_legalhub_test (nhận: ${process.env.DB_NAME})`
  );
  process.exit(1);
}

const db = require('../config/db');
const { ensureRuntimeDatabaseReady } = require('../services/db-bootstrap');
const { loadClassificationCatalog } = require('../services/rule-repository');
const { evaluateClassification } = require('../services/classification-service');

// Seed PRNG cố định (Mulberry32) để mọi lần sinh dữ liệu tái lập 100%
const RANDOM_SEED = 20261212;
const SEED_TAG = 'LOAD_TEST_SEED';

function createPrng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Các cụm tọa độ đất liền trong lãnh thổ Việt Nam (Bắc - Trung - Nam)
const VN_GEO_CLUSTERS = [
  {
    province: 'TP. Hồ Chí Minh',
    district: 'Huyện Bình Chánh',
    ward: 'Xã Phạm Văn Hai',
    lat: 10.78,
    lng: 106.55,
  },
  {
    province: 'Đồng Nai',
    district: 'Thành phố Biên Hòa',
    ward: 'Phường An Bình',
    lat: 10.94,
    lng: 106.86,
  },
  {
    province: 'Bình Dương',
    district: 'Thành phố Thuận An',
    ward: 'Phường Thuận Giao',
    lat: 10.95,
    lng: 106.71,
  },
  {
    province: 'Long An',
    district: 'Huyện Đức Hòa',
    ward: 'Xã Đức Hòa Hạ',
    lat: 10.81,
    lng: 106.46,
  },
  { province: 'Hà Nội', district: 'Huyện Đông Anh', ward: 'Xã Kim Chung', lat: 21.13, lng: 105.78 },
  {
    province: 'Hải Phòng',
    district: 'Quận Hải An',
    ward: 'Phường Đông Hải 2',
    lat: 20.84,
    lng: 106.75,
  },
  {
    province: 'Đà Nẵng',
    district: 'Quận Liên Chiểu',
    ward: 'Phường Hòa Khánh Bắc',
    lat: 16.08,
    lng: 108.15,
  },
  {
    province: 'Cần Thơ',
    district: 'Quận Ô Môn',
    ward: 'Phường Phước Thới',
    lat: 10.11,
    lng: 105.64,
  },
  {
    province: 'Bà Rịa - Vũng Tàu',
    district: 'Thị xã Phú Mỹ',
    ward: 'Phường Mỹ Xuân',
    lat: 10.62,
    lng: 107.04,
  },
  {
    province: 'Bắc Ninh',
    district: 'Huyện Yên Phong',
    ward: 'Xã Yên Trung',
    lat: 21.2,
    lng: 105.98,
  },
];

function parseArgs(argv) {
  const clean = argv.includes('--clean');
  const countArg = argv.find((a) => a.startsWith('--count='));
  const count = countArg ? Number.parseInt(countArg.split('=')[1], 10) : 100;
  return { clean, count: Number.isFinite(count) && count > 0 ? count : 100 };
}

async function cleanSeededProjects() {
  const res = await db.query(`DELETE FROM projects WHERE name LIKE $1 RETURNING id`, [
    `${SEED_TAG}:%`,
  ]);
  return res.rowCount || 0;
}

async function ensureBenchmarkUser() {
  const existing = await db.query(
    `SELECT id, username, role FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id ASC LIMIT 1`
  );
  if (existing.rows.length > 0) return existing.rows[0];
  const created = await db.query(
    `INSERT INTO users (username, password_hash, full_name, role)
     VALUES ('loadtest_admin', '$2b$10$loadtestplaceholderhash0000000000000000000000000000', 'Load Test Admin', 'admin')
     RETURNING id, username, role`
  );
  return created.rows[0];
}

async function seedSyntheticProjects(count) {
  await ensureRuntimeDatabaseReady({ db });
  const deletedBefore = await cleanSeededProjects();
  const user = await ensureBenchmarkUser();
  const catalogRes = await loadClassificationCatalog({ db });
  const catalog = catalogRes.catalog || {};
  const industryCodes = Object.keys(catalog).filter((code) => catalog[code]?.t?.length > 0);
  if (industryCodes.length === 0) {
    throw new Error('Không tìm thấy ngành nào có ngưỡng phân loại trong CSDL.');
  }

  const rng = createPrng(RANDOM_SEED);
  const BATCH_SIZE = 500;
  let insertedCount = 0;
  let verifiedSensitiveCount = 0;

  for (let start = 0; start < count; start += BATCH_SIZE) {
    const end = Math.min(count, start + BATCH_SIZE);
    const values = [];
    const params = [];
    const batchSensitive = [];
    let paramIdx = 1;

    for (let i = start; i < end; i++) {
      const code = industryCodes[Math.floor(rng() * industryCodes.length)];
      const ind = catalog[code];
      const cluster = VN_GEO_CLUSTERS[Math.floor(rng() * VN_GEO_CLUSTERS.length)];
      // Độ lệch ngẫu nhiên ±0.12 độ (~±13 km) trong lãnh thổ Việt Nam
      const lat = Number((cluster.lat + (rng() - 0.5) * 0.24).toFixed(6));
      const lng = Number((cluster.lng + (rng() - 0.5) * 0.24).toFixed(6));
      const capacity = Math.max(10, Math.round((0.2 + rng() * 99.8) * 100));

      const stageKeys = ind.processRules ? Object.keys(ind.processRules) : [];
      const processStage =
        stageKeys.length > 0 ? stageKeys[Math.floor(rng() * stageKeys.length)] : undefined;

      const hasSensitive = rng() < 0.25;
      const isVerifiedSensitive = hasSensitive && rng() < 0.5;
      const formData = {
        nganh: code,
        capacity,
        ...(processStage ? { processStage } : {}),
        evaluationDate: '2026-06-01',
        ...(hasSensitive
          ? { rung: true, sensitiveDetails: { insideCoreProtectedZone: true } }
          : {}),
      };

      const evalResult = evaluateClassification(
        { ...formData, latitude: lat, longitude: lng },
        { catalog, ruleSource: catalogRes.ruleSource || 'DATABASE' }
      );

      const projectName = `${SEED_TAG}: Dự án ${String(i + 1).padStart(5, '0')} (${code})`;
      const displayAddress = `${cluster.ward}, ${cluster.district}, ${cluster.province}`;

      values.push(
        `($${paramIdx++}, $${paramIdx++}, $${paramIdx++}::jsonb, $${paramIdx++}::jsonb, $${paramIdx++}, $${paramIdx++}, $${paramIdx++}, $${paramIdx++}, $${paramIdx++})`
      );
      params.push(
        user.id,
        projectName,
        JSON.stringify(formData),
        JSON.stringify(evalResult),
        lat,
        lng,
        displayAddress,
        cluster.ward,
        cluster.district
      );

      batchSensitive.push({ hasSensitive, isVerifiedSensitive });
    }

    const insertRes = await db.query(
      `INSERT INTO projects (
         user_id, name, form_data, classification_result,
         latitude, longitude, dia_chi_hien_thi, phuong_xa, quan_huyen
       ) VALUES ${values.join(', ')} RETURNING id`,
      params
    );

    const sensValues = [];
    const sensParams = [];
    let sIdx = 1;
    for (let j = 0; j < insertRes.rows.length; j++) {
      const meta = batchSensitive[j];
      if (!meta.hasSensitive) continue;
      const pid = insertRes.rows[j].id;
      const status = meta.isVerifiedSensitive ? 'VERIFIED' : 'PENDING_VERIFICATION';
      if (meta.isVerifiedSensitive) verifiedSensitiveCount++;
      sensValues.push(
        `($${sIdx++}, $${sIdx++}::jsonb, $${sIdx++}::jsonb, $${sIdx++}, $${sIdx++}, $${sIdx++}, ${meta.isVerifiedSensitive ? 'CURRENT_TIMESTAMP' : 'NULL'}, $${sIdx++})`
      );
      sensParams.push(
        pid,
        JSON.stringify({ rung: true }),
        JSON.stringify({ insideCoreProtectedZone: true }),
        meta.isVerifiedSensitive ? `QD-LOAD-${pid}` : null,
        status,
        meta.isVerifiedSensitive ? user.id : null,
        meta.isVerifiedSensitive
          ? 'Dữ liệu giả lập test tải đã xác minh'
          : 'Chờ xác minh (dữ liệu test tải)'
      );
    }

    if (sensValues.length > 0) {
      await db.query(
        `INSERT INTO project_sensitive_verifications (
           project_id, declared_flags, declared_details, evidence_ref,
           verification_status, verified_by, verified_at, verification_note
         ) VALUES ${sensValues.join(', ')}`,
        sensParams
      );
    }

    insertedCount += insertRes.rowCount || 0;
  }

  return { deletedBefore, insertedCount, verifiedSensitiveCount, seed: RANDOM_SEED };
}

async function main() {
  const { clean, count } = parseArgs(process.argv.slice(2));
  if (clean) {
    const deleted = await cleanSeededProjects();
    console.log(
      `[seed-load-data] Đã dọn ${deleted} dự án giả lập (${SEED_TAG}:*) khỏi ${process.env.DB_NAME}.`
    );
    return;
  }
  const summary = await seedSyntheticProjects(count);
  console.log(`[seed-load-data] Hoàn tất:`, summary);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error('[seed-load-data] Lỗi:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (typeof db.pool?.end === 'function') {
        await db.pool.end();
      }
    });
}

module.exports = {
  RANDOM_SEED,
  SEED_TAG,
  seedSyntheticProjects,
  cleanSeededProjects,
};
