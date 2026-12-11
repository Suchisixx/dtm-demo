const test = require('node:test');
const assert = require('node:assert/strict');

const {
  DOCUMENT_HIERARCHY_RANK,
  DEFAULT_CONFLICT_PRIORITY_ORDER,
  resolveLegalConflicts,
} = require('../services/legal-conflict-service');

test('T1-01: Văn bản có thứ bậc pháp lý cao hơn thắng (Luật > Nghị định > Thông tư)', () => {
  const candidates = [
    {
      id: 'rule-tt',
      lawId: '02/2022/TT-BTNMT',
      docType: 'thong_tu',
      issuedDate: '2022-01-10',
      effectiveFrom: '2022-01-10',
      effectiveTo: null,
    },
    {
      id: 'rule-luat',
      lawId: '72/2020/QH14',
      docType: 'luat',
      issuedDate: '2020-11-17',
      effectiveFrom: '2022-01-01',
      effectiveTo: null,
    },
  ];

  const res = resolveLegalConflicts(candidates, { evaluationDate: '2025-05-01' });
  assert.equal(res.conflictDetected, true);
  assert.equal(res.winner.id, 'rule-luat');
  assert.equal(res.excluded.length, 1);
  assert.equal(res.excluded[0].rule.id, 'rule-tt');
  assert.equal(res.excluded[0].decidingCriterion, 'hierarchyRank');
  assert.ok(res.explanation.includes('72/2020/QH14'));
});

test('T1-02: Cùng thứ bậc pháp lý -> văn bản ban hành sau thắng (lex posterior)', () => {
  const candidates = [
    {
      id: 'rule-nd-cu',
      lawId: '08/2022/NĐ-CP',
      docType: 'nghi_dinh',
      issuedDate: '2022-01-10',
      effectiveFrom: '2022-01-10',
      effectiveTo: null,
    },
    {
      id: 'rule-nd-moi',
      lawId: '05/2025/NĐ-CP',
      docType: 'nghi_dinh',
      issuedDate: '2025-01-06',
      effectiveFrom: '2025-01-06',
      effectiveTo: null,
    },
  ];

  const res = resolveLegalConflicts(candidates, { evaluationDate: '2025-03-01' });
  assert.equal(res.conflictDetected, true);
  assert.equal(res.winner.id, 'rule-nd-moi');
  assert.equal(res.excluded[0].decidingCriterion, 'newerIssuedDate');
});

test('T1-03: Quy định chuyên ngành thắng quy định chung cùng thứ bậc (lex specialis)', () => {
  const candidates = [
    {
      id: 'rule-chung',
      lawId: 'RULE_CHUNG',
      docType: 'nghi_dinh',
      isSpecialized: false,
      issuedDate: '2025-02-01',
      effectiveFrom: '2025-02-01',
      effectiveTo: null,
    },
    {
      id: 'rule-chuyen-nganh',
      lawId: 'RULE_CHUYEN_NGANH',
      docType: 'nghi_dinh',
      isSpecialized: true,
      issuedDate: '2024-06-01',
      effectiveFrom: '2024-06-01',
      effectiveTo: null,
    },
  ];

  const res = resolveLegalConflicts(candidates, { evaluationDate: '2025-05-01' });
  assert.equal(res.winner.id, 'rule-chuyen-nganh');
  assert.equal(res.excluded[0].decidingCriterion, 'specializedScope');
});

test('T1-04: Điều khoản chuyển tiếp thắng khi ở ngữ cảnh cơ sở hiện hữu và bị bỏ qua khi là dự án mới', () => {
  const candidates = [
    {
      id: 'qcvn-2025',
      lawId: 'QCVN 40:2025/BTNMT',
      docType: 'qcvn',
      isTransitional: false,
      issuedDate: '2025-02-28',
      effectiveFrom: '2025-09-01',
      effectiveTo: null,
    },
    {
      id: 'qcvn-2011-chuyen-tiep',
      lawId: 'QCVN 40:2011/BTNMT',
      docType: 'qcvn',
      isTransitional: true,
      issuedDate: '2011-12-28',
      effectiveFrom: '2012-02-15',
      effectiveTo: '2031-12-31',
    },
  ];

  const existingRes = resolveLegalConflicts(candidates, {
    evaluationDate: '2026-06-01',
    isTransitionalContext: true,
  });
  assert.equal(existingRes.winner.id, 'qcvn-2011-chuyen-tiep');
  assert.equal(existingRes.excluded[0].decidingCriterion, 'transitionalClause');

  const newRes = resolveLegalConflicts(candidates, {
    evaluationDate: '2026-06-01',
    isTransitionalContext: false,
  });
  assert.equal(newRes.winner.id, 'qcvn-2025');
  assert.equal(newRes.excluded[0].decidingCriterion, 'newerIssuedDate');
});

