<script setup>
defineProps({
  users: { type: Array, required: true },
  paginatedUsers: { type: Array, required: true },
  currentUser: { type: Object, default: null },
  userCurrentPage: { type: Number, required: true },
  userPageSize: { type: Number, required: true },
  userTotalPages: { type: Number, required: true },
});
const emit = defineEmits([
  'add-user',
  'edit-user',
  'delete-user',
  'update:userPage',
  'update:userPageSize',
]);
</script>

<template>
  <div id="admin-users" class="admin-subpage">
    <div class="admin-section-header">
      <div class="admin-section-title" style="display: flex; align-items: center; gap: 8px">
        <span>Danh sách tài khoản nhân sự</span>
        <span class="chip chip-gray" style="font-size: 12px">{{ users.length }}</span>
      </div>
      <button type="button" class="btn-primary btn-sm" @click="emit('add-user')">
        <i class="ti ti-user-plus"></i>
        <span>Thêm nhân viên</span>
      </button>
    </div>

    <div style="overflow-x: auto">
      <table class="saas-table">
        <thead>
          <tr>
            <th>Tên đăng nhập</th>
            <th>Họ và tên</th>
            <th>Vai trò</th>
            <th>Ngày khởi tạo</th>
            <th style="width: 150px; text-align: right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="users.length === 0">
            <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
              Chưa có tài khoản nào được tạo.
            </td>
          </tr>
          <tr v-for="u in paginatedUsers" :key="u.id">
            <td>
              <strong style="color: var(--text)">{{ u.username }}</strong>
            </td>
            <td>{{ u.full_name }}</td>
            <td>
              <span class="chip-status" :class="u.role === 'admin' ? 'valid' : 'amended'">
                {{ u.role === 'admin' ? 'Quản trị viên' : 'Chuyên viên' }}
              </span>
            </td>
            <td style="color: var(--text2)">
              {{ new Date(u.created_at).toLocaleDateString('vi-VN') }}
            </td>
            <td style="text-align: right">
              <div style="display: flex; gap: 6px; justify-content: flex-end">
                <button type="button" class="btn-action-edit" @click="emit('edit-user', u)">
                  <i class="ti ti-edit"></i>
                  <span>Sửa</span>
                </button>
                <button
                  type="button"
                  class="btn-action-delete"
                  :disabled="currentUser && currentUser.id === u.id"
                  @click="emit('delete-user', u.id, u.username)"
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

    <!-- Phân trang người dùng -->
    <div
      v-if="users.length > 0"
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
        Hiển thị <strong>{{ (userCurrentPage - 1) * userPageSize + 1 }}</strong> –
        <strong>{{ Math.min(userCurrentPage * userPageSize, users.length) }}</strong> /
        {{ users.length }} nhân viên
      </div>
      <div style="display: flex; align-items: center; gap: 6px">
        <button
          type="button"
          class="pagination-btn"
          :disabled="userCurrentPage === 1"
          @click="emit('update:userPage', userCurrentPage - 1)"
        >
          ‹
        </button>
        <button
          v-for="pg in userTotalPages"
          :key="pg"
          type="button"
          class="pagination-btn"
          :class="{ active: pg === userCurrentPage }"
          @click="emit('update:userPage', pg)"
        >
          {{ pg }}
        </button>
        <button
          type="button"
          class="pagination-btn"
          :disabled="userCurrentPage === userTotalPages"
          @click="emit('update:userPage', userCurrentPage + 1)"
        >
          ›
        </button>
      </div>
      <div
        style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text2)"
      >
        <span>Hiển thị:</span>
        <select
          :value="userPageSize"
          style="width: 100px; height: 30px; font-size: 12.5px"
          @change="emit('update:userPageSize', Number($event.target.value))"
        >
          <option :value="10">10 / trang</option>
          <option :value="20">20 / trang</option>
          <option :value="50">50 / trang</option>
        </select>
      </div>
    </div>
  </div>
</template>
