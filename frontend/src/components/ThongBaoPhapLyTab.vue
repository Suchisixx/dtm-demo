<script setup>
// Phân hệ Thông báo cập nhật pháp lý: theo dõi thay đổi văn bản, dữ liệu QCVN và trạng thái đọc riêng theo tài khoản.
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { API, LAW_BASE_URL } from '../utils/constants.js';
import { apiFetch } from '../services/apiClient.js';
import {
  layNhanLoaiThayDoiThongBao,
  layNhanTrangThaiXacMinhThongBao,
} from '../utils/legalLabels.js';

const thuocTinh = defineProps({
  currentUser: { type: Object, default: null },
});

const phatSuKien = defineEmits(['cap-nhat-chua-doc', 'view-law']);

const danhSachThongBao = ref([]);
const soLuongChuaDoc = ref(0);
const boLocDangChon = ref('tat_ca'); // 'tat_ca' | 'chua_doc' | 'da_doc'
const trangHienTai = ref(1);
const tongSoTrang = ref(1);
const tongSoThongBao = ref(0);
const gioiHanMoiTrang = 15;

const dangTai = ref(false);
const loiTaiDuLieu = ref('');
const danhSachDangXuLy = ref(new Set());
const dangDanhDauTatCa = ref(false);

const thongBaoDangXem = ref(null);
const dangTaiChiTiet = ref(false);
const loiChiTiet = ref('');

const danhSachBoLoc = [
  { giaTri: 'tat_ca', nhan: 'Tất cả' },
  { giaTri: 'chua_doc', nhan: 'Chưa đọc' },
  { giaTri: 'da_doc', nhan: 'Đã đọc' },
];

const coThongBaoChuaDoc = computed(() => soLuongChuaDoc.value > 0);

const TU_DIEN_MA_KY_THUAT = {
  CLASSIFICATION_THRESHOLD: 'ngưỡng phân loại hồ sơ',
  CLASSIFICATION_RULE: 'quy tắc phân loại',
  QCVN_THRESHOLD: 'ngưỡng quy chuẩn QCVN',
  NEEDS_LEGAL_VERIFICATION: 'cần xác minh pháp lý',
  PENDING_REVIEW: 'chờ duyệt',
  EXTRACTED: 'đã trích xuất',
  VERIFIED: 'đã xác minh',
  PUBLISHED: 'đã công bố',
  REJECTED: 'đã từ chối',
  INDUSTRY: 'danh mục ngành nghề',
  DRAFT: 'bản nháp',
};

const vietHoaMaKyThuat = (vanBan) => {
  if (!vanBan) return '';
  let ketQua = String(vanBan);
  for (const [ma, nhan] of Object.entries(TU_DIEN_MA_KY_THUAT)) {
    ketQua = ketQua.replace(new RegExp(`\\b${ma}\\b`, 'g'), nhan);
  }
  return ketQua;
};

const hienThiNoiDungThayDoi = (muc) => {
  if (!muc) return '';
  const chiTiet = muc.noiDungChiTiet;
  if (typeof chiTiet === 'string') {
    const sach = chiTiet.trim();
    if (sach && sach !== '[object Object]') return vietHoaMaKyThuat(sach);
  } else if (chiTiet && typeof chiTiet === 'object') {
    const tomTat =
      chiTiet.summary || chiTiet.tomTat || chiTiet.moTa || chiTiet.description || chiTiet.note;
    if (tomTat) return vietHoaMaKyThuat(String(tomTat));
    const cacDong = Object.entries(chiTiet)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
    if (cacDong.length) return vietHoaMaKyThuat(cacDong.join('\n'));
  }
  return vietHoaMaKyThuat(muc.moTaNgan || '');
};

