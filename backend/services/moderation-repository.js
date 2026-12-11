// Cổng tổng hợp kho kiểm duyệt dữ liệu pháp lý (giữ nguyên đường dẫn import cũ).

const moderationHelpers = require('./moderation/moderation-helpers');
const moderationEntityActions = require('./moderation/moderation-entity-actions');
const moderationOverview = require('./moderation/moderation-overview-repository');

module.exports = {
  ...moderationHelpers,
  ...moderationEntityActions,
  ...moderationOverview,
};
