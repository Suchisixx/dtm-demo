const test = require('node:test');
const assert = require('node:assert/strict');

const { QCVN_DATA } = require('../../frontend/src/data/qcvn-db.js');
const {
  seedQcvnCatalog,
  loadQcvnCatalog,
  invalidateRuleCache,
} = require('../services/rule-repository');
const {
  selectApplicableQcvn,
  evaluateQcvnSample,
  selectApplicableQcvnWithDb,
  evaluateQcvnSampleWithDb,
} = require('../services/qcvn-service');

function createMockQcvnDb({ failQuery = false } = {}) {
  const state = {
    qcvns: [],
    queries: [],
  };
  const db = {
    state,
    async query(sql, params = []) {
      if (failQuery) throw new Error('MOCK_QCVN_DB_DOWN');
      const trimmed = sql.trim().replace(/\s+/g, ' ');
      state.queries.push(trimmed);

      if (/^(CREATE|ALTER) TABLE/i.test(trimmed)) return { rows: [], rowCount: 0 };
      if (
        trimmed.startsWith(
          'SELECT id, standard_code, verification_status, publication_status, verified_by FROM qcvns WHERE id = $1'
        )
      ) {
        const rows = state.qcvns.filter((r) => r.id === params[0]);
        return { rows, rowCount: rows.length };
      }
      if (trimmed.startsWith('INSERT INTO qcvns')) {
        state.qcvns.push({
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
          replaces: params[13] ? JSON.parse(params[13]) : null,
          transition_rules: params[14] ? JSON.parse(params[14]) : null,
          verification_status: params[15],
          publication_status: 'PUBLISHED',
          source_document: params[16],
          rule_version: params[17],
          verified_by: null,
          verified_at: null,
          published_at: new Date().toISOString(),
        });
        return { rows: [], rowCount: 1 };
      }
      if (trimmed.startsWith('UPDATE qcvns')) {
        const row = state.qcvns.find((r) => r.id === params[18]);
        if (row) {
          row.standard_code = row.standard_code || params[4];
          row.verification_status = row.verification_status || params[15];
        }
        return { rows: [], rowCount: row ? 1 : 0 };
      }
      if (trimmed.includes('FROM qcvns ORDER BY id')) {
        return { rows: state.qcvns.map((r) => ({ ...r })), rowCount: state.qcvns.length };
      }
      throw new Error('Unhandled mock SQL: ' + trimmed);
    },
  };
  return db;
}

