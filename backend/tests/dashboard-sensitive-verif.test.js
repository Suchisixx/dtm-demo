const test = require('node:test');
const assert = require('node:assert/strict');

const { getDashboardStats } = require('../services/dashboard-service');

function buildDashboardMockDb({ includeSensitiveVerification = true } = {}) {
  const queries = [];
  return {
    queries,
    db: {
      async query(sql) {
        queries.push(sql);
        if (sql.includes('FROM industries')) {
          return {
            rows: [
              {
                code: 'che_bien_go',
                name: 'Chế biến gỗ',
                display_name: 'Chế biến gỗ',
                aliases: [],
                capacity_label: 'Công suất',
                unit: 'm3/năm',
                note: '',
                audit_note: '',
                process_stages_meta: null,
                verification_status: 'VERIFIED',
                publication_status: 'PUBLISHED',
                rule_version: '2026.2-test',
              },
            ],
          };
        }
        if (sql.includes('FROM classification_thresholds')) {
          return {
            rows: [
              {
                id: 1,
                industry_code: 'che_bien_go',
                process_stage: '',
                min_value: 0,
                max_value: null,
                operator: '>=',
                unit: 'm3/năm',
                capacity_scale: 'nho',
                project_group: 'III',
                legal_doc_required: 'GPMT',
                tq: 'cap_xa',
                historical_tq: null,
                phu_luc: 'Phụ lục V',
                legal_ref: 'NĐ 08/2022',
                law_id: '08-2022-ND-CP',
                effective_from: null,
                effective_to: null,
                verification_status: 'VERIFIED',
                publication_status: 'PUBLISHED',
                tier_order: 1,
                rule_version: '2026.2-test',
                source_ref: 'NĐ 08/2022',
                approved_by: 1,
                approved_at: '2026-01-01T00:00:00.000Z',
                is_active_version: true,
                superseded_at: null,
              },
            ],
          };
        }
        if (sql.includes('FROM projects')) {
          return {
            rows: [
              {
                id: 101,
                user_id: 1,
                name: 'Dự án test nhạy cảm',
                form_data: { nganh: 'che_bien_go', capacity: 5000, bao_ton: true },
                checklist_state: {},
                classification_result: {},
                latitude: null,
                longitude: null,
                user_name: 'Admin',
                sample_count: 0,
                created_at: '2026-01-10T00:00:00.000Z',
              },
            ],
          };
        }
        if (sql.includes('FROM project_sensitive_verifications')) {
          return {
            rows: includeSensitiveVerification
              ? [
                  {
                    project_id: 101,
                    declared_flags: { bao_ton: true },
                    declared_details: {},
                    evidence_ref: 'QĐ-123',
                    verification_status: 'da_xac_minh',
                    verified_by: 1,
                  },
                ]
              : [],
          };
        }
        return { rows: [] };
      },
    },
  };
}

test('Dashboard: loadSensitiveVerifMap truy van project_sensitive_verifications dung instance db va nang ket luan chinh thuc', async () => {
  const withVerif = buildDashboardMockDb({ includeSensitiveVerification: true });
  const withoutVerif = buildDashboardMockDb({ includeSensitiveVerification: false });

  const statsWithVerif = await getDashboardStats({ userId: 1, isAdmin: true, db: withVerif.db });
  const statsWithoutVerif = await getDashboardStats({
    userId: 1,
    isAdmin: true,
    db: withoutVerif.db,
  });

  assert.ok(
    withVerif.queries.some((sql) => sql.includes('FROM project_sensitive_verifications')),
    'Phải truy vấn project_sensitive_verifications bằng tham số db được truyền'
  );
  assert.equal(statsWithVerif.kpis.totalProjects, 1);
  assert.equal(
    statsWithoutVerif.projectHealthList[0].conclusion_status,
    'NEEDS_LEGAL_VERIFICATION'
  );
  assert.equal(statsWithoutVerif.projectHealthList[0].is_official_conclusion, false);

  assert.equal(statsWithVerif.projectHealthList[0].conclusion_status, 'VERIFIED');
  assert.equal(statsWithVerif.projectHealthList[0].is_official_conclusion, true);
  assert.equal(statsWithVerif.projectHealthList[0].nhom, 'Nhóm II');
});
