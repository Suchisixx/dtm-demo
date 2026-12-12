<script setup>
import { computed, ref, watch } from 'vue';
import { parseLegalDocumentStructure } from '../utils/legalDocumentParser.js';

const props = defineProps({
  provisions: { type: Array, default: () => [] },
  searchQuery: { type: String, default: '' },
  emptyMessage: {
    type: String,
    default: 'Chưa có nội dung điều khoản chi tiết trong cơ sở dữ liệu.',
  },
  maxHeight: { type: String, default: '' },
});

const structure = computed(() => parseLegalDocumentStructure(props.provisions));

const expandedChapters = ref(new Set());
const expandedArticles = ref(new Set());

const resetDefaultExpansion = () => {
  const nextChapters = new Set();
  const nextArticles = new Set();
  if (structure.value.hasChapters) {
    const firstChap = structure.value.chapters[0];
    if (firstChap) nextChapters.add(firstChap.id);
    for (const chap of structure.value.chapters) {
      for (const art of chap.items) {
        if (art.cited) {
          nextChapters.add(chap.id);
          nextArticles.add(art.id);
        }
      }
    }
    if (nextArticles.size === 0 && firstChap?.items?.[0]) {
      nextArticles.add(firstChap.items[0].id);
    }
  } else {
    const list = structure.value.flatArticles;
    const hasCited = list.some((a) => a.cited);
    if (hasCited) {
      list.forEach((a) => {
        if (a.cited) nextArticles.add(a.id);
      });
    } else if (list.length <= 3) {
      list.forEach((a) => nextArticles.add(a.id));
    } else if (list[0]) {
      nextArticles.add(list[0].id);
    }
  }
  expandedChapters.value = nextChapters;
  expandedArticles.value = nextArticles;
};

watch(
  () => [props.provisions, props.searchQuery],
  () => {
    if (String(props.searchQuery || '').trim()) {
      const allChapters = new Set(structure.value.chapters.map((c) => c.id));
      const allArticles = new Set(structure.value.flatArticles.map((a) => a.id));
      expandedChapters.value = allChapters;
      expandedArticles.value = allArticles;
    } else {
      resetDefaultExpansion();
    }
  },
  { immediate: true }
);

