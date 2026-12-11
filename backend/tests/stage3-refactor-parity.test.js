const test = require('node:test');
const assert = require('node:assert/strict');
const golden = require('./fixtures/stage3-golden-master.json');

const cs = require('../services/classification-service');
const rr = require('../services/rule-repository');
const mr = require('../services/moderation-repository');

test('Snapshot exports: rule-repository, moderation-repository va classification-service giu nguyen danh sach va kieu export', () => {
  assert.deepEqual(
    Object.keys(rr)
      .sort()
      .map((k) => [k, typeof rr[k]]),
    golden.exports.ruleRepository
  );
  assert.deepEqual(
    Object.keys(mr)
      .sort()
      .map((k) => [k, typeof mr[k]]),
    golden.exports.moderationRepository
  );
  assert.deepEqual(
    Object.keys(cs)
      .sort()
      .map((k) => [k, typeof cs[k]]),
    golden.exports.classificationService
  );
});

function normalizeClassificationOutput(item) {
  if (!item || typeof item !== 'object') return item;
  const copy = { ...item };
  if ('retrievedAt' in copy && copy.retrievedAt) copy.retrievedAt = '<TIMESTAMP>';
  delete copy.conflictResolution;
  return copy;
}

test('Golden master: classification-service va rule-repository giu nguyen JSON ket qua sau khi tach module', () => {
  const actualSamples = golden.inputs.map((input) =>
    normalizeClassificationOutput(cs.evaluateClassification(input))
  );
  const expectedSamples = golden.classificationSamples.map(normalizeClassificationOutput);
  assert.deepEqual(actualSamples, expectedSamples);

  const historicalCatalog = {
    thuc_pham: {
      ...cs.IND_DB.thuc_pham,
      t: [
        {
          min: 0,
          hs: 'DKMT',
          tq: 'cap_xa',
          historicalTq: 'cap_huyen',
          effectiveFrom: '2022-01-10',
          effectiveTo: null,
          verificationStatus: 'VERIFIED',
          publicationStatus: 'PUBLISHED',
        },
      ],
    },
  };
  const actualPre2025 = normalizeClassificationOutput(
    cs.evaluateClassification(
      { nganh: 'thuc_pham', capacity: 50, evaluationDate: '2025-05-01' },
      { catalog: historicalCatalog, ruleSource: 'DATABASE', allowVerified: true }
    )
  );
  const actualPost2025 = normalizeClassificationOutput(
    cs.evaluateClassification(
      { nganh: 'thuc_pham', capacity: 50, evaluationDate: '2026-03-01' },
      { catalog: historicalCatalog, ruleSource: 'DATABASE', allowVerified: true }
    )
  );
  assert.deepEqual(
    actualPre2025,
    normalizeClassificationOutput(golden.historicalBoundarySamples.pre2025)
  );
  assert.deepEqual(
    actualPost2025,
    normalizeClassificationOutput(golden.historicalBoundarySamples.post2025)
  );

  const actualHelpers = {
    activeDraft: rr.isActivePublicationStatus('DRAFT'),
    activePublished: rr.isActivePublicationStatus('da_cong_bo'),
    dateOnly: rr.formatDateOnly('2026-03-01T10:20:00Z'),
    validQcvn: rr.validateQcvnParameters([{ key: 'pH', ten: 'pH', loai: 'range', min: 6, max: 9 }]),
    vnStatus: rr.toVietnameseModerationStatus('APPROVED'),
    vnLabel: rr.getVietnameseStatusLabel('cho_duyet'),
    agency: rr.inferIssuingAgency('49/VBHN-BNNMT'),
  };
  assert.deepEqual(actualHelpers, golden.ruleRepoHelpers);
});
