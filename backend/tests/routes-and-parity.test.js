const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const db = require('../config/db');
const { IND_DB, INDUSTRY_META } = require('../services/classification-service');
const { QCVN_DATA } = require('../../frontend/src/data/qcvn-db.js');
const projectVerificationRepository = require('../services/project-verification-repository');
const { seedClassificationCatalog, seedQcvnCatalog } = require('../services/rule-repository');

function createExpressMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    set(k, v) {
      this.headers[k] = v;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function getRouteHandler(router, method, routePath) {
  const layer = router.stack.find(
    (l) => l.route && l.route.path === routePath && l.route.methods[method.toLowerCase()]
  );
  assert.ok(layer, `Route ${method.toUpperCase()} ${routePath} khong ton tai`);
  const stack = layer.route.stack;
  return stack[stack.length - 1].handle;
}

test('Lớp giao tiếp kho dữ liệu giữ nguyên hợp đồng hàm sau khi tách mô-đun xác minh dự án và GIS', () => {
  const repository = require('../services/rule-repository');
  for (const name of [
    'ensureSensitiveVerificationSchema',
    'getProjectSensitiveVerification',
    'upsertProjectSensitiveDeclaration',
    'reviewProjectSensitiveVerification',
    'ensureGisSchema',
    'seedGisLayers',
    'loadGisLayers',
  ]) {
    assert.equal(
      repository[name],
      projectVerificationRepository[name],
      `${name} vẫn được xuất qua kho dữ liệu cũ`
    );
  }
});

test('Đánh giá lại có thẩm quyền tại máy chủ trên các tuyến API dự án, mẫu QCVN và thống kê Dashboard', async () => {
  const originalQuery = db.query.bind(db);

  // Tạo DB giả lập cho danh mục ngành, ngưỡng, QCVN, dự án, mẫu quan trắc và bảng điều khiển.
  const mem = {
    laws: [{ id: 'luat_bvmt_2020' }, { id: 'nd_08_2022' }],
    industries: [],
    legal_appendices: [],
    classification_thresholds: [],
    qcvns: [],
    projects: [],
    qcvn_samples: [],
    audit_logs: [],
    query_logs: [],
    failQcvnSelect: false,
  };

  // nạp dữ liệu nền các bảng trong bộ nhớ bằng hàm hỗ trợ của dự án.
  const memQuery = async (sql, params = []) => {
    const q = sql.trim().replace(/\s+/g, ' ');
    if (/^ALTER TABLE/i.test(q)) return { rows: [], rowCount: 0 };
    if (q.startsWith('SELECT id FROM laws')) return { rows: mem.laws, rowCount: mem.laws.length };
    if (
      q.startsWith(
        'SELECT code, display_name, verification_status, publication_status FROM industries WHERE code = $1'
      )
    ) {
      const rows = mem.industries.filter((r) => r.code === params[0]);
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('INSERT INTO industries')) {
      mem.industries.push({
        code: params[0],
        name: params[1],
        risk_level: params[2],
        display_name: params[3],
        capacity_label: params[4],
        unit: params[5],
        note: params[6],
        audit_note: params[7],
        process_stages_meta: params[8],
        verification_status: params[9],
        publication_status: 'PUBLISHED',
        rule_version: params[10],
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.includes('FROM classification_thresholds WHERE industry_code = $1')) {
      return {
        rows: mem.classification_thresholds.filter(
          (r) => r.industry_code === params[0] && (r.process_stage || '') === (params[1] || '')
        ),
        rowCount: 0,
      };
    }
    if (
      q.startsWith('INSERT INTO legal_appendices') ||
      q.startsWith('INSERT INTO phu_luc_phap_ly')
    ) {
      mem.legal_appendices.push({ id: params[0] });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO classification_thresholds')) {
      mem.classification_thresholds.push({
        id: mem.classification_thresholds.length + 1,
        industry_code: params[0],
        process_stage: params[1],
        min_value: params[2],
        max_value: params[3],
        operator: params[4],
        unit: params[5],
        capacity_scale: params[6],
        project_group: params[7],
        legal_doc_required: params[8],
        tq: params[9],
        historical_tq: params[10],
        phu_luc: params[11],
        legal_ref: params[12],
        law_id: params[13],
        effective_from: params[14],
        effective_to: params[15],
        verification_status: params[16],
        publication_status: 'PUBLISHED',
        tier_order: params[17],
        rule_version: params[18],
        source_ref: params[19],
        appendix_id: params[20],
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.includes('FROM industries ORDER BY code'))
      return { rows: mem.industries, rowCount: mem.industries.length };
    if (q.includes('FROM classification_thresholds ORDER BY'))
      return {
        rows: mem.classification_thresholds,
        rowCount: mem.classification_thresholds.length,
      };
    if (
      q.startsWith(
        'SELECT id, standard_code, verification_status, publication_status, verified_by FROM qcvns WHERE id = $1'
      )
    ) {
      const rows = mem.qcvns.filter((r) => r.id === params[0]);
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('INSERT INTO qcvns')) {
      mem.qcvns.push({
        id: params[0],
        ten: params[1],
        ap_dung: params[2],
        tham_so: JSON.parse(params[3]),
        standard_code: params[4],
        standard_version: params[5],
        status: params[6],
        source_type: params[7],
        column_code: params[8],
        flow_range: params[9],
        effective_from: params[10],
        effective_to: params[11],
        mandatory_for_all_from: params[12],
        replaces: null,
        transition_rules: null,
        verification_status: params[15],
        publication_status: 'PUBLISHED',
        source_document: params[16],
        rule_version: params[17],
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.includes('FROM qcvns ORDER BY id')) {
      if (mem.failQcvnSelect) throw new Error('QCVN_DB_OFFLINE');
      return { rows: mem.qcvns, rowCount: mem.qcvns.length };
    }
    if (q.startsWith('INSERT INTO projects')) {
      const proj = {
        id: mem.projects.length + 1,
        user_id: params[0],
        name: params[1],
        form_data: JSON.parse(params[2]),
        checklist_state: JSON.parse(params[3]),
        classification_result: JSON.parse(params[9]),
        created_at: new Date().toISOString(),
      };
      mem.projects.push(proj);
      return { rows: [proj], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO qcvn_samples')) {
      const sample = {
        id: mem.qcvn_samples.length + 1,
        user_id: params[0],
        name: params[1],
        type: params[2],
        sub_type: params[3],
        values: JSON.parse(params[4]),
        project_id: params[5],
        trang_thai_tong_quat: params[6],
        overall_status: params[7],
        evaluation_details: JSON.parse(params[8]),
        evaluated_rule_version: params[9],
        evaluated_verification_status: params[10],
        created_at: new Date().toISOString(),
      };
      mem.qcvn_samples.push(sample);
      return { rows: [sample], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO audit_logs') || q.startsWith('INSERT INTO query_logs')) {
      return { rows: [], rowCount: 1 };
    }
    if (q.includes('FROM projects p')) {
      return { rows: mem.projects, rowCount: mem.projects.length };
    }
    if (q.includes('FROM qcvn_samples s')) {
      return { rows: mem.qcvn_samples, rowCount: mem.qcvn_samples.length };
    }
    if (q.includes('FROM laws GROUP BY')) {
      return { rows: [{ status: 'con_hieu_luc', count: 2 }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  await seedClassificationCatalog(
    { query: memQuery },
    { indDb: IND_DB, industryMeta: INDUSTRY_META }
  );
  await seedQcvnCatalog({ query: memQuery }, { qcvnData: QCVN_DATA });

  db.query = memQuery;
  try {
    const projectsRouter = require('../routes/projects');
    const qcvnsRouter = require('../routes/qcvns');
    const dashboardRouter = require('../routes/dashboard');

    // 1. POST /api/projects phải bỏ qua req.body.classification_result giả mạo.
    const createProjectHandler = getRouteHandler(projectsRouter, 'post', '/');
    const projRes = createExpressMockRes();
    await createProjectHandler(
      {
        user: { id: 1, role: 'user' },
        headers: {},
        ip: '127.0.0.1',
        body: {
          name: 'Du an Thep luyen kim',
          form_data: {
            nganh: 'thep',
            processStage: 'ore_smelting',
            capacity: 300000,
            tinh: 'Quang Ngai',
          },
          classification_result: {
            hs: 'DKMT',
            nhom: 'Nhóm IV',
            tq: 'cap_xa',
            verificationStatus: 'VERIFIED',
            isOfficialConclusion: true,
          },
        },
      },
      projRes
    );

    const savedClass = projRes.body.project.classification_result;
    assert.equal(savedClass.hs, 'DTM');
    assert.equal(savedClass.nhom, 'Nhóm I');
    assert.equal(savedClass.isOfficialConclusion, false);
    assert.equal(savedClass.conclusionStatus, 'NEEDS_LEGAL_VERIFICATION');

    // 2. GET /api/qcvns giữ nguyên siêu dữ liệu và trả lỗi 503 cùng FALLBACK_UNVERIFIED khi DB lỗi.
    const getQcvnsHandler = getRouteHandler(qcvnsRouter, 'get', '/');
    const qGetOk = createExpressMockRes();
    await getQcvnsHandler({}, qGetOk);
    assert.equal(qGetOk.statusCode, 200);
    assert.equal(qGetOk.headers['X-Rule-Source'], 'DATABASE');
    assert.equal(qGetOk.body.qcvn40_a_low.status, 'current');
    assert.equal(qGetOk.body.qcvn40_a_low.mandatoryForAllFrom, '2032-01-01');
    assert.equal(qGetOk.body.qcvn40_a_low.verificationStatus, 'NEEDS_LEGAL_VERIFICATION');

    mem.failQcvnSelect = true;
    require('../services/rule-repository').invalidateRuleCache();
    const qGetFail = createExpressMockRes();
    await getQcvnsHandler({}, qGetFail);
    assert.equal(qGetFail.statusCode, 503);
    assert.equal(qGetFail.body.ruleSource, 'FALLBACK_UNVERIFIED');
    mem.failQcvnSelect = false;

    // 3. POST /api/qcvns/samples không tin trang_thai_tong_quat: 'dat' do trình duyệt gửi.
    const saveSampleHandler = getRouteHandler(qcvnsRouter, 'post', '/samples');
    const sRes1 = createExpressMockRes();
    await saveSampleHandler(
      {
        user: { id: 1 },
        headers: {},
        ip: '127.0.0.1',
        body: {
          name: 'Mau thieu chi tieu',
          type: 'nuoc_thai_cn',
          sub_type: 'qcvn40_a_low',
          values: { pH: 7.0 },
          receivingWaterConfirmed: true,
          trang_thai_tong_quat: 'dat',
        },
      },
      sRes1
    );
    assert.equal(sRes1.body.sample.trang_thai_tong_quat, 'chua_du_thong_so');
    assert.equal(sRes1.body.evaluation.overallStatus, 'INCOMPLETE');

    const sRes2 = createExpressMockRes();
    await saveSampleHandler(
      {
        user: { id: 1 },
        headers: {},
        ip: '127.0.0.1',
        body: {
          name: 'Mau chua xac nhan nguon tiep nhan',
          type: 'nuoc_thai_cn',
          sub_type: 'qcvn40_a_low',
          values: { pH: 7.0 },
          trang_thai_tong_quat: 'dat',
        },
      },
      sRes2
    );
    assert.equal(sRes2.body.sample.trang_thai_tong_quat, 'can_ra_soat');

    // 4. Bảng điều khiển không tính mẫu thiếu thông số/cần rà soát vào số mẫu đạt và tỷ lệ tuân thủ.
    const statsHandler = getRouteHandler(dashboardRouter, 'get', '/stats');
    const dashRes = createExpressMockRes();
    await statsHandler({ user: { id: 1, role: 'admin' }, query: {} }, dashRes);
    assert.equal(dashRes.body.kpis.totalSamples, 2);
    assert.equal(dashRes.body.kpis.passSamples, 0);
    assert.equal(dashRes.body.kpis.incompleteSamples, 1);
    assert.equal(dashRes.body.kpis.reviewSamples, 1);
    assert.equal(dashRes.body.kpis.complianceRate, 0);
  } finally {
    db.query = originalQuery;
  }
});

test('Đồng bộ Giao diện - Máy chủ - Dữ liệu nền: Loại bỏ giá trị giả định, từ khóa QCVN chuẩn và không xóa trắng bảng', () => {
  const classifyVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/ClassifyTab.vue'),
    'utf8'
  );
  const classificationCatalog = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/composables/useClassificationCatalog.js'),
    'utf8'
  );
  const qcvnVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/QCVNTab.vue'),
    'utf8'
  );
  const qcvnKeywords = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/utils/qcvn-keywords.js'),
    'utf8'
  );
  const initDbJs = fs.readFileSync(path.join(__dirname, '../init-db.js'), 'utf8');

  assert.ok(
    !classifyVue.includes('<option value="dien_hat_nhan">'),
    'Khong con option chet dien_hat_nhan'
  );
  assert.ok(!classifyVue.includes('<option value="cang_song">'), 'Khong con option chet cang_song');
  assert.ok(!classifyVue.includes('<option value="san_bay">'), 'Khong con option lech san_bay');
  assert.ok(classifyVue.includes('processStage'), 'ClassifyTab phai ho tro processStage');
  assert.ok(
    classifyVue.includes('useClassificationCatalog'),
    'ClassifyTab phai su dung composable danh muc runtime'
  );
  assert.ok(
    classificationCatalog.includes('API.CLASSIFY_METADATA'),
    'Composable phai nap danh muc tu API metadata'
  );

  assert.ok(!qcvnVue.includes('nt > 0 ? nt : 100'), 'QCVNTab khong duoc gan mac dinh flowRate 100');
  assert.ok(
    !qcvnVue.includes('{ ...QCVN_DATA, ...dbData }'),
    'QCVNTab khong duoc merge nong lam mat metadata DB'
  );
  assert.ok(qcvnKeywords.includes("'cr': 'Cr_tong'"), 'MAP_KEYWORDS phai anh xa Cr_tong');
  assert.ok(qcvnKeywords.includes("'sunfua': 'Sulfide'"), 'MAP_KEYWORDS phai anh xa Sulfide');
  assert.ok(!initDbJs.includes('TRUNCATE TABLE'), 'init-db.js khong duoc chay TRUNCATE TABLE');

  // Kiểm tra tính nhất quán giữa bản đồ, bảng điều khiển, phân loại, QCVN và quản trị.
  const mapVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/MapTab.vue'),
    'utf8'
  );
  const dashboardVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/DashboardTab.vue'),
    'utf8'
  );
  const adminVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/AdminTab.vue'),
    'utf8'
  );
  const moderationWorkspaceVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/moderation/ModerationWorkspace.vue'),
    'utf8'
  );

  assert.ok(
    !mapVue.includes('value="dat_chuan"'),
    'MapTab khong con option dat_chuan sai contract'
  );
  assert.ok(mapVue.includes('value="chua_du_thong_so"'), 'MapTab phai co filter chua_du_thong_so');
  assert.ok(mapVue.includes('value="can_ra_soat"'), 'MapTab phai co filter can_ra_soat');
  assert.ok(mapVue.includes('getQcvnBadgeMeta'), 'MapTab phai dung shared helper getQcvnBadgeMeta');
  assert.ok(mapVue.includes('value="Cần rà soát"'), 'MapTab phai co nhom Cần rà soát');

  assert.ok(dashboardVue.includes("key: 'cap_xa'"), 'DashboardTab phai co cap_xa rieng biet');
  assert.ok(
    dashboardVue.includes('getDashboardSampleBadge'),
    'DashboardTab phai map du 5 trang thai QCVN'
  );
  assert.ok(
    dashboardVue.includes('needsReviewProjects'),
    'DashboardTab phai ho tro needsReviewProjects KPI'
  );

  assert.ok(classifyVue.includes('evaluationDate'), 'ClassifyTab phai co input evaluationDate');
  assert.ok(
    classifyVue.includes('insideCoreProtectedZone'),
    'ClassifyTab phai co khai bao vung nhay cam'
  );
  assert.ok(
    !classifyVue.includes('submitAdminSensitiveVerification'),
    'ClassifyTab da go bo khung kiem duyet Admin'
  );

  assert.ok(
    !qcvnVue.includes('const industrialNganh ='),
    'QCVNTab khong con mang industrialNganh hardcode'
  );
  assert.ok(
    !qcvnVue.includes('const domesticNganh ='),
    'QCVNTab khong con mang domesticNganh hardcode'
  );
  assert.ok(qcvnVue.includes('API.QCVN_SELECT'), 'QCVNTab phai goi POST /api/qcvns/select');
  assert.ok(qcvnVue.includes('API.QCVN_EVALUATE'), 'QCVNTab phai goi POST /api/qcvns/evaluate');

  assert.ok(!adminVue.includes('IND_DB'), 'AdminTab khong duoc phu thuoc IND_DB tinh');
  assert.ok(
    adminVue.includes('ADMIN_RULES_IMPACTS'),
    'AdminTab phai ho tro tab kiem duyet law_rule_impacts'
  );
  assert.ok(
    adminVue.includes('ADMIN_RULES_CANDIDATES') ||
      moderationWorkspaceVue.includes('ADMIN_RULES_CANDIDATES'),
    'AdminTab / ModerationWorkspace phai ho tro duyet rule_candidates'
  );
  assert.ok(
    adminVue.includes('ADMIN_RULES_QCVN_TRANSITIONAL'),
    'AdminTab phai ho tro nhap QCVN chuyen tiep'
  );

  // Kiểm tra bản địa hóa giao diện và việc làm sạch nhật ký.
  assert.ok(
    !classifyVue.includes('(evaluationDate)'),
    'ClassifyTab khong de lo bien (evaluationDate) tren template'
  );
  assert.ok(!adminVue.includes('(OPEN)'), 'AdminTab khong de lo chuoi (OPEN) tren template');
  assert.ok(
    !adminVue.includes('(PENDING_REVIEW)'),
    'AdminTab khong de lo chuoi (PENDING_REVIEW) tren template'
  );
  assert.ok(
    !adminVue.includes('>Ký VERIFIED<'),
    'AdminTab khong dung button Ký VERIFIED tieng Anh'
  );
  assert.ok(
    !adminVue.includes('fail-closed'),
    'AdminTab khong dung thuat ngu fail-closed tieng Anh'
  );
  assert.ok(
    !adminVue.includes('(VERIFIED)'),
    'AdminTab khong de lo chuoi (VERIFIED) tren template'
  );
  assert.ok(!adminVue.includes('(DRAFT)'), 'AdminTab khong de lo chuoi (DRAFT) tren template');
  assert.ok(
    !classifyVue.includes('Xem mã kỹ thuật'),
    'ClassifyTab an nut Xem ma ky thuat khoi giao dien'
  );
  assert.ok(
    adminVue.includes('ModerationWorkspace') || adminVue.includes('Xem dữ liệu bóc tách chi tiết'),
    'AdminTab phai nhung ModerationWorkspace thay vi do JSON tho ra giao dien'
  );
});

test('Kiểm thử tuyến API bản đồ, xác minh nhạy cảm, chọn QCVN, phân quyền dự án và đồng bộ đề xuất chờ duyệt', async () => {
  const originalQuery = db.query.bind(db);
  const { seedClassificationCatalog, seedQcvnCatalog } = require('../services/rule-repository');
  const {
    detectImpactedRules,
    extractRuleCandidatesFromLaw,
  } = require('../services/crawler-sync-service');
  const { requireAdmin } = require('../middleware/auth');

  const mem = {
    industries: [],
    legal_appendices: [],
    classification_thresholds: [],
    qcvns: [],
    gis_layers: [],
    sensitiveVerifications: [
      {
        id: 1,
        project_id: 101,
        declared_flags: { rung: true },
        declared_details: { insideCoreProtectedZone: true },
        verification_status: 'PENDING_VERIFICATION',
        verified_by: null,
        evidence_ref: null,
        verification_note: null,
      },
    ],
    projects: [
      {
        id: 101,
        user_id: 1,
        user_name: 'Chuyen vien A',
        name: 'Du an Go khong hop le',
        form_data: { nganh: 'nganh_khong_ton_tai', capacity: 100, nt: 0, kt: 0, tinh: 'Dong Nai' },
        checklist_state: {},
        latitude: '10.95',
        longitude: '106.85',
        dia_chi_hien_thi: 'Dong Nai',
        quan_huyen: null,
        phuong_xa: 'An Hoa',
        classification_result: null,
      },
      {
        id: 102,
        user_id: 2,
        user_name: 'Chuyen vien B',
        name: 'Nha may Thep B',
        form_data: {
          nganh: 'thep',
          processStage: 'rolling_only',
          capacity: 0.4,
          nt: 200,
          kt: 0,
          tinh: 'Ba Ria - Vung Tau',
          receivingWaterClass: 'A',
          receivingWaterConfirmed: true,
        },
        checklist_state: {},
        latitude: '10.50',
        longitude: '107.15',
        dia_chi_hien_thi: 'Ba Ria - Vung Tau',
        quan_huyen: null,
        phuong_xa: null,
        classification_result: {
          hs: 'DKMT',
          nhom: 'Nhóm IV',
          competentAuthority: { authorityLevel: 'cap_xa', label: 'UBND Cấp Xã' },
          evaluationDate: '2026-06-01',
        },
      },
    ],
    qcvn_samples: [
      {
        id: 1,
        user_id: 1,
        project_id: 101,
        name: 'Mau Thieu',
        type: 'nuoc_mat',
        sub_type: 'qcvn08_a',
        trang_thai_tong_quat: 'chua_du_thong_so',
        overall_status: 'INCOMPLETE',
        created_at: new Date().toISOString(),
      },
      {
        id: 2,
        user_id: 1,
        project_id: 102,
        name: 'Mau Ra Soat',
        type: 'nuoc_thai_cn',
        sub_type: 'qcvn40_a_low',
        trang_thai_tong_quat: 'can_ra_soat',
        overall_status: 'NEEDS_REVIEW',
        created_at: new Date().toISOString(),
      },
      {
        id: 3,
        user_id: 1,
        project_id: 102,
        name: 'Mau Dat Cu',
        type: 'nuoc_thai_cn',
        sub_type: 'qcvn40_a_low',
        trang_thai_tong_quat: 'dat',
        overall_status: null,
        evaluation_details: null,
        evaluated_rule_version: null,
        evaluated_verification_status: null,
        created_at: new Date().toISOString(),
      },
    ],
    laws: [
      { id: 'nd_08_2022', ten: 'Nghi dinh 08/2022', so: '08/2022/ND-CP', status: 'con_hieu_luc' },
    ],
    law_rule_impacts: [],
    rule_candidates: [],
    audit_logs: [],
    query_logs: [],
    users: [{ id: 1, full_name: 'Admin', role: 'admin', username: 'admin' }],
  };

  const mockDb = {
    async query(sql, params = []) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (/^(CREATE|ALTER)/i.test(s)) return { rows: [], rowCount: 0 };
      if (/INSERT INTO industries/i.test(s)) {
        const obj = {
          code: params[0],
          name: params[1],
          display_name: params[2],
          unit: params[3],
          verification_status: 'VERIFIED',
          publication_status: 'PUBLISHED',
        };
        mem.industries.push(obj);
        return { rows: [obj], rowCount: 1 };
      }
      if (/FROM industries WHERE code = \$1/i.test(s)) {
        const hits = mem.industries.filter((i) => i.code === params[0]);
        return { rows: hits, rowCount: hits.length };
      }
      if (/SELECT \* FROM industries/i.test(s) || /FROM industries ORDER BY/i.test(s)) {
        return { rows: mem.industries, rowCount: mem.industries.length };
      }
      if (/INSERT INTO (legal_appendices|phu_luc_phap_ly)/i.test(s))
        return { rows: [], rowCount: 0 };
      if (/SELECT code, appendix_code/i.test(s) || /SELECT \* FROM legal_appendices/i.test(s)) {
        return { rows: [], rowCount: 0 };
      }
      if (/INSERT INTO classification_thresholds/i.test(s)) {
        const obj = {
          id: mem.classification_thresholds.length + 1,
          industry_code: params[0],
          process_stage: params[1],
          min_value: params[2],
          max_value: params[3],
          operator: params[4],
          unit: params[5],
          capacity_scale: params[6],
          project_group: params[7],
          legal_doc_required: params[8],
          tq: params[9],
          historical_tq: params[10],
          phu_luc: params[11],
          legal_ref: params[12],
          law_id: params[13],
          effective_from: params[14],
          effective_to: params[15],
          verification_status: 'VERIFIED',
          publication_status: 'PUBLISHED',
          tier_order: params[18] ?? 0,
          rule_version: params[19],
        };
        mem.classification_thresholds.push(obj);
        return { rows: [obj], rowCount: 1 };
      }
      if (/SELECT id, industry_code, process_stage, verification_status/i.test(s)) {
        return { rows: [], rowCount: 0 };
      }
      if (/FROM classification_thresholds/i.test(s)) {
        if (/law_id = \$1/i.test(s)) {
          const hits = mem.classification_thresholds.filter((t) => t.law_id === params[0]);
          return { rows: hits, rowCount: hits.length };
        }
        return {
          rows: mem.classification_thresholds,
          rowCount: mem.classification_thresholds.length,
        };
      }
      if (/INSERT INTO qcvns/i.test(s)) {
        const obj = {
          id: params[0],
          ten: params[1],
          ap_dung: params[2],
          tham_so: JSON.parse(params[3]),
          standard_code: params[4],
          standard_version: params[5],
          status: params[6],
          source_type: params[7],
          column_code: params[8],
          flow_range: params[9],
          effective_from: params[10],
          effective_to: params[11],
          mandatory_for_all_from: params[12],
          verification_status: 'VERIFIED',
          publication_status: 'PUBLISHED',
          rule_version: params[17] || '2026.2',
        };
        mem.qcvns.push(obj);
        return { rows: [obj], rowCount: 1 };
      }
      if (/FROM qcvns WHERE id = \$1/i.test(s)) {
        const hits = mem.qcvns.filter((q) => q.id === params[0]);
        return { rows: hits, rowCount: hits.length };
      }
      if (/FROM qcvns/i.test(s)) {
        return { rows: mem.qcvns, rowCount: mem.qcvns.length };
      }
      if (/FROM gis_layers/i.test(s)) {
        return { rows: mem.gis_layers, rowCount: mem.gis_layers.length };
      }
      if (/FROM project_sensitive_verifications WHERE project_id = \$1/i.test(s)) {
        const v = mem.sensitiveVerifications.find((x) => x.project_id === Number(params[0]));
        return { rows: v ? [v] : [], rowCount: v ? 1 : 0 };
      }
      if (/UPDATE project_sensitive_verifications/i.test(s)) {
        const v = mem.sensitiveVerifications[0];
        v.verification_status = params[0];
        v.verified_by = params[1];
        v.evidence_ref = params[2];
        v.verification_note = params[3];
        return { rows: [v], rowCount: 1 };
      }
      if (/INSERT INTO (project_sensitive_verifications|xac_minh_yeu_to_nhay_cam_du_an)/i.test(s)) {
        const v = {
          id: mem.sensitiveVerifications.length + 1,
          project_id: Number(params[0]),
          verification_status: params[4],
          verified_by: params[5],
          evidence_ref: params[7],
          verification_note: params[8],
        };
        mem.sensitiveVerifications.push(v);
        return { rows: [v], rowCount: 1 };
      }
      if (/SELECT .+ FROM projects WHERE id = \$1/i.test(s)) {
        const p = mem.projects.find((x) => x.id === Number(params[0]));
        return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
      }
      if (/UPDATE projects SET classification_result = \$1 WHERE id = \$2/i.test(s)) {
        const p = mem.projects.find((x) => x.id === Number(params[1]));
        if (p) p.classification_result = JSON.parse(params[0]);
        return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
      }
      if (/FROM projects p/i.test(s)) {
        return {
          rows: mem.projects.map((p) => ({
            ...p,
            ten_du_an: p.name,
            quan_trac_gan_nhat_ngay: null,
            quan_trac_gan_nhat_trang_thai: 'chua_du_thong_so',
          })),
          rowCount: mem.projects.length,
        };
      }
      if (/SELECT \* FROM projects/i.test(s)) {
        return { rows: mem.projects, rowCount: mem.projects.length };
      }
      if (/FROM qcvn_samples s/i.test(s)) {
        return { rows: mem.qcvn_samples, rowCount: mem.qcvn_samples.length };
      }
      if (/SELECT \* FROM qcvn_samples/i.test(s)) {
        return { rows: mem.qcvn_samples, rowCount: mem.qcvn_samples.length };
      }
      if (/INSERT INTO qcvn_samples/i.test(s)) {
        const obj = {
          id: 99,
          name: params[1],
          type: params[2],
          sub_type: params[3],
          trang_thai_tong_quat: params[6],
          overall_status: params[7],
        };
        return { rows: [obj], rowCount: 1 };
      }
      if (/SELECT COUNT\(\*\) AS total/i.test(s) && /FROM laws/i.test(s)) {
        return { rows: [{ total: 1, valid_count: 1, amended_count: 0 }], rowCount: 1 };
      }
      if (/FROM users WHERE role/i.test(s)) {
        return { rows: mem.users, rowCount: mem.users.length };
      }
      if (/FROM law_rule_impacts/i.test(s) && /SELECT/i.test(s)) {
        return {
          rows: mem.law_rule_impacts.filter((i) => i.law_id === params[0]),
          rowCount: mem.law_rule_impacts.length,
        };
      }
      if (/INSERT INTO law_rule_impacts/i.test(s)) {
        const row = {
          id: mem.law_rule_impacts.length + 1,
          law_id: params[0],
          event_action: params[2],
          target_type: params[3],
          target_id: params[4],
          status: 'OPEN',
        };
        mem.law_rule_impacts.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (/FROM rule_candidates/i.test(s) && /SELECT/i.test(s)) {
        return {
          rows: mem.rule_candidates.filter((c) => c.law_id === params[0]),
          rowCount: mem.rule_candidates.length,
        };
      }
      if (/INSERT INTO rule_candidates/i.test(s)) {
        const row = {
          id: mem.rule_candidates.length + 1,
          law_id: params[0],
          target_type: params[2],
          target_code: params[3],
          status: 'PENDING_REVIEW',
        };
        mem.rule_candidates.push(row);
        return { rows: [row], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  await seedClassificationCatalog(mockDb, { indDb: IND_DB, industryMeta: INDUSTRY_META });
  await seedQcvnCatalog(mockDb, { qcvnData: QCVN_DATA });

  db.query = mockDb.query;
  try {
    const projectsRouter = require('../routes/projects');
    const qcvnsRouter = require('../routes/qcvns');
    const dashboardRouter = require('../routes/dashboard');

    // 1. GET /api/projects/geo không được lỗi và phải trả 'Cần rà soát' nếu ngành không hợp lệ.
    const geoHandler = getRouteHandler(projectsRouter, 'get', '/geo');
    const geoRes = createExpressMockRes();
    await geoHandler({ user: { id: 1, role: 'admin' } }, geoRes);
    assert.equal(geoRes.statusCode, 200);
    assert.ok(Array.isArray(geoRes.body));
    const badProj = geoRes.body.find((p) => p.id === 101);
    assert.equal(badProj.nhom_du_an, 'Cần rà soát');

    // 2. Tuyến xác minh yếu tố nhạy cảm chỉ cho quản trị viên thực hiện.
    const jwt = require('jsonwebtoken');
    const { JWT_SECRET, COOKIE_NAME } = require('../utils/constants');
    const staffToken = jwt.sign({ id: 2, role: 'staff', username: 'staff' }, JWT_SECRET);
    const nonAdminRes = createExpressMockRes();
    let passedNext = false;
    requireAdmin({ cookies: { [COOKIE_NAME]: staffToken }, headers: {} }, nonAdminRes, () => {
      passedNext = true;
    });
    assert.equal(passedNext, false);
    assert.equal(nonAdminRes.statusCode, 403);

    const sensHandler = getRouteHandler(projectsRouter, 'put', '/:id/sensitive-verification');
    const sensRes = createExpressMockRes();
    await sensHandler(
      {
        headers: {},
        socket: {},
        user: { id: 1, role: 'admin', username: 'admin' },
        params: { id: '101' },
        body: { verification_status: 'VERIFIED', evidence_ref: 'QĐ-123', verification_note: 'Ok' },
      },
      sensRes
    );
    assert.equal(sensRes.statusCode, 200);
    assert.equal(sensRes.body.sensitiveVerification.verification_status, 'VERIFIED');

    // 3. Kiểm tra chọn QCVN, đánh giá mẫu và cảnh báo khi lựa chọn không khớp.
    const selectHandler = getRouteHandler(qcvnsRouter, 'post', '/select');
    const selRes = createExpressMockRes();
    await selectHandler(
      {
        headers: {},
        body: {
          nganh: 'thep',
          receivingWaterClass: 'A',
          receivingWaterConfirmed: true,
          flowRate: 200,
          isExistingFacility: false,
        },
      },
      selRes
    );
    assert.equal(selRes.statusCode, 200);
    assert.equal(selRes.body.qcvnId, 'qcvn40_a_low');

    const evalHandler = getRouteHandler(qcvnsRouter, 'post', '/evaluate');
    const mismatchRes = createExpressMockRes();
    await evalHandler(
      {
        headers: {},
        body: {
          sub_type: 'qcvn08_a', // Mismatch vs server selection qcvn40_a_low for 'thep'
          nganh: 'thep',
          receivingWaterClass: 'A',
          receivingWaterConfirmed: true,
          flowRate: 200,
          isExistingFacility: false,
          values: { pH: 7.2, COD: 20 },
        },
      },
      mismatchRes
    );
    assert.equal(mismatchRes.statusCode, 200);
    assert.equal(mismatchRes.body.evaluation.reason, 'QCVN_SELECTION_MISMATCH');
    assert.equal(mismatchRes.body.evaluation.trang_thai_tong_quat, 'can_ra_soat');

    // 4. API lưu mẫu chặn nhân viên truy cập project_id không thuộc quyền sở hữu.
    const postSampleHandler = getRouteHandler(qcvnsRouter, 'post', '/samples');
    const idorRes = createExpressMockRes();
    await postSampleHandler(
      {
        user: { id: 99, role: 'staff' },
        body: {
          name: 'Mau IDOR',
          type: 'nuoc_thai_cn',
          sub_type: 'qcvn40_a_low',
          project_id: 102,
          values: { pH: 7 },
        },
      },
      idorRes
    );
    assert.equal(idorRes.statusCode, 403);

    // 5. Thống kê có cấp xã và dự án cần rà soát; mẫu thiếu/cần rà soát không được tính là đạt.
    const dashHandler = getRouteHandler(dashboardRouter, 'get', '/stats');
    const dashRes = createExpressMockRes();
    await dashHandler({ user: { id: 1, role: 'admin' }, query: {} }, dashRes);
    assert.equal(dashRes.statusCode, 200);
    assert.equal(dashRes.body.kpis.passSamples, 0);
    assert.equal(dashRes.body.kpis.incompleteSamples, 1);
    assert.equal(
      dashRes.body.kpis.needsReviewSamples,
      2,
      'Mau dat cu thieu metadata phai duoc tinh la can ra soat'
    );
    assert.equal(dashRes.body.kpis.needsReviewProjects >= 1, true);
    assert.equal(typeof dashRes.body.distributions.byAuthority.cap_xa, 'number');

    // 6. Dịch vụ trình thu thập văn bản nhận diện tác động và chỉ tạo đề xuất PENDING_REVIEW.
    const impacted = await detectImpactedRules(
      {
        lawId: 'nd_08_2022',
        lawTitle: 'Nghi dinh 08/2022 QCVN 40:2025',
        so: '08/2022/ND-CP',
        eventAction: 'AUTO_CRAWL_UPDATE',
      },
      { db: mockDb }
    );
    assert.ok(impacted.length >= 1);
    assert.equal(impacted[0].status, 'OPEN');

    const extracted = await extractRuleCandidatesFromLaw(
      {
        id: 'tt_99_2026',
        ten: 'Thong tu ban hanh QCVN 40:2025',
        so: '99/2026/TT-BTNMT',
        dieu_khoang: [{ tieu_de: 'Dieu 1', noi_dung: 'Ap dung Phu luc III va QCVN 40:2025/BTNMT' }],
      },
      { db: mockDb }
    );
    assert.ok(extracted.length >= 1);
    assert.ok(extracted.every((c) => c.status === 'PENDING_REVIEW'));
  } finally {
    db.query = originalQuery;
  }
});

test('Đồng bộ danh mục tùy chọn ngành nghề trên giao diện và hàm khởi tạo cơ sở dữ liệu an toàn', async () => {
  const { pathToFileURL } = require('url');
  const labels = await import(
    pathToFileURL(path.join(__dirname, '../../frontend/src/utils/legalLabels.js')).href
  );
  const { evaluateClassification } = require('../services/classification-service');
  const { ensureRuntimeDatabaseReady } = require('../services/db-bootstrap');
  const serverJs = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const classifyVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/ClassifyTab.vue'),
    'utf8'
  );
  const qcvnVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/QCVNTab.vue'),
    'utf8'
  );

  // 1. Máy chủ khởi động và kiểm tra lược đồ DB theo cách không phá hủy dữ liệu.
  assert.equal(typeof ensureRuntimeDatabaseReady, 'function');
  assert.ok(
    serverJs.includes('ensureRuntimeDatabaseReady'),
    'server.js phai goi ensureRuntimeDatabaseReady luc khoi dong'
  );

  // 2. Ánh xạ nhãn tiếng Việt và làm sạch nội dung kiểm toán nội bộ.
  assert.equal(labels.getSensitiveStatusLabel('NOT_REQUIRED'), 'Không yêu cầu xác minh');
  assert.equal(labels.getRuleSourceLabel('DATABASE'), 'Dữ liệu quy chuẩn hệ thống');
  assert.equal(labels.getQcvnOverallStatusMeta('PASS_WITH_WARNING').tone, 'warn');
  const sanitized = labels.formatReasonForEndUser(
    'Mục 4.2 README: Gộp nhiều ngành (NEEDS_LEGAL_VERIFICATION)'
  );
  assert.ok(!sanitized.includes('README'));
  assert.ok(!sanitized.includes('NEEDS_LEGAL_VERIFICATION'));
  const sanitizedDbErr = labels.formatReasonForEndUser('column "display_name" does not exist');
  assert.ok(!sanitizedDbErr.includes('display_name'));

  // 3. Giao diện không hiển thị mã trạng thái thô hoặc ghi chú lập trình trên nhãn chính.
  assert.ok(!classifyVue.includes('(NEEDS_REVIEW)'), 'ClassifyTab khong hien raw (NEEDS_REVIEW)');
  assert.ok(
    !classifyVue.includes('Xác nhận hợp lệ (VERIFIED)'),
    'ClassifyTab nut Admin phai thuan Viet'
  );
  assert.ok(
    !classifyVue.includes('shouldShowAdminSensitivePanel'),
    'ClassifyTab da go bo khung kiem duyet vung nhay cam'
  );
  assert.ok(
    classifyVue.includes('isFallbackOrIncompleteResult'),
    'ClassifyTab khong tu mau thuan CHUA XAC DINH vs GPMT'
  );

  assert.ok(
    !qcvnVue.includes('(QCVN_SELECTION_MISMATCH)'),
    'QCVNTab khong hien raw (QCVN_SELECTION_MISMATCH)'
  );
  assert.ok(!qcvnVue.includes('(INCOMPLETE —'), 'QCVNTab khong hien raw (INCOMPLETE)');
  assert.ok(!qcvnVue.includes('(PERIOD_MISMATCH —'), 'QCVNTab khong hien raw (PERIOD_MISMATCH)');
  assert.ok(!qcvnVue.includes('Catalog: {{'), 'QCVNTab chip catalog phai thuan Viet');

  // 4. Kết quả giữ auditNote trong định nghĩa nhưng bỏ tiền tố README khỏi cảnh báo cho người dùng.
  const res = evaluateClassification(
    { nganh: 'thuc_pham', capacity: 13000, tinh: 'Cần Thơ' },
    { ruleSource: 'FALLBACK_UNVERIFIED' }
  );
  assert.equal(res.isOfficialConclusion, false);
  assert.equal(res.hs, null);
  assert.ok(res.unverifiedReasons.every((r) => !r.includes('README')));
  assert.ok(res.cauNhom.every((c) => !String(c.text || '').includes('README')));
});

test('Kiểm soát nguồn dữ liệu trực tuyến từ CSDL, bí danh ngành nghề và tách biệt trạng thái quy tắc', async () => {
  const {
    RuleDataUnavailableError,
    isStaticFallbackAllowed,
  } = require('../services/runtime-policy');
  const {
    evaluateClassificationWithDb,
    resolveIndustryCode,
  } = require('../services/classification-service');
  const {
    listThresholdRules,
    updateThresholdRule,
    verifyThresholdRule,
  } = require('../services/rule-repository');

  // 1. Chính sách thực thi và cơ chế chặn an toàn khi thiếu dữ liệu trong môi trường production.
  const prevAllow = process.env.ALLOW_STATIC_FALLBACK;
  try {
    process.env.ALLOW_STATIC_FALLBACK = 'false';
    assert.equal(isStaticFallbackAllowed(), false);

    const mockBrokenDb = {
      query: async () => {
        throw new Error('DB_DOWN');
      },
    };
    await assert.rejects(
      async () => {
        await evaluateClassificationWithDb(
          { nganh: 'che_bien_go', capacity: 1000 },
          { db: mockBrokenDb }
        );
      },
      (err) => err instanceof RuleDataUnavailableError && err.errorCode === 'RULE_DB_UNAVAILABLE'
    );
  } finally {
    if (prevAllow === undefined) delete process.env.ALLOW_STATIC_FALLBACK;
    else process.env.ALLOW_STATIC_FALLBACK = prevAllow;
  }

  // 2. Bí danh ngành nghề và cách phân giải mã ngành.
  const mockCatalog = {
    che_bien_go: {
      code: 'che_bien_go',
      name: 'Chế biến gỗ, dăm gỗ, ván nhân tạo (MDF, ván sàn)',
      aliases: ['che bien go', 'go', 'dam go', 'van nhan tao'],
    },
  };
  assert.equal(resolveIndustryCode('che_bien_go', mockCatalog).resolvedCode, 'che_bien_go');
  assert.equal(resolveIndustryCode('che bien go', mockCatalog).resolvedCode, 'che_bien_go');

  // 3. Quản trị quy tắc tối giản với ba trạng thái và thu hồi xác minh khi chỉnh sửa.
  const mockThresholds = [
    {
      id: 101,
      industry_code: 'che_bien_go',
      process_stage: '',
      min_value: '5000',
      max_value: null,
      operator: '>=',
      unit: 'm3/nam',
      project_group: 'II',
      legal_doc_required: 'GPMT',
      tq: 'ubnd_tinh',
      phu_luc: 'Phụ lục IV',
      legal_ref: 'Nghị định 08/2022',
      effective_from: '2022-01-10',
      effective_to: null,
      verification_status: 'VERIFIED',
      approved_by: 'lead_auditor',
      approved_at: new Date('2026-01-01'),
    },
  ];

  const adminMockDb = {
    query: async (sql, params = []) => {
      const trimmed = sql.trim().replace(/\s+/g, ' ');
      if (trimmed.includes('SELECT * FROM classification_thresholds WHERE id = $1')) {
        const row = mockThresholds.find((t) => t.id === Number(params[0]));
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (trimmed.startsWith('SELECT ct.id, ct.industry_code')) {
        return { rows: mockThresholds, rowCount: mockThresholds.length };
      }
      if (trimmed.startsWith('UPDATE classification_thresholds SET min_value')) {
        const row = mockThresholds.find((t) => t.id === Number(params[15]));
        if (row) {
          row.min_value = params[0];
          row.max_value = params[1];
          row.verification_status = params[12];
          row.approved_by = params[13];
          row.approved_at = params[14];
        }
        return { rows: [row], rowCount: 1 };
      }
      if (
        trimmed.startsWith(
          "UPDATE classification_thresholds SET verification_status = 'VERIFIED'"
        ) ||
        trimmed.startsWith(
          "UPDATE classification_thresholds SET verification_status = 'da_xac_minh'"
        )
      ) {
        const row = mockThresholds.find((t) => t.id === Number(params[3]));
        if (row) {
          row.verification_status = 'da_xac_minh';
          row.approved_by = params[0];
          row.legal_ref = params[1];
          row.effective_from = params[2];
        }
        return { rows: [row], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  // 3a. Sửa quy tắc VERIFIED sẽ hạ về NEEDS_LEGAL_VERIFICATION và xóa thông tin phê duyệt.
  const updated = await updateThresholdRule(101, { min_value: 6000 }, { db: adminMockDb });
  assert.equal(
    updated.verification_status,
    'NEEDS_LEGAL_VERIFICATION',
    'Sua rule VERIFIED phai tu dong ha xuong NEEDS_LEGAL_VERIFICATION'
  );
  assert.equal(updated.approved_by, null, 'Sua rule VERIFIED phai xoa approved_by');
  assert.equal(updated.approved_at, null, 'Sua rule VERIFIED phai xoa approved_at');

  // 3b. Chặn xác minh nếu thiếu legal_ref hoặc effective_from theo nguyên tắc chặn an toàn khi thiếu dữ liệu.
  await assert.rejects(async () => {
    await verifyThresholdRule(101, {
      verifiedBy: 'admin',
      legalRef: '',
      effectiveFrom: '',
      db: adminMockDb,
    });
  }, /LEGAL_REF_AND_EFFECTIVE_DATE_REQUIRED/);

  // 3c. Đủ căn cứ hợp lệ thì cho phép xác minh lên VERIFIED.
  const verified = await verifyThresholdRule(101, {
    verifiedBy: 'legal_lead',
    legalRef: 'Nghị định 08/2022 Phụ lục IV mục 3',
    effectiveFrom: '2026-01-29',
    db: adminMockDb,
  });
  assert.equal(verified.verification_status, 'VERIFIED');
  assert.equal(verified.approved_by, 'legal_lead');

  // 4. Kiểm tra hợp đồng mẫu dữ liệu và tính nhất quán giữa các tầng.
  const classifyVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/ClassifyTab.vue'),
    'utf8'
  );
  const qcvnVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/QCVNTab.vue'),
    'utf8'
  );
  const adminVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/AdminTab.vue'),
    'utf8'
  );
  const moderationWorkspaceVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/moderation/ModerationWorkspace.vue'),
    'utf8'
  );
  const classRulesJs = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/services/classification-rules.js'),
    'utf8'
  );

  assert.ok(
    classifyVue.includes('industrySelectOptions'),
    'ClassifyTab phai ho tro industrySelectOptions cho SearchableSelect'
  );
  assert.ok(!classRulesJs.includes('IND_DB'), 'classification-rules.js khong duoc import IND_DB');
  assert.ok(qcvnVue.includes('Lưu ý pháp lý:'), 'QCVNTab phai co disclaimer banner');
  assert.ok(
    !qcvnVue.includes('runtimeQcvnData.value = QCVN_DATA'),
    'QCVNTab khong duoc fallback tinh ve QCVN_DATA'
  );
  const modWorkspaceVue = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/moderation/ModerationWorkspace.vue'),
    'utf8'
  );
  assert.ok(
    adminVue.includes('ModerationWorkspace') &&
      modWorkspaceVue.includes('Kiểm duyệt dữ liệu pháp lý'),
    'AdminTab phai nhung ModerationWorkspace cho khu vuc kiem duyet quy tac phan loai'
  );
  assert.ok(
    adminVue.includes('<details') && adminVue.includes('Công cụ chuyên sâu'),
    'AdminTab phai ho tro thu gon/mo rong cong cu chuyen sau bang the <details>'
  );
});

test('Bảng ánh xạ 21 bảng vật lý tiếng Việt trong PostgreSQL đầy đủ và tương thích định danh API', () => {
  const { TABLES } = require('../services/vietnamese-schema');
  assert.equal(Object.keys(TABLES).length, 21);
  const physicalNames = new Set();
  const pkNames = new Set();
  for (const [legacyName, spec] of Object.entries(TABLES)) {
    assert.match(spec.table, /^[a-z][a-z0-9_]*$/);
    assert.ok(!physicalNames.has(spec.table), `Physical table name collision: ${spec.table}`);
    physicalNames.add(spec.table);
    const pkCol = spec.columns.id || spec.columns.code || spec.columns.key;
    const hasLocalizedPrimaryKey =
      Boolean(pkCol) &&
      (pkCol.startsWith('ma_') || (legacyName === 'system_settings' && pkCol === 'khoa'));
    assert.ok(
      hasLocalizedPrimaryKey,
      `${legacyName} must have a table-specific Vietnamese primary identifier`
    );
    assert.ok(!pkNames.has(pkCol), `Duplicate physical PK column across tables: ${pkCol}`);
    pkNames.add(pkCol);
    const names = Object.values(spec.columns);
    assert.equal(new Set(names).size, names.length, `${legacyName} column name collision`);
    for (const name of names) {
      assert.match(name, /^[a-z][a-z0-9_]*$/);
      assert.ok(!name.endsWith('_ma'), `${legacyName}.${name} khong duoc dat nguoc hau to _ma`);
    }
  }
  assert.equal(TABLES.rules.table, 'quy_tac');
  assert.equal(TABLES.laws.table, 'luat');
  assert.equal(TABLES.users.table, 'nguoi_dung');
  assert.equal(TABLES.laws.columns.year, 'nam');
  assert.equal(TABLES.laws.columns.type, 'loai');
  assert.equal(TABLES.laws.columns.mo_ta, 'mo_ta');
  assert.equal(TABLES.thong_bao_phap_ly.table, 'thong_bao_phap_ly');
  assert.equal(TABLES.thong_bao_phap_ly.columns.id, 'ma_tbpl');
  assert.equal(TABLES.trang_thai_thong_bao_nguoi_dung.table, 'trang_thai_thong_bao_nguoi_dung');
  assert.equal(TABLES.trang_thai_thong_bao_nguoi_dung.columns.id, 'ma_tttb');
});

test('Chuyển đổi hai chiều các mã trạng thái tiếng Việt giữa PostgreSQL và động cơ suy diễn chính xác', async () => {
  const shared = require('../services/repository-shared');
  const {
    loadClassificationCatalog,
    loadQcvnCatalog,
    loadGisLayers,
  } = require('../services/rule-repository');

  // 1. Bộ ánh xạ dữ liệu hai chiều Việt - Anh
  assert.equal(shared.toDbVerificationStatus('VERIFIED'), 'da_xac_minh');
  assert.equal(shared.toDbVerificationStatus('NEEDS_LEGAL_VERIFICATION'), 'can_xac_minh_phap_ly');
  assert.equal(shared.toCanonicalVerificationStatus('da_xac_minh'), 'VERIFIED');
  assert.equal(
    shared.toCanonicalVerificationStatus('can_xac_minh_phap_ly'),
    'NEEDS_LEGAL_VERIFICATION'
  );

  assert.equal(shared.toDbPublicationStatus('PUBLISHED'), 'da_cong_bo');
  assert.equal(shared.toDbPublicationStatus('DRAFT'), 'ban_nhap');
  assert.equal(shared.isActivePublicationStatus('da_cong_bo'), true);
  assert.equal(shared.isActivePublicationStatus('ban_nhap'), false);

  assert.equal(shared.toDbScale('LARGE'), 'lon');
  assert.equal(shared.toCanonicalScale('lon'), 'LARGE');
  assert.equal(shared.toDbQcvnStatus('current'), 'hien_hanh');
  assert.equal(shared.toCanonicalQcvnStatus('hien_hanh'), 'current');
  assert.equal(shared.toDbSampleStatus('PASS'), 'dat');
  assert.equal(shared.toCanonicalSampleStatus('dat'), 'PASS');
  assert.equal(shared.toDbSampleStatus('PASS_WITH_WARNING'), 'dat_canh_bao');
  assert.equal(shared.toCanonicalSampleStatus('dat_canh_bao'), 'PASS_WITH_WARNING');
  assert.equal(shared.toDbGisLayerType('INDUSTRIAL_PARK'), 'khu_cong_nghiep');
  assert.equal(shared.toCanonicalGisLayerType('khu_cong_nghiep'), 'INDUSTRIAL_PARK');

  // 2. Bộ nạp dữ liệu đọc giá trị tiếng Việt từ CSDL và chuyển về cấu trúc chuẩn cho bộ máy tính toán
  const mockViDb = {
    query: async (sql) => {
      if (sql.includes('FROM industries')) {
        return {
          rowCount: 1,
          rows: [
            {
              code: 'xi_mang',
              name: 'Xi măng',
              display_name: 'Xi măng, clinker',
              aliases: ['xi_mang'],
              capacity_label: 'Xi măng (tấn/năm)',
              unit: 'tấn/năm',
              note: '',
              audit_note: '',
              process_stages_meta: null,
              verification_status: 'da_xac_minh',
              publication_status: 'da_cong_bo',
              rule_version: '2026.2-audit',
            },
          ],
        };
      }
      if (sql.includes('FROM classification_thresholds')) {
        return {
          rowCount: 1,
          rows: [
            {
              id: 1,
              industry_code: 'xi_mang',
              process_stage: '',
              min_value: '100000',
              max_value: null,
              operator: '>=',
              unit: 'tấn/năm',
              capacity_scale: 'lon',
              project_group: 'Nhóm I',
              legal_doc_required: 'DTM',
              tq: 'cap_bo',
              historical_tq: null,
              phu_luc: 'Phụ lục II',
              legal_ref: 'NĐ 08/2022',
              law_id: 'nd_08_2022',
              effective_from: '2022-01-10',
              effective_to: null,
              verification_status: 'da_xac_minh',
              publication_status: 'da_cong_bo',
              tier_order: 0,
              rule_version: '2026.2-audit',
              source_ref: 'NĐ 08/2022',
              approved_by: 'Hệ thống (Danh mục chuẩn)',
              approved_at: new Date('2026-01-01'),
              is_active_version: true,
              superseded_at: null,
            },
          ],
        };
      }
      if (sql.includes('FROM qcvns')) {
        return {
          rowCount: 1,
          rows: [
            {
              id: 'nuoc_thai_2025_a',
              ten: 'QCVN 40:2025/BTNMT',
              ap_dung: 'Nước thải công nghiệp',
              tham_so: [{ ten: 'pH', min: 6, max: 9 }],
              standard_code: 'QCVN 40',
              standard_version: '2025',
              status: 'hien_hanh',
              source_type: 'nuoc_thai_cn',
              column_code: 'A',
              flow_range: 'F2 (50 - 2000 m³/ngày)',
              effective_from: '2025-09-01',
              effective_to: null,
              mandatory_for_all_from: '2032-01-01',
              replaces: null,
              transition_rules: null,
              verification_status: 'da_xac_minh',
              publication_status: 'da_cong_bo',
              source_document: 'QCVN 40:2025',
              rule_version: '2026.2-audit',
              verified_by: 'Hệ thống (Danh mục chuẩn)',
              verified_at: new Date('2026-01-01'),
              published_at: new Date('2026-01-01'),
            },
          ],
        };
      }
      if (sql.includes('FROM gis_layers')) {
        return {
          rowCount: 1,
          rows: [
            {
              id: 'ip_test',
              layer_type: 'khu_cong_nghiep',
              name: 'KCN Test',
              category: 'Khu công nghiệp',
              flag_key: 'kcn',
              latitude: 10.8,
              longitude: 106.7,
              radius_km: 2,
              geometry_json: null,
              province: 'TP.HCM',
              legal_ref: 'QĐ Test',
              verification_status: 'da_xac_minh',
              publication_status: 'da_cong_bo',
              source_document: 'QĐ Test',
            },
          ],
        };
      }
      return { rowCount: 0, rows: [] };
    },
  };

  const classCatalog = await loadClassificationCatalog({ db: mockViDb });
  assert.equal(classCatalog.ok, true);
  assert.equal(classCatalog.catalog.xi_mang.verificationStatus, 'VERIFIED');
  assert.equal(classCatalog.catalog.xi_mang.t[0].capacityScale, 'LARGE');
  assert.equal(classCatalog.catalog.xi_mang.t[0].verificationStatus, 'VERIFIED');

  const qcvnCatalog = await loadQcvnCatalog({ db: mockViDb });
  assert.equal(qcvnCatalog.ok, true);
  assert.equal(qcvnCatalog.catalog.nuoc_thai_2025_a.status, 'current');
  assert.equal(qcvnCatalog.catalog.nuoc_thai_2025_a.verificationStatus, 'VERIFIED');
  assert.equal(qcvnCatalog.catalog.nuoc_thai_2025_a.publicationStatus, 'PUBLISHED');

  const gisLayers = await loadGisLayers({ db: mockViDb });
  assert.equal(gisLayers.ok, true);
  assert.equal(gisLayers.industrialParks.length, 1);
  assert.equal(gisLayers.industrialParks[0].layerType, 'INDUSTRIAL_PARK');
  assert.equal(gisLayers.industrialParks[0].verificationStatus, 'VERIFIED');

  // 3. Kiểm tra vòng lặp công đoạn sản xuất và định dạng lời giải thích căn cứ
  assert.equal(shared.toDbProcessStage('dyeing_washing'), 'nhuom_giat_hoan_tat');
  assert.equal(shared.toCanonicalProcessStage('nhuom_giat_hoan_tat'), 'dyeing_washing');
  const { evaluateClassification } = require('../services/classification-service');
  const textileEval = evaluateClassification({
    nganh: 'det_nhuom',
    processStage: 'nhuom_giat_hoan_tat',
    capacity: 60,
  });
  assert.equal(textileEval.preliminary.nhom, 'Nhóm I');
  assert.equal(
    textileEval.classificationRationale.processStageLabel,
    'Có công đoạn nhuộm, giặt mài, hoàn tất hóa chất'
  );
  assert.equal(textileEval.classificationRationale.capacityScaleLabel, 'Lớn');
});

test('Tuyến API nhật ký kiểm toán: Phân quyền Quản trị viên và hợp nhất lịch sử thao tác + cập nhật văn bản', async () => {
  const express = require('express');
  const http = require('http');
  const jwt = require('jsonwebtoken');
  const db = require('../config/db');
  const { JWT_SECRET, COOKIE_NAME } = require('../utils/constants');
  const adminRouter = require('../routes/admin');

  const origQuery = db.query;
  db.query = async (sql) => {
    if (sql.includes('FROM audit_logs')) {
      return {
        rowCount: 2,
        rows: [
          {
            id: 11,
            user_id: 1,
            action: 'UPDATE_LAW',
            ip_address: '127.0.0.1',
            payload: {
              id: 'luat_bvmt_2020',
              so: '72/2020/QH14',
              changedFields: { status: { from: 'con_hieu_luc', to: 'da_sua_doi' } },
            },
            created_at: '2026-11-14T09:30:00Z',
            actor_username: 'admin',
            actor_name: 'Quản trị viên',
          },
          {
            id: 10,
            user_id: 2,
            action: 'LOGIN',
            ip_address: '127.0.0.1',
            payload: null,
            created_at: '2026-11-14T08:00:00Z',
            actor_username: 'staff1',
            actor_name: 'Chuyên viên A',
          },
        ],
      };
    }
    if (sql.includes('FROM law_update_history')) {
      return {
        rowCount: 1,
        rows: [
          {
            id: 5,
            law_id: 'nd_08_2022',
            action: 'update',
            updated_by: 1,
            updated_at: '2026-11-14T09:35:00Z',
            description: 'Cập nhật văn bản pháp luật: 08/2022/NĐ-CP (status)',
            actor_username: 'admin',
            actor_name: 'Quản trị viên',
            law_so: '08/2022/NĐ-CP',
            law_ten: 'Nghị định 08/2022/NĐ-CP',
          },
        ],
      };
    }
    return { rowCount: 0, rows: [] };
  };

  const app = express();
  app.use(require('cookie-parser')());
  app.use('/api/admin', adminRouter);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const staffToken = jwt.sign({ id: 2, username: 'staff1', role: 'staff' }, JWT_SECRET);
    const staffRes = await fetch(`http://127.0.0.1:${port}/api/admin/audit-logs`, {
      headers: { Cookie: `${COOKIE_NAME}=${staffToken}` },
    });
    assert.equal(staffRes.status, 403);

    const adminToken = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, JWT_SECRET);
    const legalRes = await fetch(`http://127.0.0.1:${port}/api/admin/audit-logs?scope=legal`, {
      headers: { Cookie: `${COOKIE_NAME}=${adminToken}` },
    });
    assert.equal(legalRes.status, 200);
    const legalData = await legalRes.json();
    assert.equal(legalData.logs.length, 2);
    assert.equal(legalData.logs[0].source, 'law_update_history');
    assert.equal(legalData.logs[0].target_label, '08/2022/NĐ-CP');
    assert.equal(legalData.logs[1].action, 'UPDATE_LAW');
    assert.ok(legalData.logs[1].summary.includes('72/2020/QH14'));
  } finally {
    db.query = origQuery;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Tuyến API chuẩn pháp lý hiện hành: Tự động tổng hợp 49/VBHN-BNNMT và 55/VBHN-BNNMT từ cơ sở dữ liệu', async () => {
  const express = require('express');
  const http = require('http');
  const db = require('../config/db');
  const lawsRouter = require('../routes/laws');

  const origQuery = db.query;
  db.query = async () => ({
    rowCount: 3,
    rows: [
      {
        id: 'tt_55_vbhn_bnnmt',
        type: 'vbhn',
        year: 2026,
        sort_date: '2026-04-20',
        so: '55/VBHN-BNNMT',
        ten: 'Văn bản hợp nhất 55/VBHN-BNNMT — Hợp nhất Thông tư quy định chi tiết thi hành Luật Bảo vệ môi trường',
        status: 'con_hieu_luc',
        mo_ta: 'QUY ĐỊNH CHI TIẾT THI HÀNH MỘT SỐ ĐIỀU CỦA LUẬT BẢO VỆ MÔI TRƯỜNG',
      },
      {
        id: 'vbhn_49_2026',
        type: 'vbhn',
        year: 2026,
        sort_date: '2026-04-17',
        so: '49/VBHN-BNNMT',
        ten: 'Văn bản hợp nhất 49/VBHN — NĐ 08/2022 hợp nhất toàn bộ sửa đổi',
        status: 'con_hieu_luc',
        mo_ta: 'Bản hợp nhất Nghị định 08/2022',
      },
      {
        id: 'nd_48_2026',
        type: 'nd',
        year: 2026,
        sort_date: '2026-01-29',
        so: '48/2026/NĐ-CP',
        ten: 'Nghị định 48/2026/NĐ-CP',
        status: 'con_hieu_luc',
        mo_ta: '',
      },
    ],
  });

  const app = express();
  app.use('/api/laws', lawsRouter);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/laws/active-basis`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ndVbhnSo, '49/VBHN-BNNMT');
    assert.equal(data.ttVbhnSo, '55/VBHN-BNNMT');
    assert.ok(data.badgeText.includes('49/VBHN-BNNMT'));
    assert.ok(data.badgeText.includes('55/VBHN-BNNMT'));

    db.query = async () => ({
      rowCount: 1,
      rows: [
        {
          id: 'nd_110_2026',
          type: 'nd',
          year: 2026,
          sort_date: '2026-03-01',
          so: '110/2026/NĐ-CP',
          ten: 'Nghị định 110/2026/NĐ-CP',
          status: 'con_hieu_luc',
          mo_ta: 'Pre-2020, vẫn còn hiệu lực.',
          note: '⭐ Mới nhất. Doanh nghiệp có EPR obligation phải bổ sung nội dung này vào hồ sơ GPMT.',
          dieu_khoang: ['Bổ sung hành vi vi phạm mới liên quan EPR'],
        },
      ],
    });
    const listRes = await fetch(`http://127.0.0.1:${port}/api/laws`);
    assert.equal(listRes.status, 200);
    const lawsList = await listRes.json();
    assert.equal(lawsList.length, 1);
    assert.ok(!lawsList[0].note.includes('⭐'));
    assert.ok(!/EPR obligation/i.test(lawsList[0].note));
    assert.ok(
      lawsList[0].note.includes(
        'trách nhiệm tái chế, xử lý sản phẩm, bao bì của nhà sản xuất, nhập khẩu'
      )
    );
    assert.ok(!/Pre-2020/i.test(lawsList[0].mo_ta));
    assert.ok(!/\bEPR\b/.test(lawsList[0].dieu_khoang[0]));
  } finally {
    db.query = origQuery;
    await new Promise((resolve) => server.close(resolve));
  }
});
