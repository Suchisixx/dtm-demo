<script setup>
defineProps({
  filteredProjects: { type: Array, required: true },
  selectedProjectId: { type: [Number, String], default: null },
  getNhomColor: { type: Function, required: true },
  formatHoSoLabel: { type: Function, required: true },
  getQcvnBadgeMeta: { type: Function, required: true },
});

const emit = defineEmits(['focus-project', 'view-project']);
</script>

<template>
  <!-- Danh sách dự án bên trái -->
  <div class="projects-list-side">
    <div class="side-header">
      <span>Danh sách dự án định vị ({{ filteredProjects.length }})</span>
    </div>
    <div class="side-scroll">
      <div v-if="filteredProjects.length === 0" class="empty-side">
        <i class="ti ti-map-off" style="font-size: 24px; display: block; margin-bottom: 6px"></i>
        Không tìm thấy dự án phù hợp với bộ lọc.
      </div>
      <div
        v-for="p in filteredProjects"
        :key="p.id"
        class="project-mini-card"
        :class="{ active: selectedProjectId === p.id }"
        @click="emit('focus-project', p)"
      >
        <div class="p-header">
          <span class="p-nhom-badge" :style="{ backgroundColor: getNhomColor(p.nhom_du_an) }">
            {{ p.nhom_du_an || 'Cần rà soát' }}
          </span>
          <span class="p-hs-badge">{{ formatHoSoLabel(p.loai_ho_so) }}</span>
          <span
            v-if="p.quan_trac_gan_nhat_trang_thai"
            class="p-qcvn-badge"
            :class="getQcvnBadgeMeta(p.quan_trac_gan_nhat_trang_thai).cls"
          >
            {{ getQcvnBadgeMeta(p.quan_trac_gan_nhat_trang_thai).listLabel }}
          </span>
        </div>
        <div class="p-title">{{ p.ten_du_an }}</div>
        <div class="p-meta">
          <i class="ti ti-map-pin" style="color: var(--text3)"></i>
          <span>{{ p.dia_chi || p.tinh || 'Chưa rõ địa chỉ' }}</span>
        </div>
        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 6px;
            padding-top: 6px;
            border-top: 1px solid var(--border);
          "
        >
          <span class="p-user">
            <i class="ti ti-radar-2" style="color: var(--accent)"></i>
            R={{ ((p.impact_radius_meters || 1000) / 1000).toFixed(1) }}km •
            {{ p.user_name }}
          </span>
          <button
            type="button"
            class="btn-ghost btn-sm"
            style="height: 24px; padding: 0 8px; font-size: 11px"
            @click.stop="emit('view-project', p.id)"
          >
            <span>Mở hồ sơ</span>
            <i class="ti ti-arrow-right"></i>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.projects-list-side {
  width: 320px;
  border-right: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.side-header {
  padding: 12px 16px;
  font-weight: 600;
  font-size: 12.5px;
  color: var(--text2);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
}

.side-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty-side {
  font-size: 12.5px;
  color: var(--text3);
  text-align: center;
  padding: 36px 12px;
}

.project-mini-card {
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  cursor: pointer;
  background: var(--surface);
  transition: all 0.15s ease;
}

.project-mini-card:hover {
  border-color: var(--accent);
  background: var(--surface-hover);
}

.project-mini-card.active {
  border-color: var(--accent);
  background: var(--accent2);
}

.p-header {
  display: flex;
  gap: 6px;
  margin-bottom: 6px;
  flex-wrap: wrap;
}

.p-nhom-badge {
  font-size: 10.5px;
  font-weight: 600;
  color: #fff;
  padding: 2px 7px;
  border-radius: 4px;
}

.p-hs-badge {
  font-size: 10.5px;
  font-weight: 600;
  background: var(--surface2);
  color: var(--text2);
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid var(--border);
}

.p-qcvn-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 4px;
}
.p-qcvn-badge.vuot_nguong {
  background: var(--red-bg);
  color: var(--red);
}
.p-qcvn-badge.canh_bao {
  background: var(--warn-bg);
  color: var(--warn);
}
.p-qcvn-badge.dat,
.p-qcvn-badge.dat_chuan {
  background: var(--success-bg);
  color: var(--success);
}
.p-qcvn-badge.chua_du_thong_so {
  background: #eff4f8;
  color: #475569;
}
.p-qcvn-badge.can_ra_soat {
  background: #f3f4f6;
  color: #4b5563;
}

.p-title {
  font-weight: 600;
  font-size: 13.5px;
  color: var(--text);
  line-height: 1.35;
  margin-bottom: 4px;
}

.p-meta {
  font-size: 12px;
  color: var(--text2);
  display: flex;
  align-items: flex-start;
  gap: 4px;
  line-height: 1.4;
}

.p-user {
  font-size: 11.5px;
  color: var(--text3);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

@media (max-width: 900px) {
  .projects-list-side {
    width: 100%;
    border-right: none;
    border-top: 1px solid var(--border);
    max-height: 280px;
  }
}
</style>