const dinhDangThoiGian = (giaTri) => {
  if (!giaTri) return '—';
  try {
    const ngay = new Date(giaTri);
    if (Number.isNaN(ngay.getTime())) return '—';
    return ngay.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const layLienKetVanBan = (muc) => {
  const lienKet = muc?.vanBanLienKet?.lienKet || muc?.lienKetVanBanGoc;
  if (lienKet && String(lienKet).startsWith('http')) return lienKet;
  const tuKhoa = muc?.soHieuVanBan || muc?.tenVanBanLienQuan || '';
  if (LAW_BASE_URL && tuKhoa) {
    return `${LAW_BASE_URL}?q=${encodeURIComponent(tuKhoa)}`;
  }
  return null;
};

const dongBoSoChuaDocRaNgoai = (soMoi) => {
  const giaTri = Math.max(0, Number(soMoi) || 0);
  soLuongChuaDoc.value = giaTri;
  phatSuKien('cap-nhat-chua-doc', giaTri);
};

const taiDanhSachThongBao = async (trangMucTieu = trangHienTai.value) => {
  if (!thuocTinh.currentUser) {
    danhSachThongBao.value = [];
    dongBoSoChuaDocRaNgoai(0);
    return;
  }

  dangTai.value = true;
  loiTaiDuLieu.value = '';
  try {
    const duongDan = `${API.THONG_BAO}?bo_loc=${encodeURIComponent(boLocDangChon.value)}&trang=${trangMucTieu}&gioi_han=${gioiHanMoiTrang}`;
    const phanHoi = await apiFetch(duongDan);
    if (!phanHoi.ok) {
      const duLieuLoi = await phanHoi.json().catch(() => ({}));
      throw new Error(duLieuLoi.error || 'Không thể tải danh sách thông báo pháp lý.');
    }
    const duLieu = await phanHoi.json();
    danhSachThongBao.value = Array.isArray(duLieu.danhSach) ? duLieu.danhSach : [];
    trangHienTai.value = duLieu.phanTrang?.trang || trangMucTieu;
    tongSoTrang.value = duLieu.phanTrang?.tongSoTrang || 1;
    tongSoThongBao.value = duLieu.phanTrang?.tongSo || 0;
    dongBoSoChuaDocRaNgoai(duLieu.soLuongChuaDoc ?? 0);
  } catch (loi) {
    loiTaiDuLieu.value = loi?.message || 'Đã xảy ra lỗi khi tải thông báo pháp lý.';
  } finally {
    dangTai.value = false;
  }
};

const chonBoLoc = (giaTriBoLoc) => {
  if (boLocDangChon.value === giaTriBoLoc) return;
  boLocDangChon.value = giaTriBoLoc;
  taiDanhSachThongBao(1);
};

const xuLyDanhDauDoc = async (muc, daDocMoi) => {
  if (!muc || danhSachDangXuLy.value.has(muc.maThongBao)) return;

  const tapDangXuLy = new Set(danhSachDangXuLy.value);
  tapDangXuLy.add(muc.maThongBao);
  danhSachDangXuLy.value = tapDangXuLy;

  try {
    const phanHoi = await apiFetch(`${API.THONG_BAO}/${muc.maThongBao}/trang-thai-doc`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ daDoc: Boolean(daDocMoi) }),
    });
    const duLieu = await phanHoi.json().catch(() => ({}));
    if (!phanHoi.ok) {
      throw new Error(duLieu.error || 'Không thể cập nhật trạng thái đọc.');
    }

    const trangThaiMoi = Boolean(duLieu.daDoc);
    muc.daDoc = trangThaiMoi;
    muc.docLuc = duLieu.docLuc || null;

    if (thongBaoDangXem.value && thongBaoDangXem.value.maThongBao === muc.maThongBao) {
      thongBaoDangXem.value.daDoc = trangThaiMoi;
      thongBaoDangXem.value.docLuc = duLieu.docLuc || null;
    }

    // Nếu đang lọc theo Chưa đọc hoặc Đã đọc thì loại bỏ mục không còn khớp bộ lọc ngay lập tức
    if (
      (boLocDangChon.value === 'chua_doc' && trangThaiMoi) ||
      (boLocDangChon.value === 'da_doc' && !trangThaiMoi)
    ) {
      danhSachThongBao.value = danhSachThongBao.value.filter(
        (x) => x.maThongBao !== muc.maThongBao
      );
      tongSoThongBao.value = Math.max(0, tongSoThongBao.value - 1);
    }

    dongBoSoChuaDocRaNgoai(duLieu.soLuongChuaDoc);
  } catch (loi) {
    loiTaiDuLieu.value = loi?.message || 'Không thể cập nhật trạng thái đọc thông báo.';
  } finally {
    const tapConLai = new Set(danhSachDangXuLy.value);
    tapConLai.delete(muc.maThongBao);
    danhSachDangXuLy.value = tapConLai;
  }
};

