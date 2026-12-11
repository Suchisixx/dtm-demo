<script setup>
defineProps({
  selectionMismatchWarning: { type: String, default: '' },
  serverSelection: { type: Object, default: null },
  qcvnRuleSource: { type: String, required: true },
  sampleEvaluation: { type: Object, required: true },
  qcvnCatalogError: { type: String, default: '' },
  summary: { type: Object, required: true },
  formatReasonForEndUser: { type: Function, required: true },
  getQcvnOverallStatusMeta: { type: Function, required: true },
});
const emit = defineEmits(['sync-server-qcvn']);
</script>

<template>
  <!-- Cảnh báo khi bảng chọn thủ công khác với quy chuẩn phù hợp theo thông số xả thải -->
  <div
    v-if="selectionMismatchWarning"
    class="no-print"
    style="
      margin-bottom: 14px;
      padding: 12px 16px;
      border-radius: var(--radius);
      border: 1px solid var(--danger-border);
      background: var(--red-bg);
      color: var(--red);
      font-size: 12.5px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    "
  >
    <div>
      <strong
        ><i class="ti ti-alert-octagon"></i> Quy chuẩn đang chọn chưa khớp với thông số máy
        chủ:</strong
      >
      {{ formatReasonForEndUser(selectionMismatchWarning) }}
    </div>
    <button
      v-if="serverSelection?.qcvnId"
      type="button"
      class="btn-secondary btn-sm"
      @click="emit('sync-server-qcvn')"
    >
      Đồng bộ theo đề xuất ({{ serverSelection.applicableStandard || serverSelection.qcvnId }})
    </button>
  </div>

  <!-- Thông báo tình trạng kết luận & kiểm tra độ đầy đủ chỉ tiêu -->
  <div
    v-if="qcvnRuleSource === 'FALLBACK_UNVERIFIED' || !sampleEvaluation.isOfficialConclusion"
    class="no-print"
    style="
      margin-bottom: 16px;
      padding: 12px 16px;
      border-radius: var(--radius);
      border: 1px solid #f59e0b;
      background: #fffbeb;
      color: #92400e;
      font-size: 12.5px;
    "
  >
    <div
      style="
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        font-weight: 700;
      "
    >
      <span>
        <i class="ti ti-alert-triangle"></i>
        Tình trạng đánh giá: {{ getQcvnOverallStatusMeta(sampleEvaluation.overallStatus).label }}
        <template
          v-if="
            sampleEvaluation.preliminaryStatus &&
            sampleEvaluation.preliminaryStatus !== sampleEvaluation.overallStatus
          "
        >
          · Đánh giá kỹ thuật sơ bộ:
          {{ getQcvnOverallStatusMeta(sampleEvaluation.preliminaryStatus).label }}
        </template>
      </span>
      <span style="font-size: 11.5px; font-weight: 600">
        {{
          sampleEvaluation.canExportOfficialReport
            ? 'Đủ điều kiện xuất chính thức'
            : 'Đã khóa xuất kết luận chính thức'
        }}
      </span>
    </div>
    <div v-if="qcvnCatalogError" style="margin-top: 4px; font-weight: 600">
      Chưa tải được danh mục quy chuẩn từ cơ sở dữ liệu, kết quả hiện tại chỉ mang tính tham khảo và
      cần rà soát.
    </div>
    <ul
      v-if="sampleEvaluation.unverifiedReasons && sampleEvaluation.unverifiedReasons.length"
      style="margin: 6px 0 0 18px; padding: 0; line-height: 1.5"
    >
      <li v-for="(reason, idx) in sampleEvaluation.unverifiedReasons" :key="'qr-' + idx">
        {{ formatReasonForEndUser(reason) }}
      </li>
    </ul>
    <div v-if="summary.missingRequired > 0" style="margin-top: 4px">
      • Còn thiếu <strong>{{ summary.missingRequired }}</strong> chỉ tiêu bắt buộc chưa nhập số liệu
      (chưa thể kết luận Đạt).
    </div>
    <div v-if="summary.periodMismatch > 0" style="margin-top: 4px">
      • Phát hiện <strong>{{ summary.periodMismatch }}</strong> chỉ tiêu lệch chu kỳ trung bình lấy
      mẫu (cần kiểm tra và rà soát lại).
    </div>
  </div>

  <!-- Dải chỉ số tổng hợp -->
  <div v-if="summary.total > 0" class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Thông số đã nhập</span>
        <div class="kpi-icon"><i class="ti ti-list-numbers"></i></div>
      </div>
      <div class="kpi-value">{{ summary.total }}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Đạt quy chuẩn</span>
        <div class="kpi-icon"><i class="ti ti-circle-check"></i></div>
      </div>
      <div class="kpi-value" style="color: var(--success)">{{ summary.pass }}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Cảnh báo (&gt;80% ngưỡng)</span>
        <div class="kpi-icon warn"><i class="ti ti-alert-triangle"></i></div>
      </div>
      <div class="kpi-value" style="color: var(--warn)">{{ summary.near }}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Vượt ngưỡng QCVN</span>
        <div class="kpi-icon danger"><i class="ti ti-circle-x"></i></div>
      </div>
      <div class="kpi-value" style="color: var(--red)">{{ summary.fail }}</div>
    </div>
  </div>
</template>
