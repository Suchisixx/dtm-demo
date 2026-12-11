<script setup>
defineProps({
  isCrawling: { type: Boolean, default: false },
  crawlerMessage: { type: String, default: '' },
  crawlerStatusType: { type: String, default: '' },
  lastCrawlStats: { type: Object, default: null },
  crawlHistory: { type: Array, required: true },
  getHistoryActionClass: { type: Function, required: true },
  getHistoryActionLabel: { type: Function, required: true },
});
const emit = defineEmits(['trigger-crawl']);
</script>

<template>
  <div id="admin-crawler" class="admin-subpage">
    <div class="admin-section-header">
      <div class="admin-section-title">Đồng bộ cơ sở dữ liệu văn bản pháp lý</div>
    </div>

    <div
      style="
        padding: 20px;
        background: var(--bg);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        margin-bottom: 20px;
      "
    >
      <div
        style="
          font-size: 14.5px;
          font-weight: 600;
          color: var(--text);
          margin-bottom: 6px;
          display: flex;
          align-items: center;
          gap: 8px;
        "
      >
        <i class="ti ti-cloud-download" style="color: var(--accent); font-size: 18px"></i>
        <span>Trình kiểm tra &amp; đồng bộ văn bản pháp lý (luatmoitruong.vn)</span>
      </div>
      <p style="font-size: 13px; color: var(--text2); margin-bottom: 14px; line-height: 1.6">
        Hệ thống vận hành theo cơ chế
        <strong
          >Đồng bộ 2 tầng theo yêu cầu (Chủ động kích hoạt &amp; Quản trị viên kiểm duyệt)</strong
        >: Tầng 1 chạy khi Quản trị viên kích hoạt kiểm tra, quét danh mục văn bản từ nguồn pháp lý
        và đối chiếu thời gian cập nhật với bộ nhớ đệm PostgreSQL (bỏ qua nhanh văn bản không đổi),
        đồng thời bóc tách điều khoản và phát hiện văn bản hết hiệu lực. Tầng 2 ghi nhận nhật ký
        biến động, cảnh báo tác động và đề xuất quy tắc chờ duyệt để Quản trị viên rà soát, không tự
        động ghi đè ngưỡng phân loại hay QCVN đang hiệu lực.
      </p>

      <div
        style="
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 14px;
          padding-top: 10px;
          border-top: 1px solid var(--border);
        "
      >
        <div
          style="
            display: inline-flex;
            align-items: center;
            gap: 8px;
            font-size: 13px;
            color: var(--text2);
          "
        >
          <i class="ti ti-hand-click" style="color: var(--accent); font-size: 16px"></i>
          <span
            ><strong>Chế độ vận hành:</strong> Kích hoạt thủ công theo yêu cầu (không chạy lịch tự
            động ngầm)</span
          >
        </div>

        <button
          type="button"
          class="btn-primary"
          :disabled="isCrawling"
          @click="emit('trigger-crawl')"
        >
          <i class="ti" :class="isCrawling ? 'ti-loader' : 'ti-player-play'"></i>
          <span>{{
            isCrawling ? 'Đang quét & đồng bộ dữ liệu...' : 'Chạy kiểm tra & cập nhật ngay'
          }}</span>
        </button>
      </div>

      <div
        v-if="crawlerMessage"
        style="
          margin-top: 14px;
          padding: 10px 14px;
          border-radius: var(--radius);
          font-size: 13px;
          border: 1px solid;
        "
        :style="{
          backgroundColor:
            crawlerStatusType === 'success'
              ? 'var(--success-bg)'
              : crawlerStatusType === 'error'
                ? 'var(--red-bg)'
                : 'var(--info-bg)',
          color:
            crawlerStatusType === 'success'
              ? 'var(--success)'
              : crawlerStatusType === 'error'
                ? 'var(--red)'
                : 'var(--info)',
          borderColor:
            crawlerStatusType === 'success'
              ? 'var(--success-border)'
              : crawlerStatusType === 'error'
                ? 'var(--danger-border)'
                : 'var(--info-border)',
        }"
      >
        {{ crawlerMessage }}
      </div>
    </div>

    <!-- Bảng thống kê phiên thu thập dữ liệu -->
    <div v-if="lastCrawlStats" class="kpi-grid fade-up" style="margin-bottom: 24px">
      <div class="kpi-card">
        <div class="kpi-header">
          <span class="kpi-label">Tổng liên kết danh mục đã quét</span>
          <div class="kpi-icon"><i class="ti ti-sitemap"></i></div>
        </div>
        <div class="kpi-value">{{ lastCrawlStats.totalSitemapUrls || 0 }}</div>
        <div class="kpi-sub">
          {{ lastCrawlStats.totalMainDocs || 0 }} văn bản gốc ·
          {{ lastCrawlStats.totalSubPages || 0 }} trang điều khoản
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-header">
          <span class="kpi-label">Đã đồng bộ (Bỏ qua không đổi)</span>
          <div class="kpi-icon" style="color: var(--success); background: var(--success-bg)">
            <i class="ti ti-database-check"></i>
          </div>
        </div>
        <div class="kpi-value" style="color: var(--success)">
          {{ lastCrawlStats.skippedExistingCount || 0 }}
        </div>
        <div class="kpi-sub">Khớp dấu thời gian cập nhật trong PostgreSQL</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-header">
          <span class="kpi-label">Biến động pháp lý ghi nhận</span>
          <div class="kpi-icon" style="color: var(--info); background: var(--info-bg)">
            <i class="ti ti-file-diff"></i>
          </div>
        </div>
        <div class="kpi-value" style="color: var(--info)">
          {{
            (lastCrawlStats.createdCount || 0) +
            (lastCrawlStats.updatedCount || 0) +
            (lastCrawlStats.expiredUpdatedCount || 0)
          }}
        </div>
        <div class="kpi-sub">
          +{{ lastCrawlStats.createdCount || 0 }} mới · {{ lastCrawlStats.updatedCount || 0 }} sửa
          đổi · {{ lastCrawlStats.expiredUpdatedCount || 0 }} hết HL
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-header">
          <span class="kpi-label">Thời gian thực thi</span>
          <div class="kpi-icon"><i class="ti ti-clock-bolt"></i></div>
        </div>
        <div class="kpi-value">{{ ((lastCrawlStats.durationMs || 0) / 1000).toFixed(2) }}s</div>
        <div class="kpi-sub">
          Bỏ qua {{ lastCrawlStats.skippedExpiredCount || 0 }} văn bản ngoài hệ thống đã hết HL
        </div>
      </div>
    </div>

    <div class="admin-section-header" style="margin-top: 8px">
      <div class="admin-section-title" style="font-size: 15px">
        Nhật ký cập nhật cơ sở dữ liệu pháp lý
      </div>
    </div>

    <div style="overflow-x: auto">
      <table class="saas-table" style="min-width: 650px">
        <thead>
          <tr>
            <th style="width: 165px">Thời gian</th>
            <th style="width: 140px">Mã văn bản</th>
            <th style="width: 125px">Loại thao tác</th>
            <th style="width: 150px">Thực hiện bởi</th>
            <th>Chi tiết thay đổi</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="crawlHistory.length === 0">
            <td colspan="5" style="text-align: center; color: var(--text3); padding: 32px">
              Chưa ghi nhận lịch sử cập nhật nào.
            </td>
          </tr>
          <tr v-for="h in crawlHistory" :key="h.id">
            <td style="color: var(--text2); font-size: 12.5px">
              {{ new Date(h.updated_at).toLocaleString('vi-VN') }}
            </td>
            <td>
              <code style="font-size: 12px">{{ h.law_id }}</code>
            </td>
            <td>
              <span class="chip-status" :class="getHistoryActionClass(h.action)">
                {{ getHistoryActionLabel(h.action) }}
              </span>
            </td>
            <td style="font-weight: 500">{{ h.updated_by_name || 'Hệ thống tự động' }}</td>
            <td style="color: var(--text2)">{{ h.description }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
