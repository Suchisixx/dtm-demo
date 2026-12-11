// Cổng tổng hợp dịch vụ Phân loại Hồ sơ Môi trường & Xác định Thẩm quyền (giữ nguyên đường dẫn import cũ).

const {
  INDUSTRY_ALIASES,
  INDUSTRY_META,
  IND_DB,
  CHECKLIST,
  LAW_REFS,
  SENSITIVE_AREAS,
  LAW_CHANGE_WARNINGS,
} = require('../fixtures/classification-catalog');
const {
  resolveIndustryCode,
  getAvailableProcessStages,
  isValidDateString,
  isEffectiveOnDate,
  findIndustryTierDetailed,
  findIndustryTier,
} = require('./classification-rule-helpers');
const {
  RULE_SCHEMA_VERSION,
  TWO_TIER_GOV_EFFECTIVE_DATE,
  determineProjectGroup,
  determineEnvironmentalObligations,
  determineCompetentAuthority,
} = require('./classification/classification-steps');
const { evaluateClassification } = require('./classification/classification-evaluator');
const {
  evaluateClassificationWithDb,
  evaluateStoredProject,
  getClassificationMetadata,
} = require('./classification/classification-db-runner');

module.exports = {
  RULE_SCHEMA_VERSION,
  TWO_TIER_GOV_EFFECTIVE_DATE,
  IND_DB,
  INDUSTRY_META,
  INDUSTRY_ALIASES,
  CHECKLIST,
  LAW_REFS,
  SENSITIVE_AREAS,
  LAW_CHANGE_WARNINGS,
  resolveIndustryCode,
  getAvailableProcessStages,
  isValidDateString,
  isEffectiveOnDate,
  findIndustryTierDetailed,
  findIndustryTier,
  determineProjectGroup,
  determineEnvironmentalObligations,
  determineCompetentAuthority,
  evaluateClassification,
  evaluateClassificationWithDb,
  evaluateStoredProject,
  getClassificationMetadata,
};
