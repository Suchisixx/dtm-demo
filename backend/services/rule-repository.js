// Kho dữ liệu quản lý lược đồ, nạp dữ liệu nền an toàn (bảo toàn bản ghi đã xác minh)
// và truy xuất quy tắc thực thi từ PostgreSQL (loại bỏ các bản ghi nháp, chờ duyệt, trích xuất thô, từ chối hoặc lưu trữ).

const {
  defaultDb,
  EXCLUDED_PUBLICATION_STATUSES,
  isActivePublicationStatus,
  isVerifiedStatusValue,
  isVietnamesePhysicalSchema,
  parseJsonSafe,
  formatDateOnly,
  slugifyId,
  stripInternalVerificationTags,
  sanitizeQcvnThamSo,
  toDbVerificationStatus,
  toCanonicalVerificationStatus,
  toDbPublicationStatus,
  toCanonicalPublicationStatus,
  toDbScale,
  toCanonicalScale,
  toDbQcvnStatus,
  toCanonicalQcvnStatus,
  toDbImpactStatus,
  toCanonicalImpactStatus,
  toDbCandidateStatus,
  toCanonicalCandidateStatus,
  toDbSeverity,
  toCanonicalSeverity,
  toDbProcessStage,
  toCanonicalProcessStage,
} = require('./repository-shared');
const { getCachedRuleValue, setCachedRuleValue, invalidateRuleCache } = require('./rule-cache');

/**
 * Migration bổ sung cho hệ thống phân loại, không dùng TRUNCATE và không làm mất dữ liệu cũ
 */
