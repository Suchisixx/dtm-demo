<script setup>
// Phân hệ Tài liệu hướng dẫn sử dụng: cẩm nang quy trình tối giản, đóng/mở từng mục cho Chuyên viên và Quản trị viên.

// 1. Khai báo thư viện và nguồn dữ liệu hướng dẫn
import { ref, computed, watch, nextTick } from 'vue';
import { normalizeString } from '../utils/string-helpers.js';
import {
  STAFF_WORKFLOW_STEPS,
  ADMIN_WORKFLOW_STEPS,
  STAFF_GUIDE_SECTIONS,
  ADMIN_GUIDE_SECTIONS,
  GUIDE_FAQS,
} from '../data/user-guide-data.js';

const props = defineProps({
  currentUser: { type: Object, default: null },
});

const emit = defineEmits(['navigate']);

defineOptions({ name: 'GuideTab' });

// 2. Trạng thái giao diện (Ref)
const activeRoleTab = ref(props.currentUser?.role === 'admin' ? 'admin' : 'staff');
const searchQuery = ref('');
const expandedIds = ref(
  new Set([
    props.currentUser?.role === 'admin' ? ADMIN_GUIDE_SECTIONS[0].id : STAFF_GUIDE_SECTIONS[0].id,
  ])
);

// 3. Thuộc tính tính toán tự động (Computed)
const normalizedQuery = computed(() => normalizeString(searchQuery.value.trim()));

const isSearching = computed(() => normalizedQuery.value.length > 0);

const activeWorkflowSteps = computed(() => {
  if (activeRoleTab.value === 'staff') return STAFF_WORKFLOW_STEPS;
  if (activeRoleTab.value === 'admin') return ADMIN_WORKFLOW_STEPS;
  return [];
});

const matchesSectionQuery = (section, q) => {
  if (!q) return true;
  const haystack = normalizeString(
    [
      section.title,
      section.summary,
      section.moduleBadge,
      ...(section.steps || []).map((s) => `${s.title} ${s.detail}`),
      ...(section.notes || []).map((n) => `${n.title} ${n.text}`),
    ].join(' ')
  );
  return haystack.includes(q);
};

const matchesFaqQuery = (faq, q) => {
  if (!q) return true;
  return normalizeString(`${faq.question} ${faq.answer}`).includes(q);
};

const visibleSections = computed(() => {
  const q = normalizedQuery.value;
  if (isSearching.value) {
    const staffMatches = STAFF_GUIDE_SECTIONS.filter((s) => matchesSectionQuery(s, q)).map((s) => ({
      ...s,
      roleLabel: 'Chuyên viên',
    }));
    const adminMatches = ADMIN_GUIDE_SECTIONS.filter((s) => matchesSectionQuery(s, q)).map((s) => ({
      ...s,
      roleLabel: 'Quản trị viên',
    }));
    return [...staffMatches, ...adminMatches];
  }
  if (activeRoleTab.value === 'staff') return STAFF_GUIDE_SECTIONS;
  if (activeRoleTab.value === 'admin') return ADMIN_GUIDE_SECTIONS;
  return [];
});

const visibleFaqs = computed(() => {
  const q = normalizedQuery.value;
  if (isSearching.value) {
    return GUIDE_FAQS.filter((f) => matchesFaqQuery(f, q));
  }
  return activeRoleTab.value === 'faq' ? GUIDE_FAQS : [];
});

const allCurrentItemIds = computed(() => [
  ...visibleSections.value.map((s) => s.id),
  ...visibleFaqs.value.map((f) => f.id),
]);

const areAllExpanded = computed(() => {
  if (!allCurrentItemIds.value.length) return false;
  return allCurrentItemIds.value.every((id) => expandedIds.value.has(id));
});

// 4. Các hàm điều khiển đóng/mở và điều hướng nhanh
const switchRoleTab = (tab) => {
  activeRoleTab.value = tab;
  searchQuery.value = '';
  if (tab === 'staff') {
    expandedIds.value = new Set([STAFF_GUIDE_SECTIONS[0].id]);
  } else if (tab === 'admin') {
    expandedIds.value = new Set([ADMIN_GUIDE_SECTIONS[0].id]);
  } else {
    expandedIds.value = new Set([GUIDE_FAQS[0].id]);
  }
};