test('QV-01 & QV-06 & QV-07: Thiếu lưu lượng xả thải hoặc chưa xác nhận nguồn tiếp nhận phải chuyển Cần rà soát', async () => {
  const db = createMockQcvnDb();
  await seedQcvnCatalog(db, { qcvnData: QCVN_DATA });

  // QV-01: Nước thải công nghiệp thiếu flowRate; không tự gán 100 hoặc F2.
  for (const flowRate of [null, undefined, 0, '', -5, Infinity, -Infinity]) {
    const res = await selectApplicableQcvnWithDb(
      {
        sourceType: 'nuoc_thai_cn',
        receivingWaterClass: 'B',
        receivingWaterConfirmed: true,
        flowRate,
      },
      { db }
    );
    assert.equal(res.status, 'NEEDS_REVIEW');
    assert.equal(res.reason, 'MISSING_FLOW_RATE');
    assert.equal(res.qcvnId, null);
  }

  // QV-06: Thiếu cột nguồn tiếp nhận thì không tự chọn cột B.
  const noCol = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_cn',
      receivingWaterClass: null,
      receivingWaterConfirmed: true,
      flowRate: 100,
    },
    { db }
  );
  assert.equal(noCol.status, 'NEEDS_REVIEW');
  assert.equal(noCol.reason, 'MISSING_RECEIVING_WATER_CLASS');
  assert.equal(noCol.qcvnId, null);

  // QV-07: Có cột nhưng receivingWaterConfirmed = false thì cần rà soát.
  const unconfirmed = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_cn',
      receivingWaterClass: 'A',
      receivingWaterConfirmed: false,
      flowRate: 100,
    },
    { db }
  );
  assert.equal(unconfirmed.status, 'NEEDS_REVIEW');
  assert.equal(unconfirmed.reason, 'MISSING_RECEIVING_SOURCE');
  assert.equal(unconfirmed.qcvnId, null);

  // Để trống xác nhận không được xem là đã xác nhận.
  const confirmationOmitted = await selectApplicableQcvnWithDb(
    { sourceType: 'nuoc_thai_cn', receivingWaterClass: 'A', flowRate: 100 },
    { db }
  );
  assert.equal(confirmationOmitted.status, 'NEEDS_REVIEW');
  assert.equal(confirmationOmitted.reason, 'MISSING_RECEIVING_SOURCE');
  assert.equal(confirmationOmitted.qcvnId, null);

  // Đánh giá mẫu nước thải thiếu receivingWaterConfirmed: true phải chặn an toàn khi thiếu dữ liệu.
  const evalUnconfirmed = await evaluateQcvnSampleWithDb(
    { qcvnId: 'qcvn40_a_low', measuredValues: { pH: 7.0 } },
    { db }
  );
  assert.equal(evalUnconfirmed.overallStatus, 'NEEDS_REVIEW');
  assert.equal(evalUnconfirmed.trang_thai_tong_quat, 'can_ra_soat');
  assert.equal(evalUnconfirmed.reason, 'MISSING_RECEIVING_SOURCE');
});

test('Q-09: Cơ sở chuyển tiếp QCVN 40:2011 / 14:2008 thiếu bảng giới hạn cũ phải chặn, không áp bảng 2025', async () => {
  const db = createMockQcvnDb();
  await seedQcvnCatalog(db, { qcvnData: QCVN_DATA });

  const q40Transition = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_cn',
      receivingWaterClass: 'A',
      receivingWaterConfirmed: true,
      flowRate: 100,
      isExistingFacility: true,
      evaluationDate: '2026-11-11',
    },
    { db }
  );
  assert.equal(q40Transition.status, 'NEEDS_REVIEW');
  assert.equal(q40Transition.reason, 'TRANSITION_TABLE_NOT_AVAILABLE');
  assert.equal(q40Transition.qcvnId, null);

  const q14Transition = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_sh',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      isExistingFacility: true,
      evaluationDate: '2026-11-11',
    },
    { db }
  );
  assert.equal(q14Transition.status, 'NEEDS_REVIEW');
  assert.equal(q14Transition.reason, 'TRANSITION_TABLE_NOT_AVAILABLE');
  assert.equal(q14Transition.qcvnId, null);
});