const xuLyDanhDauTatCaDaDoc = async () => {
  if (dangDanhDauTatCa.value || !coThongBaoChuaDoc.value) return;
  dangDanhDauTatCa.value = true;
  loiTaiDuLieu.value = '';

  try {
    const phanHoi = await apiFetch(API.THONG_BAO_DANH_DAU_TAT_CA, {
      method: 'POST',
    });
    const duLieu = await phanHoi.json().catch(() => ({}));
    if (!phanHoi.ok) {
      throw new Error(duLieu.error || 'Không thể đánh dấu tất cả thông báo đã đọc.');
    }

    dongBoSoChuaDocRaNgoai(duLieu.soLuongChuaDoc ?? 0);
    await taiDanhSachThongBao(1);
  } catch (loi) {
    loiTaiDuLieu.value = loi?.message || 'Không thể đánh dấu tất cả thông báo đã đọc.';
  } finally {
    dangDanhDauTatCa.value = false;
  }
};

const moChiTietThongBao = async (muc) => {
  if (!muc) return;
  thongBaoDangXem.value = { ...muc };
  dangTaiChiTiet.value = true;
  loiChiTiet.value = '';

  try {
    const phanHoi = await apiFetch(`${API.THONG_BAO}/${muc.maThongBao}`);
    const duLieu = await phanHoi.json().catch(() => ({}));
    if (!phanHoi.ok) {
      throw new Error(duLieu.error || 'Không thể tải chi tiết thông báo.');
    }
    if (duLieu.thongBao) {
      thongBaoDangXem.value = duLieu.thongBao;
    }
  } catch (loi) {
    loiChiTiet.value = loi?.message || 'Không thể tải đầy đủ chi tiết thông báo.';
  } finally {
    dangTaiChiTiet.value = false;
  }
};

const dongChiTietThongBao = () => {
  thongBaoDangXem.value = null;
  loiChiTiet.value = '';
};

const moTrongThuVienVanBan = (maLuat) => {
  if (!maLuat) return;
  dongChiTietThongBao();
  phatSuKien('view-law', maLuat);
};

const xuLyLamMoiNgam = (suKien) => {
  if (suKien?.detail?.activePage === 'notifications') {
    taiDanhSachThongBao(trangHienTai.value);
  }
};

watch(
  () => thuocTinh.currentUser?.id,
  () => {
    boLocDangChon.value = 'tat_ca';
    taiDanhSachThongBao(1);
  }
);

onMounted(() => {
  taiDanhSachThongBao(1);
  window.addEventListener('app:silent-refresh', xuLyLamMoiNgam);
});

onUnmounted(() => {
  window.removeEventListener('app:silent-refresh', xuLyLamMoiNgam);
});
</script>

