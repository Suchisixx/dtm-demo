// Facade dịch vụ giải quyết xung đột và chồng lấn hiệu lực văn bản pháp luật.

const {
  DOCUMENT_HIERARCHY_RANK,
  DEFAULT_CONFLICT_PRIORITY_ORDER,
  createConflictConfig,
} = require('./legal-conflict/conflict-config');
const {
  normalizeDateOnly,
  isRuleEffectiveOnDate,
  resolveLegalConflicts,
} = require('./legal-conflict/conflict-resolver');

module.exports = {
  DOCUMENT_HIERARCHY_RANK,
  DEFAULT_CONFLICT_PRIORITY_ORDER,
  createConflictConfig,
  normalizeDateOnly,
  isRuleEffectiveOnDate,
  resolveLegalConflicts,
};