const toggleChapter = (id) => {
  const next = new Set(expandedChapters.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedChapters.value = next;
};

const toggleArticle = (id) => {
  const next = new Set(expandedArticles.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedArticles.value = next;
};

const expandAll = () => {
  expandedChapters.value = new Set(structure.value.chapters.map((c) => c.id));
  expandedArticles.value = new Set(structure.value.flatArticles.map((a) => a.id));
};

const collapseAll = () => {
  expandedChapters.value = new Set();
  expandedArticles.value = new Set();
};
</script>

<template>
  <div v-if="!provisions || provisions.length === 0" class="legal-doc-empty">
    <div
      style="
        padding: 12px 14px;
        background: var(--bg);
        border: 1px dashed var(--border);
        border-radius: var(--radius);
        font-size: 13px;
        color: var(--text3);
      "
    >
      {{ emptyMessage }}
    </div>
  </div>

  <div
    v-else
    class="legal-doc-viewer"
    :style="maxHeight ? `max-height:${maxHeight};overflow-y:auto;padding-right:4px` : ''"
  >
    <div v-if="structure.flatArticles.length > 1" class="legal-doc-toolbar">
      <span style="font-size: 12px; color: var(--text3)">
        Hiển thị {{ structure.flatArticles.length }} mục / điều khoản
      </span>
      <div style="display: flex; gap: 6px">
        <button type="button" class="btn-secondary btn-sm" @click="expandAll">
          Mở rộng tất cả
        </button>
        <button type="button" class="btn-ghost btn-sm" @click="collapseAll">Thu gọn tất cả</button>
      </div>
    </div>

    <!-- Hiển thị theo cấu trúc Chương -> Mục -> Điều -> Khoản -> Điểm -->
    <template v-if="structure.hasChapters">
      <div v-for="chap in structure.chapters" :key="chap.id" class="legal-doc-chapter">
        <button type="button" class="legal-doc-chapter-head" @click="toggleChapter(chap.id)">
          <span>{{ chap.title }}</span>
          <i
            class="ti"
            :class="expandedChapters.has(chap.id) ? 'ti-chevron-up' : 'ti-chevron-down'"
          ></i>
        </button>
        <div v-if="expandedChapters.has(chap.id)" class="legal-doc-chapter-body">
          <div
            v-if="chap.introBlocks.length"
            class="legal-doc-article-body"
            style="border-top: none; border-radius: var(--radius)"
          >
            <template v-for="(blk, bIdx) in chap.introBlocks" :key="bIdx">
              <div v-if="blk.type === 'section'" class="legal-doc-section-title">
                {{ blk.text }}
              </div>
              <div v-else-if="blk.type === 'clause'" class="legal-doc-clause">
                <strong>{{ blk.marker }}</strong> {{ blk.text }}
              </div>
              <div v-else-if="blk.type === 'point'" class="legal-doc-point">
                <strong>{{ blk.marker }}</strong> {{ blk.text }}
              </div>
              <p v-else class="legal-doc-paragraph">{{ blk.text }}</p>
            </template>
          </div>

          <template v-for="art in chap.items" :key="art.id">
            <div v-if="art.sectionTitle" class="legal-doc-section-title">
              {{ art.sectionTitle }}
            </div>
            <div
              class="legal-doc-article"
              :style="
                art.cited
                  ? 'border-color:var(--accent);box-shadow:0 0 0 1px rgba(40,107,79,0.12)'
                  : ''
              "
            >
              <button type="button" class="legal-doc-article-head" @click="toggleArticle(art.id)">
                <span>
                  <span
                    v-if="art.cited"
                    class="chip chip-info"
                    style="font-size: 10.5px; margin-right: 6px"
                    >Viện dẫn trực tiếp</span
                  >
                  {{ art.title }}
                </span>
                <i
                  class="ti"
                  :class="expandedArticles.has(art.id) ? 'ti-chevron-up' : 'ti-chevron-down'"
                  style="color: var(--text3); flex-shrink: 0"
                ></i>
              </button>
              <div v-if="expandedArticles.has(art.id)" class="legal-doc-article-body">
                <template v-if="art.blocks.length">
                  <template v-for="(blk, bIdx) in art.blocks" :key="bIdx">
                    <div v-if="blk.type === 'section'" class="legal-doc-section-title">
                      {{ blk.text }}
                    </div>
                    <div v-else-if="blk.type === 'clause'" class="legal-doc-clause">
                      <strong>{{ blk.marker }}</strong> {{ blk.text }}
                    </div>
                    <div v-else-if="blk.type === 'point'" class="legal-doc-point">
                      <strong>{{ blk.marker }}</strong> {{ blk.text }}
                    </div>
                    <p v-else class="legal-doc-paragraph">{{ blk.text }}</p>
                  </template>
                </template>
                <div v-else style="color: var(--text3)">
                  Chưa có nội dung chi tiết cho mục này trong cơ sở dữ liệu.
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>

    <!-- Hiển thị phân cấp Điều -> Khoản -> Điểm (khi văn bản không chia Chương) -->
    <template v-else>
      <div
        v-for="art in structure.flatArticles"
        :key="art.id"
        class="legal-doc-article"
        :style="
          art.cited ? 'border-color:var(--accent);box-shadow:0 0 0 1px rgba(40,107,79,0.12)' : ''
        "
      >
        <button type="button" class="legal-doc-article-head" @click="toggleArticle(art.id)">
          <span>
            <span
              v-if="art.cited"
              class="chip chip-info"
              style="font-size: 10.5px; margin-right: 6px"
              >Viện dẫn trực tiếp</span
            >
            {{ art.title }}
          </span>
          <i
            class="ti"
            :class="expandedArticles.has(art.id) ? 'ti-chevron-up' : 'ti-chevron-down'"
            style="color: var(--text3); flex-shrink: 0"
          ></i>
        </button>
        <div v-if="expandedArticles.has(art.id)" class="legal-doc-article-body">
          <template v-if="art.blocks.length">
            <template v-for="(blk, bIdx) in art.blocks" :key="bIdx">
              <div v-if="blk.type === 'section'" class="legal-doc-section-title">
                {{ blk.text }}
              </div>
              <div v-else-if="blk.type === 'clause'" class="legal-doc-clause">
                <strong>{{ blk.marker }}</strong> {{ blk.text }}
              </div>
              <div v-else-if="blk.type === 'point'" class="legal-doc-point">
                <strong>{{ blk.marker }}</strong> {{ blk.text }}
              </div>
              <p v-else class="legal-doc-paragraph">{{ blk.text }}</p>
            </template>
          </template>
          <div v-else style="color: var(--text3)">
            Chưa có nội dung chi tiết cho mục này trong cơ sở dữ liệu.
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