test('QV-08 & QV-09: Khởi tạo QCVN bảo toàn bản ghi đã xác minh và cập nhật CSDL có hiệu lực ngay', async () => {
  const db = createMockQcvnDb();
  const s1 = await seedQcvnCatalog(db, { qcvnData: QCVN_DATA });
  assert.equal(s1.inserted, Object.keys(QCVN_DATA).length);

  // Duyệt QCVN 08 mức A và đặt lại một ngưỡng BOD5 trong DB.
  const q8 = db.state.qcvns.find((r) => r.id === 'qcvn08_a');
  q8.verification_status = 'VERIFIED';
  q8.verified_by = 'reviewer_qcvn';
  q8.rule_version = '2026.5-verified';
  q8.tham_so.forEach((p) => {
    if (!p.nhom) p.verificationStatus = 'VERIFIED';
  });
  const bodParam = q8.tham_so.find((p) => p.key === 'BOD5');
  bodParam.gioi_han = 4;

  // Chạy nạp dữ liệu nền lại với force: true vẫn phải giữ nguyên bản ghi VERIFIED.
  const s2 = await seedQcvnCatalog(db, { qcvnData: QCVN_DATA, force: true });
  assert.ok(s2.skippedVerified >= 1);
  assert.equal(q8.tham_so.find((p) => p.key === 'BOD5').gioi_han, 4);

  const loaded = await loadQcvnCatalog({ db });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.catalog.qcvn08_a.status, 'current');
  assert.equal(loaded.catalog.qcvn08_a.sourceType, 'nuoc_mat');
  assert.equal(loaded.catalog.qcvn08_a.verificationStatus, 'VERIFIED');
  assert.equal(loaded.catalog.qcvn08_a.ruleVersion, '2026.5-verified');

  // Bản ghi DRAFT bị loại khỏi danh mục thực thi.
  db.state.qcvns.push({
    id: 'qcvn_draft_new',
    ten: 'Draft QCVN',
    tham_so: [
      { key: 'COD', ten: 'COD', don_vi: 'mg/L', gioi_han: 50, loai: 'max', required: true },
    ],
    verification_status: 'VERIFIED',
    publication_status: 'DRAFT',
  });
  const loadedWithDraft = await loadQcvnCatalog({ db });
  assert.equal(loadedWithDraft.catalog.qcvn_draft_new, undefined);

  // Cập nhật ngưỡng COD trong DB thì mẫu vượt ngưỡng ngay.
  const allParams = {};
  q8.tham_so.forEach((p) => {
    if (p.nhom) return;
    if (p.loai === 'range') allParams[p.key] = (p.min + p.max) / 2;
    else if (p.loai === 'min') allParams[p.key] = p.gioi_han * 2;
    else allParams[p.key] = p.gioi_han * 0.1;
  });

  const passRes = await evaluateQcvnSampleWithDb(
    {
      qcvnId: 'qcvn08_a',
      measuredValues: allParams,
      receivingWaterConfirmed: true,
    },
    { db }
  );
  assert.equal(passRes.overallStatus, 'PASS');
  assert.equal(passRes.trang_thai_tong_quat, 'dat');
  assert.equal(passRes.isOfficialConclusion, true);

  // Hạ giới hạn BOD5 xuống 0,1 trong DB thì kết quả vượt ngưỡng mà không cần sửa mã nguồn.
  bodParam.gioi_han = 0.1;
  invalidateRuleCache();
  const failRes = await evaluateQcvnSampleWithDb(
    {
      qcvnId: 'qcvn08_a',
      measuredValues: allParams,
      receivingWaterConfirmed: true,
    },
    { db }
  );
  assert.equal(failRes.overallStatus, 'FAIL');
  assert.equal(failRes.trang_thai_tong_quat, 'vuot_nguong');
});

test('QV-10: Mất kết nối hoặc danh mục QCVN rỗng phải gắn nhãn chưa xác minh và chặn kết luận Đạt', async () => {
  const brokenDb = createMockQcvnDb({ failQuery: true });
  const res = await evaluateQcvnSampleWithDb(
    {
      qcvnId: 'qcvn05_8h',
      measuredValues: { CO: 5000 },
    },
    { db: brokenDb }
  );
  assert.equal(res.ruleSource, 'FALLBACK_UNVERIFIED');
  assert.equal(res.overallStatus, 'NEEDS_REVIEW');
  assert.equal(res.trang_thai_tong_quat, 'can_ra_soat');
  assert.equal(res.isOfficialConclusion, false);
});