async function ensureClassificationSchema(client) {
  if (await isVietnamesePhysicalSchema(client)) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS industries (
      code VARCHAR(50) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      risk_level VARCHAR(20),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS legal_appendices (
      id VARCHAR(100) PRIMARY KEY,
      law_id VARCHAR(100) REFERENCES laws(id) ON DELETE SET NULL,
      appendix_name VARCHAR(255),
      item_number VARCHAR(50),
      content_summary TEXT
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS classification_thresholds (
      id SERIAL PRIMARY KEY,
      industry_code VARCHAR(50) REFERENCES industries(code) ON DELETE CASCADE,
      min_value DECIMAL(15,2) NOT NULL,
      max_value DECIMAL(15,2),
      unit VARCHAR(50),
      project_group VARCHAR(10),
      legal_doc_required VARCHAR(20),
      appendix_id VARCHAR(100) REFERENCES legal_appendices(id) ON DELETE SET NULL
    );
  `);

  await client.query(`
    ALTER TABLE industries
      ADD COLUMN IF NOT EXISTS display_name VARCHAR(255),
      ADD COLUMN IF NOT EXISTS aliases JSONB DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS capacity_label TEXT,
      ADD COLUMN IF NOT EXISTS unit VARCHAR(100),
      ADD COLUMN IF NOT EXISTS note TEXT,
      ADD COLUMN IF NOT EXISTS audit_note TEXT,
      ADD COLUMN IF NOT EXISTS process_stages_meta JSONB,
      ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'NEEDS_LEGAL_VERIFICATION',
      ADD COLUMN IF NOT EXISTS publication_status VARCHAR(30) DEFAULT 'PUBLISHED',
      ADD COLUMN IF NOT EXISTS rule_version VARCHAR(50) DEFAULT '2026.2-audit',
      ADD COLUMN IF NOT EXISTS source_document TEXT,
      ADD COLUMN IF NOT EXISTS verified_by VARCHAR(100),
      ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  `);

  await client.query(`
    ALTER TABLE classification_thresholds
      ADD COLUMN IF NOT EXISTS process_stage VARCHAR(100) DEFAULT '',
      ADD COLUMN IF NOT EXISTS operator VARCHAR(10) DEFAULT '>=',
      ADD COLUMN IF NOT EXISTS capacity_scale VARCHAR(20),
      ADD COLUMN IF NOT EXISTS tq VARCHAR(30),
      ADD COLUMN IF NOT EXISTS historical_tq VARCHAR(30),
      ADD COLUMN IF NOT EXISTS phu_luc VARCHAR(255),
      ADD COLUMN IF NOT EXISTS legal_ref TEXT,
      ADD COLUMN IF NOT EXISTS law_id VARCHAR(100),
      ADD COLUMN IF NOT EXISTS effective_from DATE,
      ADD COLUMN IF NOT EXISTS effective_to DATE,
      ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'NEEDS_LEGAL_VERIFICATION',
      ADD COLUMN IF NOT EXISTS publication_status VARCHAR(30) DEFAULT 'PUBLISHED',
      ADD COLUMN IF NOT EXISTS tier_order INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS rule_version VARCHAR(50) DEFAULT '2026.2-audit',
      ADD COLUMN IF NOT EXISTS source_ref TEXT,
      ADD COLUMN IF NOT EXISTS approved_by VARCHAR(100),
      ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS is_active_version BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS superseded_at DATE,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  `);
}

/**
 * Migration bổ sung cho bảng qcvns và qcvn_samples
 */
async function ensureQcvnSchema(client) {
  if (await isVietnamesePhysicalSchema(client)) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS qcvns (
      id VARCHAR(100) PRIMARY KEY,
      ten VARCHAR(255) NOT NULL,
      ap_dung TEXT,
      tham_so JSONB NOT NULL
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS qcvn_samples (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      type VARCHAR(100) NOT NULL,
      sub_type VARCHAR(100) NOT NULL,
      values JSONB NOT NULL,
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      trang_thai_tong_quat VARCHAR(40),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    ALTER TABLE qcvns
      ADD COLUMN IF NOT EXISTS standard_code VARCHAR(100),
      ADD COLUMN IF NOT EXISTS standard_version VARCHAR(50),
      ADD COLUMN IF NOT EXISTS status VARCHAR(50),
      ADD COLUMN IF NOT EXISTS source_type VARCHAR(50),
      ADD COLUMN IF NOT EXISTS column_code VARCHAR(30),
      ADD COLUMN IF NOT EXISTS flow_range VARCHAR(50),
      ADD COLUMN IF NOT EXISTS effective_from DATE,
      ADD COLUMN IF NOT EXISTS effective_to DATE,
      ADD COLUMN IF NOT EXISTS mandatory_for_all_from DATE,
      ADD COLUMN IF NOT EXISTS replaces JSONB,
      ADD COLUMN IF NOT EXISTS transition_rules JSONB,
      ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'NEEDS_LEGAL_VERIFICATION',
      ADD COLUMN IF NOT EXISTS publication_status VARCHAR(30) DEFAULT 'PUBLISHED',
      ADD COLUMN IF NOT EXISTS source_document TEXT,
      ADD COLUMN IF NOT EXISTS rule_version VARCHAR(50) DEFAULT '2026.2-audit',
      ADD COLUMN IF NOT EXISTS verified_by VARCHAR(100),
      ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS published_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  `);

  await client.query(`
    ALTER TABLE qcvn_samples
      ALTER COLUMN trang_thai_tong_quat TYPE VARCHAR(40);
  `);

  await client.query(`
    ALTER TABLE qcvn_samples
      ADD COLUMN IF NOT EXISTS overall_status VARCHAR(40),
      ADD COLUMN IF NOT EXISTS evaluation_details JSONB,
      ADD COLUMN IF NOT EXISTS evaluated_rule_version VARCHAR(50),
      ADD COLUMN IF NOT EXISTS evaluated_verification_status VARCHAR(50);
  `);
}

function inferQcvnMetadata(id, qcvn) {
  let standardCode = qcvn.standardCode || null;
  let standardVersion = qcvn.standardVersion || null;
  let sourceType = qcvn.sourceType || null;
  let columnCode = qcvn.columnCode || null;
  let flowRange = qcvn.flowRange || null;

  if (!sourceType) {
    if (id.startsWith('qcvn40_')) sourceType = 'nuoc_thai_cn';
    else if (id.startsWith('qcvn14_')) sourceType = 'nuoc_thai_sh';
    else if (id.startsWith('qcvn08_')) sourceType = 'nuoc_mat';
    else if (id.startsWith('qcvn09')) sourceType = 'nuoc_ngam';
    else if (id.startsWith('qcvn05_')) sourceType = 'khong_khi';
    else if (id.startsWith('qcvn19_')) sourceType = 'khi_thai';
    else if (id.startsWith('qcvn03_')) sourceType = 'dat';
  }

  if (!standardCode && qcvn.ten) {
    const codeMatch = String(qcvn.ten).match(/QCVN\s+[0-9A-Za-z\-]+:[0-9]{4}\/[A-ZĐ]+/i);
    if (codeMatch) standardCode = codeMatch[0];
  }
  if (!standardVersion && standardCode) {
    const verMatch = standardCode.match(/:([0-9]{4})/);
    if (verMatch) standardVersion = verMatch[1];
  }
  if (!columnCode) {
    if (/_a(?:_|$)/.test(id)) columnCode = 'A';
    else if (/_b(?:_|$)/.test(id)) columnCode = 'B';
    else if (/_c(?:_|$)/.test(id)) columnCode = 'C';
    else if (/_d(?:_|$)/.test(id)) columnCode = 'D';
    else if (/_a1$/.test(id)) columnCode = 'A1';
    else if (/_a2$/.test(id)) columnCode = 'A2';
    else if (/_b1$/.test(id)) columnCode = 'B1';
    else if (/_b2$/.test(id)) columnCode = 'B2';
  }
  if (!flowRange) {
    if (id.endsWith('_f1')) flowRange = 'F <= 50 m³/ngày (Lịch sử F1)';
    else if (id.endsWith('_low')) flowRange = 'F <= 2.000 m³/ngày';
    else if (id.endsWith('_high')) flowRange = 'F > 2.000 m³/ngày';
  }

  return {
    standardCode,
    standardVersion,
    status: qcvn.status || 'current',
    sourceType,
    columnCode,
    flowRange,
    effectiveFrom: qcvn.effectiveFrom || null,
    effectiveTo: qcvn.effectiveTo || null,
    mandatoryForAllFrom: qcvn.mandatoryForAllFrom || null,
    replaces: qcvn.replaces || null,
    transitionRules: qcvn.transitionRules || null,
    verificationStatus:
      qcvn.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'NEEDS_LEGAL_VERIFICATION',
    sourceDocument: qcvn.ap_dung || null,
  };
}

/**
 * Nạp dữ liệu nền danh mục QCVN an toàn (idempotent):
 * - Không bao giờ chạy TRUNCATE.
 * - Không ghi đè bản ghi đã xác minh (VERIFIED / da_xac_minh), đã có verified_by hoặc không còn ở trạng thái công bố; chỉ bổ sung siêu dữ liệu còn thiếu cho bản ghi chưa duyệt.
 */
async function seedQcvnCatalog(
  client,
  { qcvnData = {}, ruleVersion = '2026.2-audit', force = false, defaultVerified = false } = {}
) {
  await ensureQcvnSchema(client);

  let inserted = 0;
  let enriched = 0;
  let skippedVerified = 0;

  for (const id of Object.keys(qcvnData)) {
    const qcvn = qcvnData[id];
    const meta = inferQcvnMetadata(id, qcvn);
    if (defaultVerified && meta.verificationStatus !== 'VERIFIED') {
      meta.verificationStatus = 'VERIFIED';
    }
    const checkRes = await client.query(
      'SELECT id, standard_code, verification_status, publication_status, verified_by FROM qcvns WHERE id = $1',
      [id]
    );

    if (checkRes.rowCount === 0) {
      await client.query(
        `INSERT INTO qcvns (
          id, ten, ap_dung, tham_so,
          standard_code, standard_version, status, source_type, column_code, flow_range,
          effective_from, effective_to, mandatory_for_all_from, replaces, transition_rules,
          verification_status, publication_status, source_document, rule_version, published_at, updated_at
        ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15,
          $16, $17, $18, $19, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )`,
        [
          id,
          qcvn.ten,
          qcvn.ap_dung || null,
          JSON.stringify(qcvn.tham_so || []),
          meta.standardCode,
          meta.standardVersion,
          toDbQcvnStatus(meta.status),
          meta.sourceType,
          meta.columnCode,
          meta.flowRange,
          meta.effectiveFrom,
          meta.effectiveTo,
          meta.mandatoryForAllFrom,
          meta.replaces ? JSON.stringify(meta.replaces) : null,
          meta.transitionRules ? JSON.stringify(meta.transitionRules) : null,
          toDbVerificationStatus(meta.verificationStatus),
          toDbPublicationStatus('PUBLISHED'),
          meta.sourceDocument,
          ruleVersion,
        ]
      );
      inserted++;
      continue;
    }

    const existing = checkRes.rows[0];
    const isLocked =
      isVerifiedStatusValue(existing.verification_status) ||
      Boolean(existing.verified_by) ||
      !isActivePublicationStatus(existing.publication_status);

    if (isLocked) {
      skippedVerified++;
      continue;
    }

    // Chỉ bổ sung siêu dữ liệu bị thiếu từ lược đồ cũ (standard_code IS NULL) hoặc khi có cờ force (vẫn bảo toàn bản đã xác minh)
    if (force || !existing.standard_code) {
      await client.query(
        `UPDATE qcvns
         SET ten = COALESCE(NULLIF($1, ''), ten),
             ap_dung = COALESCE($2, ap_dung),
             tham_so = CASE WHEN $3::boolean THEN $4::jsonb ELSE tham_so END,
             standard_code = COALESCE($5, standard_code),
             standard_version = COALESCE($6, standard_version),
             status = COALESCE($7, status),
             source_type = COALESCE($8, source_type),
             column_code = COALESCE($9, column_code),
             flow_range = COALESCE($10, flow_range),
             effective_from = COALESCE($11, effective_from),
             effective_to = COALESCE($12, effective_to),
             mandatory_for_all_from = COALESCE($13, mandatory_for_all_from),
             replaces = COALESCE($14::jsonb, replaces),
             transition_rules = COALESCE($15::jsonb, transition_rules),
             verification_status = COALESCE(verification_status, $16),
             source_document = COALESCE($17, source_document),
             rule_version = COALESCE($18, rule_version),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $19`,
        [
          qcvn.ten,
          qcvn.ap_dung || null,
          force,
          JSON.stringify(qcvn.tham_so || []),
          meta.standardCode,
          meta.standardVersion,
          meta.status,
          meta.sourceType,
          meta.columnCode,
          meta.flowRange,
          meta.effectiveFrom,
          meta.effectiveTo,
          meta.mandatoryForAllFrom,
          meta.replaces ? JSON.stringify(meta.replaces) : null,
          meta.transitionRules ? JSON.stringify(meta.transitionRules) : null,
          meta.verificationStatus,
          meta.sourceDocument,
          ruleVersion,
          id,
        ]
      );
      enriched++;
    }
  }

  invalidateRuleCache();
  return { inserted, enriched, skippedVerified };
}

/**
 * Nạp dữ liệu nền danh mục ngành nghề và toàn bộ ngưỡng công suất (bao gồm industry.t và industry.processRules).
 * Không chạy TRUNCATE, không ghi đè bản ghi VERIFIED / có approved_by.
 */
async function seedClassificationCatalog(
  client,
  {
    indDb = {},
    industryMeta = {},
    ruleVersion = '2026.2-audit',
    force = false,
    defaultVerified = false,
  } = {}
) {
  await ensureClassificationSchema(client);

  const lawsRes = await client.query('SELECT id FROM laws');
  const existingLawIds = new Set(lawsRes.rows.map((r) => r.id));

  let industriesInserted = 0;
  let industriesEnriched = 0;
  let thresholdsInserted = 0;
  let skippedVerified = 0;

  for (const code of Object.keys(indDb)) {
    const industry = indDb[code];
    const meta = industryMeta[code] || {};
    const displayName = meta.name || industry.lbl.replace(/\s*\(.*\)\s*$/, '').trim() || code;
    const unitMatch = industry.lbl ? industry.lbl.match(/\((.*)\)/) : null;
    const unit = unitMatch ? unitMatch[1] : '';
    const processStagesMeta = Array.isArray(meta.processStages)
      ? JSON.stringify(
          meta.processStages.map((st) => ({ ...st, key: toDbProcessStage(st.key) || st.key }))
        )
      : null;
    const indVerification =
      industry.verificationStatus === 'VERIFIED' || defaultVerified
        ? 'VERIFIED'
        : 'NEEDS_LEGAL_VERIFICATION';

    const unaccented = String(displayName || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
    const aliasesList = Array.from(
      new Set([code, unaccented, ...unaccented.split(/[^a-z0-9]+/).filter((w) => w.length > 2)])
    );
    const aliasesJson = JSON.stringify(aliasesList);

    const existingIndRes = await client.query(
      'SELECT code, display_name, aliases, verification_status, publication_status FROM industries WHERE code = $1',
      [code]
    );

    if (existingIndRes.rowCount === 0) {
      await client.query(
        `INSERT INTO industries (
          code, name, risk_level, display_name, aliases, capacity_label, unit, note, audit_note,
          process_stages_meta, verification_status, publication_status, rule_version, updated_at
        ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13, CURRENT_TIMESTAMP)`,
        [
          code,
          displayName,
          toDbSeverity('medium'),
          displayName,
          aliasesJson,
          industry.lbl || '',
          unit,
          industry.note || null,
          industry.auditNote || null,
          processStagesMeta,
          toDbVerificationStatus(indVerification),
          toDbPublicationStatus('PUBLISHED'),
          ruleVersion,
        ]
      );
      industriesInserted++;
    } else {
      const existingInd = existingIndRes.rows[0];
      const indLocked =
        isVerifiedStatusValue(existingInd.verification_status) ||
        !isActivePublicationStatus(existingInd.publication_status);

      if (!indLocked && (force || !existingInd.display_name || !existingInd.aliases)) {
        await client.query(
          `UPDATE industries
           SET name = COALESCE($1, name),
               display_name = COALESCE($1, display_name),
               aliases = COALESCE(aliases, $2::jsonb),
               capacity_label = COALESCE($3, capacity_label),
               unit = COALESCE($4, unit),
               note = COALESCE($5, note),
               audit_note = COALESCE($6, audit_note),
               process_stages_meta = COALESCE($7::jsonb, process_stages_meta),
               rule_version = COALESCE($8, rule_version),
               updated_at = CURRENT_TIMESTAMP
           WHERE code = $9`,
          [
            displayName,
            aliasesJson,
            industry.lbl || '',
            unit,
            industry.note || null,
            industry.auditNote || null,
            processStagesMeta,
            ruleVersion,
            code,
          ]
        );
        industriesEnriched++;
      }
    }

    // Chuẩn bị danh sách bucket: '' (tiers mặc định) và từng key trong processRules
    const buckets = [];
    if (Array.isArray(industry.t) && industry.t.length > 0) {
      buckets.push({ processStage: '', tiers: industry.t });
    }
    if (industry.processRules && typeof industry.processRules === 'object') {
      for (const [stageKey, stageTiers] of Object.entries(industry.processRules)) {
        if (Array.isArray(stageTiers) && stageTiers.length > 0) {
          buckets.push({ processStage: stageKey, tiers: stageTiers });
        }
      }
    }

    for (const bucket of buckets) {
      const stage = bucket.processStage;
      const dbStage = stage ? toDbProcessStage(stage) || stage : '';
      const existingTiersRes = await client.query(
        `SELECT id, tq, verification_status, publication_status, approved_by
         FROM classification_thresholds
         WHERE industry_code = $1 AND COALESCE(process_stage, '') IN ($2, $3)`,
        [code, stage, dbStage]
      );

      const hasLockedRow = existingTiersRes.rows.some(
        (r) =>
          isVerifiedStatusValue(r.verification_status) ||
          Boolean(r.approved_by) ||
          !isActivePublicationStatus(r.publication_status)
      );

      if (hasLockedRow) {
        skippedVerified++;
        continue;
      }

      const needsLegacyUpgrade =
        existingTiersRes.rowCount > 0 && existingTiersRes.rows.every((r) => !r.tq);

      if (existingTiersRes.rowCount > 0 && !force && !needsLegacyUpgrade) {
        continue;
      }

      if (existingTiersRes.rowCount > 0 && (force || needsLegacyUpgrade)) {
        // Chỉ xóa các dòng chưa xác minh của đúng nhóm ngưỡng đang nâng cấp hoặc chạy lại với cờ force (không TRUNCATE toàn bảng)
        await client.query(
          `DELETE FROM classification_thresholds
           WHERE industry_code = $1
             AND COALESCE(process_stage, '') IN ($2, $3)
             AND COALESCE(verification_status, 'can_xac_minh_phap_ly') NOT IN ('VERIFIED', 'da_xac_minh')
             AND approved_by IS NULL`,
          [code, stage, dbStage]
        );
      }

      for (let i = 0; i < bucket.tiers.length; i++) {
        const tier = bucket.tiers[i];
        const stageSlug = stage || 'default';
        const appendixId = `app_${code}_${stageSlug}_${i}`;
        const plParts = (tier.phu_luc || '').split(',');
        const appendixName = plParts[0] ? plParts[0].trim() : 'Phụ lục chưa rõ';
        const itemNumber = plParts.slice(1).join(',').trim();

        let candidateLawId = null;
        if (tier.ref) {
          if (tier.ref.includes('08/2022')) candidateLawId = 'nd_08_2022';
          else if (tier.ref.includes('2020')) candidateLawId = 'luat_bvmt_2020';
          else if (tier.ref.includes('49/2026')) candidateLawId = 'vbhn_49_2026';
        }
        const safeLawId =
          candidateLawId && existingLawIds.has(candidateLawId) ? candidateLawId : null;

        if (await isVietnamesePhysicalSchema(client)) {
          await client.query(
            `INSERT INTO phu_luc_phap_ly (ma_plpl, ma_luat, ten_phu_luc, so_muc, tom_tat_noi_dung)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (ma_plpl) DO UPDATE SET
               ma_luat = COALESCE(EXCLUDED.ma_luat, phu_luc_phap_ly.ma_luat),
               ten_phu_luc = EXCLUDED.ten_phu_luc,
               so_muc = EXCLUDED.so_muc,
               tom_tat_noi_dung = EXCLUDED.tom_tat_noi_dung`,
            [
              appendixId,
              safeLawId,
              appendixName,
              itemNumber,
              `Ngưỡng phân loại ${displayName} (${stageSlug}): ${tier.verificationStatus || 'NEEDS_LEGAL_VERIFICATION'}`,
            ]
          );
        } else {
          await client.query(
            `INSERT INTO legal_appendices (id, law_id, appendix_name, item_number, content_summary)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (id) DO UPDATE SET
               law_id = COALESCE(EXCLUDED.law_id, legal_appendices.law_id),
               appendix_name = EXCLUDED.appendix_name,
               item_number = EXCLUDED.item_number,
               content_summary = EXCLUDED.content_summary`,
            [
              appendixId,
              safeLawId,
              appendixName,
              itemNumber,
              `Ngưỡng phân loại ${displayName} (${stageSlug}): ${tier.verificationStatus || 'NEEDS_LEGAL_VERIFICATION'}`,
            ]
          );
        }

        const maxValue = i > 0 ? bucket.tiers[i - 1].min : null;
        const projectGroup =
          tier.projectGroup ||
          (tier.hs === 'DTM' && tier.tq === 'cap_bo'
            ? 'Nhóm I'
            : tier.hs === 'DTM'
              ? 'Nhóm II'
              : tier.hs === 'GPMT'
                ? 'Nhóm III'
                : 'Nhóm IV');

        await client.query(
          `INSERT INTO classification_thresholds (
            industry_code, process_stage, min_value, max_value, operator, unit,
            capacity_scale, project_group, legal_doc_required, tq, historical_tq,
            phu_luc, legal_ref, law_id, effective_from, effective_to,
            verification_status, publication_status, tier_order, rule_version, source_ref, appendix_id
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11,
            $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21, $22
          )`,
          [
            code,
            dbStage,
            tier.min,
            maxValue,
            tier.operator || '>=',
            unit,
            tier.capacityScale ? toDbScale(tier.capacityScale) : null,
            projectGroup,
            tier.hs,
            tier.tq,
            tier.historicalTq || null,
            tier.phu_luc || null,
            tier.ref || null,
            safeLawId,
            tier.effectiveFrom || null,
            tier.effectiveTo || null,
            toDbVerificationStatus(
              tier.verificationStatus === 'VERIFIED' || defaultVerified
                ? 'VERIFIED'
                : 'NEEDS_LEGAL_VERIFICATION'
            ),
            toDbPublicationStatus('PUBLISHED'),
            i,
            ruleVersion,
            tier.ref || null,
            appendixId,
          ]
        );
        thresholdsInserted++;
      }
    }
  }

  invalidateRuleCache();
  return { industriesInserted, industriesEnriched, thresholdsInserted, skippedVerified };
}

/**
 * Nạp danh mục ngành nghề và ngưỡng phân loại thực thi từ PostgreSQL.
 * Loại bỏ các bản ghi chưa công bố hợp lệ (ban_nhap, cho_duyet, da_trich_xuat, tho, tu_choi, luu_tru) và phiên bản cũ (is_active_version = false).
 * Nếu DB lỗi hoặc rỗng -> trả ruleSource: 'FALLBACK_UNVERIFIED'.
 */
async function loadClassificationCatalog({ db = defaultDb } = {}) {
  const cached = getCachedRuleValue(db, 'loadClassificationCatalog');
  if (cached) return cached;

  try {
    const indRes = await db.query(
      `SELECT code, name, display_name, aliases, capacity_label, unit, note, audit_note,
              process_stages_meta, verification_status, publication_status, rule_version
       FROM industries
       ORDER BY code`
    );

    const thrRes = await db.query(
      `SELECT id, industry_code, process_stage, min_value, max_value, operator, unit,
              capacity_scale, project_group, legal_doc_required, tq, historical_tq,
              phu_luc, legal_ref, law_id, effective_from, effective_to,
              verification_status, publication_status, tier_order, rule_version, source_ref, approved_by, approved_at,
              is_active_version, superseded_at
       FROM classification_thresholds
       ORDER BY industry_code, COALESCE(process_stage, ''), tier_order ASC, min_value DESC`
    );

    if (!indRes || !Array.isArray(indRes.rows) || indRes.rows.length === 0) {
      return {
        ok: false,
        ruleSource: 'FALLBACK_UNVERIFIED',
        catalog: null,
        error: 'EMPTY_INDUSTRIES_TABLE',
      };
    }

    const catalog = {};
    for (const row of indRes.rows) {
      if (!isActivePublicationStatus(row.publication_status)) continue;
      const rawProcessStagesMeta = parseJsonSafe(row.process_stages_meta, null);
      const processStagesMeta = Array.isArray(rawProcessStagesMeta)
        ? rawProcessStagesMeta.map((st) => ({
            ...st,
            key: toCanonicalProcessStage(st.key) || st.key,
          }))
        : rawProcessStagesMeta;
      catalog[row.code] = {
        code: row.code,
        name: row.display_name || row.name || row.code,
        displayName: row.display_name || row.name || row.code,
        aliases: parseJsonSafe(row.aliases, []),
        lbl:
          row.capacity_label ||
          (row.unit
            ? `${row.display_name || row.name} (${row.unit})`
            : row.display_name || row.name),
        unit: row.unit || '',
        note: row.note || '',
        auditNote: row.audit_note || '',
        processStagesMeta,
        verificationStatus:
          toCanonicalVerificationStatus(row.verification_status) === 'VERIFIED'
            ? 'VERIFIED'
            : 'NEEDS_LEGAL_VERIFICATION',
        ruleVersion: row.rule_version || '2026.2-audit',
        t: [],
        processRules: null,
      };
    }

    const thresholdsByIndustry = new Map();
    for (const tr of thrRes?.rows || []) {
      if (!isActivePublicationStatus(tr.publication_status)) continue;
      if (tr.is_active_version === false) continue;
      if (!catalog[tr.industry_code]) continue;
      if (!thresholdsByIndustry.has(tr.industry_code)) {
        thresholdsByIndustry.set(tr.industry_code, []);
      }
      thresholdsByIndustry.get(tr.industry_code).push(tr);
    }

    for (const [code, rows] of thresholdsByIndustry.entries()) {
      const ind = catalog[code];
      const byStage = new Map();
      for (const r of rows) {
        const stage = r.process_stage
          ? toCanonicalProcessStage(r.process_stage) || r.process_stage
          : '';
        if (!byStage.has(stage)) byStage.set(stage, []);
        byStage.get(stage).push({
          id: r.id,
          min: parseFloat(r.min_value),
          max: r.max_value !== null && r.max_value !== undefined ? parseFloat(r.max_value) : null,
          operator: r.operator || '>=',
          projectGroup: r.project_group,
          capacityScale: r.capacity_scale ? toCanonicalScale(r.capacity_scale) : null,
          hs: r.legal_doc_required,
          tq: r.tq,
          historicalTq: r.historical_tq || null,
          phu_luc: r.phu_luc || '—',
          ref: r.legal_ref || r.source_ref || '',
          lawId: r.law_id || null,
          effectiveFrom: formatDateOnly(r.effective_from),
          effectiveTo: formatDateOnly(r.effective_to),
          verificationStatus:
            toCanonicalVerificationStatus(r.verification_status) === 'VERIFIED'
              ? 'VERIFIED'
              : 'NEEDS_LEGAL_VERIFICATION',
          ruleVersion: r.rule_version || ind.ruleVersion,
          approvedBy: r.approved_by || null,
          approvedAt: r.approved_at || null,
          tierOrder: r.tier_order ?? 0,
        });
      }

      const sortTiers = (arr) =>
        arr.sort((a, b) => {
          if ((a.tierOrder ?? 0) !== (b.tierOrder ?? 0))
            return (a.tierOrder ?? 0) - (b.tierOrder ?? 0);
          return b.min - a.min;
        });

      if (byStage.has('')) {
        ind.t = sortTiers(byStage.get(''));
      }

      const stageKeys = Array.from(byStage.keys()).filter((k) => k !== '');
      if (stageKeys.length > 0) {
        ind.processRules = {};
        for (const sk of stageKeys) {
          ind.processRules[sk] = sortTiers(byStage.get(sk));
        }
      }
    }

    if (Object.keys(catalog).length === 0) {
      return {
        ok: false,
        ruleSource: 'FALLBACK_UNVERIFIED',
        catalog: null,
        error: 'NO_PUBLISHED_INDUSTRIES',
      };
    }

    const resultPayload = { ok: true, ruleSource: 'DATABASE', catalog };
    setCachedRuleValue(db, 'loadClassificationCatalog', resultPayload);
    return resultPayload;
  } catch (error) {
    return {
      ok: false,
      ruleSource: 'FALLBACK_UNVERIFIED',
      catalog: null,
      error: error.message || 'DB_LOAD_FAILED',
    };
  }
}

/**
 * Nạp danh mục QCVN thực thi từ PostgreSQL (đầy đủ siêu dữ liệu hiệu lực và trạng thái xác minh).
 */
async function loadQcvnCatalog({ db = defaultDb } = {}) {
  const cached = getCachedRuleValue(db, 'loadQcvnCatalog');
  if (cached) return cached;

  try {
    const result = await db.query(
      `SELECT id, ten, ap_dung, tham_so,
              standard_code, standard_version, status, source_type, column_code, flow_range,
              effective_from, effective_to, mandatory_for_all_from, replaces, transition_rules,
              verification_status, publication_status, source_document, rule_version,
              verified_by, verified_at, published_at
       FROM qcvns
       ORDER BY id`
    );

    if (!result || !Array.isArray(result.rows) || result.rows.length === 0) {
      return {
        ok: false,
        ruleSource: 'FALLBACK_UNVERIFIED',
        catalog: {},
        error: 'EMPTY_QCVNS_TABLE',
      };
    }

    const catalog = {};
    for (const row of result.rows) {
      if (!isActivePublicationStatus(row.publication_status)) continue;
      catalog[row.id] = {
        id: row.id,
        ten: stripInternalVerificationTags(row.ten),
        ap_dung: stripInternalVerificationTags(row.ap_dung),
        tham_so: sanitizeQcvnThamSo(parseJsonSafe(row.tham_so, [])),
        standardCode: row.standard_code || null,
        standardVersion: row.standard_version || null,
        status: row.status ? toCanonicalQcvnStatus(row.status) : null,
        sourceType: row.source_type || null,
        columnCode: row.column_code || null,
        flowRange: row.flow_range || null,
        effectiveFrom: formatDateOnly(row.effective_from),
        effectiveTo: formatDateOnly(row.effective_to),
        mandatoryForAllFrom: formatDateOnly(row.mandatory_for_all_from),
        replaces: parseJsonSafe(row.replaces, null),
        transitionRules: parseJsonSafe(row.transition_rules, null),
        verificationStatus:
          toCanonicalVerificationStatus(row.verification_status) === 'VERIFIED'
            ? 'VERIFIED'
            : 'NEEDS_LEGAL_VERIFICATION',
        publicationStatus: toCanonicalPublicationStatus(row.publication_status) || 'PUBLISHED',
        sourceDocument: row.source_document
          ? stripInternalVerificationTags(row.source_document)
          : null,
        ruleVersion: row.rule_version || '2026.2-audit',
        verifiedBy: row.verified_by || null,
        verifiedAt: row.verified_at || null,
        publishedAt: row.published_at || null,
      };
    }

    if (Object.keys(catalog).length === 0) {
      return {
        ok: false,
        ruleSource: 'FALLBACK_UNVERIFIED',
        catalog: {},
        error: 'NO_PUBLISHED_QCVNS',
      };
    }

    const resultPayload = { ok: true, ruleSource: 'DATABASE', catalog };
    setCachedRuleValue(db, 'loadQcvnCatalog', resultPayload);
    return resultPayload;
  } catch (error) {
    return {
      ok: false,
      ruleSource: 'FALLBACK_UNVERIFIED',
      catalog: {},
      error: error.message || 'DB_LOAD_FAILED',
    };
  }
}

const projectVerificationRepository = require('./project-verification-repository');
const moderationRepository = require('./moderation-repository');

/**
 * Khởi tạo bảng cảnh báo tác động (law_rule_impacts) và đề xuất quy tắc (rule_candidates) cho cơ chế đồng bộ Crawler.
 */
async function ensureCrawlerSyncSchema(client) {
  if (await isVietnamesePhysicalSchema(client)) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS law_rule_impacts (
      id SERIAL PRIMARY KEY,
      law_id VARCHAR(100) NOT NULL,
      law_title TEXT,
      event_action VARCHAR(50) NOT NULL,
      target_type VARCHAR(40) NOT NULL,
      target_id VARCHAR(150) NOT NULL,
      target_label TEXT,
      severity VARCHAR(20) NOT NULL DEFAULT 'HIGH',
      impact_reason TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      resolved_at TIMESTAMP,
      resolution_note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS rule_candidates (
      id SERIAL PRIMARY KEY,
      law_id VARCHAR(100) NOT NULL,
      law_title TEXT,
      target_type VARCHAR(40) NOT NULL,
      target_code VARCHAR(150) NOT NULL,
      title TEXT,
      proposed_data JSONB NOT NULL DEFAULT '{}'::jsonb,
      diff_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
      extraction_confidence VARCHAR(30) DEFAULT 'LOW',
      source_excerpt TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMP,
      review_note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function listLawRuleImpacts({ status = null, limit = 100, db = defaultDb } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  let res;
  if (status) {
    const canonical = toCanonicalImpactStatus(status);
    const viStatus = toDbImpactStatus(canonical);
    res = await db.query(
      `SELECT * FROM law_rule_impacts WHERE status IN ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`,
      [canonical, viStatus, safeLimit]
    );
  } else {
    res = await db.query(
      `SELECT * FROM law_rule_impacts ORDER BY CASE WHEN status IN ('OPEN', 'dang_mo') THEN 0 ELSE 1 END, created_at DESC, id DESC LIMIT $1`,
      [safeLimit]
    );
  }
  return res.rows.map((row) => ({
    ...row,
    status: toCanonicalImpactStatus(row.status),
    severity: toCanonicalSeverity(row.severity),
  }));
}

async function resolveLawRuleImpact(
  client,
  { impactId, resolvedBy, resolutionNote = null, status = 'da_xu_ly' } = {}
) {
  const numericId = Number(impactId);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_IMPACT_ID');
  const canonicalStatus = ['RESOLVED', 'IGNORED', 'OPEN'].includes(toCanonicalImpactStatus(status))
    ? toCanonicalImpactStatus(status)
    : 'RESOLVED';
  const nextStatus = toDbImpactStatus(canonicalStatus);

  const res = await client.query(
    `UPDATE law_rule_impacts
     SET status = $1::varchar,
         resolved_by = $2,
         resolved_at = CASE WHEN $1::text IN ('OPEN', 'dang_mo') THEN NULL ELSE CURRENT_TIMESTAMP END,
         resolution_note = COALESCE($3, resolution_note),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [nextStatus, resolvedBy || null, resolutionNote, numericId]
  );
  if (res.rowCount === 0) throw new Error('IMPACT_NOT_FOUND');
  return {
    ...res.rows[0],
    status: toCanonicalImpactStatus(res.rows[0].status),
    severity: toCanonicalSeverity(res.rows[0].severity),
  };
}

async function listRuleCandidates({ status = null, limit = 100, db = defaultDb } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  let res;
  if (status) {
    const canonical = toCanonicalCandidateStatus(status);
    const viStatus = toDbCandidateStatus(canonical);
    res = await db.query(
      `SELECT * FROM rule_candidates WHERE status IN ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`,
      [canonical, viStatus, safeLimit]
    );
  } else {
    res = await db.query(
      `SELECT * FROM rule_candidates ORDER BY CASE WHEN status IN ('PENDING_REVIEW','EXTRACTED','cho_duyet','da_trich_xuat') THEN 0 ELSE 1 END, created_at DESC, id DESC LIMIT $1`,
      [safeLimit]
    );
  }
  return res.rows.map((row) => ({
    ...row,
    status: toCanonicalCandidateStatus(row.status),
    extraction_confidence: toCanonicalSeverity(row.extraction_confidence),
    proposed_data: parseJsonSafe(row.proposed_data, {}),
    diff_summary: parseJsonSafe(row.diff_summary, {}),
  }));
}

function validateQcvnParameters(thamSo) {
  if (!Array.isArray(thamSo) || thamSo.length === 0) {
    throw new Error('QCVN_PARAMETERS_REQUIRED');
  }
  const normalized = [];
  let paramCount = 0;

  for (const p of thamSo) {
    if (!p || typeof p !== 'object') throw new Error('QCVN_PARAMETER_INVALID');
    if (
      p.nhom &&
      !p.ten &&
      !p.chi_tieu &&
      !p.key &&
      p.gioi_han === undefined &&
      p.max === undefined &&
      p.min === undefined
    ) {
      normalized.push({ nhom: String(p.nhom).trim() });
      continue;
    }

    const name = String(p.ten || p.chi_tieu || p.key || '').trim();
    if (!name) throw new Error('QCVN_PARAMETER_NAME_REQUIRED');

    const item = { ...p };
    const hasMin = item.min !== undefined && item.min !== null && item.min !== '';
    const hasMax = item.max !== undefined && item.max !== null && item.max !== '';
    const hasGioiHan =
      item.gioi_han !== undefined && item.gioi_han !== null && item.gioi_han !== '';

    const numMin = hasMin ? Number(item.min) : undefined;
    const numMax = hasMax ? Number(item.max) : undefined;
    const numGioiHan = hasGioiHan ? Number(item.gioi_han) : undefined;

    if (numMin !== undefined && Number.isNaN(numMin)) throw new Error(`INVALID_PARAM_MIN:${name}`);
    if (numMax !== undefined && Number.isNaN(numMax)) throw new Error(`INVALID_PARAM_MAX:${name}`);
    if (numGioiHan !== undefined && Number.isNaN(numGioiHan))
      throw new Error(`INVALID_PARAM_LIMIT:${name}`);

    const isRange =
      item.loai === 'range' ||
      (numMin !== undefined && numMax !== undefined && numGioiHan === undefined);
    if (isRange) {
      if (numMin === undefined || numMax === undefined) {
        throw new Error(`QCVN_PARAMETER_LIMIT_REQUIRED:${name}`);
      }
      if (numMin > numMax) {
        throw new Error(`QCVN_PARAMETER_RANGE_INVALID:${name}`);
      }
    } else if (numGioiHan === undefined && numMax === undefined && numMin === undefined) {
      throw new Error(`QCVN_PARAMETER_LIMIT_REQUIRED:${name}`);
    }

    const resolvedLoai =
      item.loai ||
      (isRange
        ? 'range'
        : numMin !== undefined && numMax === undefined && numGioiHan === undefined
          ? 'min'
          : 'max');
    const resolvedGioiHan = !isRange
      ? numGioiHan !== undefined
        ? numGioiHan
        : numMax !== undefined
          ? numMax
          : numMin
      : undefined;

    paramCount++;
    normalized.push({
      ...(item.key ? { key: String(item.key).trim() } : { key: slugifyId(name) }),
      ten: name,
      don_vi: String(item.don_vi || item.unit || '').trim(),
      loai: resolvedLoai,
      ...(isRange ? { min: numMin, max: numMax } : { gioi_han: resolvedGioiHan }),
      ...(item.required !== undefined ? { required: Boolean(item.required) } : {}),
      ...(item.averagingPeriod || item.chu_ky
        ? { averagingPeriod: item.averagingPeriod || item.chu_ky }
        : {}),
      ...(item.note || item.ghi_chu ? { note: item.note || item.ghi_chu } : {}),
      ...(item.verificationStatus ? { verificationStatus: item.verificationStatus } : {}),
    });
  }

  if (paramCount === 0) {
    throw new Error('QCVN_PARAMETERS_REQUIRED');
  }
  return normalized;
}

async function verifyAndPublishQcvn(client, payload = {}) {
  const {
    id,
    ten,
    apDung,
    thamSo,
    sourceType,
    columnCode,
    flowRange,
    effectiveFrom,
    effectiveTo,
    mandatoryForAllFrom,
    replaces,
    transitionRules,
    status,
    sourceDocument,
    verifiedBy,
    publicationStatus = 'da_cong_bo',
    ruleVersion = '2026.2-verified',
    standardCode,
    standardVersion,
  } = payload;

  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('QCVN_ID_REQUIRED');
  const cleanSourceDoc = String(sourceDocument || '').trim();
  if (!cleanSourceDoc) throw new Error('SOURCE_DOCUMENT_REQUIRED');
  if (!verifiedBy) throw new Error('VERIFIED_BY_REQUIRED');

  const existingRes = await client.query('SELECT * FROM qcvns WHERE id = $1', [cleanId]);
  const existing = existingRes.rows[0] || null;
  const resolvedThamSo = validateQcvnParameters(
    thamSo !== undefined ? thamSo : parseJsonSafe(existing?.tham_so, [])
  );

  const resolvedTen = String(ten || existing?.ten || '').trim();
  if (!resolvedTen) throw new Error('QCVN_NAME_REQUIRED');

  const inferred = inferQcvnMetadata(cleanId, {
    ten: resolvedTen,
    sourceType: sourceType || existing?.source_type,
    columnCode: columnCode || existing?.column_code,
    flowRange: flowRange || existing?.flow_range,
    standardCode: standardCode || existing?.standard_code,
    standardVersion: standardVersion || existing?.standard_version,
  });

  const params = [
    cleanId,
    resolvedTen,
    apDung !== undefined ? apDung : existing?.ap_dung || null,
    JSON.stringify(resolvedThamSo),
    standardCode || existing?.standard_code || inferred.standardCode,
    standardVersion || existing?.standard_version || inferred.standardVersion,
    status || existing?.status || inferred.status,
    sourceType || existing?.source_type || inferred.sourceType,
    columnCode !== undefined ? columnCode : existing?.column_code || inferred.columnCode,
    flowRange !== undefined ? flowRange : existing?.flow_range || inferred.flowRange,
    formatDateOnly(effectiveFrom) ||
      formatDateOnly(existing?.effective_from) ||
      inferred.effectiveFrom,
    formatDateOnly(effectiveTo) || formatDateOnly(existing?.effective_to) || inferred.effectiveTo,
    formatDateOnly(mandatoryForAllFrom) ||
      formatDateOnly(existing?.mandatory_for_all_from) ||
      inferred.mandatoryForAllFrom,
    replaces
      ? JSON.stringify(replaces)
      : existing?.replaces
        ? JSON.stringify(parseJsonSafe(existing.replaces, null))
        : null,
    transitionRules
      ? JSON.stringify(transitionRules)
      : existing?.transition_rules
        ? JSON.stringify(parseJsonSafe(existing.transition_rules, null))
        : null,
    cleanSourceDoc,
    ruleVersion,
    String(verifiedBy),
    toDbPublicationStatus(publicationStatus || 'PUBLISHED'),
  ];

  if (!existing) {
    const ins = await client.query(
      `INSERT INTO qcvns (
         id, ten, ap_dung, tham_so, standard_code, standard_version, status, source_type,
         column_code, flow_range, effective_from, effective_to, mandatory_for_all_from,
         replaces, transition_rules, verification_status, publication_status, source_document,
         rule_version, verified_by, verified_at, published_at, updated_at
       ) VALUES (
         $1, $2, $3, $4::jsonb, $5, $6, $7, $8,
         $9, $10, $11, $12, $13,
         $14::jsonb, $15::jsonb, 'da_xac_minh', $19, $16,
         $17, $18, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
       )
       RETURNING *`,
      params
    );
    invalidateRuleCache();
    return ins.rows[0];
  }

  const upd = await client.query(
    `UPDATE qcvns
     SET ten = $2,
         ap_dung = $3,
         tham_so = $4::jsonb,
         standard_code = $5,
         standard_version = $6,
         status = $7,
         source_type = $8,
         column_code = $9,
         flow_range = $10,
         effective_from = $11,
         effective_to = $12,
         mandatory_for_all_from = $13,
         replaces = $14::jsonb,
         transition_rules = $15::jsonb,
         verification_status = 'da_xac_minh',
         publication_status = $19,
         source_document = $16,
         rule_version = $17,
         verified_by = $18,
         verified_at = CURRENT_TIMESTAMP,
         published_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    params
  );
  invalidateRuleCache();
  return upd.rows[0];
}

async function upsertTransitionalQcvn(client, payload = {}) {
  const cleanId = String(payload.id || '').trim();
  if (!/^qcvn(40_2011|14_2008)_[a-z0-9_]+$/i.test(cleanId)) {
    throw new Error('INVALID_TRANSITIONAL_QCVN_ID');
  }
  const sourceType =
    payload.sourceType || (cleanId.startsWith('qcvn40_2011') ? 'nuoc_thai_cn' : 'nuoc_thai_sh');
  const standardCode =
    payload.standardCode ||
    (cleanId.startsWith('qcvn40_2011') ? 'QCVN 40:2011/BTNMT' : 'QCVN 14:2008/BTNMT');
  const standardVersion =
    payload.standardVersion || (cleanId.startsWith('qcvn40_2011') ? '2011' : '2008');

  return verifyAndPublishQcvn(client, {
    ...payload,
    id: cleanId,
    sourceType,
    standardCode,
    standardVersion,
    status: payload.status || 'TRANSITIONAL',
  });
}

async function verifyAndPublishIndustryRules(
  client,
  {
    code,
    sourceDocument,
    verifiedBy,
    legalRef = null,
    note = null,
    thresholds = null,
    ruleVersion = '2026.2-verified',
  } = {}
) {
  const cleanCode = String(code || '').trim();
  if (!cleanCode) throw new Error('INDUSTRY_CODE_REQUIRED');
  const cleanSourceDoc = String(sourceDocument || '').trim();
  if (!cleanSourceDoc) throw new Error('SOURCE_DOCUMENT_REQUIRED');
  if (!verifiedBy) throw new Error('VERIFIED_BY_REQUIRED');

  const indRes = await client.query('SELECT code FROM industries WHERE code = $1', [cleanCode]);
  if (indRes.rowCount === 0) throw new Error('INDUSTRY_NOT_FOUND');

  if (Array.isArray(thresholds) && thresholds.length > 0) {
    for (const item of thresholds) {
      if (item.id) {
        await client.query(
          `UPDATE classification_thresholds
           SET project_group = COALESCE($1, project_group),
               legal_doc_required = COALESCE($2, legal_doc_required),
               tq = COALESCE($3, tq),
               historical_tq = COALESCE($4, historical_tq),
               effective_from = COALESCE($5, effective_from),
               effective_to = COALESCE($6, effective_to),
               legal_ref = COALESCE($7, legal_ref),
               source_ref = $8,
               verification_status = 'da_xac_minh',
               publication_status = 'da_cong_bo',
               approved_by = $9,
               approved_at = CURRENT_TIMESTAMP,
               rule_version = $10,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $11 AND industry_code = $12`,
          [
            item.projectGroup || null,
            item.hs || null,
            item.tq || null,
            item.historicalTq || null,
            formatDateOnly(item.effectiveFrom),
            formatDateOnly(item.effectiveTo),
            item.ref || legalRef || null,
            cleanSourceDoc,
            String(verifiedBy),
            ruleVersion,
            Number(item.id),
            cleanCode,
          ]
        );
      }
    }
  }

  await client.query(
    `UPDATE classification_thresholds
     SET verification_status = 'da_xac_minh',
         publication_status = 'da_cong_bo',
         legal_ref = COALESCE($1, legal_ref),
         source_ref = $2,
         approved_by = $3,
         approved_at = CURRENT_TIMESTAMP,
         rule_version = $4,
         updated_at = CURRENT_TIMESTAMP
     WHERE industry_code = $5
       AND COALESCE(publication_status, 'da_cong_bo') NOT IN ('ARCHIVED', 'luu_tru')`,
    [legalRef, cleanSourceDoc, String(verifiedBy), ruleVersion, cleanCode]
  );

  const updInd = await client.query(
    `UPDATE industries
     SET verification_status = 'da_xac_minh',
         publication_status = 'da_cong_bo',
         note = COALESCE($1, note),
         source_document = $2,
         verified_by = $3,
         verified_at = CURRENT_TIMESTAMP,
         rule_version = $4,
         updated_at = CURRENT_TIMESTAMP
     WHERE code = $5
     RETURNING *`,
    [note, cleanSourceDoc, String(verifiedBy), ruleVersion, cleanCode]
  );

  invalidateRuleCache();
  return updInd.rows[0];
}

async function approveRuleCandidate(
  client,
  {
    candidateId,
    reviewedBy,
    reviewedByName = 'admin',
    reviewNote = null,
    sourceDocument = null,
    overrideProposedData = null,
  } = {}
) {
  const numericId = Number(candidateId);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_CANDIDATE_ID');

  const candRes = await client.query('SELECT * FROM rule_candidates WHERE id = $1', [numericId]);
  if (candRes.rowCount === 0) throw new Error('CANDIDATE_NOT_FOUND');

  const cand = candRes.rows[0];
  if (
    !['PENDING_REVIEW', 'EXTRACTED', 'NEED_MORE_INFO'].includes(
      toCanonicalCandidateStatus(cand.status)
    )
  ) {
    throw new Error(`CANDIDATE_ALREADY_PROCESSED:${cand.status}`);
  }

  const proposed = {
    ...parseJsonSafe(cand.proposed_data, {}),
    ...(overrideProposedData && typeof overrideProposedData === 'object'
      ? overrideProposedData
      : {}),
  };

  const resolvedSourceDoc = String(sourceDocument || proposed.sourceDocument || '').trim();
  if (!resolvedSourceDoc) throw new Error('SOURCE_DOCUMENT_REQUIRED');

  const targetType = String(cand.target_type || '').toUpperCase();
  let appliedRecord = null;

  if (targetType === 'QCVN') {
    appliedRecord = await verifyAndPublishQcvn(client, {
      id: proposed.id || cand.target_code,
      ten: proposed.ten || cand.title,
      apDung: proposed.ap_dung || proposed.apDung,
      thamSo: proposed.tham_so || proposed.thamSo,
      sourceType: proposed.sourceType || proposed.source_type,
      columnCode: proposed.columnCode || proposed.column_code,
      flowRange: proposed.flowRange || proposed.flow_range,
      effectiveFrom: proposed.effectiveFrom || proposed.effective_from,
      effectiveTo: proposed.effectiveTo || proposed.effective_to,
      mandatoryForAllFrom: proposed.mandatoryForAllFrom || proposed.mandatory_for_all_from,
      replaces: proposed.replaces,
      transitionRules: proposed.transitionRules,
      status: proposed.status,
      sourceDocument: resolvedSourceDoc,
      verifiedBy: reviewedByName,
      ruleVersion: proposed.ruleVersion || `2026.2-cand-${numericId}`,
    });
  } else if (targetType === 'CLASSIFICATION_THRESHOLD' || targetType === 'INDUSTRY_TIER') {
    const diffSummary = parseJsonSafe(cand.diff_summary, {});
    const hasMinVal =
      (proposed.min !== undefined && proposed.min !== null && proposed.min !== '') ||
      (proposed.min_value !== undefined &&
        proposed.min_value !== null &&
        proposed.min_value !== '');
    const isReviewAlert =
      Boolean(
        diffSummary.requiresAdminThresholdVerification || Array.isArray(proposed.matchedClauses)
      ) && !hasMinVal;

    if (isReviewAlert) {
      // Đề xuất rà soát văn bản từ trình thu thập tự động: ghi nhận đã đối chiếu mà không tạo ngưỡng giả
      appliedRecord = {
        acknowledgedReviewAlert: true,
        lawId: proposed.lawId || cand.law_id || null,
        sourceDocument: resolvedSourceDoc,
      };
    } else {
      const industryCode = String(
        proposed.industryCode || proposed.industry_code || cand.target_code || ''
      ).trim();
      if (!industryCode) throw new Error('INDUSTRY_CODE_REQUIRED');
      const minVal = Number(proposed.min ?? proposed.min_value);
      if (Number.isNaN(minVal)) throw new Error('INVALID_THRESHOLD_MIN_VALUE');
      const maxVal =
        proposed.max !== undefined && proposed.max !== null ? Number(proposed.max) : null;
      const effFrom = formatDateOnly(proposed.effectiveFrom || proposed.effective_from);
      const effTo = formatDateOnly(proposed.effectiveTo || proposed.effective_to);
      const targetThrId = Number(
        proposed.thresholdId || proposed.supersedeThresholdId || cand.target_code
      );

      if (Number.isInteger(targetThrId) && targetThrId > 0 && proposed.updateExisting !== false) {
        const beforeThrRes = await client.query(
          'SELECT * FROM classification_thresholds WHERE id = $1',
          [targetThrId]
        );
        const beforeThr = beforeThrRes.rows?.[0] || null;
        if (beforeThr) {
          const updThr = await client.query(
            `UPDATE classification_thresholds
           SET process_stage = $1,
               min_value = $2,
               max_value = $3,
               operator = $4,
               unit = $5,
               project_group = $6,
               legal_doc_required = $7,
               tq = $8,
               phu_luc = $9,
               legal_ref = $10,
               law_id = COALESCE($11, law_id),
               effective_from = COALESCE($12, effective_from),
               effective_to = $13,
               verification_status = 'da_xac_minh',
               publication_status = 'da_cong_bo',
               rule_version = $14,
               source_ref = $15,
               approved_by = $16,
               approved_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $17
           RETURNING *`,
            [
              String(
                proposed.processStage ?? proposed.process_stage ?? beforeThr.process_stage ?? ''
              ),
              minVal,
              maxVal,
              proposed.operator || beforeThr.operator || '>=',
              proposed.unit !== undefined ? proposed.unit : beforeThr.unit,
              proposed.projectGroup ||
                proposed.project_group ||
                beforeThr.project_group ||
                'Nhóm III',
              proposed.hs || proposed.legal_doc_required || beforeThr.legal_doc_required || 'GPMT',
              proposed.tq || beforeThr.tq || 'cap_so',
              proposed.phu_luc !== undefined ? proposed.phu_luc : beforeThr.phu_luc,
              proposed.legalRef || proposed.legal_ref || proposed.ref || resolvedSourceDoc,
              cand.law_id || beforeThr.law_id || null,
              effFrom || formatDateOnly(beforeThr.effective_from),
              effTo,
              proposed.ruleVersion || `2026.2-cand-${numericId}`,
              resolvedSourceDoc,
              String(reviewedByName),
              targetThrId,
            ]
          );
          appliedRecord = updThr.rows[0];
          await moderationRepository.recordRuleVersionSnapshot(client, {
            ruleId: targetThrId,
            version: proposed.ruleVersion || `2026.2-cand-${numericId}`,
            targetType: 'nguong_phan_loai',
            targetCode: `${industryCode}#${targetThrId}`,
            beforeData: beforeThr,
            afterData: appliedRecord,
            changedBy: reviewedBy,
            changedByName: reviewedByName,
            legalBasis: resolvedSourceDoc,
            effectiveFrom: effFrom || formatDateOnly(beforeThr.effective_from),
            effectiveTo: effTo,
            changeReason: `[Phê duyệt đề xuất #${numericId}] ${reviewNote || resolvedSourceDoc}`,
          });
        }
      }

      if (!appliedRecord) {
        if (proposed.supersedeThresholdId) {
          await client.query(
            `UPDATE classification_thresholds
           SET effective_to = COALESCE($1, effective_to),
               is_active_version = CASE WHEN $2::boolean THEN FALSE ELSE is_active_version END,
               superseded_at = CURRENT_DATE,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $3`,
            [
              effFrom || null,
              Boolean(proposed.deactivateSuperseded),
              Number(proposed.supersedeThresholdId),
            ]
          );
        }

        const insThr = await client.query(
          `INSERT INTO classification_thresholds (
           industry_code, process_stage, min_value, max_value, operator, unit,
           capacity_scale, project_group, legal_doc_required, tq, historical_tq,
           phu_luc, legal_ref, law_id, effective_from, effective_to,
           verification_status, publication_status, tier_order, rule_version, source_ref, approved_by, approved_at, is_active_version
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16,
           'da_xac_minh', 'da_cong_bo', $17, $18, $19, $20, CURRENT_TIMESTAMP, TRUE
         )
         RETURNING *`,
          [
            industryCode,
            String(proposed.processStage || proposed.process_stage || ''),
            minVal,
            maxVal,
            proposed.operator || '>=',
            proposed.unit || null,
            proposed.capacityScale || proposed.capacity_scale
              ? toDbScale(proposed.capacityScale || proposed.capacity_scale)
              : null,
            proposed.projectGroup || proposed.project_group || 'Nhóm III',
            proposed.hs || proposed.legal_doc_required || 'GPMT',
            proposed.tq || 'cap_so',
            proposed.historicalTq || proposed.historical_tq || null,
            proposed.phu_luc || null,
            proposed.legalRef || proposed.legal_ref || proposed.ref || resolvedSourceDoc,
            cand.law_id || null,
            effFrom,
            effTo,
            Number.isFinite(Number(proposed.tierOrder)) ? Number(proposed.tierOrder) : 0,
            proposed.ruleVersion || `2026.2-cand-${numericId}`,
            resolvedSourceDoc,
            String(reviewedByName),
          ]
        );
        appliedRecord = insThr.rows[0];
      }
    }
  } else {
    throw new Error(`UNSUPPORTED_CANDIDATE_TARGET:${targetType}`);
  }

  const updCand = await client.query(
    `UPDATE rule_candidates
     SET status = 'da_duyet',
         reviewed_by = $1,
         reviewed_at = CURRENT_TIMESTAMP,
         review_note = COALESCE($2, review_note),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $3
     RETURNING *`,
    [reviewedBy || null, reviewNote, numericId]
  );

  invalidateRuleCache();

  return {
    candidate: {
      ...updCand.rows[0],
      status: toCanonicalCandidateStatus(updCand.rows[0].status),
    },
    appliedRecord,
  };
}

async function rejectRuleCandidate(
  client,
  { candidateId, reviewedBy, reviewNote = null, status = 'tu_choi' } = {}
) {
  const numericId = Number(candidateId);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error('INVALID_CANDIDATE_ID');
  const nextStatus =
    status === 'can_bo_sung' || status === 'NEED_MORE_INFO' ? 'can_bo_sung' : 'tu_choi';
  const res = await client.query(
    `UPDATE rule_candidates
     SET status = $1,
         reviewed_by = $2,
         reviewed_at = CURRENT_TIMESTAMP,
         review_note = COALESCE($3, review_note),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [nextStatus, reviewedBy || null, reviewNote, numericId]
  );
  if (res.rowCount === 0) throw new Error('CANDIDATE_NOT_FOUND');
  return {
    ...res.rows[0],
    status: toCanonicalCandidateStatus(res.rows[0].status),
    status_vi: moderationRepository.toVietnameseModerationStatus(res.rows[0].status, nextStatus),
  };
}

async function getRuleManagementCatalog({ db = defaultDb } = {}) {
  const [indRes, thrRes, qcvnRes] = await Promise.all([
    db.query(
      `SELECT code, name, display_name, unit, verification_status, publication_status,
              rule_version, source_document, verified_by, verified_at, updated_at
       FROM industries
       ORDER BY code`
    ),
    db.query(
      `SELECT id, industry_code, process_stage, min_value, max_value, operator,
              project_group, legal_doc_required, tq, historical_tq,
              effective_from, effective_to, verification_status, publication_status,
              rule_version, legal_ref, source_ref, approved_by, approved_at, is_active_version
       FROM classification_thresholds
       ORDER BY industry_code, COALESCE(process_stage, ''), tier_order ASC, min_value DESC`
    ),
    db.query(
      `SELECT id, ten, ap_dung, tham_so, standard_code, standard_version, status, source_type,
              column_code, flow_range, effective_from, effective_to, mandatory_for_all_from,
              verification_status, publication_status, source_document, rule_version,
              verified_by, verified_at, updated_at
       FROM qcvns
       ORDER BY id`
    ),
  ]);

  const industries = (indRes.rows || []).map((r) => ({
    ...r,
    verification_status: toCanonicalVerificationStatus(r.verification_status),
    publication_status: toCanonicalPublicationStatus(r.publication_status),
    thresholds: (thrRes.rows || [])
      .filter((t) => t.industry_code === r.code)
      .map((t) => ({
        ...t,
        verification_status: toCanonicalVerificationStatus(t.verification_status),
        publication_status: toCanonicalPublicationStatus(t.publication_status),
        effective_from: formatDateOnly(t.effective_from),
        effective_to: formatDateOnly(t.effective_to),
      })),
  }));

  const qcvns = (qcvnRes.rows || []).map((q) => ({
    ...q,
    status: q.status ? toCanonicalQcvnStatus(q.status) : null,
    verification_status: toCanonicalVerificationStatus(q.verification_status),
    publication_status: toCanonicalPublicationStatus(q.publication_status),
    tham_so: parseJsonSafe(q.tham_so, []),
    effective_from: formatDateOnly(q.effective_from),
    effective_to: formatDateOnly(q.effective_to),
    mandatory_for_all_from: formatDateOnly(q.mandatory_for_all_from),
  }));

  return {
    industries,
    qcvns,
    summary: {
      industriesTotal: industries.length,
      industriesVerified: industries.filter((i) => i.verification_status === 'VERIFIED').length,
      qcvnsTotal: qcvns.length,
      qcvnsVerified: qcvns.filter((q) => q.verification_status === 'VERIFIED').length,
    },
  };
}

/**
 * Lấy danh sách ngưỡng phân loại cho giao diện quản trị quy tắc tinh gọn.
 * Hỗ trợ lọc theo trạng thái: ALL, DRAFT, NEEDS_REVIEW (NEEDS_LEGAL_VERIFICATION), VERIFIED.
 */
async function listThresholdRules({ status = null, db = defaultDb } = {}) {
  let query = `
    SELECT ct.id, ct.industry_code,
           COALESCE(ind.display_name, ind.name, ct.industry_code) AS industry_name,
           ct.process_stage, ct.min_value, ct.max_value, ct.operator, ct.unit,
           ct.project_group, ct.legal_doc_required, ct.tq, ct.historical_tq,
           ct.phu_luc, ct.legal_ref, ct.law_id, ct.effective_from, ct.effective_to,
           ct.verification_status, ct.publication_status, ct.approved_by, ct.approved_at,
           ct.tier_order, ct.rule_version, ct.updated_at
    FROM classification_thresholds ct
    LEFT JOIN industries ind ON ct.industry_code = ind.code
  `;
  const params = [];
  if (status && status !== 'ALL') {
    const canonical =
      status === 'NEEDS_REVIEW'
        ? 'NEEDS_LEGAL_VERIFICATION'
        : toCanonicalVerificationStatus(status);
    const viStatus = toDbVerificationStatus(canonical);
    params.push(canonical, viStatus);
    query += ` WHERE ct.verification_status IN ($1, $2)`;
  }
  query += ` ORDER BY ct.industry_code, COALESCE(ct.process_stage, ''), ct.tier_order ASC, ct.min_value DESC`;

  const res = await db.query(query, params);
  return (res.rows || []).map((r) => ({
    ...r,
    verification_status: toCanonicalVerificationStatus(r.verification_status),
    publication_status: toCanonicalPublicationStatus(r.publication_status),
    min_value: parseFloat(r.min_value),
    max_value: r.max_value !== null && r.max_value !== undefined ? parseFloat(r.max_value) : null,
    effective_from: formatDateOnly(r.effective_from),
    effective_to: formatDateOnly(r.effective_to),
  }));
}

/**
 * Cập nhật nội dung một ngưỡng phân loại.
 * Bất biến quan trọng:
 * - Nếu asDraft=true: chuyển về DRAFT.
 * - Nếu sửa quy tắc VERIFIED: tự hạ về NEEDS_LEGAL_VERIFICATION, xóa approved_by/approved_at để bắt buộc thẩm định lại.
 */
async function updateThresholdRule(
  id,
  patch = {},
  { asDraft = false, user = null, db = defaultDb } = {}
) {
  const existingRes = await db.query('SELECT * FROM classification_thresholds WHERE id = $1', [id]);
  if (!existingRes || existingRes.rowCount === 0) {
    throw new Error('RULE_NOT_FOUND');
  }
  const existing = existingRes.rows[0];

  const minValue =
    patch.min_value !== undefined ? parseFloat(patch.min_value) : parseFloat(existing.min_value);
  const maxValue =
    patch.max_value !== undefined
      ? patch.max_value === null || patch.max_value === ''
        ? null
        : parseFloat(patch.max_value)
      : existing.max_value !== null && existing.max_value !== undefined
        ? parseFloat(existing.max_value)
        : null;
  const operator = patch.operator !== undefined ? patch.operator : existing.operator || '>=';
  const unit = patch.unit !== undefined ? patch.unit : existing.unit;
  const projectGroup =
    patch.project_group !== undefined ? patch.project_group : existing.project_group;
  const legalDocRequired =
    patch.legal_doc_required !== undefined ? patch.legal_doc_required : existing.legal_doc_required;
  const tq = patch.tq !== undefined ? patch.tq : existing.tq;
  const processStage =
    patch.process_stage !== undefined ? patch.process_stage : existing.process_stage;
  const phuLuc = patch.phu_luc !== undefined ? patch.phu_luc : existing.phu_luc;
  const legalRef = patch.legal_ref !== undefined ? patch.legal_ref : existing.legal_ref;
  const effectiveFrom =
    patch.effective_from !== undefined ? patch.effective_from : existing.effective_from;
  const effectiveTo = patch.effective_to !== undefined ? patch.effective_to : existing.effective_to;

  const currentCanonical = toCanonicalVerificationStatus(existing.verification_status);
  let newCanonicalStatus = currentCanonical;
  let approvedBy = existing.approved_by;
  let approvedAt = existing.approved_at;

  if (asDraft) {
    newCanonicalStatus = 'DRAFT';
    approvedBy = null;
    approvedAt = null;
  } else {
    // Sửa quy tắc đã VERIFIED -> tự động thu hồi xác minh và chuyển về NEEDS_LEGAL_VERIFICATION
    if (currentCanonical === 'VERIFIED') {
      newCanonicalStatus = 'NEEDS_LEGAL_VERIFICATION';
      approvedBy = null;
      approvedAt = null;
    } else if (currentCanonical === 'DRAFT') {
      newCanonicalStatus = 'NEEDS_LEGAL_VERIFICATION';
    }
  }

  const updateRes = await db.query(
    `UPDATE classification_thresholds
     SET min_value = $1, max_value = $2, operator = $3, unit = $4,
         project_group = $5, legal_doc_required = $6, tq = $7, process_stage = $8,
         phu_luc = $9, legal_ref = $10, effective_from = $11, effective_to = $12,
         verification_status = $13, approved_by = $14, approved_at = $15,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $16
     RETURNING *`,
    [
      minValue,
      maxValue,
      operator,
      unit,
      projectGroup,
      legalDocRequired,
      tq,
      processStage,
      phuLuc,
      legalRef,
      effectiveFrom || null,
      effectiveTo || null,
      toDbVerificationStatus(newCanonicalStatus),
      approvedBy,
      approvedAt,
      id,
    ]
  );

  const row = updateRes.rows[0];
  invalidateRuleCache();
  return row
    ? {
        ...row,
        verification_status: toCanonicalVerificationStatus(row.verification_status),
        publication_status: toCanonicalPublicationStatus(row.publication_status),
      }
    : row;
}

/**
 * Xác minh và phê duyệt ngưỡng phân loại (chuyển sang VERIFIED).
 * Bắt buộc phải có căn cứ pháp lý (legal_ref) và ngày bắt đầu hiệu lực (effective_from).
 */
async function verifyThresholdRule(
  id,
  { verifiedBy, legalRef = null, effectiveFrom = null, db = defaultDb } = {}
) {
  const existingRes = await db.query('SELECT * FROM classification_thresholds WHERE id = $1', [id]);
  if (!existingRes || existingRes.rowCount === 0) {
    throw new Error('RULE_NOT_FOUND');
  }
  const existing = existingRes.rows[0];

  const finalLegalRef =
    legalRef !== null && legalRef !== undefined
      ? String(legalRef).trim()
      : (existing.legal_ref || '').trim();
  const finalEffectiveFrom =
    effectiveFrom !== null && effectiveFrom !== undefined
      ? String(effectiveFrom).trim()
      : (formatDateOnly(existing.effective_from) || '').trim();

  if (!finalLegalRef || !finalEffectiveFrom) {
    throw new Error('LEGAL_REF_AND_EFFECTIVE_DATE_REQUIRED');
  }

  const updateRes = await db.query(
    `UPDATE classification_thresholds
     SET verification_status = 'da_xac_minh',
         publication_status = 'da_cong_bo',
         approved_by = $1,
         approved_at = CURRENT_TIMESTAMP,
         legal_ref = $2,
         effective_from = $3,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [verifiedBy || 'admin', finalLegalRef, finalEffectiveFrom, id]
  );

  const row = updateRes.rows[0];
  invalidateRuleCache();
  return row
    ? {
        ...row,
        verification_status: toCanonicalVerificationStatus(row.verification_status),
        publication_status: toCanonicalPublicationStatus(row.publication_status),
      }
    : row;
}

module.exports = {
  EXCLUDED_PUBLICATION_STATUSES,
  isActivePublicationStatus,
  formatDateOnly,
  ensureClassificationSchema,
  ensureQcvnSchema,
  ...projectVerificationRepository,
  ensureCrawlerSyncSchema,
  seedClassificationCatalog,
  seedQcvnCatalog,
  loadClassificationCatalog,
  loadQcvnCatalog,
  listLawRuleImpacts,
  resolveLawRuleImpact,
  listRuleCandidates,
  approveRuleCandidate,
  rejectRuleCandidate,
  getRuleManagementCatalog,
  verifyAndPublishQcvn,
  upsertTransitionalQcvn,
  verifyAndPublishIndustryRules,
  listThresholdRules,
  updateThresholdRule,
  verifyThresholdRule,
  validateQcvnParameters,
  invalidateRuleCache,
  ...moderationRepository,
};
