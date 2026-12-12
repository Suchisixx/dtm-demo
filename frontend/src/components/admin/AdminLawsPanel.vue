<script setup>
defineProps({
  laws: { type: Array, required: true },
  filteredLaws: { type: Array, required: true },
  paginatedLaws: { type: Array, required: true },
  lawSearchQuery: { type: String, default: '' },
  lawFilterType: { type: String, default: '' },
  getLawTypeLabel: { type: Function, required: true },
  lawCurrentPage: { type: Number, required: true },
  lawPageSize: { type: Number, required: true },
  lawTotalPages: { type: Number, required: true },
});
const emit = defineEmits([
  'add-law',
  'edit-law',
  'delete-law',
  'update:lawSearchQuery',
  'update:lawFilterType',
  'update:lawPage',
  'update:lawPageSize',
]);
</script>

<template>
  <div id="admin-laws" class="admin-subpage">
    <div class="admin-section-header">
      <div class="admin-section-title" style="display: flex; align-items: center; gap: 8px">
        <span>Quản lý cơ sở dữ liệu Văn bản pháp lý &amp; Quy chuẩn</span>
        <span class="chip chip-gray" style="font-size: 12px">{{ laws.length }}</span>
      </div>
      <button type="button" class="btn-primary btn-sm" @click="emit('add-law')">
        <i class="ti ti-plus"></i>
        <span>Thêm văn bản / quy chuẩn</span>
      </button>
    </div>

    <div
      style="display: flex; gap: 12px; margin-bottom: 16px; align-items: center; flex-wrap: wrap"
    >
      <div style="position: relative; flex: 1; min-width: 240px">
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
          :value="lawSearchQuery"
          type="text"
          placeholder="Tìm theo mã, số hiệu hoặc tên văn bản..."
          style="padding-left: 32px"
          @input="emit('update:lawSearchQuery', $event.target.value)"
        />
      </div>
      <select
        :value="lawFilterType"
        style="width: 200px"
        @change="emit('update:lawFilterType', $event.target.value)"
      >
        <option value="all">Tất cả loại văn bản</option>
        <option value="luat">Luật</option>
        <option value="nd">Nghị định</option>
        <option value="vbhn">Văn bản hợp nhất</option>
        <option value="tt">Thông tư</option>
        <option value="qcvn">Quy chuẩn (QCVN)</option>
      </select>
    </div>

    <div style="overflow-x: auto">
      <table class="saas-table">
        <thead>
          <tr>
            <th style="width: 150px">Mã định danh</th>
            <th style="width: 110px">Loại</th>
            <th>Số hiệu &amp; Tên văn bản</th>
            <th style="width: 125px">Trạng thái</th>
            <th style="width: 150px; text-align: right">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="filteredLaws.length === 0">
            <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
              Không tìm thấy văn bản phù hợp.
            </td>
          </tr>
          <tr v-for="l in paginatedLaws" :key="l.id">
            <td>
              <code
                style="
                  font-size: 12px;
                  color: var(--text2);
                  background: var(--bg);
                  padding: 2px 6px;
                  border-radius: 4px;
                "
                >{{ l.id }}</code
              >
            </td>
            <td>
              <span class="chip chip-gray">{{ getLawTypeLabel(l.type) }}</span>
            </td>
            <td>
              <div style="font-weight: 600; color: var(--accent)">{{ l.so }}</div>
              <div style="font-size: 13px; color: var(--text); margin-top: 2px">
                {{ l.ten }}
              </div>
              <div style="font-size: 11.5px; color: var(--text3); margin-top: 2px">
                Năm ban hành: {{ l.year }}
              </div>
            </td>
            <td>
              <span class="chip-status" :class="l.status">
                {{
                  l.status === 'con_hieu_luc' || l.status === 'valid'
                    ? 'Hiệu lực'
                    : l.status === 'da_sua_doi' || l.status === 'amended'
                      ? 'Sửa đổi'
                      : 'Hết HL'
                }}
              </span>
            </td>
            <td style="text-align: right">
              <div style="display: flex; gap: 6px; justify-content: flex-end">
                <button type="button" class="btn-action-edit" @click="emit('edit-law', l)">
                  <i class="ti ti-edit"></i>
                  <span>Sửa</span>
                </button>
                <button
                  type="button"
                  class="btn-action-delete"
                  @click="emit('delete-law', l.id, l.so)"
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

    <!-- Phân trang văn bản -->
    <div
      v-if="filteredLaws.length > 0"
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
        Hiển thị <strong>{{ (lawCurrentPage - 1) * lawPageSize + 1 }}</strong> –
        <strong>{{ Math.min(lawCurrentPage * lawPageSize, filteredLaws.length) }}</strong> /
        {{ filteredLaws.length }} văn bản
      </div>
      <div style="display: flex; align-items: center; gap: 6px">
        <button
          type="button"
          class="pagination-btn"
          :disabled="lawCurrentPage === 1"
          @click="emit('update:lawPage', lawCurrentPage - 1)"
        >
          ‹
        </button>
        <button
          v-for="pg in lawTotalPages"
          :key="pg"
          type="button"
          class="pagination-btn"
          :class="{ active: pg === lawCurrentPage }"
          @click="emit('update:lawPage', pg)"
        >
          {{ pg }}
        </button>
        <button
          type="button"
          class="pagination-btn"
          :disabled="lawCurrentPage === lawTotalPages"
          @click="emit('update:lawPage', lawCurrentPage + 1)"
        >
          ›
        </button>
      </div>
      <div
        style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text2)"
      >
        <span>Hiển thị:</span>
        <select
          :value="lawPageSize"
          style="width: 100px; height: 30px; font-size: 12.5px"
          @change="emit('update:lawPageSize', Number($event.target.value))"
        >
          <option :value="10">10 / trang</option>
          <option :value="20">20 / trang</option>
          <option :value="50">50 / trang</option>
        </select>
      </div>
    </div>
  </div>
</template>