test('QV-11 & QV-17 & Q-10: Phát hiện thiếu chỉ tiêu bắt buộc, sai chu kỳ lấy mẫu CO và khoảng pH trong GPMT', () => {
  const customCatalog = {
    qcvn_test_verified: {
      ten: 'QCVN Test Verified',
      sourceType: 'nuoc_thai_cn',
      verificationStatus: 'VERIFIED',
      ruleVersion: '2026.test',
      tham_so: [
        { key: 'pH', ten: 'pH', don_vi: '-', min: 6, max: 9, loai: 'range', required: true },
        { key: 'COD', ten: 'COD', don_vi: 'mg/L', gioi_han: 75, loai: 'max', required: true },
      ],
    },
    qcvn_air_verified: {
      ten: 'QCVN 05 Test Verified',
      sourceType: 'khong_khi',
      verificationStatus: 'VERIFIED',
      ruleVersion: '2026.test',
      tham_so: [
        {
          key: 'CO',
          ten: 'CO',
          don_vi: 'µg/m³',
          gioi_han: 10000,
          loai: 'max',
          averagingPeriod: '8 giờ',
          required: true,
        },
      ],
    },
  };

  // QV-11: Thiếu COD bắt buộc thì trả INCOMPLETE / chua_du_thong_so.
  const incompleteRes = evaluateQcvnSample({
    qcvnId: 'qcvn_test_verified',
    measuredValues: { pH: 7.2 },
    receivingWaterConfirmed: true,
    qcvnDatabase: customCatalog,
    ruleSource: 'DATABASE',
  });
  assert.equal(incompleteRes.overallStatus, 'INCOMPLETE');
  assert.equal(incompleteRes.trang_thai_tong_quat, 'chua_du_thong_so');
  assert.equal(incompleteRes.summary.missingRequired, 1);

  // QV-17: CO chu kỳ 8 giờ nhưng nhập 24 giờ thì trả NEEDS_REVIEW / period_mismatch.
  const mismatchRes = evaluateQcvnSample({
    qcvnId: 'qcvn_air_verified',
    measuredValues: { CO: 5000 },
    samplingPeriods: { CO: '24 giờ' },
    qcvnDatabase: customCatalog,
    ruleSource: 'DATABASE',
  });
  assert.equal(mismatchRes.overallStatus, 'NEEDS_REVIEW');
  assert.equal(mismatchRes.trang_thai_tong_quat, 'can_ra_soat');
  assert.equal(mismatchRes.summary.periodMismatch, 1);
  assert.equal(mismatchRes.evaluatedParams[0].status, 'period_mismatch');

  // Q-10: Kiểm tra giới hạn khoảng trong GPMT.
  // 1) Không coi permitLimit đơn 6,5 là đạt khi pH có giới hạn khoảng và kết quả là 6,1.
  const scalarRangeRes = evaluateQcvnSample({
    qcvnId: 'qcvn_test_verified',
    measuredValues: { pH: 6.1, COD: 30 },
    permitLimits: { pH: 6.5 },
    receivingWaterConfirmed: true,
    qcvnDatabase: customCatalog,
    ruleSource: 'DATABASE',
  });
  assert.notEqual(scalarRangeRes.evaluatedParams[0].permitCompliant, true);
  assert.equal(scalarRangeRes.overallStatus, 'NEEDS_REVIEW');
  assert.equal(scalarRangeRes.trang_thai_tong_quat, 'can_ra_soat');

  // 2) Với khoảng "6.5-8.5", pH 6,1 không đạt giấy phép còn pH 7,2 đạt.
  const validRangeFail = evaluateQcvnSample({
    qcvnId: 'qcvn_test_verified',
    measuredValues: { pH: 6.1, COD: 30 },
    permitLimits: { pH: '6.5-8.5' },
    receivingWaterConfirmed: true,
    qcvnDatabase: customCatalog,
    ruleSource: 'DATABASE',
  });
  assert.equal(validRangeFail.overallStatus, 'FAIL');
  assert.equal(validRangeFail.evaluatedParams[0].qcvnCompliant, true);
  assert.equal(validRangeFail.evaluatedParams[0].permitCompliant, false);

  const validRangePass = evaluateQcvnSample({
    qcvnId: 'qcvn_test_verified',
    measuredValues: { pH: 7.2, COD: 30 },
    permitLimits: { pH: { min: 6.5, max: 8.5 } },
    receivingWaterConfirmed: true,
    qcvnDatabase: customCatalog,
    ruleSource: 'DATABASE',
  });
  assert.equal(validRangePass.overallStatus, 'PASS');
  assert.equal(validRangePass.trang_thai_tong_quat, 'dat');
  assert.equal(validRangePass.evaluatedParams[0].permitCompliant, true);
});

