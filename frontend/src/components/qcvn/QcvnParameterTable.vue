<script setup>
defineProps({
  currentQcvn: { type: Object, default: null },
  evaluatedParams: { type: Array, required: true },
  paginatedParams: { type: Array, required: true },
  showPermitLimits: { type: Boolean, default: false },
  paramPageSize: { type: Number, required: true },
  paramCurrentPage: { type: Number, required: true },
  totalParamPages: { type: Number, required: true },
  customPermitLimits: { type: Object, required: true },
  measuredValues: { type: Object, required: true },
  cleanQcvnDisplayText: { type: Function, required: true },
});
const emit = defineEmits([
  'update:showPermitLimits',
  'update:paramPageSize',
  'update:paramCurrentPage',
  'update:customPermitLimit',
  'update:measuredValue',
  'clear-qcvn-error',
]);
</script>

<template>
  <!-- Bảng thông số quan trắc toàn chiều rộng -->
  <div v-if="currentQcvn" class="card" style="padding: 0; overflow: hidden">
    <!-- Thanh công cụ phía trên bảng -->
    <div
      class="no-print"
      style="
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 20px;
        background: var(--surface);
        border-bottom: 1px solid var(--border);
        flex-wrap: wrap;
        gap: 12px;
      "
    >
      <div
        style="font-size: 13px; color: var(--text2); display: flex; align-items: center; gap: 8px"
      >
        <i class="ti ti-table" style="color: var(--accent); font-size: 16px"></i>
        <span
          >Danh mục <strong>{{ evaluatedParams.filter((p) => !p.nhom).length }}</strong> chỉ tiêu
          theo <strong>{{ currentQcvn.ten }}</strong></span
        >
        <span v-if="paramPageSize < 999 && totalParamPages > 1" style="color: var(--text3)"
          >(Trang {{ paramCurrentPage }}/{{ totalParamPages }})</span
        >
      </div>
      <div
        style="
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 12.5px;
          color: var(--text2);
          flex-wrap: wrap;
        "
      >
        <label
          style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 500"
        >
          <input
            :checked="showPermitLimits"
            type="checkbox"
            @change="emit('update:showPermitLimits', $event.target.checked)"
          />
          <span>Nhập giới hạn GPMT riêng</span>
        </label>
        <span>Hiển thị:</span>
        <select
          :value="paramPageSize"
          style="width: 140px; height: 32px; font-size: 12.5px"
          @change="emit('update:paramPageSize', Number($event.target.value))"
        >
          <option :value="10">10 thông số / trang</option>
          <option :value="20">20 thông số / trang</option>
          <option :value="50">50 thông số / trang</option>
          <option :value="999">Tất cả thông số</option>
        </select>
      </div>
    </div>

    <div id="qv-table-wrap" style="overflow-x: auto">
      <table class="qcvn-table" style="width: 100%; min-width: 780px">
        <thead>
          <tr>
            <th style="width: 28%">Thông số ô nhiễm</th>
            <th style="width: 10%">Đơn vị</th>
            <th style="width: 15%">Giá trị giới hạn</th>
            <th v-if="showPermitLimits" style="width: 13%">Giới hạn GPMT</th>
            <th style="width: 13%">Kết quả đo</th>
            <th style="width: 13%">Kết luận</th>
            <th style="width: 14%">Tỉ lệ so với ngưỡng</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(p, i) in paginatedParams" :key="i">
            <tr v-if="p.nhom">
              <td class="param-group-head" :colspan="showPermitLimits ? 7 : 6">
                {{ cleanQcvnDisplayText(p.nhom) }}
              </td>
            </tr>

            <tr
              v-else
              :class="{
                'row-pass': p.status === 'pass',
                'row-fail': p.status === 'fail',
                'row-near': p.status === 'near',
              }"
            >
              <td style="font-weight: 500; color: var(--text)">{{ p.ten }}</td>
              <td style="color: var(--text3); font-size: 12.5px">{{ p.don_vi }}</td>
              <td>
                <span class="limit-val">
                  {{
                    p.loai === 'range'
                      ? `${p.min} – ${p.max}`
                      : p.loai === 'min'
                        ? `≥ ${p.gioi_han}`
                        : p.note || `≤ ${p.gioi_han}`
                  }}
                </span>
              </td>
              <td v-if="showPermitLimits">
                <input
                  :value="customPermitLimits[p.key] ?? ''"
                  type="number"
                  step="any"
                  min="0"
                  :class="{ 'is-invalid': Number(customPermitLimits[p.key]) < 0 }"
                  placeholder="Mặc định"
                  class="no-print"
                  @input="
                    emit(
                      'update:customPermitLimit',
                      p.key,
                      $event.target.value === '' ? '' : Number($event.target.value)
                    )
                  "
                />
                <span class="print-only">{{
                  customPermitLimits[p.key] !== undefined &&
                  customPermitLimits[p.key] !== null &&
                  customPermitLimits[p.key] !== ''
                    ? customPermitLimits[p.key]
                    : '—'
                }}</span>
              </td>
              <td>
                <input
                  :value="measuredValues[p.key] ?? ''"
                  type="number"
                  step="any"
                  min="0"
                  :class="{ 'is-invalid': Number(measuredValues[p.key]) < 0 }"
                  placeholder="—"
                  class="no-print"
                  @input="
                    emit(
                      'update:measuredValue',
                      p.key,
                      $event.target.value === '' ? '' : Number($event.target.value)
                    );
                    emit('clear-qcvn-error', 'measuredValues');
                  "
                />
                <span class="print-only">{{
                  p.value !== undefined && p.value !== null && !isNaN(p.value) ? p.value : '—'
                }}</span>
              </td>
              <td>
                <span v-if="p.status === 'empty'" class="result-empty">
                  {{ p.required !== false ? 'Chưa nhập (Bắt buộc)' : '—' }}
                </span>
                <span v-else-if="p.status === 'pass'" class="result-pass">{{
                  p.label || '✓ Đạt'
                }}</span>
                <span v-else-if="p.status === 'near'" class="result-near">{{
                  p.label || 'Cảnh báo'
                }}</span>
                <span v-else-if="p.status === 'fail'" class="result-fail">{{
                  p.label || '✗ Vượt ngưỡng'
                }}</span>
                <span
                  v-else-if="p.status === 'period_mismatch'"
                  class="result-near"
                  :title="p.periodMismatchNote"
                  >{{ p.label || '⚠ Sai chu kỳ đo' }}</span
                >
                <span
                  v-else-if="p.status === 'can_ra_soat'"
                  class="result-near"
                  :title="p.permitNote"
                  >{{ p.label || '⚠ Cần rà soát' }}</span
                >
              </td>
              <td>
                <div
                  v-if="p.status !== 'empty' && typeof p.ratio === 'number' && !isNaN(p.ratio)"
                  style="display: flex; align-items: center; gap: 8px"
                >
                  <span class="ratio-bar">
                    <span
                      class="ratio-fill"
                      :style="{ width: p.fillWidth + '%', background: p.fillColor }"
                    ></span>
                  </span>
                  <span style="font-size: 11.5px; color: var(--text2); font-weight: 500">{{
                    Number.isFinite(p.ratio) ? p.ratio.toFixed(2) + 'x' : '∞'
                  }}</span>
                </div>
                <div
                  v-else-if="p.status !== 'empty' && p.loai === 'range'"
                  style="display: flex; align-items: center; gap: 8px"
                >
                  <span class="ratio-bar">
                    <span
                      class="ratio-fill"
                      :style="{ width: p.fillWidth + '%', background: p.fillColor }"
                    ></span>
                  </span>
                  <span style="font-size: 11px; color: var(--text3)"
                    >[{{ p.min }}–{{ p.max }}]</span
                  >
                </div>
                <span v-else style="color: var(--text3)">—</span>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- Phân trang phía dưới bảng -->
    <div
      v-if="paramPageSize < 999 && totalParamPages > 1"
      class="no-print"
      style="
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 20px;
        border-top: 1px solid var(--border);
        background: var(--surface);
        flex-wrap: wrap;
        gap: 10px;
      "
    >
      <div style="font-size: 12.5px; color: var(--text2)">
        Hiển thị dòng <strong>{{ (paramCurrentPage - 1) * paramPageSize + 1 }}</strong> –
        <strong>{{ Math.min(paramCurrentPage * paramPageSize, evaluatedParams.length) }}</strong>
        / {{ evaluatedParams.length }}
      </div>
      <div style="display: flex; align-items: center; gap: 6px">
        <button
          type="button"
          class="pagination-btn"
          :disabled="paramCurrentPage === 1"
          @click="emit('update:paramCurrentPage', paramCurrentPage - 1)"
        >
          ‹ Trước
        </button>
        <button
          v-for="pg in totalParamPages"
          :key="pg"
          type="button"
          class="pagination-btn"
          :class="{ active: pg === paramCurrentPage }"
          @click="emit('update:paramCurrentPage', pg)"
        >
          {{ pg }}
        </button>
        <button
          type="button"
          class="pagination-btn"
          :disabled="paramCurrentPage === totalParamPages"
          @click="emit('update:paramCurrentPage', paramCurrentPage + 1)"
        >
          Sau ›
        </button>
      </div>
    </div>

    <!-- Ghi chú cuối bảng -->
    <div
      style="
        padding: 12px 20px;
        border-top: 1px solid var(--border);
        background: var(--bg);
        font-size: 12px;
        color: var(--text3);
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
      "
    >
      <span class="no-print"
        >Nhập giá trị vào cột "Kết quả đo", kết luận đối chiếu được tính toán theo thời gian
        thực.</span
      >
      <span>Áp dụng: {{ cleanQcvnDisplayText(currentQcvn.ap_dung) }}</span>
    </div>
  </div>
</template>
