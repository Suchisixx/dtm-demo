<script setup>
import ModerationWorkspace from '../moderation/ModerationWorkspace.vue';

defineProps({
  rulesFeedbackError: { type: String, default: '' },
  rulesFeedback: { type: String, default: '' },
  lawImpacts: { type: Array, required: true },
  pendingImpactsCount: { type: Number, required: true },
  impactNotes: { type: Object, required: true },
  transitionalForm: { type: Object, required: true },
  getAdminStatusLabel: { type: Function, required: true },
});
const emit = defineEmits([
  'stats-updated',
  'update:impactNote',
  'resolve-impact',
  'update:transitionalField',
  'submit-transitional',
]);
</script>

<template>
  <div class="admin-subpage">
    <ModerationWorkspace @stats-updated="emit('stats-updated', $event)" />

    <!-- Công cụ quản trị mở rộng thu gọn (mặc định đóng để giữ giao diện kiểm duyệt tối giản) -->
    <details
      style="
        margin-top: 20px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        padding: 12px 18px;
      "
    >
      <summary
        style="
          cursor: pointer;
          font-size: 13px;
          font-weight: 600;
          color: var(--text2);
          user-select: none;
        "
      >
        Công cụ chuyên sâu: Nhập bảng QCVN chuyển tiếp (40:2011 / 14:2008) &amp; Cảnh báo tác động
        văn bản
      </summary>
      <div style="margin-top: 14px; display: flex; flex-direction: column; gap: 16px">
        <div v-if="rulesFeedbackError" class="form-status-banner form-status-banner--error">
          {{ rulesFeedbackError }}
        </div>
        <div v-if="rulesFeedback" class="form-status-banner form-status-banner--success">
          {{ rulesFeedback }}
        </div>
        <div v-if="lawImpacts.length > 0">
          <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px">
            Cảnh báo tác động văn bản ({{ pendingImpactsCount }} chờ xử lý)
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px">
            <div
              v-for="imp in lawImpacts"
              :key="imp.id"
              style="
                padding: 10px 12px;
                background: var(--bg);
                border: 1px solid var(--border);
                border-radius: var(--radius);
                font-size: 12.5px;
              "
            >
              <div style="display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap">
                <strong>{{ imp.law_id }}: {{ imp.law_title || imp.target_label }}</strong>
                <span class="chip chip-gray" style="font-size: 11px">{{
                  getAdminStatusLabel(imp.status)
                }}</span>
              </div>
              <div style="color: var(--text2); margin: 4px 0">{{ imp.impact_reason }}</div>
              <div
                v-if="['OPEN', 'dang_mo'].includes(imp.status)"
                style="display: flex; gap: 8px; margin-top: 6px"
              >
                <input
                  :value="impactNotes[imp.id] || ''"
                  type="text"
                  placeholder="Ghi chú xử lý..."
                  style="flex: 1; height: 32px; font-size: 12px"
                  @input="emit('update:impactNote', imp.id, $event.target.value)"
                />
                <button
                  type="button"
                  class="btn-primary btn-sm"
                  @click="emit('resolve-impact', imp.id, 'da_xu_ly')"
                >
                  Đã xử lý
                </button>
                <button
                  type="button"
                  class="btn-secondary btn-sm"
                  @click="emit('resolve-impact', imp.id, 'bo_qua')"
                >
                  Bỏ qua
                </button>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px">
            Nhập &amp; Xác nhận Bảng QCVN Chuyển tiếp từ văn bản gốc
          </div>
          <div class="form-grid-2" style="gap: 10px; margin-bottom: 10px">
            <div class="form-group">
              <label class="form-label">Mã QCVN chuyển tiếp *</label>
              <select
                :value="transitionalForm.id"
                @change="emit('update:transitionalField', 'id', $event.target.value)"
              >
                <option value="qcvn40_2011_a">qcvn40_2011_a (QCVN 40:2011 Cột A)</option>
                <option value="qcvn40_2011_b">qcvn40_2011_b (QCVN 40:2011 Cột B)</option>
                <option value="qcvn14_2008_a">qcvn14_2008_a (QCVN 14:2008 Cột A)</option>
                <option value="qcvn14_2008_b">qcvn14_2008_b (QCVN 14:2008 Cột B)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Số hiệu chứng từ / Thông tư ban hành *</label>
              <input
                :value="transitionalForm.sourceDocument"
                type="text"
                placeholder="VD: Thông tư 47/2011/TT-BTNMT"
                @input="emit('update:transitionalField', 'sourceDocument', $event.target.value)"
              />
            </div>
            <div class="form-group">
              <label class="form-label">Tên quy chuẩn *</label>
              <input
                :value="transitionalForm.ten"
                type="text"
                placeholder="VD: QCVN 40:2011/BTNMT, Nước thải công nghiệp (Cột B)"
                @input="emit('update:transitionalField', 'ten', $event.target.value)"
              />
            </div>
            <div class="form-group">
              <label class="form-label">Phạm vi áp dụng</label>
              <input
                :value="transitionalForm.apDung"
                type="text"
                placeholder="VD: Cơ sở trước 01/09/2025 trong thời hạn chuyển tiếp"
                @input="emit('update:transitionalField', 'apDung', $event.target.value)"
              />
            </div>
            <div class="form-group">
              <label class="form-label">Hiệu lực từ</label>
              <input
                :value="transitionalForm.effectiveFrom"
                type="date"
                @input="emit('update:transitionalField', 'effectiveFrom', $event.target.value)"
              />
            </div>
            <div class="form-group">
              <label class="form-label">Hết hiệu lực / Kết thúc chuyển tiếp</label>
              <input
                :value="transitionalForm.effectiveTo"
                type="date"
                @input="emit('update:transitionalField', 'effectiveTo', $event.target.value)"
              />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label"
              >Danh sách thông số &amp; giới hạn từ văn bản gốc (định dạng JSON) *</label
            >
            <textarea
              :value="transitionalForm.thamSoText"
              rows="3"
              style="font-family: monospace; font-size: 12px"
              placeholder='[{"key":"pH","ten":"pH","don_vi":"-","loai":"range","min":5.5,"max":9,"required":true}]'
              @input="emit('update:transitionalField', 'thamSoText', $event.target.value)"
            ></textarea>
          </div>
          <button type="button" class="btn-primary btn-sm" @click="emit('submit-transitional')">
            <i class="ti ti-device-floppy"></i>
            <span>Lưu &amp; Xác nhận Bảng Chuyển tiếp</span>
          </button>
        </div>
      </div>
    </details>
  </div>
</template>