test('Tự động chọn QCVN theo ngành nghề trên máy chủ, kiểm soát chuyển tiếp và nạp bảng QCVN cũ', async () => {
  const {
    ensureQcvnSchema,
    seedQcvnCatalog,
    verifyAndPublishQcvn,
    upsertTransitionalQcvn,
  } = require('../services/rule-repository');
  const {
    selectQcvnForProjectWithDb,
    getIndustryQcvnMapping,
  } = require('../services/qcvn-service');

  // DB giả lập hỗ trợ QCVN, dự án và thao tác thêm/cập nhật/xác minh.
  const state = { qcvns: [] };
  const mockDb = {
    async query(sql, params = []) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (/^(CREATE|ALTER)/i.test(s)) return { rows: [], rowCount: 0 };
      if (/SELECT id,.*FROM qcvns WHERE id = \$1/i.test(s)) {
        const found = state.qcvns.filter((q) => q.id === params[0]);
        return { rows: found.map((q) => ({ ...q })), rowCount: found.length };
      }
      if (/SELECT \* FROM qcvns WHERE id = \$1/i.test(s)) {
        const found = state.qcvns.filter((q) => q.id === params[0]);
        return { rows: found, rowCount: found.length };
      }
      if (/INSERT INTO qcvns/i.test(s)) {
        const isVerifiedInsert = /'VERIFIED'/.test(s);
        const obj = isVerifiedInsert
          ? {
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
              replaces: params[13] ? JSON.parse(params[13]) : null,
              transition_rules: params[14] ? JSON.parse(params[14]) : null,
              verification_status: 'VERIFIED',
              publication_status: params[18] || 'PUBLISHED',
              source_document: params[15],
              rule_version: params[16],
              verified_by: params[17],
            }
          : {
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
              replaces: params[13] ? JSON.parse(params[13]) : null,
              transition_rules: params[14] ? JSON.parse(params[14]) : null,
              verification_status: params[15] || 'NEEDS_LEGAL_VERIFICATION',
              publication_status: params[16] || 'PUBLISHED',
              rule_version: params[17] || '2026.1',
              verified_by: null,
            };
        state.qcvns.push(obj);
        return { rows: [obj], rowCount: 1 };
      }
      if (/UPDATE qcvns SET/i.test(s)) {
        const q = state.qcvns.find((x) => x.id === params[0]);
        if (!q) return { rows: [], rowCount: 0 };
        q.ten = params[1];
        q.ap_dung = params[2];
        q.tham_so = JSON.parse(params[3]);
        q.status = params[6];
        q.source_type = params[7];
        q.column_code = params[8];
        q.flow_range = params[9];
        q.effective_from = params[10];
        q.effective_to = params[11];
        q.mandatory_for_all_from = params[12];
        q.source_document = params[15];
        q.rule_version = params[16];
        q.verified_by = params[17];
        q.publication_status = params[18] || 'PUBLISHED';
        q.verification_status = 'VERIFIED';
        return { rows: [q], rowCount: 1 };
      }
      if (/FROM qcvns ORDER BY id/i.test(s)) {
        return { rows: state.qcvns, rowCount: state.qcvns.length };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  await ensureQcvnSchema(mockDb);
  await seedQcvnCatalog(mockDb, { qcvnData: QCVN_DATA });

  // Xác nhận ánh xạ ngành nghề bao phủ toàn bộ mã ngành.
  assert.equal(getIndustryQcvnMapping('thep').sourceType, 'nuoc_thai_cn');
  assert.equal(getIndustryQcvnMapping('khai_thac_ks').sourceType, 'nuoc_thai_cn');
  assert.equal(getIndustryQcvnMapping('do_thi').isUrbanArea, true);

  // Quản trị viên xác minh quy tắc qcvn40_a_low.
  await verifyAndPublishQcvn(mockDb, {
    id: 'qcvn40_a_low',
    sourceDocument: 'QCVN 40:2025/BTNMT',
    verifiedBy: 'admin',
  });

  // Máy chủ chọn QCVN cho cơ sở thép mới.
  const selOk = await selectQcvnForProjectWithDb(
    {
      nganh: 'thep',
      receivingWaterClass: 'A',
      receivingWaterConfirmed: true,
      flowRate: 200,
      isExistingFacility: false,
    },
    { db: mockDb }
  );
  assert.equal(selOk.status, 'OK');
  assert.equal(selOk.sourceType, 'nuoc_thai_cn');
  assert.equal(selOk.qcvnId, 'qcvn40_a_low');

  // Thiếu lưu lượng phải trả kết quả cần rà soát.
  const selMissingFlow = await selectQcvnForProjectWithDb(
    {
      nganh: 'thep',
      receivingWaterClass: 'A',
      receivingWaterConfirmed: true,
      flowRate: null,
    },
    { db: mockDb }
  );
  assert.equal(selMissingFlow.status, 'NEEDS_REVIEW');
  assert.equal(selMissingFlow.reason, 'MISSING_FLOW_RATE');

  // Cơ sở hiện hữu trong giai đoạn chuyển tiếp thiếu qcvn40_2011_* phải cần rà soát.
  const selTransMissing = await selectQcvnForProjectWithDb(
    {
      nganh: 'thep',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      flowRate: 200,
      isExistingFacility: true,
      evaluationDate: '2026-06-01',
    },
    { db: mockDb }
  );
  assert.equal(selTransMissing.status, 'NEEDS_REVIEW');
  assert.equal(selTransMissing.reason, 'TRANSITION_TABLE_NOT_AVAILABLE');

  // Sau khi quản trị viên thêm và xác minh, hệ thống chọn qcvn40_2011_b.
  await upsertTransitionalQcvn(mockDb, {
    id: 'qcvn40_2011_b',
    ten: 'QCVN 40:2011/BTNMT Cột B',
    apDung: 'Cơ sở hiện hữu trước 2025',
    columnCode: 'B',
    effectiveFrom: '2011-12-15',
    effectiveTo: '2026-12-31',
    sourceDocument: 'TT 47/2011/TT-BTNMT',
    verifiedBy: 'admin',
    thamSo: [
      { key: 'pH', ten: 'pH', don_vi: '-', loai: 'range', min: 5.5, max: 9, required: true },
      { key: 'COD', ten: 'COD', don_vi: 'mg/L', loai: 'max', gioi_han: 150, required: true },
    ],
  });

  const selTransOk = await selectQcvnForProjectWithDb(
    {
      nganh: 'thep',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      flowRate: 200,
      isExistingFacility: true,
      evaluationDate: '2026-06-01',
    },
    { db: mockDb }
  );
  assert.equal(selTransOk.status, 'OK');
  assert.equal(selTransOk.qcvnId, 'qcvn40_2011_b');
});

test('Tính tỷ lệ vượt ngưỡng từng thông số, chuẩn hóa số thập phân dấu phẩy và nhãn nhóm chỉ tiêu tiếng Việt', () => {
  const res = evaluateQcvnSample({
    qcvnId: 'qcvn40_a_low',
    measuredValues: {
      Temp: 32,
      pH: '7,2',
      Color: 42,
      BOD5: 35,
      COD: 52,
      TSS: 36,
      NH4N: '3,5',
    },
    receivingWaterConfirmed: false,
    qcvnDatabase: QCVN_DATA,
    ruleSource: 'DATABASE',
  });

  // Vẫn giữ nguyên chốt chặn chặn an toàn khi thiếu dữ liệu ở cấp mẫu khi chưa xác nhận nguồn tiếp nhận
  assert.equal(res.overallStatus, 'NEEDS_REVIEW');
  assert.equal(res.reason, 'MISSING_RECEIVING_SOURCE');
  assert.equal(res.isOfficialConclusion, false);

  // Nhưng từng dòng thông số vẫn được tính toán kết luận kỹ thuật và tổng hợp
  assert.equal(res.summary.total, 7);
  const phItem = res.evaluatedParams.find((p) => p.key === 'pH');
  const nh4Item = res.evaluatedParams.find((p) => p.key === 'NH4N');
  const bodItem = res.evaluatedParams.find((p) => p.key === 'BOD5');
  assert.equal(phItem.value, 7.2);
  assert.equal(phItem.status, 'pass');
  assert.equal(nh4Item.value, 3.5);
  assert.equal(nh4Item.status, 'pass');
  assert.equal(bodItem.value, 35);
  assert.equal(bodItem.status, 'near');

  // Không còn nhãn tiếng Anh [NEEDS_LEGAL_VERIFICATION] trong nhom hoặc ap_dung
  for (const qcvn of Object.values(QCVN_DATA)) {
    assert.equal(String(qcvn.ap_dung || '').includes('[NEEDS_LEGAL_VERIFICATION]'), false);
    for (const p of qcvn.tham_so || []) {
      if (p.nhom) {
        assert.equal(String(p.nhom).includes('[NEEDS_LEGAL_VERIFICATION]'), false);
      }
    }
  }
});

test('QV-12: Nước mặt (QCVN 08:2023), Nước thải sinh hoạt (QCVN 14:2025) & Khí thải CN (QCVN 19) theo đúng điều kiện luật', async () => {
  const db = createMockQcvnDb();
  await seedQcvnCatalog(db, { qcvnData: QCVN_DATA });

  // 1. Nước mặt chưa xác nhận phân vùng -> MISSING_RECEIVING_SOURCE
  const nmUnconfirmed = await selectApplicableQcvnWithDb(
    { sourceType: 'nuoc_mat', receivingWaterClass: 'A', receivingWaterConfirmed: false },
    { db }
  );
  assert.equal(nmUnconfirmed.status, 'NEEDS_REVIEW');
  assert.equal(nmUnconfirmed.reason, 'MISSING_RECEIVING_SOURCE');
  assert.equal(nmUnconfirmed.qcvnId, null);

  // 2. Nước mặt đã tick xác nhận nhưng thiếu mức A/B/C/D -> MISSING_RECEIVING_WATER_CLASS
  const nmMissingClass = await selectApplicableQcvnWithDb(
    { sourceType: 'nuoc_mat', receivingWaterClass: null, receivingWaterConfirmed: true },
    { db }
  );
  assert.equal(nmMissingClass.status, 'NEEDS_REVIEW');
  assert.equal(nmMissingClass.reason, 'MISSING_RECEIVING_WATER_CLASS');

  // 3. Nước mặt xác nhận Mức C & D -> chọn đúng qcvn08_c / qcvn08_d
  const nmC = await selectApplicableQcvnWithDb(
    { sourceType: 'nuoc_mat', receivingWaterClass: 'C', receivingWaterConfirmed: true },
    { db }
  );
  assert.equal(nmC.qcvnId, 'qcvn08_c');
  assert.equal(nmC.column, 'C');

  const nmD = await selectApplicableQcvnWithDb(
    { sourceType: 'nuoc_mat', receivingWaterClass: 'D', receivingWaterConfirmed: true },
    { db }
  );
  assert.equal(nmD.qcvnId, 'qcvn08_d');
  assert.equal(nmD.column, 'D');

  // 4. Nước thải sinh hoạt đã tick xác nhận nhưng chưa chọn Cột -> MISSING_RECEIVING_WATER_CLASS (không báo nhầm MISSING_RECEIVING_SOURCE)
  const shMissingClass = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_sh',
      receivingWaterClass: null,
      receivingWaterConfirmed: true,
      flowRate: null,
    },
    { db }
  );
  assert.equal(shMissingClass.status, 'NEEDS_REVIEW');
  assert.equal(shMissingClass.reason, 'MISSING_RECEIVING_WATER_CLASS');

  // 5. Nước thải sinh hoạt Cột C không cần F -> chọn đúng qcvn14_c hoặc qcvn14_urban_c
  const shC = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_sh',
      receivingWaterClass: 'C',
      receivingWaterConfirmed: true,
      isUrbanArea: false,
      flowRate: null,
    },
    { db }
  );
  assert.equal(shC.qcvnId, 'qcvn14_c');

  const shUrbanC = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_sh',
      receivingWaterClass: 'C',
      receivingWaterConfirmed: true,
      isUrbanArea: true,
      flowRate: null,
    },
    { db }
  );
  assert.equal(shUrbanC.qcvnId, 'qcvn14_urban_c');

  // 6. Khí thải công nghiệp cơ sở hiện hữu chuyển tiếp -> chọn qcvn19_2009_b
  const ktTransition = await selectApplicableQcvnWithDb(
    {
      sourceType: 'khi_thai_cn',
      receivingWaterClass: 'B',
      isExistingFacility: true,
      evaluationDate: '2026-06-01',
    },
    { db }
  );
  assert.equal(ktTransition.qcvnId, 'qcvn19_2009_b');
  assert.equal(ktTransition.inTransition, true);
});

