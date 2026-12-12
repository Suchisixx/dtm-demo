<script setup>
defineProps({
  showQuickPaste: { type: Boolean, default: false },
  pasteArea: { type: String, default: '' },
  pasteFeedback: { type: Object, default: null },
});
const emit = defineEmits([
  'close',
  'update:pasteArea',
  'clear-feedback',
  'clear-all',
  'parse-paste',
]);
</script>

<template>
  <!-- Khung nhập nhanh có thể thu gọn -->
  <div
    v-if="showQuickPaste"
    class="card no-print fade-up"
    style="background: var(--surface); border-color: var(--accent)"
  >
    <div
      style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px"
    >
      <div class="card-title" style="font-size: 13.5px">
        <i class="ti ti-clipboard-data"></i>
        <span>Dán nhanh bảng số liệu từ Phòng thí nghiệm (Excel / Word / PDF)</span>
      </div>
      <button
        type="button"
        class="drawer-close-btn"
        style="width: 26px; height: 26px"
        @click="emit('close')"
      >
        <i class="ti ti-x"></i>
      </button>
    </div>
    <div style="font-size: 12px; color: var(--text3); margin-bottom: 8px">
      Sao chép các dòng thông số kèm kết quả (VD: <code>pH: 7.2</code>, <code>BOD5 18 mg/l</code>,
      <code>TSS: 24</code>) vào ô bên dưới để tự động điền bảng.
    </div>
    <textarea
      :value="pasteArea"
      :class="{ 'is-invalid': pasteFeedback?.type === 'error' }"
      rows="3"
      placeholder="Ví dụ:&#13;pH: 7.2&#13;BOD5: 12 mg/l&#13;TSS: 15&#13;Asen: 0.008 mg/l"
      style="font-family: monospace; font-size: 13px; background: var(--bg)"
      @input="
        emit('update:pasteArea', $event.target.value);
        emit('clear-feedback');
      "
    ></textarea>
    <div
      v-if="pasteFeedback"
      class="form-status-banner"
      :class="
        pasteFeedback.type === 'error' ? 'form-status-banner--error' : 'form-status-banner--success'
      "
      style="margin-top: 8px"
    >
      <span>{{ pasteFeedback.message }}</span>
    </div>
    <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px">
      <button type="button" class="btn-secondary btn-sm" @click="emit('clear-all')">
        Xóa ô dán
      </button>
      <button type="button" class="btn-primary btn-sm" @click="emit('parse-paste')">
        <i class="ti ti-bolt"></i>
        <span>Tự động nhận diện &amp; điền bảng</span>
      </button>
    </div>
  </div>
</template>
