<script setup>
defineProps({
  sampleName: { type: String, default: '' },
  currentQcvn: { type: Object, default: null },
  selectedSubType: { type: String, default: '' },
  linkedProject: { type: Object, default: null },
  cleanQcvnDisplayText: { type: Function, required: true },
});
</script>

<template>
  <!-- Tiêu đề chỉ hiển thị khi in -->
  <div v-if="currentQcvn" class="print-only-header">
    <div style="text-align: center; margin-bottom: 24px; font-family: 'Be Vietnam Pro', sans-serif">
      <h2 style="font-size: 22px; font-weight: 700; color: #286b4f; margin-bottom: 4px">
        ETCL: BÁO CÁO QUAN TRẮC MÔI TRƯỜNG
      </h2>
      <h3
        style="
          font-size: 15px;
          font-weight: 600;
          color: #192a21;
          margin-bottom: 16px;
          text-transform: uppercase;
        "
      >
        BẢNG ĐỐI CHIẾU KẾT QUẢ QUAN TRẮC VỚI QUY CHUẨN KỸ THUẬT QUỐC GIA (QCVN)
      </h3>
      <table
        style="
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 13px;
          margin-bottom: 20px;
        "
      >
        <tbody>
          <tr>
            <th style="width: 150px; padding: 4px 0; color: #526158">Tên mẫu / Vị trí:</th>
            <td style="padding: 4px 0; font-weight: 600; color: #192a21">
              {{ sampleName || 'Mẫu không rõ tên' }}
            </td>
          </tr>
          <tr>
            <th style="padding: 4px 0; color: #526158">Quy chuẩn đối chiếu:</th>
            <td style="padding: 4px 0; font-weight: 600; color: #192a21">
              {{ currentQcvn.ten }}
            </td>
          </tr>
          <tr>
            <th style="padding: 4px 0; color: #526158">Áp dụng cho:</th>
            <td style="padding: 4px 0; color: #192a21">
              {{ cleanQcvnDisplayText(currentQcvn.ap_dung) }}
            </td>
          </tr>
          <tr v-if="linkedProject">
            <th style="padding: 4px 0; color: #526158">Dự án liên kết:</th>
            <td style="padding: 4px 0; font-weight: 600; color: #192a21">
              {{ linkedProject.ten_du_an }}
            </td>
          </tr>
          <tr v-if="linkedProject && linkedProject.loai_ho_so">
            <th style="padding: 4px 0; color: #526158">Loại hồ sơ / Nhóm:</th>
            <td style="padding: 4px 0; color: #192a21">
              {{ linkedProject.loai_ho_so }}, {{ linkedProject.nhom_du_an || '' }}
            </td>
          </tr>
          <tr v-if="linkedProject && (linkedProject.tinh_thanh || linkedProject.dia_chi_hien_thi)">
            <th style="padding: 4px 0; color: #526158">Địa chỉ dự án:</th>
            <td style="padding: 4px 0; color: #192a21">
              {{ linkedProject.dia_chi_hien_thi || linkedProject.tinh_thanh }}
            </td>
          </tr>
          <tr>
            <th style="padding: 4px 0; color: #526158">Thời gian xuất báo cáo:</th>
            <td style="padding: 4px 0; color: #192a21">
              {{ new Date().toLocaleString('vi-VN') }}
            </td>
          </tr>
        </tbody>
      </table>
      <hr style="border: 0; border-top: 1px solid #e5ebe6; margin-bottom: 20px" />
    </div>
  </div>
</template>