const toggleItem = (id) => {
  const next = new Set(expandedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedIds.value = next;
};

const isExpanded = (id) => expandedIds.value.has(id);

const toggleExpandAll = () => {
  if (areAllExpanded.value) {
    expandedIds.value = new Set();
  } else {
    expandedIds.value = new Set(allCurrentItemIds.value);
  }
};

const jumpToWorkflowStep = async (sectionId) => {
  const next = new Set(expandedIds.value);
  next.add(sectionId);
  expandedIds.value = next;
  await nextTick();
  const el = document.getElementById(`guide-card-${sectionId}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

const getNoteToneClass = (tone) => {
  if (tone === 'warn') return 'is-warn';
  if (tone === 'success') return 'is-success';
  return 'is-info';
};

const getNoteToneIcon = (tone) => {
  if (tone === 'warn') return 'ti-alert-triangle';
  if (tone === 'success') return 'ti-circle-check';
  return 'ti-info-circle';
};

// 5. Tự động mở các mục khớp từ khóa khi người dùng gõ tìm kiếm
watch(normalizedQuery, (q) => {
  if (!q) {
    const defaultId =
      activeRoleTab.value === 'admin'
        ? ADMIN_GUIDE_SECTIONS[0].id
        : activeRoleTab.value === 'faq'
          ? GUIDE_FAQS[0].id
          : STAFF_GUIDE_SECTIONS[0].id;
    expandedIds.value = new Set([defaultId]);
    return;
  }
  expandedIds.value = new Set([
    ...visibleSections.value.map((s) => s.id),
    ...visibleFaqs.value.map((f) => f.id),
  ]);
});

watch(
  () => props.currentUser?.role,
  (newRole) => {
    if (newRole === 'admin' && !isSearching.value && activeRoleTab.value === 'staff') {
      // Giữ linh hoạt cho người dùng nhưng đồng bộ nếu vừa đăng nhập tài khoản Quản trị viên
      activeRoleTab.value = 'admin';
      expandedIds.value = new Set([ADMIN_GUIDE_SECTIONS[0].id]);
    }
  }
);
</script>

<template>
  <div class="guide-page fade-up">
    <!-- Thanh đầu trang tối giản: Tiêu đề + Tìm kiếm nhanh -->
    <div class="guide-hero-card">
      <div class="guide-hero-top">
        <div>
          <div class="guide-eyebrow">
            <i class="ti ti-book-2"></i>
            <span>Cẩm nang vận hành chuẩn hóa</span>
          </div>
          <h2 class="guide-title">Tài liệu hướng dẫn sử dụng hệ thống</h2>
          <p class="guide-subtitle">
            Quy trình thao tác từng bước và nguyên tắc kiểm soát an toàn pháp lý dành cho Chuyên
            viên tư vấn và Quản trị viên.
          </p>
        </div>

        <div class="guide-search-box">
          <i class="ti ti-search guide-search-icon"></i>
          <input
            v-model="searchQuery"
            type="text"
            class="guide-search-input"
            placeholder="Tìm nhanh: phân loại ĐTM, dán mẫu QCVN, vùng nhạy cảm, kiểm duyệt..."
          />
          <button
            v-if="searchQuery"
            type="button"
            class="guide-search-clear"
            title="Xóa từ khóa"
            @click="searchQuery = ''"
          >
            <i class="ti ti-x"></i>
          </button>
        </div>
      </div>

      <!-- Thanh chuyển đổi vai trò + Nút đóng/mở tất cả -->
      <div class="guide-toolbar">
        <div class="guide-role-tabs" role="tablist" aria-label="Chọn nhóm tài liệu hướng dẫn">
          <button
            type="button"
            class="guide-role-tab"
            :class="{ active: !isSearching && activeRoleTab === 'staff' }"
            @click="switchRoleTab('staff')"
          >
            <i class="ti ti-briefcase"></i>
            <span>Chuyên viên nghiệp vụ</span>
            <span class="guide-tab-count">{{ STAFF_GUIDE_SECTIONS.length }}</span>
            <span
              v-if="currentUser && currentUser.role !== 'admin'"
              class="guide-my-role-dot"
              title="Vai trò hiện tại của bạn"
            ></span>
          </button>

          <button
            type="button"
            class="guide-role-tab"
            :class="{ active: !isSearching && activeRoleTab === 'admin' }"
            @click="switchRoleTab('admin')"
          >
            <i class="ti ti-shield-cog"></i>
            <span>Quản trị viên hệ thống</span>
            <span class="guide-tab-count">{{ ADMIN_GUIDE_SECTIONS.length }}</span>
            <span
              v-if="currentUser && currentUser.role === 'admin'"
              class="guide-my-role-dot"
              title="Vai trò hiện tại của bạn"
            ></span>
          </button>

          <button
            type="button"
            class="guide-role-tab"
            :class="{ active: !isSearching && activeRoleTab === 'faq' }"
            @click="switchRoleTab('faq')"
          >
            <i class="ti ti-help-circle"></i>
            <span>Giải đáp tình huống</span>
            <span class="guide-tab-count">{{ GUIDE_FAQS.length }}</span>
          </button>
        </div>

        <div class="guide-toolbar-actions">
          <span v-if="isSearching" class="guide-search-stat">
            Tìm thấy {{ allCurrentItemIds.length }} mục phù hợp
          </span>
          <button
            v-if="allCurrentItemIds.length > 0"
            type="button"
            class="btn-secondary btn-sm"
            @click="toggleExpandAll"
          >
            <i class="ti" :class="areAllExpanded ? 'ti-arrows-minimize' : 'ti-arrows-maximize'"></i>
            <span>{{ areAllExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Sơ đồ quy trình tổng quan từng bước (chỉ hiện khi không lọc tìm kiếm và ở tab Chuyên viên / Quản trị) -->
    <div v-if="!isSearching && activeWorkflowSteps.length > 0" class="guide-workflow-strip">
      <div class="guide-workflow-header">
        <span class="guide-workflow-label">
          <i class="ti ti-route"></i>
          {{
            activeRoleTab === 'admin'
              ? 'Quy trình quản trị & kiểm soát chất lượng pháp lý (5 bước)'
              : 'Quy trình thực hiện hồ sơ của Chuyên viên (6 bước khép kín)'
          }}
        </span>
        <span class="guide-workflow-hint">Nhấn vào từng bước để mở nhanh hướng dẫn chi tiết</span>
      </div>

      <div class="guide-stepper">
        <button
          v-for="wf in activeWorkflowSteps"
          :key="wf.sectionId"
          type="button"
          class="guide-step-pill"
          :class="{ active: isExpanded(wf.sectionId) }"
          @click="jumpToWorkflowStep(wf.sectionId)"
        >
          <span class="guide-step-num">{{ wf.step }}</span>
          <div class="guide-step-text">
            <strong>{{ wf.shortTitle }}</strong>
            <span>{{ wf.caption }}</span>
          </div>
        </button>
      </div>
    </div>

    <!-- Trạng thái không tìm thấy kết quả -->
    <div v-if="allCurrentItemIds.length === 0" class="guide-empty-card">
      <i class="ti ti-search-off" style="font-size: 28px; color: var(--text3)"></i>
      <div style="font-weight: 600; color: var(--text)">
        Không tìm thấy mục hướng dẫn nào khớp với "{{ searchQuery }}"
      </div>
      <div style="font-size: 13px; color: var(--text3)">
        Hãy thử từ khóa ngắn gọn hơn như: phân loại, QCVN, bản đồ, nhắc hạn, kiểm duyệt.
      </div>
      <button
        type="button"
        class="btn-secondary btn-sm"
        style="margin-top: 4px"
        @click="searchQuery = ''"
      >
        Xóa bộ lọc tìm kiếm
      </button>
    </div>

    <!-- Danh sách các mục hướng dẫn chi tiết dạng đóng/mở tối giản -->
    <div v-if="visibleSections.length > 0" class="guide-accordion-list">
      <article
        v-for="sec in visibleSections"
        :id="`guide-card-${sec.id}`"
        :key="sec.id"
        class="guide-card"
        :class="{ open: isExpanded(sec.id) }"
      >
        <button
          type="button"
          class="guide-card-head"
          :aria-expanded="isExpanded(sec.id)"
          @click="toggleItem(sec.id)"
        >
          <div class="guide-card-icon">
            <i class="ti" :class="sec.icon"></i>
          </div>

          <div class="guide-card-title-wrap">
            <div class="guide-card-meta-row">
              <span class="guide-order-tag">Mục {{ sec.order }}</span>
              <span class="guide-module-chip">{{ sec.moduleBadge }}</span>
              <span v-if="sec.roleLabel" class="guide-role-chip">{{ sec.roleLabel }}</span>
            </div>
            <h3 class="guide-card-title">{{ sec.title }}</h3>
            <p class="guide-card-summary">{{ sec.summary }}</p>
          </div>

          <div class="guide-card-chevron">
            <i class="ti" :class="isExpanded(sec.id) ? 'ti-chevron-up' : 'ti-chevron-down'"></i>
          </div>
        </button>

        <div v-if="isExpanded(sec.id)" class="guide-card-body">
          <div class="guide-body-grid">
            <!-- Cột trái: Các bước thực hiện tuần tự -->
            <div class="guide-steps-col">
              <div class="guide-section-heading">Các bước thao tác chuẩn</div>
              <ol class="guide-step-timeline">
                <li v-for="(st, sIdx) in sec.steps" :key="sIdx" class="guide-timeline-item">
                  <span class="guide-timeline-index">{{ sIdx + 1 }}</span>
                  <div class="guide-timeline-content">
                    <div class="guide-timeline-title">{{ st.title }}</div>
                    <p class="guide-timeline-detail">{{ st.detail }}</p>
                  </div>
                </li>
              </ol>
            </div>

            <!-- Cột phải: Lưu ý kiểm soát & Điều hướng nhanh -->
            <div class="guide-side-col">
              <div class="guide-section-heading">Nguyên tắc kiểm soát cần lưu ý</div>
              <div
                v-for="(note, nIdx) in sec.notes"
                :key="nIdx"
                class="guide-note-box"
                :class="getNoteToneClass(note.tone)"
              >
                <div class="guide-note-title">
                  <i class="ti" :class="getNoteToneIcon(note.tone)"></i>
                  <span>{{ note.title }}</span>
                </div>
                <p class="guide-note-text">{{ note.text }}</p>
              </div>

              <div
                v-if="
                  sec.targetPage && (sec.targetPage !== 'admin' || currentUser?.role === 'admin')
                "
                class="guide-action-box"
              >
                <div style="font-size: 12px; color: var(--text3)">
                  Thực hành trực tiếp trên hệ thống:
                </div>
                <button
                  type="button"
                  class="btn-primary btn-sm"
                  style="width: 100%; justify-content: center"
                  @click="emit('navigate', sec.targetPage, sec.targetSubpage || null)"
                >
                  <span>{{ sec.targetLabel }}</span>
                  <i class="ti ti-arrow-right"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- Danh sách Giải đáp tình huống thường gặp (FAQ) -->
    <div v-if="visibleFaqs.length > 0" class="guide-faq-block">
      <div v-if="isSearching && visibleSections.length > 0" class="guide-faq-divider-title">
        Giải đáp tình huống liên quan ({{ visibleFaqs.length }})
      </div>

      <div class="guide-accordion-list">
        <article
          v-for="(faq, fIdx) in visibleFaqs"
          :key="faq.id"
          class="guide-card guide-faq-card"
          :class="{ open: isExpanded(faq.id) }"
        >
          <button
            type="button"
            class="guide-card-head"
            :aria-expanded="isExpanded(faq.id)"
            @click="toggleItem(faq.id)"
          >
            <div class="guide-card-icon is-faq">
              <span>H{{ fIdx + 1 }}</span>
            </div>
            <div class="guide-card-title-wrap">
              <h3 class="guide-card-title" style="margin-top: 0">{{ faq.question }}</h3>
            </div>
            <div class="guide-card-chevron">
              <i class="ti" :class="isExpanded(faq.id) ? 'ti-chevron-up' : 'ti-chevron-down'"></i>
            </div>
          </button>

          <div v-if="isExpanded(faq.id)" class="guide-card-body">
            <p class="guide-faq-answer">{{ faq.answer }}</p>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>
