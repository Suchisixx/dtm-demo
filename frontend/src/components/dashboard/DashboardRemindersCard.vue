<script setup>
defineProps({
  stats: { type: Object, required: true },
  scanningDeadlines: { type: Boolean, default: false },
  deadlineActionMsg: { type: String, default: '' },
  completingDeadlineId: { type: [Number, String], default: null },
  formatDate: { type: Function, required: true },
  getDeadlineBadgeMeta: { type: Function, required: true },
});

const emit = defineEmits(['scan-deadlines', 'complete-deadline', 'view-project']);
</script>

<template>
  <!-- Giám sát nhắc hạn tuân thủ môi trường -->
  <div class="card" style="margin-top: 16px">
    <div
      style="
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 14px;
      "
    >
      <div>
        <div class="card-title">
          <i class="ti ti-calendar-event"></i>
          <span>Giám sát Nhắc hạn Tuân thủ Môi trường</span>
        </div>
        <div style="font-size: 12.5px; color: var(--text3); margin-top: 2px">
          Theo dõi hạn nộp báo cáo công tác BVMT định kỳ, quan trắc chất thải và gia hạn Giấy phép
          môi trường
        </div>
      </div>
      <div class="no-print" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
        <span class="chip" style="background: #fee2e2; color: #991b1b; border: 1px solid #fecaca">
          Quá hạn: <strong>{{ stats.kpis.quaHanCount || 0 }}</strong>
        </span>
        <span class="chip" style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a">
          Sắp đến hạn: <strong>{{ stats.kpis.sapDenHanCount || 0 }}</strong>
        </span>
        <span class="chip" style="background: #dcfce7; color: #166534; border: 1px solid #bbf7d0">
          Trong hạn: <strong>{{ stats.kpis.trongHanCount || 0 }}</strong>
        </span>
        <button
          type="button"
          class="btn-secondary btn-sm"
          :disabled="scanningDeadlines"
          @click="emit('scan-deadlines')"
        >
          <i class="ti" :class="scanningDeadlines ? 'ti-loader-2 ti-spin' : 'ti-radar'"></i>
          <span>{{ scanningDeadlines ? 'Đang quét...' : 'Quét hạn ngay' }}</span>
        </button>
      </div>
    </div>

    <div
      v-if="deadlineActionMsg"
      style="
        margin-bottom: 12px;
        padding: 8px 12px;
        border-radius: var(--radius-sm);
        background: var(--bg);
        border: 1px solid var(--border);
        font-size: 12.5px;
        color: var(--text2);
      "
    >
      {{ deadlineActionMsg }}
    </div>

    <div
      v-if="!stats.upcomingDeadlines || stats.upcomingDeadlines.length === 0"
      style="
        padding: 14px;
        background: var(--bg);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        font-size: 13px;
        color: var(--text2);
        display: flex;
        align-items: center;
        gap: 8px;
      "
    >
      <i class="ti ti-calendar-check" style="color: var(--success)"></i>
      <span
        >Chưa có mốc nhắc hạn nào đang chờ xử lý. Mở một dự án để khởi tạo lịch nghĩa vụ mặc định
        theo hồ sơ.</span
      >
    </div>

    <div v-else style="display: flex; flex-direction: column; gap: 8px">
      <div
        v-for="ob in stats.upcomingDeadlines"
        :key="ob.id"
        style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          padding: 10px 14px;
          border: 1px solid var(--border);
          border-radius: var(--radius);
          background: var(--surface);
        "
      >
        <div style="min-width: 220px; flex: 1">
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
            <span>{{ ob.tieu_de }}</span>
            <span class="chip chip-gray" style="height: 20px; font-size: 11px; padding: 0 7px">{{
              ob.nhan_chu_ky
            }}</span>
          </div>
          <div
            style="
              font-size: 12px;
              color: var(--text3);
              margin-top: 3px;
              display: flex;
              align-items: center;
              gap: 8px;
              flex-wrap: wrap;
            "
          >
            <span
              v-if="ob.project_name"
              style="color: var(--accent); font-weight: 500; cursor: pointer"
              @click="emit('view-project', ob.project_id)"
            >
              <i class="ti ti-folder"></i> {{ ob.project_name }}
            </span>
            <span
              >· Hạn nộp:
              <strong style="color: var(--text2)">{{ formatDate(ob.han_nop) }}</strong></span
            >
            <span v-if="ob.can_cu_phap_ly">· {{ ob.can_cu_phap_ly }}</span>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
          <span
            class="chip"
            :style="{
              background: getDeadlineBadgeMeta(ob.muc_canh_bao).badgeBg,
              color: getDeadlineBadgeMeta(ob.muc_canh_bao).badgeColor,
              border: '1px solid ' + getDeadlineBadgeMeta(ob.muc_canh_bao).badgeBorder,
              fontWeight: 600,
            }"
          >
            {{ ob.nhan_trang_thai }}
          </span>
          <button
            type="button"
            class="btn-secondary btn-sm no-print"
            :disabled="completingDeadlineId === ob.id"
            @click="emit('complete-deadline', ob)"
          >
            <i class="ti ti-check"></i>
            <span>{{ completingDeadlineId === ob.id ? 'Đang lưu...' : 'Hoàn thành' }}</span>
          </button>
          <button
            type="button"
            class="btn-secondary btn-sm no-print"
            @click="emit('view-project', ob.project_id)"
          >
            <span>Hồ sơ</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
