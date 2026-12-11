<script setup>
defineProps({
  filterCounts: { type: Object, required: true },
  healthFilter: { type: String, required: true },
  searchQuery: { type: String, default: '' },
  paginatedProjects: { type: Array, required: true },
  filteredProjects: { type: Array, required: true },
  currentPage: { type: Number, required: true },
  pageSize: { type: Number, required: true },
  totalPages: { type: Number, required: true },
  getGroupColor: { type: Function, required: true },
  formatNumber: { type: Function, required: true },
  formatDate: { type: Function, required: true },
  getDashboardSampleBadge: { type: Function, required: true },
  getDeadlineBadgeMeta: { type: Function, required: true },
});

const emit = defineEmits([
  'set-health-filter',
  'update:searchQuery',
  'update:currentPage',
  'update:pageSize',
  'view-project',
  'view-qcvn-sample',
]);
</script>

<template>
  <!-- Hàng 5: danh sách toàn bộ dự án và theo dõi trạng thái hồ sơ -->
  <div class="card" style="margin-top: 16px; padding: 0; overflow: hidden">
    <div
      style="
        padding: 18px 22px;
        border-bottom: 1px solid var(--border);
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 14px;
      "
    >
      <div>
        <div class="card-title">
          <i class="ti ti-Clipboard-list"></i>
          <span>Danh sách Dự án &amp; Trạng thái Hồ sơ</span>
        </div>
        <div style="font-size: 12.5px; color: var(--text3); margin-top: 2px">
          Theo dõi tiến độ checklist pháp lý và kết quả đối chiếu mẫu quan trắc của từng dự án
        </div>
      </div>

      <div class="no-print" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
        <div style="position: relative; width: 260px">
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
            placeholder="Tìm dự án, tỉnh thành, ngành..."
            style="padding-left: 32px"
            @input="
              emit('update:searchQuery', $event.target.value);
              emit('update:currentPage', 1);
            "
          />
        </div>
      </div>
    </div>

    <!-- Bộ lọc -->
    <div
      class="no-print"
      style="
        padding: 10px 22px;
        background: var(--bg);
        border-bottom: 1px solid var(--border);
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      "
    >
      <button
        type="button"
        class="filter-btn"
        :class="{ on: healthFilter === 'all' }"
        @click="emit('set-health-filter', 'all')"
      >
        Tất cả dự án ({{ filterCounts.all }})
      </button>
      <button
        type="button"
        class="filter-btn"
        :class="{ on: healthFilter === 'alert' }"
        @click="emit('set-health-filter', 'alert')"
      >
        <i class="ti ti-alert-triangle"></i> Cần chú ý / Vượt QCVN ({{ filterCounts.alert }})
      </button>
      <button
        type="button"
        class="filter-btn"
        :class="{ on: healthFilter === 'deadline' }"
        @click="emit('set-health-filter', 'deadline')"
      >
        <i class="ti ti-calendar-exclamation"></i> Quá hạn / Sắp đến hạn ({{
          filterCounts.deadline
        }})
      </button>
      <button
        type="button"
        class="filter-btn"
        :class="{ on: healthFilter === 'incomplete' }"
        @click="emit('set-health-filter', 'incomplete')"
      >
        <i class="ti ti-clock"></i> Hồ sơ chưa hoàn tất ({{ filterCounts.incomplete }})
      </button>
      <button
        type="button"
        class="filter-btn"
        :class="{ on: healthFilter === 'unmonitored' }"
        @click="emit('set-health-filter', 'unmonitored')"
      >
        <i class="ti ti-flask-off"></i> Chưa có mẫu quan trắc ({{ filterCounts.unmonitored }})
      </button>
    </div>

    <div style="overflow-x: auto">
      <table class="saas-table" style="min-width: 860px">
        <thead>
          <tr>
            <th>Dự án &amp; Địa điểm</th>
            <th>Phân loại &amp; Hồ sơ</th>
            <th>Tải lượng xả thải</th>
            <th style="width: 170px">Tiến độ Hồ sơ</th>
            <th>Quan trắc QCVN</th>
            <th>Hạn tuân thủ</th>
            <th class="no-print" style="text-align: right; width: 120px">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="paginatedProjects.length === 0">
            <td colspan="7" style="text-align: center; padding: 36px 16px; color: var(--text3)">
              Không tìm thấy dự án nào khớp với bộ lọc hiện tại.
            </td>
          </tr>
          <tr v-for="proj in paginatedProjects" :key="proj.id">
            <td>
              <div
                style="font-weight: 600; color: var(--accent); cursor: pointer"
                @click="emit('view-project', proj.id)"
              >
                {{ proj.name }}
              </div>
              <div
                style="
                  font-size: 12px;
                  color: var(--text2);
                  margin-top: 3px;
                  display: flex;
                  align-items: center;
                  gap: 6px;
                  flex-wrap: wrap;
                "
              >
                <span
                  ><i class="ti ti-map-pin" style="color: var(--text3)"></i> {{ proj.tinh }}</span
                >
                <span>· {{ proj.nganh_label }}</span>
                <span
                  v-if="proj.has_gis"
                  class="chip chip-gray"
                  style="height: 20px; font-size: 10.5px; padding: 0 6px"
                  >Đã gắn GIS</span
                >
              </div>
              <div
                v-if="currentUser?.role === 'admin'"
                style="font-size: 11.5px; color: var(--text3); margin-top: 2px"
              >
                Phụ trách: {{ proj.user_name }} · {{ formatDate(proj.created_at) }}
              </div>
            </td>

            <td>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap">
                <span
                  class="chip"
                  :style="{
                    background: getGroupColor(proj.nhom) + '15',
                    color: getGroupColor(proj.nhom),
                    border: '1px solid ' + getGroupColor(proj.nhom) + '35',
                  }"
                >
                  {{ proj.nhom }}
                </span>
                <span class="chip chip-gray">{{ proj.hs }}</span>
              </div>
              <div style="font-size: 12px; color: var(--text3); margin-top: 4px">
                {{ proj.co_quan }}
              </div>
            </td>

            <td style="font-size: 12.5px; color: var(--text2)">
              <div>
                NT:
                <strong style="color: var(--text)">{{
                  proj.nt > 0 ? formatNumber(proj.nt) + ' m³/ng' : '—'
                }}</strong>
              </div>
              <div style="margin-top: 2px">
                KT:
                <strong style="color: var(--text)">{{
                  proj.kt > 0 ? formatNumber(proj.kt) + ' m³/h' : '—'
                }}</strong>
              </div>
            </td>

            <td>
              <div
                style="
                  display: flex;
                  justify-content: space-between;
                  font-size: 12px;
                  margin-bottom: 5px;
                "
              >
                <strong
                  :style="{
                    color: proj.checklist_percent === 100 ? 'var(--success)' : 'var(--text)',
                  }"
                  >{{ proj.checklist_percent }}%</strong
                >
                <span style="color: var(--text3)"
                  >{{ proj.checklist_done }}/{{ proj.checklist_total }} mục</span
                >
              </div>
              <div class="dash-bar-track" style="height: 6px">
                <div
                  style="height: 100%; border-radius: 3px; transition: width 0.3s"
                  :style="{
                    width: proj.checklist_percent + '%',
                    background:
                      proj.checklist_percent === 100
                        ? 'var(--success)'
                        : proj.checklist_percent >= 50
                          ? 'var(--warn)'
                          : 'var(--text3)',
                  }"
                ></div>
              </div>
            </td>

            <td>
              <template v-if="proj.sample_count > 0">
                <span
                  class="chip-status"
                  style="cursor: pointer"
                  :class="getDashboardSampleBadge(proj.latest_sample_status).cls"
                  @click="proj.latest_sample_id && emit('view-qcvn-sample', proj.latest_sample_id)"
                >
                  {{ getDashboardSampleBadge(proj.latest_sample_status).label }}
                  ({{ proj.sample_count }})
                </span>
                <div style="font-size: 11.5px; color: var(--text3); margin-top: 3px">
                  {{ proj.latest_sample_name }} · {{ formatDate(proj.latest_sample_date) }}
                </div>
              </template>
              <span v-else style="font-size: 12px; color: var(--text3)">Chưa quan trắc</span>
            </td>

            <td>
              <template v-if="proj.han_tuan_thu_gan_nhat">
                <span
                  class="chip"
                  :style="{
                    background: getDeadlineBadgeMeta(proj.han_tuan_thu_gan_nhat.muc_canh_bao)
                      .badgeBg,
                    color: getDeadlineBadgeMeta(proj.han_tuan_thu_gan_nhat.muc_canh_bao).badgeColor,
                    border:
                      '1px solid ' +
                      getDeadlineBadgeMeta(proj.han_tuan_thu_gan_nhat.muc_canh_bao).badgeBorder,
                    fontWeight: 600,
                  }"
                >
                  {{ proj.han_tuan_thu_gan_nhat.nhan_trang_thai }}
                </span>
                <div
                  style="
                    font-size: 11.5px;
                    color: var(--text3);
                    margin-top: 3px;
                    max-width: 200px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                  "
                  :title="proj.han_tuan_thu_gan_nhat.tieu_de"
                >
                  {{ formatDate(proj.han_tuan_thu_gan_nhat.han_nop) }} ·
                  {{ proj.han_tuan_thu_gan_nhat.tieu_de }}
                </div>
              </template>
              <span v-else style="font-size: 12px; color: var(--text3)">Chưa có lịch</span>
            </td>

            <td class="no-print" style="text-align: right">
              <button
                type="button"
                class="btn-secondary btn-sm"
                @click="emit('view-project', proj.id)"
              >
                <span>Mở hồ sơ</span>
                <i class="ti ti-arrow-right"></i>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Phân trang -->
    <div
      v-if="filteredProjects.length > 0"
      class="no-print"
      style="
        padding: 12px 22px;
        border-top: 1px solid var(--border);
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        background: var(--surface);
      "
    >
      <div style="font-size: 12.5px; color: var(--text2)">
        Hiển thị <strong>{{ (currentPage - 1) * pageSize + 1 }}</strong> –
        <strong>{{ Math.min(currentPage * pageSize, filteredProjects.length) }}</strong> /
        {{ filteredProjects.length }} dự án
      </div>
      <div style="display: flex; align-items: center; gap: 6px">
        <button
          type="button"
          class="pagination-btn"
          :disabled="currentPage === 1"
          @click="emit('update:currentPage', currentPage - 1)"
        >
          ‹ Trước
        </button>
        <span style="font-size: 12.5px; color: var(--text2); padding: 0 8px"
          >Trang <strong>{{ currentPage }}</strong> / {{ totalPages }}</span
        >
        <button
          type="button"
          class="pagination-btn"
          :disabled="currentPage === totalPages"
          @click="emit('update:currentPage', currentPage + 1)"
        >
          Sau ›
        </button>
      </div>
      <div
        style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text2)"
      >
        <span>Hiển thị:</span>
        <select
          :value="pageSize"
          @change="emit('update:pageSize', Number($event.target.value))"
          style="width: 105px; height: 30px; font-size: 12.5px"
        >
          <option :value="10">10 / trang</option>
          <option :value="20">20 / trang</option>
          <option :value="50">50 / trang</option>
        </select>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chip-status.neutral {
  background: #f3f4f6;
  color: #374151;
  border-color: #d1d5db;
}
</style>
