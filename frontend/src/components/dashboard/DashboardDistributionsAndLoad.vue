<script setup>
defineProps({
  stats: { type: Object, required: true },
  donutSegments: { type: Array, required: true },
  dossierMeta: { type: Array, required: true },
  authorityMeta: { type: Array, required: true },
  sensitiveMeta: { type: Array, required: true },
  formatNumber: { type: Function, required: true },
  formatDate: { type: Function, required: true },
  getDashboardSampleBadge: { type: Function, required: true },
});

const emit = defineEmits(['view-qcvn-sample']);
</script>

<template>
  <!-- Hàng 2: biểu đồ và cơ cấu -->
  <div class="dash-two-col">
    <!-- Bên trái: nhóm dự án và loại hồ sơ -->
    <div class="card" style="margin-bottom: 0">
      <div class="card-header">
        <div>
          <div class="card-title">
            <i class="ti ti-chart-pie"></i>
            <span>Phân bố Nhóm Dự án &amp; Hồ sơ Môi trường</span>
          </div>
          <div style="font-size: 12px; color: var(--text3); margin-top: 2px">
            {{
              legalBasis?.dashboardSubText ||
              'Theo Điều 28 Luật BVMT 2020, NĐ 08/2022 (NĐ 48/2026 • 49/VBHN-BNNMT & 55/VBHN-BNNMT)'
            }}
          </div>
        </div>
      </div>

      <div class="dash-donut-layout">
        <div class="dash-donut-wrap">
          <svg viewBox="0 0 144 144" class="dash-donut-svg">
            <circle cx="72" cy="72" r="56" fill="none" stroke="var(--surface2)" stroke-width="16" />
            <circle
              v-for="seg in donutSegments"
              v-show="seg.count > 0"
              :key="seg.key"
              cx="72"
              cy="72"
              r="56"
              fill="none"
              :stroke="seg.color"
              stroke-width="16"
              :stroke-dasharray="seg.dashArray"
              :stroke-dashoffset="seg.dashOffset"
              transform="rotate(-90 72 72)"
            />
            <text
              x="72"
              y="68"
              text-anchor="middle"
              style="font-size: 22px; font-weight: 700; fill: var(--text)"
            >
              {{ stats.kpis.totalProjects }}
            </text>
            <text
              x="72"
              y="85"
              text-anchor="middle"
              style="
                font-size: 10.5px;
                font-weight: 600;
                fill: var(--text3);
                text-transform: uppercase;
              "
            >
              Dự án
            </text>
          </svg>
        </div>

        <div class="dash-legend-list">
          <div v-for="seg in donutSegments" :key="seg.key" class="dash-legend-row">
            <div style="display: flex; align-items: center; gap: 8px">
              <span
                style="width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0"
                :style="{ background: seg.color }"
              ></span>
              <span style="font-size: 13px; color: var(--text2); font-weight: 500">{{
                seg.label
              }}</span>
            </div>
            <div style="font-size: 13px; color: var(--text)">
              <strong>{{ seg.count }}</strong>
              <span style="color: var(--text3); font-size: 12px; margin-left: 4px"
                >({{ seg.percent }}%)</span
              >
            </div>
          </div>
        </div>
      </div>

      <div class="divider"></div>

      <div class="dash-split-sub">
        <div>
          <div class="dash-sub-title">Loại hồ sơ pháp lý</div>
          <div style="display: flex; flex-direction: column; gap: 8px">
            <div v-for="d in dossierMeta" :key="d.key" class="dash-mini-stat-row">
              <div>
                <div style="font-size: 13px; font-weight: 600; color: var(--text)">
                  {{ d.label }}
                </div>
                <div style="font-size: 11.5px; color: var(--text3)">{{ d.desc }}</div>
              </div>
              <span class="chip" :style="{ background: d.bg, color: d.color }">{{
                stats.distributions.byDossier?.[d.key] || 0
              }}</span>
            </div>
          </div>
        </div>

        <div>
          <div class="dash-sub-title">Thẩm quyền cấp phép</div>
          <div style="display: flex; flex-direction: column; gap: 8px">
            <div
              v-for="a in authorityMeta.filter(
                (a) =>
                  a.key !== 'chua_xac_dinh' || (stats.distributions.byAuthority?.[a.key] || 0) > 0
              )"
              :key="a.key"
              class="dash-mini-stat-row"
            >
              <div
                style="
                  display: flex;
                  align-items: center;
                  gap: 8px;
                  font-size: 13px;
                  color: var(--text2);
                  font-weight: 500;
                "
              >
                <i class="ti" :class="a.icon" style="color: var(--accent); font-size: 16px"></i>
                <span>{{ a.label }}</span>
              </div>
              <strong style="font-size: 13px; color: var(--text)">{{
                stats.distributions.byAuthority?.[a.key] || 0
              }}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Bên phải: kết quả quan trắc QCVN và cảnh báo -->
    <div class="card" style="margin-bottom: 0">
      <div class="card-header">
        <div>
          <div class="card-title">
            <i class="ti ti-activity"></i>
            <span>Kết quả Quan trắc theo Quy chuẩn (QCVN)</span>
          </div>
          <div style="font-size: 12px; color: var(--text3); margin-top: 2px">
            Phân tích tỷ lệ Đạt / Cảnh báo / Vượt ngưỡng / Thiếu chỉ tiêu / Cần rà soát
          </div>
        </div>
        <div
          style="display: flex; gap: 8px; font-size: 11.5px; color: var(--text2); flex-wrap: wrap"
        >
          <span style="display: inline-flex; align-items: center; gap: 4px"
            ><i style="width: 8px; height: 8px; border-radius: 2px; background: var(--success)"></i>
            Đạt</span
          >
          <span style="display: inline-flex; align-items: center; gap: 4px"
            ><i style="width: 8px; height: 8px; border-radius: 2px; background: var(--warn)"></i>
            Cảnh báo</span
          >
          <span style="display: inline-flex; align-items: center; gap: 4px"
            ><i style="width: 8px; height: 8px; border-radius: 2px; background: var(--red)"></i>
            Vượt</span
          >
          <span style="display: inline-flex; align-items: center; gap: 4px"
            ><i style="width: 8px; height: 8px; border-radius: 2px; background: #64748b"></i>
            Thiếu</span
          >
          <span style="display: inline-flex; align-items: center; gap: 4px"
            ><i style="width: 8px; height: 8px; border-radius: 2px; background: #9ca3af"></i> Rà
            soát</span
          >
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 12px">
        <div v-for="item in stats.distributions.byQcvnType" :key="item.type">
          <div
            style="
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 12.5px;
              margin-bottom: 5px;
            "
          >
            <span style="font-weight: 500; color: var(--text)">{{ item.label }}</span>
            <span style="color: var(--text3); font-size: 12px">
              <strong style="color: var(--text)">{{ item.total }}</strong> mẫu
              <template v-if="item.total > 0">
                ({{ item.dat || 0 }} đạt · {{ item.canh_bao || 0 }} CB ·
                {{ item.vuot_nguong || 0 }} vượt<template v-if="(item.chua_du_thong_so || 0) > 0">
                  · {{ item.chua_du_thong_so }} thiếu</template
                ><template v-if="(item.can_ra_soat || 0) > 0">
                  · {{ item.can_ra_soat }} rà soát</template
                >)
              </template>
            </span>
          </div>
          <div class="dash-bar-track">
            <template v-if="item.total > 0">
              <div
                v-if="item.dat > 0"
                class="dash-bar-seg pass"
                :style="{ width: (item.dat / item.total) * 100 + '%' }"
              ></div>
              <div
                v-if="item.canh_bao > 0"
                class="dash-bar-seg warn"
                :style="{ width: (item.canh_bao / item.total) * 100 + '%' }"
              ></div>
              <div
                v-if="item.vuot_nguong > 0"
                class="dash-bar-seg fail"
                :style="{ width: (item.vuot_nguong / item.total) * 100 + '%' }"
              ></div>
              <div
                v-if="item.chua_du_thong_so > 0"
                class="dash-bar-seg incomplete"
                :style="{ width: (item.chua_du_thong_so / item.total) * 100 + '%' }"
              ></div>
              <div
                v-if="item.can_ra_soat > 0"
                class="dash-bar-seg review"
                :style="{ width: (item.can_ra_soat / item.total) * 100 + '%' }"
              ></div>
            </template>
          </div>
        </div>
      </div>

      <div class="divider"></div>

      <div
        class="dash-sub-title"
        style="display: flex; justify-content: space-between; align-items: center"
      >
        <span>Mẫu quan trắc cần chú ý gần đây</span>
        <span style="font-weight: 400; text-transform: none; font-size: 11.5px; color: var(--text3)"
          >Nhấn để mở bảng thông số</span
        >
      </div>

      <div
        v-if="stats.alertSamples.length === 0"
        style="
          padding: 14px;
          background: var(--success-bg);
          border: 1px solid var(--success-border);
          border-radius: var(--radius);
          font-size: 13px;
          color: var(--success);
          display: flex;
          align-items: center;
          gap: 8px;
        "
      >
        <i class="ti ti-circle-check"></i>
        <span>Tất cả mẫu quan trắc hiện tại đều nằm trong giới hạn cho phép.</span>
      </div>
      <div v-else style="display: flex; flex-direction: column; gap: 8px">
        <div
          v-for="s in stats.alertSamples.slice(0, 4)"
          :key="s.id"
          class="dash-alert-item"
          @click="emit('view-qcvn-sample', s.id)"
        >
          <div style="min-width: 0">
            <div
              style="
                font-size: 13px;
                font-weight: 600;
                color: var(--text);
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
              "
            >
              <span>{{ s.name }}</span>
              <span
                v-if="s.project_name"
                style="font-size: 11.5px; font-weight: 500; color: var(--accent)"
              >
                <i class="ti ti-link"></i> {{ s.project_name }}
              </span>
            </div>
            <div style="font-size: 12px; color: var(--text3); margin-top: 2px">
              {{ s.type_label }} · {{ formatDate(s.created_at) }}
            </div>
          </div>
          <span class="chip-status" :class="getDashboardSampleBadge(s.status).cls">
            {{ getDashboardSampleBadge(s.status).label }}
          </span>
        </div>
      </div>
    </div>
  </div>

  <!-- Hàng 3: tải lượng môi trường và các nhóm đứng đầu -->
  <div class="dash-three-col" style="margin-top: 16px">
    <!-- Cột 1: tải lượng phát thải và yếu tố nhạy cảm -->
    <div class="card" style="margin-bottom: 0">
      <div class="card-title" style="margin-bottom: 12px">
        <i class="ti ti-droplet-half-2"></i>
        <span>Tải lượng Xả thải &amp; Yếu tố Nhạy cảm</span>
      </div>

      <div class="form-grid-2" style="margin-bottom: 14px">
        <div
          style="
            padding: 12px;
            background: var(--bg);
            border: 1px solid var(--border);
            border-radius: var(--radius);
          "
        >
          <div style="font-size: 11.5px; color: var(--text2); font-weight: 500">
            Tổng lưu lượng Nước thải
          </div>
          <div style="font-size: 18px; font-weight: 700; color: var(--accent); margin: 4px 0 2px">
            {{ formatNumber(stats.environmentalLoad.totalWastewater) }}
            <small style="font-size: 11.5px; font-weight: 500; color: var(--text3)">m³/ngày</small>
          </div>
          <div style="font-size: 11px; color: var(--text3)">
            {{ stats.environmentalLoad.projectsWithWastewater }} dự án phát sinh
          </div>
        </div>
        <div
          style="
            padding: 12px;
            background: var(--bg);
            border: 1px solid var(--border);
            border-radius: var(--radius);
          "
        >
          <div style="font-size: 11.5px; color: var(--text2); font-weight: 500">
            Tổng lưu lượng Khí thải
          </div>
          <div style="font-size: 18px; font-weight: 700; color: var(--info); margin: 4px 0 2px">
            {{ formatNumber(stats.environmentalLoad.totalAirEmission) }}
            <small style="font-size: 11.5px; font-weight: 500; color: var(--text3)">m³/giờ</small>
          </div>
          <div style="font-size: 11px; color: var(--text3)">
            {{ stats.environmentalLoad.projectsWithAirEmission }} dự án phát sinh
          </div>
        </div>
      </div>

      <div class="dash-sub-title">Đặc thù môi trường ghi nhận</div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px">
        <div
          v-for="sf in sensitiveMeta"
          :key="sf.key"
          style="
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 6px 10px;
            border: 1px solid var(--border);
            border-radius: var(--radius-sm);
            font-size: 12px;
          "
          :style="
            (stats.environmentalLoad.sensitiveCounts?.[sf.key] || 0) > 0
              ? {
                  background: 'var(--accent2)',
                  borderColor: 'var(--success-border)',
                  color: 'var(--accent)',
                }
              : { color: 'var(--text2)' }
          "
        >
          <span
            style="
              display: flex;
              align-items: center;
              gap: 6px;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            "
          >
            <i class="ti" :class="sf.icon"></i>
            <span>{{ sf.label }}</span>
          </span>
          <strong>{{ stats.environmentalLoad.sensitiveCounts?.[sf.key] || 0 }}</strong>
        </div>
      </div>
    </div>

    <!-- Cột 2: ngành nghề phổ biến -->
    <div class="card" style="margin-bottom: 0">
      <div class="card-title" style="margin-bottom: 12px">
        <i class="ti ti-building-factory"></i>
        <span>Phân bố theo Ngành nghề</span>
      </div>
      <div
        v-if="stats.distributions.topIndustries.length === 0"
        style="color: var(--text3); font-size: 13px; padding: 24px 0; text-align: center"
      >
        Chưa có dữ liệu ngành nghề dự án
      </div>
      <div v-else style="display: flex; flex-direction: column; gap: 12px">
        <div v-for="(ind, idx) in stats.distributions.topIndustries" :key="ind.code">
          <div
            style="
              display: flex;
              justify-content: space-between;
              font-size: 12.5px;
              margin-bottom: 4px;
            "
          >
            <span style="color: var(--text); font-weight: 500">{{ idx + 1 }}. {{ ind.label }}</span>
            <span style="color: var(--text2); font-weight: 600">{{ ind.count }} dự án</span>
          </div>
          <div class="dash-bar-track" style="height: 6px">
            <div
              style="height: 100%; background: var(--accent); border-radius: 3px"
              :style="{
                width: Math.max(8, (ind.count / (stats.kpis.totalProjects || 1)) * 100) + '%',
              }"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Cột 3: địa phương phổ biến -->
    <div class="card" style="margin-bottom: 0">
      <div class="card-title" style="margin-bottom: 12px">
        <i class="ti ti-map-pin"></i>
        <span>Phân bố theo Địa phương</span>
      </div>
      <div
        v-if="stats.distributions.topProvinces.length === 0"
        style="color: var(--text3); font-size: 13px; padding: 24px 0; text-align: center"
      >
        Chưa có dữ liệu địa phương
      </div>
      <div v-else style="display: flex; flex-direction: column; gap: 12px">
        <div v-for="(prov, idx) in stats.distributions.topProvinces" :key="prov.name">
          <div
            style="
              display: flex;
              justify-content: space-between;
              font-size: 12.5px;
              margin-bottom: 4px;
            "
          >
            <span style="color: var(--text); font-weight: 500">{{ idx + 1 }}. {{ prov.name }}</span>
            <span style="color: var(--text2); font-weight: 600">{{ prov.count }} dự án</span>
          </div>
          <div class="dash-bar-track" style="height: 6px">
            <div
              style="height: 100%; background: var(--info); border-radius: 3px"
              :style="{
                width: Math.max(8, (prov.count / (stats.kpis.totalProjects || 1)) * 100) + '%',
              }"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dash-two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.dash-three-col {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
  gap: 16px;
}