test('T1-05: Ca biên cùng ngày hiệu lực và hết hiệu lực giữa chừng', () => {
  const candidates = [
    {
      id: 'rule-het-han-30-06',
      lawId: 'LAW_OLD',
      docType: 'nghi_dinh',
      issuedDate: '2022-01-10',
      effectiveFrom: '2022-01-10',
      effectiveTo: '2025-06-30',
    },
    {
      id: 'rule-cung-ngay-thap-hon',
      lawId: 'TT_SAME_DAY',
      docType: 'thong_tu',
      issuedDate: '2025-07-01',
      effectiveFrom: '2025-07-01',
      effectiveTo: null,
    },
    {
      id: 'rule-cung-ngay-cao-hon',
      lawId: 'ND_SAME_DAY',
      docType: 'nghi_dinh',
      issuedDate: '2025-07-01',
      effectiveFrom: '2025-07-01',
      effectiveTo: null,
    },
  ];

  // Đúng ngày cuối 2025-06-30: rule cũ vẫn còn hiệu lực, 2 rule 2025-07-01 chưa có hiệu lực
  const onBoundaryEnd = resolveLegalConflicts(candidates, { evaluationDate: '2025-06-30' });
  assert.equal(onBoundaryEnd.winner.id, 'rule-het-han-30-06');
  assert.equal(onBoundaryEnd.conflictDetected, false);
  assert.equal(onBoundaryEnd.excluded.length, 2);
  assert.ok(onBoundaryEnd.excluded.every((e) => e.reasonCode === 'NOT_YET_EFFECTIVE'));

  // Sang ngày 2025-07-01: rule cũ đã hết hiệu lực, 2 rule cùng ngày 2025-07-01 xung đột -> bậc cao hơn thắng
  const onNextDay = resolveLegalConflicts(candidates, { evaluationDate: '2025-07-01' });
  assert.equal(onNextDay.winner.id, 'rule-cung-ngay-cao-hon');
  assert.equal(onNextDay.conflictDetected, true);
  assert.ok(
    onNextDay.excluded.some((e) => e.rule.id === 'rule-het-han-30-06' && e.reasonCode === 'EXPIRED')
  );
  assert.ok(
    onNextDay.excluded.some(
      (e) => e.rule.id === 'rule-cung-ngay-thap-hon' && e.decidingCriterion === 'hierarchyRank'
    )
  );
});

test('T1-06: Mọi quy tắc đều hết hạn hoặc rỗng -> winner null (fail-closed) và hỗ trợ cấu hình tùy chỉnh', () => {
  assert.ok(DOCUMENT_HIERARCHY_RANK.luat > DOCUMENT_HIERARCHY_RANK.thong_tu);
  assert.ok(DEFAULT_CONFLICT_PRIORITY_ORDER.includes('hierarchyRank'));

  const expiredOnly = resolveLegalConflicts(
    [
      {
        id: 'expired',
        lawId: 'OLD',
        docType: 'luat',
        effectiveFrom: '2020-01-01',
        effectiveTo: '2024-12-31',
      },
    ],
    { evaluationDate: '2025-01-01' }
  );
  assert.equal(expiredOnly.winner, null);
  assert.equal(expiredOnly.activeCount, 0);

  // Ghi đè thứ tự ưu tiên: đặt newerIssuedDate lên trước hierarchyRank
  const custom = resolveLegalConflicts(
    [
      { id: 'luat-cu', lawId: 'L1', docType: 'luat', issuedDate: '2020-01-01' },
      { id: 'tt-moi', lawId: 'T1', docType: 'thong_tu', issuedDate: '2025-01-01' },
    ],
    {
      evaluationDate: '2025-06-01',
      priorityConfig: { priorityOrder: ['newerIssuedDate', 'hierarchyRank'] },
    }
  );
  assert.equal(custom.winner.id, 'tt-moi');
  assert.equal(custom.excluded[0].decidingCriterion, 'newerIssuedDate');
});

