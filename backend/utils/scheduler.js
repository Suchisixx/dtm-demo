// Bộ lập lịch tác vụ nền (node-cron): tự động quét nhắc hạn nghĩa vụ tuân thủ môi trường lúc 07:00 sáng hằng ngày.
// Lưu ý: Trình thu thập văn bản pháp luật (Web Crawler) chỉ chạy theo yêu cầu thủ công của Quản trị viên, không chạy lịch ngầm.

const cron = require('node-cron');
const db = require('../config/db');
const { runComplianceDeadlineScan } = require('../services/compliance-reminder-service');
const logger = require('./logger');

let reminderCronTask = null;

function init() {
  logger.info('--- Khởi tạo Bộ lập lịch quét nhắc hạn nghĩa vụ tuân thủ ---');

  if (reminderCronTask) {
    reminderCronTask.stop();
  }

  // Đặt lịch quét nhắc hạn nghĩa vụ tuân thủ hàng ngày lúc 07:00 sáng
  reminderCronTask = cron.schedule('0 7 * * *', async () => {
    try {
      await runComplianceDeadlineScan({ db });
    } catch (err) {
      logger.error('[Bộ lập lịch] Lỗi trong tiến trình quét nhắc hạn tuân thủ:', err.message);
    }
  });

  logger.info(
    '✔ Bộ lập lịch sẵn sàng (Quét nhắc hạn nghĩa vụ tuân thủ lúc 07:00 sáng hằng ngày; Web Crawler chạy theo yêu cầu thủ công).'
  );
}

module.exports = {
  init,
};
