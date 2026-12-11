const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Pool } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const {
  ensureClassificationSchema,
  ensureQcvnSchema,
  ensureSensitiveVerificationSchema,
  ensureGisSchema,
  ensureCrawlerSyncSchema,
  seedClassificationCatalog,
  seedQcvnCatalog,
  seedGisLayers,
  loadClassificationCatalog,
  loadQcvnCatalog,
  loadGisLayers,
  evaluateSpatialLayers,
  upsertProjectSensitiveDeclaration,
  reviewProjectSensitiveVerification,
  listLawRuleImpacts,
  listRuleCandidates,
  approveRuleCandidate,
  upsertTransitionalQcvn,
  getModerationOverview,
  listLawsForModeration,
  getLawModerationDetail,
  reviewLawRecord,
  getThresholdModerationDetail,
  createModerationProposal,
  reviewThresholdRuleRecord,
  getQcvnModerationDetail,
  reviewQcvnCatalogRecord,
} = require('../services/rule-repository');
const { migrateVietnameseSchema } = require('../services/vietnamese-schema');
const {
  ensureComplianceReminderSchema,
  ensureDatabaseConstraintsAndIndexes,
} = require('../services/db-bootstrap');

const { QCVN_DATA } = require('../../shared/qcvn-db');

const {
  IND_DB,
  INDUSTRY_META,
  evaluateClassificationWithDb,
  evaluateStoredProject,
} = require('../services/classification-service');

const {
  VIETNAM_SENSITIVE_ZONES,
  VIETNAM_INDUSTRIAL_PARKS,
} = require('../services/spatial-gis-service');

const { selectQcvnForProjectWithDb } = require('../services/qcvn-service');

const {
  detectImpactedRules,
  extractRuleCandidatesFromLaw,
} = require('../services/crawler-sync-service');

const TEST_DB_NAME = process.env.PGDATABASE_TEST || 'etc_legalhub_test';
assert.notEqual(
  TEST_DB_NAME,
  'etc_legalhub',
  'TUYET DOI KHONG chay test PG truc tiep tren DB etc_legalhub'
);

function buildPgConfig(database) {
  return {
    host: process.env.PGHOST || process.env.DB_HOST || 'localhost',
    port: Number(process.env.PGPORT || process.env.DB_PORT || 5432),
    user: process.env.PGUSER || process.env.DB_USER || 'postgres',
    password: String(process.env.PGPASSWORD ?? process.env.DB_PASSWORD ?? 'admin'),
    database,
  };
}

let pgPool = null;
let testUserId = null;
let postgisAvailable = false;

