<script setup>
defineProps({
  stats: { type: Object, required: true },
  formatNumber: { type: Function, required: true },
});
</script>

<template>
  <!-- Hàng 1: bốn chỉ số chính -->
  <div class="kpi-grid">
    <!-- Chỉ số 1: tổng số dự án -->
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Tổng số dự án</span>
        <div class="kpi-icon"><i class="ti ti-folder"></i></div>
      </div>
      <div class="kpi-value">{{ formatNumber(stats.kpis.totalProjects) }}</div>
      <div class="kpi-sub">
        <i class="ti ti-map-pin" style="color: var(--accent)"></i>
        Đã định vị GIS:
        <strong>{{ stats.kpis.gisMappedProjects }}/{{ stats.kpis.totalProjects }}</strong> dự án
      </div>
    </div>

    <!-- Chỉ số 2: dự án Nhóm I và II -->
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Dự án Nhóm I &amp; II</span>
        <div class="kpi-icon warn"><i class="ti ti-alert-triangle"></i></div>
      </div>
      <div class="kpi-value" style="color: var(--warn)">
        {{ formatNumber(stats.kpis.highRiskProjects) }}
      </div>
      <div class="kpi-sub">
        Chiếm
        <strong
          >{{
            stats.kpis.totalProjects > 0
              ? Math.round((stats.kpis.highRiskProjects / stats.kpis.totalProjects) * 100)
              : 0
          }}%</strong
        >
        dự án nguy cơ MT cao &amp; TB
        <span
          v-if="stats.kpis.needsReviewProjects > 0"
          style="display: block; color: var(--red); margin-top: 2px"
        >
          <strong>{{ stats.kpis.needsReviewProjects }}</strong> dự án cần rà soát pháp lý
        </span>
      </div>
    </div>

    <!-- Chỉ số 3: tỷ lệ mẫu đạt QCVN -->
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Tỷ lệ mẫu đạt QCVN</span>
        <div class="kpi-icon" :class="{ danger: stats.kpis.failSamples > 0 }">
          <i class="ti ti-flask-2"></i>
        </div>
      </div>
      <div
        class="kpi-value"
        :style="{ color: stats.kpis.failSamples > 0 ? 'var(--red)' : 'var(--success)' }"
      >
        {{ stats.kpis.complianceRate }}%
      </div>
      <div class="kpi-sub" style="display: flex; gap: 8px; flex-wrap: wrap">
        <span style="color: var(--success); font-weight: 600"
          >{{ stats.kpis.passSamples }} đạt</span
        >
        <span style="color: var(--warn); font-weight: 600"
          >{{ stats.kpis.warnSamples }} cảnh báo</span
        >
        <span style="color: var(--red); font-weight: 600">{{ stats.kpis.failSamples }} vượt</span>
        <span v-if="stats.kpis.incompleteSamples > 0" style="color: #475569; font-weight: 600"
          >{{ stats.kpis.incompleteSamples }} thiếu chỉ tiêu</span
        >
        <span v-if="stats.kpis.needsReviewSamples > 0" style="color: #4b5563; font-weight: 600"
          >{{ stats.kpis.needsReviewSamples }} rà soát</span
        >
      </div>
    </div>

    <!-- Chỉ số 4: tiến độ hoàn thiện hồ sơ -->
    <div class="kpi-card">
      <div class="kpi-card-top">
        <span class="kpi-label">Tiến độ hoàn thiện hồ sơ</span>
        <div class="kpi-icon info"><i class="ti ti-checklist"></i></div>
      </div>
      <div class="kpi-value" style="color: var(--info)">{{ stats.kpis.avgChecklistPercent }}%</div>
      <div class="kpi-sub">
        Hoàn tất 100%:
        <strong>{{ stats.kpis.completedChecklistProjects }}/{{ stats.kpis.totalProjects }}</strong>
        hồ sơ
      </div>
    </div>
  </div>
</template>
