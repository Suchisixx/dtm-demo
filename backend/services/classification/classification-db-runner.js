// Thực thi phân loại có thẩm quyền từ PostgreSQL, đánh giá lại hồ sơ dự án và cung cấp metadata danh mục.

const defaultDb = require('../../config/db');
const {
  loadClassificationCatalog,
  getProjectSensitiveVerification,
} = require('../rule-repository');
const { analyzeSpatialContext, analyzeSpatialContextWithDb } = require('../spatial-gis-service');
const { getAvailableProcessStages } = require('../classification-rule-helpers');
const { RuleDataUnavailableError, isStaticFallbackAllowed } = require('../runtime-policy');
const {
  INDUSTRY_ALIASES,
  INDUSTRY_META,
  IND_DB,
  SENSITIVE_AREAS,
} = require('../../fixtures/classification-catalog');
const { RULE_SCHEMA_VERSION } = require('./classification-steps');
const { evaluateClassification } = require('./classification-evaluator');

async function evaluateClassificationWithDb(
  formData = {},
  { db = defaultDb, projectId = null } = {}
) {
  const loaded = await loadClassificationCatalog({ db });
  const targetProjectId = projectId || formData.projectId || null;

  let serverSensitiveVerification = null;
  let spatialAnalysisOverride;

  if (loaded.ok && loaded.catalog) {
    if (targetProjectId) {
      serverSensitiveVerification = await getProjectSensitiveVerification(targetProjectId, { db });
    }
    if (
      formData.latitude !== undefined &&
      formData.longitude !== undefined &&
      formData.latitude !== '' &&
      formData.longitude !== ''
    ) {
      spatialAnalysisOverride = await analyzeSpatialContextWithDb(
        formData.latitude,
        formData.longitude,
        { db }
      );
    }

    return evaluateClassification(formData, {
      catalog: loaded.catalog,
      ruleSource: 'DATABASE',
      fallbackReason: null,
      serverSensitiveVerification,
      spatialAnalysisOverride,
    });
  }

  if (!isStaticFallbackAllowed()) {
    throw new RuleDataUnavailableError(
      `Không thể tải dữ liệu quy tắc từ PostgreSQL: ${loaded.error || 'DB_LOAD_FAILED'}`
    );
  }

  return evaluateClassification(formData, {
    catalog: IND_DB,
    ruleSource: 'FALLBACK_UNVERIFIED',
    fallbackReason: loaded.error || 'DB_UNAVAILABLE',
    serverSensitiveVerification: null,
  });
}

/**
 * Đánh giá thống nhất dự án đã lưu trong DB, dùng chung cho /geo và /dashboard/stats.
 * Không tự gán 'Nhóm II' / 'Nhóm III' / 'GPMT' / 'cap_so' khi thiếu dữ liệu hoặc có lỗi.
 */
function evaluateStoredProject(projectRow = {}, options = {}) {
  const catalog = options.catalog || IND_DB;
  const ruleSource = options.ruleSource || 'FALLBACK_UNVERIFIED';
  const gisLayers = options.gisLayers || null;
  const serverSensitiveVerification = options.serverSensitiveVerification || null;

  const baseForm =
    projectRow.form_data && typeof projectRow.form_data === 'object'
      ? { ...projectRow.form_data }
      : {};

  if (projectRow.latitude !== undefined && projectRow.latitude !== null) {
    baseForm.latitude = Number(projectRow.latitude);
  }
  if (projectRow.longitude !== undefined && projectRow.longitude !== null) {
    baseForm.longitude = Number(projectRow.longitude);
  }

  let spatialAnalysisOverride;
  if (
    baseForm.latitude !== undefined &&
    baseForm.longitude !== undefined &&
    baseForm.latitude !== '' &&
    baseForm.longitude !== '' &&
    !Number.isNaN(Number(baseForm.latitude)) &&
    !Number.isNaN(Number(baseForm.longitude))
  ) {
    spatialAnalysisOverride = analyzeSpatialContext(
      baseForm.latitude,
      baseForm.longitude,
      gisLayers
        ? {
            sensitiveZones: gisLayers.sensitiveZones,
            industrialParks: gisLayers.industrialParks,
            gisSource: gisLayers.gisSource || 'DATABASE',
          }
        : {}
    );
  }

  const cr = evaluateClassification(baseForm, {
    catalog,
    ruleSource,
    fallbackReason: options.fallbackReason || null,
    serverSensitiveVerification,
    spatialAnalysisOverride,
  });

  return {
    formData: baseForm,
    classification: cr,
    nhom: cr.nhom || null,
    hs: cr.hs || null,
    tq: cr.tq || null,
    coQuan: cr.coQuan || null,
    conclusionStatus: cr.conclusionStatus || 'NEEDS_REVIEW',
    sensitiveVerificationStatus: cr.sensitiveVerificationStatus || 'NOT_REQUIRED',
    isOfficialConclusion: Boolean(cr.isOfficialConclusion),
    impactRadiusMeters: cr.impactRadiusMeters || null,
    spatialAnalysis: cr.spatialAnalysis || spatialAnalysisOverride || null,
  };
}

/**
 * Trả danh mục ngành nghề, nhãn hiển thị, công đoạn sản xuất và vùng nhạy cảm từ cơ sở dữ liệu.
 */
async function getClassificationMetadata({ db = defaultDb } = {}) {
  const loaded = await loadClassificationCatalog({ db });
  const isFromDb = loaded.ok && loaded.catalog;
  if (!isFromDb && !isStaticFallbackAllowed()) {
    throw new RuleDataUnavailableError(
      `Không thể tải danh mục ngành nghề từ PostgreSQL: ${loaded.error || 'DB_LOAD_FAILED'}`
    );
  }
  const catalog = isFromDb ? loaded.catalog : IND_DB;
  const ruleSource = isFromDb ? 'DATABASE' : 'FALLBACK_UNVERIFIED';

  const enrichedIndustries = {};
  for (const [code, ind] of Object.entries(catalog)) {
    const meta = INDUSTRY_META[code] || {};
    const processStages = getAvailableProcessStages(code, ind);
    enrichedIndustries[code] = {
      ...ind,
      code,
      name: ind.name || meta.name || code,
      displayName: ind.displayName || ind.name || meta.name || code,
      aliases: Array.isArray(ind.aliases) ? ind.aliases : [],
      groupLabel: meta.groupLabel || 'Ngành nghề khác',
      processStages,
      hasProcessRules: processStages.length > 0,
      verificationStatus: ind.verificationStatus || 'NEEDS_LEGAL_VERIFICATION',
    };
  }

  return {
    industries: enrichedIndustries,
    industryAliases: INDUSTRY_ALIASES,
    sensitiveAreas: SENSITIVE_AREAS,
    ruleSource,
    fallbackReason: isFromDb ? null : loaded.error || 'DB_UNAVAILABLE',
    schemaVersion: RULE_SCHEMA_VERSION,
  };
}

module.exports = {
  evaluateClassificationWithDb,
  evaluateStoredProject,
  getClassificationMetadata,
};
