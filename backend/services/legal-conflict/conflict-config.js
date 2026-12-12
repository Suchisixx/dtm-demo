// Cấu hình tập trung thứ tự ưu tiên và thứ bậc văn bản dùng để giải quyết xung đột quy phạm pháp luật.

/**
 * Thứ bậc hiệu lực văn bản pháp quy (số càng lớn thì hiệu lực pháp lý càng cao).
 * Lưu ý: Văn bản hợp nhất (`vbhn`) KHÔNG là một cấp riêng; được quy chiếu về thứ bậc của
 * văn bản gốc được hợp nhất (ví dụ VBHN của Nghị định -> `nghi_dinh: 70`, VBHN của Thông tư -> `thong_tu: 50`).
 * TODO-VERIFY: Xác nhận thứ bậc quy chuẩn kỹ thuật quốc gia (`qcvn`) khi xung đột với Thông tư ban hành.
 */
const DOCUMENT_HIERARCHY_RANK = Object.freeze({
  hien_phap: 100,
  luat: 90,
  bo_luat: 90,
  nghi_quyet_qh: 85,
  phap_lenh: 80,
  nghi_dinh: 70,
  nd: 70,
  quyet_dinh_ttg: 60,
  qd_ttg: 60,
  thong_tu: 50,
  tt: 50,
  qcvn: 45, // TODO-VERIFY: Xác nhận thứ bậc quy chuẩn kỹ thuật quốc gia khi xung đột với Thông tư ban hành
  quyet_dinh: 40,
  qd: 40,
  khac: 10,
});

/**
 * Thứ tự các tiêu chí phân giải xung đột mặc định (áp dụng tuần tự từ trên xuống dưới).
 * TODO-VERIFY: Xác nhận phạm vi ưu tiên tuyệt đối của điều khoản chuyển tiếp (`transitionalClause`)
 * và nguyên tắc luật chuyên ngành (`specializedScope`) trong các thủ tục đánh giá ĐTM/GPMT/ĐKMT.
 */
const DEFAULT_CONFLICT_PRIORITY_ORDER = Object.freeze([
  'transitionalClause', // Điều khoản chuyển tiếp đang còn hiệu lực cho cơ sở hiện hữu (nếu ngữ cảnh bật)
  'hierarchyRank', // Văn bản có thứ bậc pháp lý cao hơn thắng (lex superior)
  'specializedScope', // Quy định chuyên ngành thắng quy định chung (lex specialis)
  'newerIssuedDate', // Văn bản ban hành / có hiệu lực sau thắng văn bản cũ (lex posterior)
  'deterministicOrder', // Thứ tự cấu hình tĩnh / mã định danh để bảo đảm kết quả tất định
]);

function createConflictConfig(overrides = {}) {
  return {
    hierarchyRank: {
      ...DOCUMENT_HIERARCHY_RANK,
      ...(overrides.hierarchyRank || {}),
    },
    priorityOrder:
      Array.isArray(overrides.priorityOrder) && overrides.priorityOrder.length > 0
        ? [...overrides.priorityOrder]
        : [...DEFAULT_CONFLICT_PRIORITY_ORDER],
  };
}

module.exports = {
  DOCUMENT_HIERARCHY_RANK,
  DEFAULT_CONFLICT_PRIORITY_ORDER,
  createConflictConfig,
};
