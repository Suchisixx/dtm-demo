<script setup>
defineProps({
  searchQuery: { type: String, default: '' },
  filterNhom: { type: String, default: '' },
  filterHoSo: { type: String, default: '' },
  filterQcvn: { type: String, default: '' },
  filterTinh: { type: String, default: '' },
  uniqueProvinces: { type: Array, required: true },
  filteredCount: { type: Number, required: true },
  totalCount: { type: Number, required: true },
});

const emit = defineEmits([
  'update:searchQuery',
  'update:filterNhom',
  'update:filterHoSo',
  'update:filterQcvn',
  'update:filterTinh',
]);
</script>

<template>
  <!-- Thanh bộ lọc -->
  <div class="map-toolbar">
    <div style="position: relative; min-width: 200px; flex: 1; max-width: 260px">
      <i
        class="ti ti-search"
        style="
          position: absolute;
          left: 11px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text3);
        "
      ></i>
      <input
        :value="searchQuery"
        type="text"
        placeholder="Tìm tên dự án, địa chỉ..."
        style="padding-left: 32px; height: 36px"
        @input="emit('update:searchQuery', $event.target.value)"
      />
    </div>

    <div class="toolbar-select-group">
      <label>Nhóm:</label>
      <select
        :value="filterNhom"
        style="width: 136px; height: 36px"
        @change="emit('update:filterNhom', $event.target.value)"
      >
        <option value="">Tất cả nhóm</option>
        <option value="Nhóm I">Nhóm I</option>
        <option value="Nhóm II">Nhóm II</option>
        <option value="Nhóm III">Nhóm III</option>
        <option value="Nhóm IV">Nhóm IV</option>
        <option value="Cần rà soát">Cần rà soát</option>
      </select>
    </div>

    <div class="toolbar-select-group">
      <label>Hồ sơ:</label>
      <select
        :value="filterHoSo"
        style="width: 142px; height: 36px"
        @change="emit('update:filterHoSo', $event.target.value)"
      >
        <option value="">Tất cả hồ sơ</option>
        <option value="DTM">ĐTM</option>
        <option value="GPMT">GPMT</option>
        <option value="DKMT">ĐKMT</option>
        <option value="CHUA_XAC_DINH">Chưa xác định</option>
      </select>
    </div>

    <div class="toolbar-select-group">
      <label>Quan trắc:</label>
      <select
        :value="filterQcvn"
        style="width: 155px; height: 36px"
        @change="emit('update:filterQcvn', $event.target.value)"
      >
        <option value="">Mọi trạng thái</option>
        <option value="vuot_nguong">Vượt ngưỡng</option>
        <option value="canh_bao">Cảnh báo</option>
        <option value="dat">Đạt chuẩn</option>
        <option value="chua_du_thong_so">Thiếu chỉ tiêu</option>
        <option value="can_ra_soat">Cần rà soát</option>
      </select>
    </div>

    <div class="toolbar-select-group">
      <label>Địa phương:</label>
      <select
        :value="filterTinh"
        style="width: 160px; height: 36px"
        @change="emit('update:filterTinh', $event.target.value)"
      >
        <option value="">Tất cả Tỉnh/TP</option>
        <option v-for="tinh in uniqueProvinces" :key="tinh" :value="tinh">{{ tinh }}</option>
      </select>
    </div>

    <div style="margin-left: auto; display: flex; align-items: center; gap: 8px">
      <span class="chip chip-gray">
        <i class="ti ti-map-pin" style="color: var(--accent)"></i>
        Hiển thị <strong>{{ filteredCount }}</strong> / {{ totalCount }} dự án
      </span>
    </div>
  </div>
</template>

<style scoped>
.map-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}

.toolbar-select-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.toolbar-select-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text2);
  white-space: nowrap;
}
</style>
