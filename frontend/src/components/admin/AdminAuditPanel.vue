<script setup>
defineProps({
  auditScope: { type: String, required: true },
  auditSearch: { type: String, default: '' },
  auditLoading: { type: Boolean, default: false },
  auditLogs: { type: Array, required: true },
  expandedAuditUid: { type: [String, Number], default: null },
  formatAuditDateTime: { type: Function, required: true },
  getAuditCategoryBadgeClass: { type: Function, required: true },
  getAuditSourceLabel: { type: Function, required: true },
  formatAuditDetailsForUser: { type: Function, required: true },
});
const emit = defineEmits([
  'update:auditScope',
  'update:auditSearch',
  'refresh-audit',
  'toggle-audit-detail',
]);
</script>

<template>
  <div id="admin-audit" class="admin-subpage">
    <div class="admin-section-header">
      <div>
        <div class="admin-section-title">Truy vết thao tác &amp; Sửa đổi văn bản pháp lý</div>
        <div style="font-size: 12.5px; color: var(--text3); margin-top: 2px">
          Tổng hợp từ bảng <code>nhat_ky_kiem_toan</code> và <code>lich_su_cap_nhat_van_ban</code>:
          sửa luật gì, nội dung sửa đổi, thời gian và người thực hiện.
        </div>
      </div>
      <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap">
        <select
          :value="auditScope"
          style="width: auto; min-width: 190px"
          @change="
            emit('update:auditScope', $event.target.value);
            emit('refresh-audit');
          "
        >
          <option value="all">Tất cả thao tác</option>
          <option value="legal">Văn bản pháp lý &amp; Quy tắc</option>
          <option value="projects">Hồ sơ dự án &amp; Quan trắc</option>
          <option value="system">Tài khoản &amp; Hệ thống</option>
        </select>
        <input
          :value="auditSearch"
          type="text"
          placeholder="Tìm số hiệu luật, người sửa, nội dung..."
          style="width: 240px"
          @input="emit('update:auditSearch', $event.target.value)"
          @keyup.enter="emit('refresh-audit')"
        />
        <button
          type="button"
          class="btn-secondary btn-sm"
          :disabled="auditLoading"
          @click="emit('refresh-audit')"
        >
          <i class="ti ti-refresh"></i>
          <span>{{ auditLoading ? 'Đang tải...' : 'Làm mới' }}</span>
        </button>
      </div>
    </div>

    <div class="card" style="padding: 0; overflow: hidden; margin-top: 10px">
      <div
        class="table-wrap"
        style="border: none; border-radius: 0; max-height: 560px; overflow-y: auto"
      >
        <table class="saas-table">
          <thead>
            <tr>
              <th style="width: 165px">Thời gian</th>
              <th style="width: 170px">Người thực hiện</th>
              <th style="width: 190px">Thao tác</th>
              <th style="width: 180px">Luật / Đối tượng</th>
              <th>Thông tin sửa đổi / Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="auditLoading && auditLogs.length === 0">
              <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                Đang tải nhật ký truy vết...
              </td>
            </tr>
            <tr v-else-if="auditLogs.length === 0">
              <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
                Chưa có bản ghi truy vết nào khớp điều kiện lọc.
              </td>
            </tr>
            <template v-for="item in auditLogs" :key="item.uid">
              <tr>
                <td style="font-size: 12px; color: var(--text2); white-space: nowrap">
                  {{ formatAuditDateTime(item.created_at) }}
                </td>
                <td>
                  <div style="font-weight: 600; color: var(--text); font-size: 13px">
                    {{ item.actor_name }}
                  </div>
                  <div v-if="item.actor_username" style="font-size: 11.5px; color: var(--text3)">
                    @{{ item.actor_username }}
                  </div>
                </td>
                <td>
                  <span class="chip" :class="getAuditCategoryBadgeClass(item.category)">
                    {{ item.action_label }}
                  </span>
                </td>
                <td style="font-weight: 500; color: var(--text)">
                  {{ item.target_label }}
                </td>
                <td>
                  <div
                    style="
                      display: flex;
                      justify-content: space-between;
                      align-items: flex-start;
                      gap: 8px;
                    "
                  >
                    <span style="font-size: 12.5px; color: var(--text2); line-height: 1.45">{{
                      item.summary
                    }}</span>
                    <button
                      v-if="item.details && Object.keys(item.details).length > 0"
                      type="button"
                      class="btn-secondary btn-sm"
                      style="padding: 2px 8px; font-size: 11.5px; flex-shrink: 0"
                      @click="emit('toggle-audit-detail', item.uid)"
                    >
                      {{ expandedAuditUid === item.uid ? 'Ẩn' : 'Chi tiết' }}
                    </button>
                  </div>
                  <div
                    v-if="expandedAuditUid === item.uid"
                    style="
                      margin-top: 8px;
                      padding: 10px 12px;
                      background: var(--bg);
                      border: 1px solid var(--border);
                      border-radius: 6px;
                      font-size: 12px;
                      color: var(--text2);
                      display: flex;
                      flex-direction: column;
                      gap: 5px;
                    "
                  >
                    <div>
                      <strong>Nguồn ghi nhận:</strong> {{ getAuditSourceLabel(item.source) }}
                      <span v-if="item.ip_address">
                        · <strong>Địa chỉ IP:</strong> {{ item.ip_address }}</span
                      >
                    </div>
                    <div
                      v-for="(row, rIdx) in formatAuditDetailsForUser(item.details)"
                      :key="rIdx"
                      style="line-height: 1.45"
                    >
                      <strong>{{ row.label }}:</strong> {{ row.value }}
                    </div>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