test.before(async () => {
  const adminPool = new Pool(buildPgConfig('postgres'));
  try {
    const existsRes = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      TEST_DB_NAME,
    ]);
    if (existsRes.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${TEST_DB_NAME}"`);
    }
  } finally {
    await adminPool.end();
  }

  pgPool = new Pool(buildPgConfig(TEST_DB_NAME));
  const schemaState = await pgPool.query(
    `SELECT EXISTS (
       SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'nguoi_dung' AND c.relkind IN ('r', 'p')
     ) AS vietnamese_schema`
  );
  if (!schemaState.rows[0].vietnamese_schema) {
    // Tạo các bảng cũ tối thiểu để kiểm tra migration tại chỗ.
    await pgPool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      full_name VARCHAR(100) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      reset_token_hash VARCHAR(255),
      reset_token_expires TIMESTAMP,
      role VARCHAR(20) NOT NULL DEFAULT 'staff',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_hash VARCHAR(255);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expires TIMESTAMP;
    CREATE TABLE IF NOT EXISTS laws (
      id VARCHAR(100) PRIMARY KEY,
      type VARCHAR(20) NOT NULL,
      year INTEGER NOT NULL,
      sort_date VARCHAR(20),
      so VARCHAR(100) NOT NULL,
      ten TEXT NOT NULL,
      status VARCHAR(30) NOT NULL,
      hieuluc VARCHAR(50),
      mo_ta TEXT,
      dieu_khoang JSONB DEFAULT '[]'::jsonb,
      note TEXT,
      link TEXT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE laws ADD COLUMN IF NOT EXISTS last_crawled_mod VARCHAR(100);
    CREATE TABLE IF NOT EXISTS projects (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      form_data JSONB NOT NULL,
      checklist_state JSONB NOT NULL DEFAULT '{}'::jsonb,
      classification_result JSONB,
      latitude DECIMAL(10, 7),
      longitude DECIMAL(10, 7),
      dia_chi_hien_thi TEXT,
      quan_huyen VARCHAR(100),
      phuong_xa VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS rules (
      id VARCHAR(100) PRIMARY KEY, rule_name VARCHAR(255) NOT NULL,
      rule_type VARCHAR(50), expression TEXT NOT NULL, is_active BOOLEAN DEFAULT TRUE, version INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS rule_versions (
      id SERIAL PRIMARY KEY, rule_id VARCHAR(100) REFERENCES rules(id) ON DELETE CASCADE,
      version INTEGER NOT NULL, expression TEXT NOT NULL, changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, change_reason TEXT
    );
    CREATE TABLE IF NOT EXISTS law_update_history (
      id SERIAL PRIMARY KEY, law_id VARCHAR(100), action VARCHAR(50) NOT NULL,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, description TEXT
    );
    CREATE TABLE IF NOT EXISTS system_settings (key VARCHAR(100) PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS query_logs (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      query_type VARCHAR(50) NOT NULL, input_params JSONB NOT NULL, output_result JSONB NOT NULL,
      queried_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action VARCHAR(100) NOT NULL, ip_address VARCHAR(50), user_agent TEXT, payload JSONB,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

    await pgPool.query(
      `INSERT INTO laws (id, type, year, so, ten, status)
     VALUES ('luat_bvmt_2020', 'luat', 2020, '72/2020/QH14', 'Luat BVMT 2020', 'con_hieu_luc'),
            ('nd_08_2022', 'nd', 2022, '08/2022/ND-CP', 'Nghi dinh 08/2022/ND-CP', 'con_hieu_luc'),
            ('vbhn_49_2026', 'vbhn', 2026, '49/VBHN-BNNMT', 'VBHN 49/VBHN-BNNMT', 'con_hieu_luc')
     ON CONFLICT (id) DO NOTHING`
    );

    await ensureClassificationSchema(pgPool);
    await ensureQcvnSchema(pgPool);
    await ensureSensitiveVerificationSchema(pgPool);
    await ensureGisSchema(pgPool);
    await ensureCrawlerSyncSchema(pgPool);
    await ensureComplianceReminderSchema(pgPool);
    await migrateVietnameseSchema(pgPool);
    await ensureGisSchema(pgPool);
  } else {
    await ensureComplianceReminderSchema(pgPool);
    await ensureGisSchema(pgPool);
    await migrateVietnameseSchema(pgPool);
    await ensureGisSchema(pgPool);
  }

  const postgisCheck = await pgPool.query(
    "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS available"
  );
  postgisAvailable = postgisCheck.rows[0].available === true;

  await seedClassificationCatalog(pgPool, { indDb: IND_DB, industryMeta: INDUSTRY_META });
  await seedQcvnCatalog(pgPool, { qcvnData: QCVN_DATA });
  await seedGisLayers(pgPool, {
    sensitiveZones: VIETNAM_SENSITIVE_ZONES,
    industrialParks: VIETNAM_INDUSTRIAL_PARKS,
  });
  await ensureDatabaseConstraintsAndIndexes(pgPool);

  const uRes = await pgPool.query(
    `INSERT INTO nguoi_dung (ten_dang_nhap, ho_ten, mat_khau_bam, vai_tro)
     VALUES ('pg_admin_test', 'PG Admin Test', 'hash', 'admin')
     ON CONFLICT (ten_dang_nhap) DO UPDATE SET vai_tro = 'admin'
     RETURNING ma_nguoi_dung`
  );
  testUserId = uRes.rows[0].ma_nguoi_dung;
});

test.after(async () => {
  if (pgPool) {
    await pgPool.end();
  }
  try {
    const defaultDb = require('../config/db');
    if (defaultDb?.pool) {
      await defaultDb.pool.end();
    }
  } catch {
    // Bỏ qua lỗi khi dọn dữ liệu kiểm thử.
  }
});

test('Tích hợp PostgreSQL: Khởi tạo lặp an toàn bảo toàn bản ghi đã xác minh và lọc bỏ bản nháp/chờ duyệt', async () => {
  await pgPool.query(
    `UPDATE industries
     SET verification_status = 'VERIFIED',
         publication_status = 'PUBLISHED',
         source_document = 'PG_VERIFIED_TEST',
         verified_by = 'pg_admin_test'
     WHERE code = 'che_bien_go'`
  );
  await pgPool.query(
    `UPDATE classification_thresholds
     SET verification_status = 'VERIFIED',
         publication_status = 'PUBLISHED',
         source_ref = 'PG_VERIFIED_TEST',
         approved_by = 'pg_admin_test'
     WHERE industry_code = 'che_bien_go'`
  );

  // Chạy lại nạp dữ liệu nền và xác nhận bản ghi VERIFIED không bị ghi đè.
  await seedClassificationCatalog(pgPool, { indDb: IND_DB, industryMeta: INDUSTRY_META });
  const checkInd = await pgPool.query(
    `SELECT verification_status, source_document FROM industries WHERE code = 'che_bien_go'`
  );
  assert.equal(checkInd.rows[0].verification_status, 'VERIFIED');
  assert.equal(checkInd.rows[0].source_document, 'PG_VERIFIED_TEST');

  // Thêm ngành DRAFT/PENDING_REVIEW và xác nhận danh mục thực thi loại bỏ chúng.
  await pgPool.query(
    `INSERT INTO nganh_nghe (ma_nganh, ten_nganh, ten_hien_thi, don_vi, trang_thai_xac_minh, trang_thai_cong_bo)
     VALUES ('pg_draft_ind', 'Draft Ind', 'Draft Ind', 'm3', 'NEEDS_LEGAL_VERIFICATION', 'DRAFT'),
            ('pg_pending_ind', 'Pending Ind', 'Pending Ind', 'm3', 'NEEDS_LEGAL_VERIFICATION', 'PENDING_REVIEW')
     ON CONFLICT (ma_nganh) DO UPDATE SET trang_thai_cong_bo = EXCLUDED.trang_thai_cong_bo`
  );

  const loaded = await loadClassificationCatalog({ db: pgPool });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.catalog.pg_draft_ind, undefined);
  assert.equal(loaded.catalog.pg_pending_ind, undefined);
  assert.ok(loaded.catalog.che_bien_go);
  await pgPool.query(`DELETE FROM industries WHERE code IN ('pg_draft_ind', 'pg_pending_ind')`);
});

test('Tích hợp PostgreSQL: So sánh kiểu DATE thực tế và chuyển đổi thẩm quyền lịch sử (01/07/2025)', async () => {
  await pgPool.query(
    `UPDATE classification_thresholds
     SET effective_from = DATE '2025-01-06'
     WHERE industry_code = 'thuc_pham' AND legal_doc_required = 'DKMT'`
  );

  const histRes = await evaluateClassificationWithDb(
    {
      nganh: 'thuc_pham',
      capacity: 50,
      evaluationDate: '2025-05-01',
    },
    { db: pgPool }
  );
  assert.equal(histRes.evaluationDate, '2025-05-01');
  assert.equal(histRes.isHistoricalEvaluation, true);
  assert.equal(histRes.appliedEffectiveFrom, '2025-01-06');
  assert.equal(histRes.tq, 'cap_huyen');

  const curRes = await evaluateClassificationWithDb(
    {
      nganh: 'thuc_pham',
      capacity: 50,
      evaluationDate: '2026-08-01',
    },
    { db: pgPool }
  );
  assert.equal(curRes.isHistoricalEvaluation, false);
  assert.equal(curRes.tq, 'cap_xa');

  const noDateRes = await evaluateClassificationWithDb(
    {
      nganh: 'thuc_pham',
      capacity: 50,
      evaluationDate: '2020-01-01',
    },
    { db: pgPool }
  );
  assert.equal(noDateRes.conclusionStatus, 'NEEDS_REVIEW');
  assert.equal(noDateRes.errorCode, 'NO_ACTIVE_RULE_FOR_DATE');
});

test('Tích hợp PostGIS: Kiểm tra điểm trong/trên biên đa giác ST_Covers và tự động đồng bộ tọa độ dự án', async (t) => {
  if (!postgisAvailable) {
    t.skip('PostGIS server files are not installed in this PostgreSQL instance');
    return;
  }
  const id = 'test_postgis_polygon';
  const schemaRes = await pgPool.query(
    `SELECT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'lop_ban_do' AND c.relkind IN ('r', 'p')) AS vietnamese`
  );
  const vietnamese = schemaRes.rows[0].vietnamese;
  const gisTable = vietnamese ? 'lop_ban_do' : 'gis_layers';
  const projectTable = vietnamese ? 'du_an' : 'projects';
  try {
    await pgPool.query(
      `INSERT INTO ${gisTable} (${vietnamese ? 'ma_lbd, loai_lop, ten_lop, danh_muc, ma_co, vi_do, kinh_do, ban_kinh_km, hinh_hoc, tinh, trang_thai_xac_minh, trang_thai_cong_bo' : 'id, layer_type, name, category, flag_key, latitude, longitude, radius_km, geometry_json, province, verification_status, publication_status'})
       VALUES ($1, 'SENSITIVE_ZONE', 'PostGIS test polygon', 'test', 'bao_ton', 10, 106, 2,
               $2::jsonb, 'test', 'VERIFIED', 'PUBLISHED')
       ON CONFLICT (${vietnamese ? 'ma_lbd' : 'id'}) DO UPDATE SET ${vietnamese ? 'hinh_hoc' : 'geometry_json'} = EXCLUDED.${vietnamese ? 'hinh_hoc' : 'geometry_json'},
         ${vietnamese ? 'trang_thai_xac_minh' : 'verification_status'} = 'VERIFIED', ${vietnamese ? 'trang_thai_cong_bo' : 'publication_status'} = 'PUBLISHED'`,
      [
        id,
        JSON.stringify({
          type: 'Polygon',
          coordinates: [
            [
              [106, 10],
              [106.02, 10],
              [106.02, 10.02],
              [106, 10.02],
              [106, 10],
            ],
          ],
        }),
      ]
    );

    const inside = await evaluateSpatialLayers(10.01, 106.01, { db: pgPool });
    const boundary = await evaluateSpatialLayers(10, 106.01, { db: pgPool });
    const outside = await evaluateSpatialLayers(10.03, 106.01, { db: pgPool });
    const lookup = (rows) => rows.find((row) => row.id === id);
    assert.equal(lookup(inside).covers_point, true);
    assert.equal(lookup(boundary).covers_point, true);
    assert.equal(lookup(outside).covers_point, false);

    await pgPool.query(
      `INSERT INTO ${projectTable} (${vietnamese ? 'ma_nguoi_dung, ten_du_an, du_lieu_bieu_mau, vi_do, kinh_do' : 'user_id, name, form_data, latitude, longitude'})
       VALUES ($1, 'PostGIS point sync test', '{}'::jsonb, 10.01, 106.01)`,
      [testUserId]
    );
    const project = await pgPool.query(
      `SELECT ST_GeometryType(${vietnamese ? 'vi_tri_khong_gian' : 'spatial_geometry'}) AS spatial_type FROM ${projectTable}
       WHERE ${vietnamese ? 'ten_du_an' : 'name'} = 'PostGIS point sync test'`
    );
    assert.equal(project.rows[0].spatial_type, 'ST_Point');
  } finally {
    await pgPool.query(`DELETE FROM ${gisTable} WHERE ${vietnamese ? 'ma_lbd' : 'id'} = $1`, [id]);
    await pgPool.query(
      `DELETE FROM ${projectTable} WHERE ${vietnamese ? 'ten_du_an' : 'name'} = 'PostGIS point sync test'`
    );
  }
});

test('Tích hợp PostgreSQL: Vòng đời xác minh yếu tố nhạy cảm phía máy chủ và tự đặt lại khi sửa hồ sơ', async () => {
  const gisData = await loadGisLayers({ db: pgPool });
  assert.equal(gisData.ok, true);
  assert.equal(gisData.gisSource, 'DATABASE');
  assert.ok(gisData.sensitiveZones.length > 0);
  assert.ok(gisData.industrialParks.length > 0);

  const projIns = await pgPool.query(
    `INSERT INTO projects (user_id, name, form_data, latitude, longitude)
     VALUES ($1, 'Du an Go Sensitive PG', $2::jsonb, 20.30, 105.65)
     RETURNING *`,
    [
      testUserId,
      JSON.stringify({
        nganh: 'che_bien_go',
        capacity: 60000,
        evaluationDate: '2026-06-01',
        rung: true,
        sensitiveCriteriaVerified: true,
        sensitiveDetails: { insideCoreProtectedZone: true },
      }),
    ]
  );
  const project = projIns.rows[0];

  await upsertProjectSensitiveDeclaration(pgPool, {
    projectId: project.id,
    declaredFlags: { rung: true },
    declaredDetails: { insideCoreProtectedZone: true },
  });

  // Trước khi quản trị viên duyệt, không được chính thức nâng từ Nhóm II lên Nhóm I.
  const beforeEval = await evaluateClassificationWithDb(
    {
      ...project.form_data,
      latitude: Number(project.latitude),
      longitude: Number(project.longitude),
    },
    { db: pgPool, projectId: project.id }
  );
  assert.notEqual(beforeEval.sensitiveVerificationStatus, 'VERIFIED');
  assert.equal(beforeEval.nhom, 'Nhóm II');
  assert.equal(beforeEval.isOfficialConclusion, false);

  // Sau khi quản trị viên xác minh, hai hàm đánh giá cho kết quả Nhóm I/ĐTM.
  const verifRow = await reviewProjectSensitiveVerification(pgPool, {
    projectId: project.id,
    verificationStatus: 'VERIFIED',
    verifiedBy: testUserId,
    evidenceRef: 'QD-PG-999',
    verificationNote: 'Da xac minh toa do trong Rung Cuc Phuong',
  });

  const loadedCat = await loadClassificationCatalog({ db: pgPool });
  const afterVerifyEval = evaluateStoredProject(project, {
    catalog: loadedCat.catalog,
    ruleSource: loadedCat.ruleSource,
    gisLayers: gisData,
    serverSensitiveVerification: verifRow,
  });
  assert.equal(afterVerifyEval.sensitiveVerificationStatus, 'VERIFIED');
  assert.equal(afterVerifyEval.nhom, 'Nhóm I');
  assert.equal(afterVerifyEval.hs, 'DTM');

  // Khi nội dung khai báo thay đổi, trạng thái tự quay về PENDING_VERIFICATION.
  const afterEditSens = await upsertProjectSensitiveDeclaration(pgPool, {
    projectId: project.id,
    declaredFlags: { rung: true, lua: true },
    declaredDetails: { insideCoreProtectedZone: true, paddyConversionAreaHa: 12 },
  });
  assert.equal(afterEditSens.verification_status, 'PENDING_VERIFICATION');

  await pgPool.query('DELETE FROM projects WHERE id = $1', [project.id]);
});

test('Tích hợp PostgreSQL: Đồng bộ đề xuất quy tắc chờ duyệt, phê duyệt quản trị và nạp QCVN chuyển tiếp', async () => {
  await detectImpactedRules(
    {
      lawId: 'nd_08_2022',
      lawTitle: 'Nghi dinh 08/2022',
      so: '08/2022/ND-CP',
      eventAction: 'AUTO_CRAWL_UPDATE',
    },
    { db: pgPool }
  );

  const impacts = await listLawRuleImpacts({ status: 'OPEN', db: pgPool });
  assert.ok(impacts.length >= 1);

  await pgPool.query(
    `INSERT INTO laws (id, type, year, so, ten, status)
     VALUES ('vb_pg_test_2026', 'tt', 2026, '88/2026/TT-BTNMT', 'Thông tư cập nhật QCVN 40:2025 và Phụ lục III', 'con_hieu_luc')
     ON CONFLICT (id) DO NOTHING`
  );
  const createdCands = await extractRuleCandidatesFromLaw(
    {
      id: 'vb_pg_test_2026',
      ten: 'Thông tư cập nhật QCVN 40:2025 và Phụ lục III',
      so: '88/2026/TT-BTNMT',
      dieu_khoang: [{ tieu_de: 'Điều 2', noi_dung: 'Sửa đổi Phụ lục III về ngành sản xuất gỗ' }],
    },
    { db: pgPool }
  );
  assert.ok(createdCands.length >= 1);

  const pendingList = await listRuleCandidates({ status: 'PENDING_REVIEW', db: pgPool });
  const targetCand = pendingList.find(
    (c) => c.law_id === 'vb_pg_test_2026' && c.target_type === 'CLASSIFICATION_THRESHOLD'
  );
  assert.ok(targetCand);

  // Duyệt đề xuất ngưỡng cần sourceDocument và tạo bản ghi ngưỡng VERIFIED.
  await approveRuleCandidate(pgPool, {
    candidateId: targetCand.id,
    reviewedBy: testUserId,
    reviewedByName: 'pg_admin_test',
    sourceDocument: '88/2026/TT-BTNMT',
    overrideProposedData: {
      industryCode: 'che_bien_go',
      min: 99999999,
      operator: '>=',
      projectGroup: 'Nhóm I',
      hs: 'DTM',
      tq: 'cap_bo',
      effectiveFrom: '2026-01-01',
    },
  });

  // Thêm/cập nhật, xác minh QCVN 40:2011 chuyển tiếp và chọn cho cơ sở hiện hữu.
  await upsertTransitionalQcvn(pgPool, {
    id: 'qcvn40_2011_b',
    ten: 'QCVN 40:2011/BTNMT Cột B (PG)',
    apDung: 'Cơ sở cũ trước 01/09/2025',
    columnCode: 'B',
    effectiveFrom: '2011-12-15',
    effectiveTo: '2026-12-31',
    sourceDocument: 'TT 47/2011/TT-BTNMT',
    verifiedBy: 'pg_admin_test',
    thamSo: [
      { key: 'pH', ten: 'pH', don_vi: '-', loai: 'range', min: 5.5, max: 9, required: true },
      { key: 'COD', ten: 'COD', don_vi: 'mg/L', loai: 'max', gioi_han: 150, required: true },
    ],
  });

  const qcvnCatalog = await loadQcvnCatalog({ db: pgPool });
  assert.equal(qcvnCatalog.ok, true);
  assert.ok(qcvnCatalog.catalog.qcvn40_2011_b);

  const selRes = await selectQcvnForProjectWithDb(
    {
      nganh: 'che_bien_go',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      flowRate: 120,
      isExistingFacility: true,
      evaluationDate: '2026-06-01',
    },
    { db: pgPool }
  );
  assert.equal(selRes.status, 'OK');
  assert.equal(selRes.qcvnId, 'qcvn40_2011_b');

  // Dọn dữ liệu kiểm thử trong cơ sở dữ liệu riêng.
  await pgPool.query(
    `DELETE FROM classification_thresholds WHERE industry_code = 'che_bien_go' AND min_value = 99999999`
  );
  await pgPool.query(`DELETE FROM rule_candidates WHERE law_id = 'vb_pg_test_2026'`);
  await pgPool.query(`DELETE FROM laws WHERE id = 'vb_pg_test_2026'`);
  await pgPool.query(`DELETE FROM law_rule_impacts WHERE law_id = 'nd_08_2022'`);
  await pgPool.query(`DELETE FROM qcvns WHERE id = 'qcvn40_2011_b'`);
});

test('Tích hợp PostgreSQL: Kiểm chứng ràng buộc toàn vẹn (CHECK, FOREIGN KEY) và chỉ mục hiệu năng B-Tree', async () => {
  // 1. Chặn tọa độ vĩ độ vượt biên [-90, 90] ở tầng PostgreSQL
  await assert.rejects(
    pgPool.query(
      `INSERT INTO du_an (ma_nguoi_dung, ten_du_an, du_lieu_bieu_mau, trang_thai_danh_sach_ho_so, vi_do, kinh_do)
       VALUES ($1, 'Dự án sai tọa độ', '{}'::jsonb, '{}'::jsonb, 125.5, 106.7)`,
      [testUserId]
    ),
    /chk_du_an_toa_do/
  );

  // 2. Chặn khoảng ngưỡng công suất ngược (max < min) ở tầng PostgreSQL
  await assert.rejects(
    pgPool.query(
      `INSERT INTO nguong_phan_loai (ma_nganh, gia_tri_toi_thieu, gia_tri_toi_da, nhom_du_an, ho_so_phap_ly)
       VALUES ('che_bien_go', 50000, 10000, 'Nhóm II', 'DTM')`
    ),
    /chk_nguong_phan_loai_khoang_gia_tri/
  );

  // 3. Chặn khoảng ngày hiệu lực ngược (hieu_luc_den < hieu_luc_tu) ở tầng PostgreSQL
  await assert.rejects(
    pgPool.query(
      `INSERT INTO nguong_phan_loai (ma_nganh, gia_tri_toi_thieu, nhom_du_an, ho_so_phap_ly, hieu_luc_tu, hieu_luc_den)
       VALUES ('che_bien_go', 1000, 'Nhóm III', 'GPMT', DATE '2026-06-01', DATE '2025-01-01')`
    ),
    /chk_nguong_phan_loai_hieu_luc/
  );

  // 4. Chặn khóa ngoại văn bản không tồn tại trên nguong_phan_loai.ma_luat
  await assert.rejects(
    pgPool.query(
      `INSERT INTO nguong_phan_loai (ma_nganh, gia_tri_toi_thieu, nhom_du_an, ho_so_phap_ly, ma_luat)
       VALUES ('che_bien_go', 1000, 'Nhóm III', 'GPMT', 'ma_luat_khong_ton_tai_xyz')`
    ),
    /fk_nguong_phan_loai_luat/
  );

  // 5. Xác nhận các chỉ mục B-Tree cốt lõi đã được tạo trong pg_indexes
  const idxRes = await pgPool.query(
    `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = ANY($1::text[])`,
    [
      [
        'idx_du_an_nguoi_dung_tao_luc',
        'idx_nguong_phan_loai_tra_cuu',
        'idx_nghia_vu_du_an_han_nop',
        'idx_nhat_ky_kiem_toan_tao_luc',
      ],
    ]
  );
  assert.equal(idxRes.rowCount, 4);
});

test('Tích hợp PostgreSQL: Quy trình kiểm duyệt toàn trình văn bản, đề xuất ngưỡng, phiên bản và bảng QCVN', async () => {
  // 1. Tạo văn bản mới ở trạng thái cho_duyet và kiểm tra danh sách chờ duyệt
  await pgPool.query(
    `INSERT INTO laws (id, type, year, so, ten, status, hieuluc, mo_ta, dieu_khoang, link)
     VALUES ('tt_kiem_duyet_pg_2026', 'tt', 2026, '99/2026/TT-BNNMT', 'Thông tư kiểm thử kiểm duyệt PG', 'con_hieu_luc', 'Đang có hiệu lực', 'Mô tả thông tư', $1::jsonb, 'https://www.luatmoitruong.vn/tt-99')
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify([{ tieu_de: 'Điều 1', noi_dung: 'Nội dung điều 1' }])]
  );

  // Đưa về trạng thái cho_duyet
  await reviewLawRecord(pgPool, {
    lawId: 'tt_kiem_duyet_pg_2026',
    decision: 'cho_duyet',
    reviewNote: 'Khởi tạo chờ duyệt từ crawler',
    reviewedByUserId: testUserId,
    reviewedByName: 'pg_admin_test',
  });

  const pendingLaws = await listLawsForModeration({ verificationStatus: 'cho_duyet', db: pgPool });
  assert.ok(pendingLaws.some((l) => l.id === 'tt_kiem_duyet_pg_2026'));

  // 2. Từ chối văn bản kèm lý do -> trạng thái tu_choi trong PostgreSQL
  const rejectedLaw = await reviewLawRecord(pgPool, {
    lawId: 'tt_kiem_duyet_pg_2026',
    decision: 'tu_choi',
    reviewNote: 'Chưa có hiệu lực thi hành',
    reviewedByUserId: testUserId,
    reviewedByName: 'pg_admin_test',
  });
  assert.equal(rejectedLaw.after.verification_status, 'tu_choi');

  // 3. Phê duyệt văn bản -> trạng thái da_xac_minh trong PostgreSQL
  const approvedLaw = await reviewLawRecord(pgPool, {
    lawId: 'tt_kiem_duyet_pg_2026',
    decision: 'da_xac_minh',
    reviewNote: 'Đã xác minh công báo',
    reviewedByUserId: testUserId,
    reviewedByName: 'pg_admin_test',
  });
  assert.equal(approvedLaw.after.verification_status, 'da_xac_minh');

  const lawDetail = await getLawModerationDetail('tt_kiem_duyet_pg_2026', { db: pgPool });
  assert.equal(lawDetail.law.verification_status, 'da_xac_minh');
  assert.ok(lawDetail.history.length >= 2);

  // 4. Kiểm duyệt quy tắc phân loại & tạo đề xuất thay đổi
  const thrRes = await pgPool.query(
    `SELECT id, min_value, verification_status FROM classification_thresholds WHERE industry_code = 'che_bien_go' ORDER BY id ASC LIMIT 1`
  );
  const targetRuleId = thrRes.rows[0].id;

  const proposal = await createModerationProposal(pgPool, {
    targetType: 'nguong_phan_loai',
    targetId: targetRuleId,
    targetCode: 'che_bien_go',
    reason: 'Đề xuất điều chỉnh ngưỡng kiểm thử PG',
    proposedData: {
      min_value: Number(thrRes.rows[0].min_value),
      legal_ref: 'Phụ lục III VBHN 49/2026',
      effective_from: '2026-01-15',
    },
    createdByUserId: testUserId,
    createdByName: 'pg_admin_test',
  });
  assert.equal(proposal.status, 'cho_duyet');

  const reviewedThr = await reviewThresholdRuleRecord(pgPool, {
    id: targetRuleId,
    decision: 'da_xac_minh',
    legalRef: 'Phụ lục III Nghị định 08/2022/NĐ-CP (49/VBHN-BNNMT)',
    effectiveFrom: '2025-02-01',
    reviewNote: 'Phê duyệt quy tắc trên PostgreSQL thật',
    reviewedByUserId: testUserId,
    reviewedByName: 'pg_admin_test',
  });
  assert.equal(reviewedThr.after.verification_status, 'da_xac_minh');

  const thrDetail = await getThresholdModerationDetail(targetRuleId, { db: pgPool });
  assert.equal(thrDetail.rule.verification_status, 'da_xac_minh');

  // 5. Xem chi tiết QCVN kèm bảng thông số môi trường và phê duyệt QCVN
  const qcvnList = await pgPool.query(`SELECT id FROM qcvns ORDER BY id ASC LIMIT 1`);
  const targetQcvnId = qcvnList.rows[0].id;
  const qcvnDetail = await getQcvnModerationDetail(targetQcvnId, { db: pgPool });
  assert.ok(Array.isArray(qcvnDetail.qcvn.tham_so));
  assert.ok(qcvnDetail.qcvn.tham_so.length > 0);

  const reviewedQcvn = await reviewQcvnCatalogRecord(pgPool, {
    id: targetQcvnId,
    decision: 'da_xac_minh',
    sourceDocument: 'Thông tư 05/2025/TT-BTNMT',
    effectiveFrom: '2025-09-01',
    reviewNote: 'Đã xác minh bảng thông số QCVN trên PostgreSQL',
    reviewedByUserId: testUserId,
    reviewedByName: 'pg_admin_test',
  });
  assert.equal(reviewedQcvn.after.verification_status, 'da_xac_minh');

  const overview = await getModerationOverview({ db: pgPool });
  assert.ok(overview.stats.approvedTotalCount >= 2);

  // 6. Kiểm chứng chuẩn hóa điều khoản văn bản pháp luật (0 chuỗi thô, 0 nội dung rỗng)
  const { ensureLawClausesEnriched } = require('../services/law-clauses-enrichment');
  await pgPool.query(
    `INSERT INTO laws (id, type, year, so, ten, status, hieuluc, mo_ta, dieu_khoang)
     VALUES ('vbhn_49_2026', 'vbhn', 2026, '49/VBHN-BNNMT', 'Văn bản hợp nhất 49/VBHN-BNNMT', 'con_hieu_luc', 'Đang áp dụng', 'Hợp nhất NĐ 08/2022', $1::jsonb)
     ON CONFLICT (id) DO UPDATE SET dieu_khoang = EXCLUDED.dieu_khoang`,
    [
      JSON.stringify([
        'Phụ lục III — Nhóm I (Bộ NNMT)',
        'Phụ lục II — Ngành nghề nguy cơ ô nhiễm cao',
      ]),
    ]
  );
  await ensureLawClausesEnriched(pgPool);
  const checkVb49 = await pgPool.query(`SELECT dieu_khoang FROM laws WHERE id = 'vbhn_49_2026'`);
  const vb49Clauses = checkVb49.rows[0].dieu_khoang;
  assert.ok(Array.isArray(vb49Clauses) && vb49Clauses.length >= 5);
  assert.ok(
    vb49Clauses.every(
      (c) => c && typeof c === 'object' && String(c.noi_dung || '').trim().length > 40
    )
  );

  // Dọn dữ liệu kiểm thử
  await pgPool.query(`DELETE FROM rule_candidates WHERE id = $1`, [proposal.id]);
  await pgPool.query(`DELETE FROM law_update_history WHERE law_id = 'tt_kiem_duyet_pg_2026'`);
  await pgPool.query(`DELETE FROM laws WHERE id IN ('tt_kiem_duyet_pg_2026', 'vbhn_49_2026')`);
});

test('Tích hợp PostGIS (T2): Kiểm tra giao cắt ST_Intersects và ST_DWithin cho toàn bộ 4 lớp đa giác Polygon trên DB test', async (t) => {
  if (!postgisAvailable) {
    t.skip('PostGIS server files are not installed in this PostgreSQL instance');
    return;
  }
  const { SENSITIVE_BUFFER_KM } = require('../config/gis-constants');
  const schemaRes = await pgPool.query(
    `SELECT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'lop_ban_do' AND c.relkind IN ('r', 'p')) AS vietnamese`
  );
  const vietnamese = schemaRes.rows[0].vietnamese;
  const table = vietnamese ? 'lop_ban_do' : 'gis_layers';
  const idCol = vietnamese ? 'ma_lbd' : 'id';
  const geomCol = vietnamese ? 'hinh_hoc_khong_gian' : 'spatial_geometry';

  const polygonCases = [
    { id: 'vqg_cat_tien', insideLat: 11.4, insideLng: 107.4 },
    { id: 'kdt_can_gio', insideLat: 10.5, insideLng: 106.86 },
    { id: 'kcn_hiep_phuoc', insideLat: 10.624, insideLng: 106.744 },
    { id: 'kcn_vsip_1', insideLat: 10.926, insideLng: 106.71 },
  ];
  const farLat = 21.0285;
  const farLng = 105.8542;

  for (const item of polygonCases) {
    const res = await pgPool.query(
      `SELECT ${idCol} AS id,
              ST_IsValid(${geomCol}) AS geom_valid,
              GeometryType(${geomCol}) AS geom_type,
              ST_Intersects(${geomCol}, ST_SetSRID(ST_MakePoint($2, $3), 4326)) AS intersects_inside,
              ST_Intersects(${geomCol}, ST_SetSRID(ST_MakePoint($4, $5), 4326)) AS intersects_far,
              ST_DWithin(${geomCol}::geography, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $6) AS dwithin_inside,
              ST_DWithin(${geomCol}::geography, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6) AS dwithin_far
       FROM ${table}
       WHERE ${idCol} = $1`,
      [item.id, item.insideLng, item.insideLat, farLng, farLat, SENSITIVE_BUFFER_KM * 1000]
    );

    assert.equal(res.rows.length, 1, `Phải tồn tại lớp polygon ${item.id} trong gis_layers`);
    const row = res.rows[0];
    assert.equal(row.geom_valid, true, `${item.id} phải có hình học hợp lệ`);
    assert.ok(
      ['POLYGON', 'MULTIPOLYGON'].includes(row.geom_type),
      `${item.id} phải có kiểu hình học Polygon/MultiPolygon`
    );
    assert.equal(row.intersects_inside, true, `${item.id}: điểm tâm phải ST_Intersects = true`);
    assert.equal(
      row.intersects_far,
      false,
      `${item.id}: điểm xa (Hà Nội) phải ST_Intersects = false`
    );
    assert.equal(
      row.dwithin_inside,
      true,
      `${item.id}: ST_DWithin(${SENSITIVE_BUFFER_KM}km) bên trong phải true`
    );
    assert.equal(
      row.dwithin_far,
      false,
      `${item.id}: ST_DWithin(${SENSITIVE_BUFFER_KM}km) tại Hà Nội phải false`
    );
  }
});
