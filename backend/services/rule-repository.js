// Cổng tổng hợp kho quy tắc (giữ nguyên đường dẫn import cũ qua các module chuyên trách).

const {
  EXCLUDED_PUBLICATION_STATUSES,
  isActivePublicationStatus,
  formatDateOnly,
} = require('./repository-shared');
const { invalidateRuleCache } = require('./rule-cache');
const projectVerificationRepository = require('./project-verification-repository');
const moderationRepository = require('./moderation-repository');
const {
  ensureClassificationSchema,
  ensureQcvnSchema,
  seedQcvnCatalog,
  seedClassificationCatalog,
  loadClassificationCatalog,
  loadQcvnCatalog,
} = require('./rule-repository/catalog-repository');
const syncAndModerationRepository = require('./rule-repository/sync-and-moderation-repository');
const thresholdAdminRepository = require('./rule-repository/threshold-admin-repository');

module.exports = {
  EXCLUDED_PUBLICATION_STATUSES,
  isActivePublicationStatus,
  formatDateOnly,
  ensureClassificationSchema,
  ensureQcvnSchema,
  ...projectVerificationRepository,
  seedClassificationCatalog,
  seedQcvnCatalog,
  loadClassificationCatalog,
  loadQcvnCatalog,
  ...syncAndModerationRepository,
  ...thresholdAdminRepository,
  invalidateRuleCache,
  ...moderationRepository,
};