.dash-donut-layout {
  display: flex;
  align-items: center;
  gap: 24px;
}

.dash-donut-wrap {
  width: 136px;
  height: 136px;
  flex-shrink: 0;
}

.dash-donut-svg {
  width: 100%;
  height: 100%;
}

.dash-legend-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dash-legend-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--bg);
  border-radius: var(--radius-sm);
}

.dash-split-sub {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.dash-sub-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text3);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 10px;
}

.dash-mini-stat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.dash-bar-track {
  width: 100%;
  height: 8px;
  background: var(--surface2);
  border-radius: 4px;
  overflow: hidden;
  display: flex;
}

.dash-bar-seg {
  height: 100%;
  transition: width 0.3s ease;
}

.dash-bar-seg.pass {
  background: var(--success);
}
.dash-bar-seg.warn {
  background: var(--warn);
}
.dash-bar-seg.fail {
  background: var(--red);
}
.dash-bar-seg.incomplete {
  background: #64748b;
}
.dash-bar-seg.review {
  background: #9ca3af;
}
.chip-status.neutral {
  background: #f3f4f6;
  color: #374151;
  border-color: #d1d5db;
}

.dash-alert-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;
}

.dash-alert-item:hover {
  border-color: var(--accent);
  background: var(--surface-hover);
}

@media (max-width: 1100px) {
  .dash-two-col,
  .dash-three-col {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .dash-donut-layout,
  .dash-split-sub {
    grid-template-columns: 1fr;
    flex-direction: column;
  }
}
</style>