<template>
  <div id="notifications" class="page container fade-up">
    <!-- Tiêu đề trang đồng nhất với các phân hệ khác -->
    <div
      class="page-header"
      style="
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
      "
    >
      <div>
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
          <h2 class="section-head" style="margin: 0">Thông báo cập nhật pháp lý</h2>
          <span class="chip" :class="coThongBaoChuaDoc ? 'chip-info' : 'chip-gray'">
            {{ coThongBaoChuaDoc ? `${soLuongChuaDoc} chưa đọc` : 'Đã đọc hết' }}
          </span>
        </div>
        <p class="section-desc" style="margin-bottom: 0">
          Theo dõi văn bản pháp luật mới, sửa đổi, bổ sung, thay thế và các đợt cập nhật dữ liệu quy
          chuẩn đã xác minh.
        </p>
      </div>

      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
        <button
          v-if="coThongBaoChuaDoc"
          type="button"
          class="btn-secondary btn-sm"
          :disabled="dangDanhDauTatCa"
          @click="xuLyDanhDauTatCaDaDoc"
        >
          <i class="ti ti-checks"></i>
          <span>{{ dangDanhDauTatCa ? 'Đang cập nhật...' : 'Đánh dấu tất cả đã đọc' }}</span>
        </button>
        <button
          type="button"
          class="btn-secondary btn-sm"
          :disabled="dangTai"
          title="Tải lại danh sách thông báo"
          @click="taiDanhSachThongBao(trangHienTai)"
        >
          <i class="ti ti-refresh"></i>
          <span>Làm mới</span>
        </button>
      </div>
    </div>

    <div style="display: flex; flex-direction: column; gap: 16px">
      <!-- Bộ lọc trạng thái -->
      <div
        style="
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
        "
      >
        <div class="filter-pills" style="display: flex; gap: 6px; flex-wrap: wrap">
          <button
            v-for="loc in danhSachBoLoc"
            :key="loc.giaTri"
            type="button"
            class="btn-sm"
            :class="boLocDangChon === loc.giaTri ? 'btn-primary' : 'btn-secondary'"
            @click="chonBoLoc(loc.giaTri)"
          >
            <span>{{ loc.nhan }}</span>
            <span
              v-if="loc.giaTri === 'chua_doc' && coThongBaoChuaDoc"
              style="margin-left: 4px; font-weight: 700"
            >
              ({{ soLuongChuaDoc }})
            </span>
          </button>
        </div>
        <div style="font-size: 12.5px; color: var(--text3)">
          Tổng cộng {{ tongSoThongBao }} thông báo
        </div>
      </div>

      <!-- Thông báo lỗi API -->
      <div
        v-if="loiTaiDuLieu"
        class="card"
        style="
          border-color: var(--danger-border, #fecaca);
          background: var(--danger-bg, #fef2f2);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        "
      >
        <div
          style="
            display: flex;
            align-items: center;
            gap: 8px;
            color: var(--red, #b91c1c);
            font-size: 13.5px;
          "
        >
          <i class="ti ti-alert-circle" style="font-size: 18px"></i>
          <span>{{ loiTaiDuLieu }}</span>
        </div>
        <button
          type="button"
          class="btn-secondary btn-sm"
          @click="taiDanhSachThongBao(trangHienTai)"
        >
          Thử lại
        </button>
      </div>

      <!-- Trạng thái đang tải -->
      <div
        v-if="dangTai"
        class="card"
        style="padding: 40px 24px; text-align: center; color: var(--text3)"
      >
        <i class="ti ti-loader-2" style="font-size: 24px; display: block; margin-bottom: 8px"></i>
        <span>Đang tải danh sách thông báo pháp lý...</span>
      </div>

      <!-- Trạng thái rỗng -->
      <div
        v-else-if="danhSachThongBao.length === 0"
        class="card"
        style="padding: 44px 24px; text-align: center; color: var(--text3)"
      >
        <i
          class="ti ti-bell-off"
          style="font-size: 30px; display: block; margin-bottom: 10px; opacity: 0.65"
        ></i>
        <div style="font-size: 15px; font-weight: 600; color: var(--text2); margin-bottom: 4px">
          {{
            boLocDangChon === 'chua_doc'
              ? 'Bạn không có thông báo chưa đọc'
              : boLocDangChon === 'da_doc'
                ? 'Chưa có thông báo nào được đánh dấu đã đọc'
                : 'Chưa có thông báo cập nhật pháp lý nào'
          }}
        </div>
        <div style="font-size: 13px">
          Các thay đổi về văn bản pháp luật và dữ liệu quy chuẩn sau khi được xác minh sẽ hiển thị
          tại đây.
        </div>
      </div>

      <!-- Danh sách thông báo -->
      <div v-else style="display: flex; flex-direction: column; gap: 10px">
        <article
          v-for="muc in danhSachThongBao"
          :key="muc.maThongBao"
          class="card"
          :style="
            !muc.daDoc
              ? 'background:var(--accent2, #F5FBF8);padding:16px 18px'
              : 'padding:16px 18px'
          "
        >
          <div
            style="
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              gap: 14px;
              flex-wrap: wrap;
            "
          >
            <div style="flex: 1; min-width: 240px; cursor: pointer" @click="moChiTietThongBao(muc)">
              <div
                style="
                  display: flex;
                  align-items: center;
                  gap: 8px;
                  flex-wrap: wrap;
                  margin-bottom: 6px;
                "
              >
                <span
                  v-if="!muc.daDoc"
                  style="
                    width: 8px;
                    height: 8px;
                    border-radius: 50%;
                    background: var(--accent);
                    display: inline-block;
                    flex-shrink: 0;
                  "
                  title="Chưa đọc"
                ></span>
                <span
                  class="chip"
                  :class="layNhanLoaiThayDoiThongBao(muc.loaiThayDoi).mauChip"
                  style="font-size: 11.5px"
                >
                  {{ layNhanLoaiThayDoiThongBao(muc.loaiThayDoi).nhan }}
                </span>
                <span
                  v-if="muc.trangThaiXacMinh === 'cho_xac_minh'"
                  class="chip"
                  :class="layNhanTrangThaiXacMinhThongBao(muc.trangThaiXacMinh).mauChip"
                  style="font-size: 11.5px"
                >
                  {{ layNhanTrangThaiXacMinhThongBao(muc.trangThaiXacMinh).nhan }}
                </span>
                <span style="font-size: 12px; color: var(--text3)">
                  {{ muc.daDoc ? 'Đã đọc' : 'Chưa đọc' }} · {{ dinhDangThoiGian(muc.phatHienLuc) }}
                </span>
              </div>

              <h3
                style="
                  margin: 0 0 4px;
                  font-size: 15px;
                  font-weight: 700;
                  color: var(--text);
                  line-height: 1.4;
                "
              >
                {{ vietHoaMaKyThuat(muc.tieuDe) }}
              </h3>

              <div
                v-if="muc.soHieuVanBan || muc.tenVanBanLienQuan"
                style="font-size: 12.5px; color: var(--text2); font-weight: 500; margin-bottom: 6px"
              >
                Văn bản liên quan:
                <strong>{{
                  [muc.soHieuVanBan, muc.tenVanBanLienQuan].filter(Boolean).join(' — ')
                }}</strong>
              </div>

              <p style="margin: 0; font-size: 13px; color: var(--text2); line-height: 1.55">
                {{ vietHoaMaKyThuat(muc.moTaNgan) }}
              </p>
            </div>

            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0">
              <button type="button" class="btn-secondary btn-sm" @click="moChiTietThongBao(muc)">
                <i class="ti ti-eye"></i>
                <span>Xem chi tiết</span>
              </button>
              <button
                type="button"
                class="btn-sm"
                :class="muc.daDoc ? 'btn-ghost' : 'btn-primary'"
                :disabled="danhSachDangXuLy.has(muc.maThongBao)"
                @click="xuLyDanhDauDoc(muc, !muc.daDoc)"
              >
                <i class="ti" :class="muc.daDoc ? 'ti-mail-opened' : 'ti-check'"></i>
                <span>
                  {{
                    danhSachDangXuLy.has(muc.maThongBao)
                      ? 'Đang lưu...'
                      : muc.daDoc
                        ? 'Đánh dấu chưa đọc'
                        : 'Đánh dấu đã đọc'
                  }}
                </span>
              </button>
            </div>
          </div>
        </article>
      </div>

      <!-- Phân trang -->
      <div
        v-if="tongSoTrang > 1"
        style="
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 4px;
        "
      >
        <button
          type="button"
          class="btn-secondary btn-sm"
          :disabled="trangHienTai <= 1 || dangTai"
          @click="taiDanhSachThongBao(trangHienTai - 1)"
        >
          Trang trước
        </button>
        <span style="font-size: 13px; color: var(--text2)">
          Trang {{ trangHienTai }} / {{ tongSoTrang }}
        </span>
        <button
          type="button"
          class="btn-secondary btn-sm"
          :disabled="trangHienTai >= tongSoTrang || dangTai"
          @click="taiDanhSachThongBao(trangHienTai + 1)"
        >
          Trang sau
        </button>
      </div>

      <!-- Hộp thoại chi tiết thông báo -->
      <Teleport to="body">
        <div v-if="thongBaoDangXem" class="legal-modal-overlay" @click.self="dongChiTietThongBao">
          <div
            class="legal-modal-card fade-up"
            style="width: min(760px, 92vw)"
            role="dialog"
            aria-modal="true"
          >
            <div class="legal-modal-head">
              <div style="min-width: 0; flex: 1">
                <div
                  style="
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    flex-wrap: wrap;
                    margin-bottom: 6px;
                  "
                >
                  <span
                    class="chip"
                    :class="layNhanLoaiThayDoiThongBao(thongBaoDangXem.loaiThayDoi).mauChip"
                  >
                    {{ layNhanLoaiThayDoiThongBao(thongBaoDangXem.loaiThayDoi).nhan }}
                  </span>
                  <span
                    class="chip"
                    :class="
                      layNhanTrangThaiXacMinhThongBao(thongBaoDangXem.trangThaiXacMinh).mauChip
                    "
                  >
                    {{ layNhanTrangThaiXacMinhThongBao(thongBaoDangXem.trangThaiXacMinh).nhan }}
                  </span>
                  <span style="font-size: 12px; color: var(--text3)">
                    {{ thongBaoDangXem.daDoc ? 'Đã đọc' : 'Chưa đọc' }}
                  </span>
                </div>
                <h3
                  style="
                    margin: 0;
                    font-size: 17px;
                    font-weight: 700;
                    color: var(--text);
                    line-height: 1.35;
                  "
                >
                  {{ vietHoaMaKyThuat(thongBaoDangXem.tieuDe) }}
                </h3>
              </div>
              <button
                type="button"
                class="drawer-close-btn"
                title="Đóng"
                @click="dongChiTietThongBao"
              >
                <i class="ti ti-x"></i>
              </button>
            </div>

            <div class="legal-modal-body" style="display: flex; flex-direction: column; gap: 14px">
              <div v-if="dangTaiChiTiet" style="font-size: 13px; color: var(--text3)">
                Đang tải thông tin liên kết...
              </div>
              <div v-if="loiChiTiet" style="font-size: 13px; color: var(--red, #b91c1c)">
                {{ loiChiTiet }}
              </div>

              <div class="mod-col-card">
                <div class="mod-kv-grid">
                  <div>
                    <div class="mod-kv-label">Thời điểm phát hiện</div>
                    <div class="mod-kv-value">
                      {{ dinhDangThoiGian(thongBaoDangXem.phatHienLuc) }}
                    </div>
                  </div>
                  <div>
                    <div class="mod-kv-label">Thời điểm công bố</div>
                    <div class="mod-kv-value">
                      {{
                        thongBaoDangXem.congBoLuc
                          ? dinhDangThoiGian(thongBaoDangXem.congBoLuc)
                          : 'Đang chờ xác minh'
                      }}
                    </div>
                  </div>
                  <div style="grid-column: 1 / -1">
                    <div class="mod-kv-label">Văn bản / Quy chuẩn liên quan</div>
                    <div class="mod-kv-value">
                      {{
                        [thongBaoDangXem.soHieuVanBan, thongBaoDangXem.tenVanBanLienQuan]
                          .filter(Boolean)
                          .join(' — ') || 'Không có mã văn bản gắn kèm'
                      }}
                    </div>
                  </div>
                </div>
              </div>

              <div class="mod-col-card">
                <div class="mod-col-title"><span>Nội dung thay đổi</span></div>
                <p
                  style="
                    margin: 0;
                    font-size: 13.5px;
                    color: var(--text2);
                    line-height: 1.65;
                    white-space: pre-line;
                  "
                >
                  {{ hienThiNoiDungThayDoi(thongBaoDangXem) }}
                </p>
              </div>
            </div>

            <div
              class="legal-modal-foot"
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                flex-wrap: wrap;
              "
            >
              <div style="display: flex; gap: 8px; flex-wrap: wrap">
                <button
                  v-if="thongBaoDangXem.maLuat"
                  type="button"
                  class="btn-secondary btn-sm"
                  @click="moTrongThuVienVanBan(thongBaoDangXem.maLuat)"
                >
                  <i class="ti ti-scale"></i>
                  <span>Xem trong thư viện văn bản</span>
                </button>
                <a
                  v-if="layLienKetVanBan(thongBaoDangXem)"
                  :href="layLienKetVanBan(thongBaoDangXem)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn-primary btn-sm"
                >
                  <span>Mở văn bản gốc</span>
                  <i class="ti ti-external-link"></i>
                </a>
              </div>

              <div style="display: flex; gap: 8px">
                <button
                  type="button"
                  class="btn-sm"
                  :class="thongBaoDangXem.daDoc ? 'btn-secondary' : 'btn-primary'"
                  :disabled="danhSachDangXuLy.has(thongBaoDangXem.maThongBao)"
                  @click="xuLyDanhDauDoc(thongBaoDangXem, !thongBaoDangXem.daDoc)"
                >
                  {{ thongBaoDangXem.daDoc ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc' }}
                </button>
                <button type="button" class="btn-secondary btn-sm" @click="dongChiTietThongBao">
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </div>
</template>
