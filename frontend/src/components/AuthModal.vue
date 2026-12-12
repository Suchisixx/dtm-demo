<script setup>
// Hộp thoại Đăng nhập hệ thống dành cho chuyên viên và quản trị viên.
import { ref, nextTick } from 'vue';
import { API } from '../utils/constants.js';
import { apiFetch } from '../services/apiClient.js';
import { logger } from '../utils/logger.js';
import {
  validateRequired,
  parseApiErrorResponse,
  scrollToFirstError,
} from '../utils/formValidation.js';

const emit = defineEmits(['login-success', 'close']);

const username = ref('');
const password = ref('');
const errorMsg = ref('');
const fieldErrors = ref({ username: '', password: '' });
const isSubmitting = ref(false);
const formRef = ref(null);

const clearFieldError = (field) => {
  if (fieldErrors.value[field]) fieldErrors.value[field] = '';
  if (errorMsg.value) errorMsg.value = '';
};

const handleLogin = async () => {
  if (isSubmitting.value) return;
  errorMsg.value = '';
  const uErr = validateRequired(username.value, 'tên đăng nhập');
  const pErr = validateRequired(password.value, 'mật khẩu');
  fieldErrors.value = { username: uErr, password: pErr };
  if (uErr || pErr) {
    await nextTick();
    scrollToFirstError(formRef.value);
    return;
  }

  isSubmitting.value = true;
  try {
    const res = await apiFetch(API.AUTH_LOGIN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: username.value.trim(),
        password: password.value,
      }),
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.user || data.success) {
        emit('login-success', data.user);
        username.value = '';
        password.value = '';
        fieldErrors.value = { username: '', password: '' };
        return;
      }
    }

    const parsed = await parseApiErrorResponse(res, 'Tên đăng nhập hoặc mật khẩu không đúng.');
    if (parsed.fieldErrors.username || parsed.fieldErrors.password) {
      fieldErrors.value = {
        username: parsed.fieldErrors.username || '',
        password: parsed.fieldErrors.password || '',
      };
      await nextTick();
      scrollToFirstError(formRef.value);
    }
    errorMsg.value = parsed.message;
  } catch (err) {
    logger.error('Lỗi đăng nhập:', err);
    errorMsg.value = 'Không thể kết nối đến máy chủ.';
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div class="modal-overlay" @click.self="emit('close')">
    <div class="modal-card fade-up">
      <div
        style="
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 18px;
          padding-bottom: 12px;
          border-bottom: 1px solid var(--border);
        "
      >
        <div style="display: flex; align-items: center; gap: 10px">
          <div class="kpi-icon" style="width: 32px; height: 32px; font-size: 16px">
            <i class="ti ti-shield-lock"></i>
          </div>
          <div>
            <h3
              style="
                font-size: 16px;
                font-weight: 600;
                color: var(--text);
                margin: 0;
                line-height: 1.3;
              "
            >
              Đăng nhập hệ thống
            </h3>
            <div style="font-size: 12px; color: var(--text3)">ETCL Workspace</div>
          </div>
        </div>
        <button type="button" class="drawer-close-btn" aria-label="Đóng" @click="emit('close')">
          <i class="ti ti-x"></i>
        </button>
      </div>

      <form id="login-form" ref="formRef" novalidate @submit.prevent="handleLogin">
        <div class="form-group">
          <label class="form-label">Tên đăng nhập <span style="color: #dc2626">*</span></label>
          <input
            v-model="username"
            type="text"
            :class="{ 'is-invalid': Boolean(fieldErrors.username) }"
            placeholder="Nhập tên đăng nhập..."
            @input="clearFieldError('username')"
          />
          <div v-if="fieldErrors.username" class="field-error" data-field-error="true">
            {{ fieldErrors.username }}
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Mật khẩu <span style="color: #dc2626">*</span></label>
          <input
            v-model="password"
            type="password"
            :class="{ 'is-invalid': Boolean(fieldErrors.password) }"
            placeholder="Nhập mật khẩu..."
            @input="clearFieldError('password')"
          />
          <div v-if="fieldErrors.password" class="field-error" data-field-error="true">
            {{ fieldErrors.password }}
          </div>
        </div>
        <div
          v-if="errorMsg"
          style="
            color: var(--red);
            background: var(--red-bg);
            border: 1px solid var(--danger-border);
            padding: 8px 12px;
            border-radius: var(--radius);
            font-size: 12.5px;
            margin-bottom: 14px;
            display: flex;
            align-items: center;
            gap: 6px;
          "
        >
          <i class="ti ti-alert-circle"></i>
          <span>{{ errorMsg }}</span>
        </div>
        <button
          type="submit"
          class="btn-classify"
          style="width: 100%; margin-top: 4px"
          :disabled="isSubmitting"
        >
          <i class="ti ti-login"></i>
          <span>{{ isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập' }}</span>
        </button>
      </form>
    </div>
  </div>
</template>
