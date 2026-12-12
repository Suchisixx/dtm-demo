<script setup>
defineProps({
  projects: { type: Array, required: true },
  paginatedProjects: { type: Array, required: true },
  industriesMeta: { type: Object, required: true },
  getProjectSensitiveMeta: { type: Function, required: true },
  projectCurrentPage: { type: Number, required: true },
  projectPageSize: { type: Number, required: true },
  projectTotalPages: { type: Number, required: true },
});
const emit = defineEmits([
  'verify-sensitive',
  'delete-project',
  'update:projectPage',
  'update:projectPageSize',
]);
</script>

<template>
  <div id="admin-projects" class="admin-subpage">
    <div class="admin-section-header">
      <div class="admin-section-title" style="display: flex; align-items: center; gap: 8px">
        <span>Quản lý hồ sơ dự án toàn hệ thống</span>
        <span class="chip chip-gray" style="font-size: 12px">{{ projects.length }}</span>
      </div>
    </div>
    <div style="overflow-x: auto">
      <table class="saas-table">
        <thead>
          <tr>
            <th>Tên dự án</th>
            <th>Chuyên viên phụ trách</th>
            <th>Ngành nghề</th>
            <th>Xác minh nhạy cảm</th>
            <th>Thời gian tạo</th>
            <th style="width: 220px; text-align: right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="projects.length === 0">
            <td colspan="6" style="text-align: center; color: var(--text3); padding: 32px">
              Chưa có dự án nào trên hệ thống.
            </td>
          </tr>
          <tr v-for="p in paginatedProjects" :key="p.id">
            <td>
              <strong style="color: var(--text)">{{ p.name }}</strong>
              <div
                v-if="p.classification_result?.nhom"
                style="font-size: 11.5px; color: var(--text3); margin-top: 2px"
              >
                {{ p.classification_result.nhom }} · {{ p.classification_result.hs || '—' }}
              </div>
            </td>
            <td style="color: var(--text2)">{{ p.owner_name }} ({{ p.owner_username }})</td>
            <td>
              <span class="chip chip-gray">
                {{
                  industriesMeta[p.form_data?.nganh]?.displayName ||
                  industriesMeta[p.form_data?.nganh]?.name ||
                  p.form_data?.nganh ||
                  'Chưa xác định'
                }}
              </span>
            </td>
            <td>
              <span
                v-if="getProjectSensitiveMeta(p).cls"
                class="chip-status"
                :class="getProjectSensitiveMeta(p).cls"
              >
                {{ getProjectSensitiveMeta(p).label }}
              </span>
              <span v-else style="font-size: 12px; color: var(--text3)">{{
                getProjectSensitiveMeta(p).label
              }}</span>
            </td>
            <td style="color: var(--text2)">
              {{ new Date(p.created_at).toLocaleString('vi-VN') }}
            </td>
            <td style="text-align: right">
              <div style="display: flex; gap: 6px; justify-content: flex-end">
                <button type="button" class="btn-action-edit" @click="emit('verify-sensitive', p)">
                  <i class="ti ti-map-pin-check"></i>
                  <span>Xác minh nhạy cảm</span>
                </button>
                <button
                  type="button"
                  class="btn-action-delete"
                  @click="emit('delete-project', p.id, p.name)"
                >
                  <i class="ti ti-trash"></i>
                  <span>Xóa</span>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Phân trang dự án -->
    <div
      v-if="projects.length > 0"
      style="
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 16px;
        flex-wrap: wrap;
        gap: 12px;
        padding-top: 14px;
        border-top: 1px solid var(--border);
      "
    >
      <div style="font-size: 12.5px; color: var(--text2)">
        Hiển thị <strong>{{ (projectCurrentPage - 1) * projectPageSize + 1 }}</strong> –
        <strong>{{ Math.min(projectCurrentPage * projectPageSize, projects.length) }}</strong> /
        {{ projects.length }} dự án
      </div>
      <div style="display: flex; align-items: center; gap: 6px">
        <button
          type="button"
          class="pagination-btn"
          :disabled="projectCurrentPage === 1"
          @click="emit('update:projectPage', projectCurrentPage - 1)"
        >
          ‹
        </button>
        <button
          v-for="pg in projectTotalPages"
          :key="pg"
          type="button"
          class="pagination-btn"
          :class="{ active: pg === projectCurrentPage }"
          @click="emit('update:projectPage', pg)"
        >
          {{ pg }}
        </button>
        <button
          type="button"
          class="pagination-btn"
          :disabled="projectCurrentPage === projectTotalPages"
          @click="emit('update:projectPage', projectCurrentPage + 1)"
        >
          ›
        </button>
      </div>
      <div
        style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text2)"
      >
        <span>Hiển thị:</span>
        <select
          :value="projectPageSize"
          style="width: 100px; height: 30px; font-size: 12.5px"
          @change="emit('update:projectPageSize', Number($event.target.value))"
        >
          <option :value="10">10 / trang</option>
          <option :value="20">20 / trang</option>
          <option :value="50">50 / trang</option>
        </select>
      </div>
    </div>
  </div>
</template>
