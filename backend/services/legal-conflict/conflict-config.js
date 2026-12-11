// Cấu hình tập trung thứ tự ưu tiên và thứ bậc văn bản dùng để giải quyết xung đột quy phạm pháp luật.

/**
 * Thứ bậc hiệu lực văn bản pháp quy (số càng lớn thì hiệu lực pháp lý càng cao).
 * TODO-VERIFY: Xác nhận thứ bậc pháp lý chính thức giữa văn bản hợp nhất (`vbhn`) so với
 * Nghị định/Thông tư gốc và các văn bản quy chuẩn (`qcvn`) theo Luật Ban hành VBQPPL hiện hành.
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
  vbhn: 55, // TODO-VERIFY: Xác nhận vị trí xếp hạng của VBHN khi đối chiếu song song với văn bản gốc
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