test('T5-01: VBHN không xếp cấp riêng mà kế thừa thứ bậc của văn bản gốc được hợp nhất', () => {
  assert.equal('vbhn' in DOCUMENT_HIERARCHY_RANK, false);

  // VBHN hợp nhất Nghị định (bậc 70) thắng Thông tư gốc (bậc 50)
  const vbhnNdVsTt = resolveLegalConflicts(
    [
      {
        id: 'tt-goc',
        lawId: '02/2022/TT-BTNMT',
        docType: 'thong_tu',
        issuedDate: '2025-02-01',
      },
      {
        id: 'vbhn-nd',
        lawId: '49/VBHN-BNNMT',
        docType: 'vbhn',
        baseDocType: 'nghi_dinh',
        issuedDate: '2024-01-01',
      },
    ],
    { evaluationDate: '2025-06-01' }
  );
  assert.equal(vbhnNdVsTt.winner.id, 'vbhn-nd');
  assert.equal(vbhnNdVsTt.excluded[0].decidingCriterion, 'hierarchyRank');

  // VBHN hợp nhất Thông tư (bậc 50) thua Nghị định gốc (bậc 70)
  const vbhnTtVsNd = resolveLegalConflicts(
    [
      {
        id: 'vbhn-tt',
        lawId: '09/VBHN-BTNMT',
        docType: 'vbhn',
        baseDocType: 'thong_tu',
        issuedDate: '2026-01-01',
      },
      {
        id: 'nd-goc',
        lawId: '08/2022/NĐ-CP',
        docType: 'nghi_dinh',
        issuedDate: '2022-01-10',
      },
    ],
    { evaluationDate: '2026-06-01' }
  );
  assert.equal(vbhnTtVsNd.winner.id, 'nd-goc');
  assert.equal(vbhnTtVsNd.excluded[0].decidingCriterion, 'hierarchyRank');
});

test('T5-02: evaluateClassification gắn conflictResolution ở chế độ chú thích mà không đổi kết luận phân loại', () => {
  const { evaluateClassification } = require('../services/classification-service');

  // Ca 1: Hai rule cùng nhóm, khác ngày hiệu lực
  const sameLevelCatalog = {
    che_bien_go: {
      code: 'che_bien_go',
      name: 'Chế biến gỗ',
      unit: 'm3/năm',
      verificationStatus: 'VERIFIED',
      t: [
        {
          id: 'tier-nd-cu',
          min: 0,
          projectGroup: 'III',
          hs: 'GPMT',
          tq: 'cap_so',
          docType: 'nghi_dinh',
          lawId: '08/2022/NĐ-CP',
          effectiveFrom: '2022-01-10',
          verificationStatus: 'VERIFIED',
        },
        {
          id: 'tier-nd-moi',
          min: 0,
          projectGroup: 'III',
          hs: 'GPMT',
          tq: 'cap_so',
          docType: 'nghi_dinh',
          lawId: '05/2025/NĐ-CP',
          effectiveFrom: '2025-01-06',
          verificationStatus: 'VERIFIED',
        },
      ],
    },
  };
  const sameLevelRes = evaluateClassification(
    { nganh: 'che_bien_go', capacity: 5000, evaluationDate: '2026-03-01' },
    { catalog: sameLevelCatalog, ruleSource: 'DATABASE' }
  );
  assert.equal(sameLevelRes.nhom, 'III');
  assert.equal(sameLevelRes.hs, 'DKMT');
  assert.equal(sameLevelRes.conflictResolution.conflictDetected, true);
  assert.equal(sameLevelRes.conflictResolution.winnerRuleId, 'tier-nd-moi');
  assert.equal(sameLevelRes.conflictResolution.decidingCriterion, 'newerIssuedDate');

  // Ca 2: Hai rule khác cấp (Luật vs Thông tư)
  const diffLevelCatalog = {
    che_bien_go: {
      code: 'che_bien_go',
      name: 'Chế biến gỗ',
      unit: 'm3/năm',
      verificationStatus: 'VERIFIED',
      t: [
        {
          id: 'tier-tt',
          min: 0,
          projectGroup: 'IV',
          hs: 'DKMT',
          tq: 'cap_xa',
          docType: 'thong_tu',
          lawId: '02/2022/TT-BTNMT',
          effectiveFrom: '2022-01-10',
          verificationStatus: 'VERIFIED',
        },
        {
          id: 'tier-luat',
          min: 0,
          projectGroup: 'III',
          hs: 'GPMT',
          tq: 'cap_so',
          docType: 'luat',
          lawId: '72/2020/QH14',
          effectiveFrom: '2022-01-01',
          verificationStatus: 'VERIFIED',
        },
      ],
    },
  };
  const diffLevelRes = evaluateClassification(
    { nganh: 'che_bien_go', capacity: 5000, evaluationDate: '2026-03-01' },
    { catalog: diffLevelCatalog, ruleSource: 'DATABASE' }
  );
  assert.equal(diffLevelRes.conflictResolution.conflictDetected, true);
  assert.equal(diffLevelRes.conflictResolution.winnerRuleId, 'tier-luat');
  assert.equal(diffLevelRes.conflictResolution.decidingCriterion, 'hierarchyRank');
});
