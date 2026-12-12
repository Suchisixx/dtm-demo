<script setup>
defineProps({
  activeBaseMap: { type: String, required: true },
  showAdminBoundary: { type: Boolean, required: true },
  showImpactBuffers: { type: Boolean, required: true },
  showSensitiveLayers: { type: Boolean, required: true },
});

const emit = defineEmits([
  'switch-basemap',
  'toggle-admin-boundary',
  'toggle-impact-buffers',
  'toggle-sensitive-layers',
]);
</script>

<template>
  <!-- Bộ chuyển lớp nền bản đồ ở góc trên bên trái -->
  <div class="gis-floating-controls left">
    <button
      type="button"
      class="gis-ctrl-pill"
      :class="{ active: activeBaseMap === 'landuse' }"
      title="Bản đồ phân vùng đất (KCN, Khu dân cư, Rừng, Nông nghiệp)"
      @click="emit('switch-basemap', 'landuse')"
    >
      <i class="ti ti-polygon"></i>
      <span>Phân vùng đất</span>
    </button>
    <button
      type="button"
      class="gis-ctrl-pill"
      :class="{ active: activeBaseMap === 'voyager' }"
      title="Bản đồ Vector hiện đại, tối giản"
      @click="emit('switch-basemap', 'voyager')"
    >
      <i class="ti ti-map"></i>
      <span>Tinh gọn</span>
    </button>
    <button
      type="button"
      class="gis-ctrl-pill"
      :class="{ active: activeBaseMap === 'satellite' }"
      title="Ảnh vệ tinh kết hợp nhãn địa danh"
      @click="emit('switch-basemap', 'satellite')"
    >
      <i class="ti ti-satellite"></i>
      <span>Vệ tinh</span>
    </button>
  </div>

  <!-- Các nút bật/tắt lớp bản đồ ở góc trên bên phải -->
  <div class="gis-floating-controls right">
    <button
      type="button"
      class="gis-ctrl-pill"
      :class="{ active: showAdminBoundary }"
      title="Hiển thị ranh giới hành chính Tỉnh/Thành phố và Phường/Xã"
      @click="emit('toggle-admin-boundary')"
    >
      <i class="ti ti-border-outer"></i>
      <span>Ranh giới hành chính</span>
    </button>
    <button
      type="button"
      class="gis-ctrl-pill"
      :class="{ active: showImpactBuffers }"
      title="Hiển thị vòng tròn phạm vi bán kính ảnh hưởng môi trường của từng dự án"
      @click="emit('toggle-impact-buffers')"
    >
      <i class="ti ti-radar-2"></i>
      <span>Vùng đệm tác động</span>
    </button>
    <button
      type="button"
      class="gis-ctrl-pill"
      :class="{ active: showSensitiveLayers }"
      title="Hiển thị các Khu công nghiệp và Vùng bảo tồn / Nhạy cảm môi trường trên bản đồ"
      @click="emit('toggle-sensitive-layers')"
    >
      <i class="ti ti-layers-linked"></i>
      <span>Lớp KCN &amp; Vùng bảo tồn</span>
    </button>
  </div>

  <div class="map-legend">
    <div class="legend-title">Chú giải GIS Môi trường</div>
    <div class="legend-item">
      <span class="color-dot" style="background: #e74c3c"></span> Nhóm I (ĐTM cấp Bộ / Nguy cơ cao)
    </div>
    <div class="legend-item">
      <span class="color-dot" style="background: #e67e22"></span> Nhóm II (ĐTM / GPMT)
    </div>
    <div class="legend-item">
      <span class="color-dot" style="background: #f1c40f"></span> Nhóm III (GPMT / ĐKMT)
    </div>
    <div class="legend-item">
      <span class="color-dot" style="background: #27ae60"></span> Nhóm IV (ĐKMT / Ít nguy cơ)
    </div>
    <div class="legend-item">
      <span class="color-dot" style="background: #6b7280"></span> Cần rà soát / Chưa đủ dữ liệu
    </div>
    <div class="legend-divider"></div>
    <div class="legend-item">
      <span
        class="color-ring"
        style="border-color: #7c3aed; background: rgba(139, 92, 246, 0.2)"
      ></span>
      Khu công nghiệp tập trung
    </div>
    <div class="legend-item">
      <span
        class="color-ring"
        style="border-color: #d65b5b; background: rgba(214, 91, 91, 0.18)"
      ></span>
      Khu bảo tồn / Di sản / Nguồn nước
    </div>
    <div class="legend-item">
      <span
        class="color-ring"
        style="border-color: #15803d; background: rgba(22, 163, 74, 0.14)"
      ></span>
      Ranh giới Tỉnh / Phường-Xã
    </div>
  </div>
</template>

<style scoped>
.gis-floating-controls {
  position: absolute;
  top: 12px;
  z-index: 900;
  display: flex;
  gap: 4px;
  background: rgba(255, 255, 255, 0.96);
  padding: 4px;
  border-radius: 8px;
  border: 1px solid var(--border);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.gis-floating-controls.left {
  left: 12px;
}

.gis-floating-controls.right {
  right: 12px;
}

.gis-ctrl-pill {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text2);
  font-size: 11.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.gis-ctrl-pill:hover {
  background: var(--surface2);
  color: var(--text);
}

.gis-ctrl-pill.active {
  background: var(--accent);
  color: #ffffff;
}

.map-legend {
  position: absolute;
  bottom: 20px;
  right: 16px;
  background: rgba(255, 255, 255, 0.96);
  padding: 12px 14px;
  border-radius: var(--radius);
  box-shadow: var(--shadow-md);
  z-index: 900;
  pointer-events: none;
  border: 1px solid var(--border);
}

.legend-title {
  font-weight: 600;
  margin-bottom: 8px;
  font-size: 11px;
  color: var(--text2);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  margin-bottom: 5px;
  color: var(--text);
}

.legend-item:last-child {
  margin-bottom: 0;
}

.legend-divider {
  height: 1px;
  background: var(--border);
  margin: 6px 0;
}

.color-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
}

.color-ring {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1.5px dashed;
  display: inline-block;
  flex-shrink: 0;
}
</style>