test('QV-13: QCVN 40:2025/BTNMT (Thông tư 06/2025) chia 2 ngưỡng lưu lượng F <= 2.000 và F > 2.000 và đúng bảng giới hạn công bố', async () => {
  const db = createMockQcvnDb();
  await seedQcvnCatalog(db, { qcvnData: QCVN_DATA });

  const f50 = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_cn',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      flowRate: 50,
    },
    { db }
  );
  assert.equal(f50.qcvnId, 'qcvn40_b_low');

  const f2000 = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_cn',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      flowRate: 2000,
    },
    { db }
  );
  assert.equal(f2000.qcvnId, 'qcvn40_b_low');

  const f2001 = await selectApplicableQcvnWithDb(
    {
      sourceType: 'nuoc_thai_cn',
      receivingWaterClass: 'B',
      receivingWaterConfirmed: true,
      flowRate: 2001,
    },
    { db }
  );
  assert.equal(f2001.qcvnId, 'qcvn40_b_high');

  const loaded = await loadQcvnCatalog({ db });
  const getParam = (id, key) => (loaded.catalog[id].tham_so || []).find((p) => p.key === key);
  assert.equal(getParam('qcvn40_a_low', 'BOD5').gioi_han, 40);
  assert.equal(getParam('qcvn40_b_low', 'BOD5').gioi_han, 60);
  assert.equal(getParam('qcvn40_c_low', 'BOD5').gioi_han, 80);
  assert.equal(getParam('qcvn40_a_high', 'COD').gioi_han, 60);
  assert.equal(getParam('qcvn40_b_high', 'TSS').gioi_han, 60);
  assert.equal(getParam('qcvn40_b_low', 'pH').min, 6);
  assert.equal(getParam('qcvn40_b_low', 'Color').gioi_han, 100);
  assert.equal(getParam('qcvn40_c_low', 'NH4N').gioi_han, 12);
  assert.equal(getParam('qcvn40_a_low', 'Hg').gioi_han, 0.001);
  assert.equal(getParam('qcvn40_b_low', 'Oil').gioi_han, 5);
});
