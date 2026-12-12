<script setup>
defineProps({
  showSamplesDrawer: { type: Boolean, default: false },
  loadedSamples: { type: Array, required: true },
  sampleId: { type: [Number, String], default: null },
  sampleLimit: { type: Number, required: true },
  currentPage: { type: Number, required: true },
  totalPages: { type: Number, required: true },
});
const emit = defineEmits([
  'close',
  'new-sample',
  'select-sample',
  'delete-sample',
  'update:sampleLimit',
  'fetch-samples',
]);
</script>

<template>
  <!-- Ngăn trượt chứa các mẫu đã lưu -->
  <div v-if="showSamplesDrawer" class="drawer-overlay no-print" @click.self="emit('close')">
    <div class="drawer-panel drawer-sm">
      <div class="drawer-header">
        <div class="drawer-title">
          <i class="ti ti-flask-2" style="color: var(--accent)"></i>
          <span>Danh sách Mẫu quan trắc đã lưu</span>
        </div>
        <button type="button" class="drawer-close-btn" @click="emit('close')">
          <i class="ti ti-x"></i>
        </button>
      </div>

      <div class="drawer-body">
        <button
          type="button"
          class="btn-primary"
          style="width: 100%; margin-bottom: 16px"
          @click="
            emit('new-sample');
            emit('close');
          "
        >
          <i class="ti ti-plus"></i>
          <span>Tạo mẫu quan trắc mới</span>
        </button>

        <div
          v-if="loadedSamples.length === 0"
          style="text-align: center; padding: 36px 16px; color: var(--text3); font-size: 13px"
        >
          Chưa có mẫu quan trắc nào được lưu.
        </div>

        <div v-else style="display: flex; flex-direction: column; gap: 8px">
          <div v-for="s in loadedSamples" :key="s.id" class="project-item">
            <button
              type="button"
              class="project-btn"
              :class="{ active: sampleId === s.id }"
              @click="
                emit('select-sample', s);
                emit('close');
              "
            >
              <div>{{ s.name }}</div>
              <div
                v-if="s.project_name"
                style="
                  font-size: 11.5px;
                  color: var(--text3);
                  font-weight: 400;
                  margin-top: 2px;
                  display: flex;
                  align-items: center;
                  gap: 4px;
                "
              >
                <i class="ti ti-link"></i>
                <span>{{ s.project_name }}</span>
              </div>
            </button>
            <button
              type="button"
              class="btn-delete-project"
              title="Xóa mẫu"
              @click="emit('delete-sample', s.id)"
            >
              <i class="ti ti-trash"></i>
            </button>
          </div>
        </div>

        <div
          style="
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 16px;
            font-size: 12px;
            color: var(--text2);
          "
        >
          <span>Số lượng hiển thị:</span>
          <select
            :value="sampleLimit"
            style="width: 100px; height: 30px; font-size: 12px"
            @change="
              emit('update:sampleLimit', Number($event.target.value));
              emit('fetch-samples', 1);
            "
          >
            <option :value="10">10 / trang</option>
            <option :value="20">20 / trang</option>
            <option :value="50">50 / trang</option>
          </select>
        </div>

        <div v-if="totalPages > 1" class="pagination-container">
          <button
            type="button"
            class="pagination-btn"
            :disabled="currentPage === 1"
            @click="emit('fetch-samples', currentPage - 1)"
          >
            &lt;
          </button>
          <button
            v-for="page in totalPages"
            :key="page"
            type="button"
            class="pagination-btn"
            :class="{ active: page === currentPage }"
            @click="emit('fetch-samples', page)"
          >
            {{ page }}
          </button>
          <button
            type="button"
            class="pagination-btn"
            :disabled="currentPage === totalPages"
            @click="emit('fetch-samples', currentPage + 1)"
          >
            &gt;
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
