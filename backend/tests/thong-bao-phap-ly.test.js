// Kiểm thử tự động phân hệ Thông báo cập nhật pháp lý (10 kịch bản bắt buộc).

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const { JWT_SECRET, COOKIE_NAME } = require('../utils/constants');
const {
  taoMaBamNoiDungVanBan,
  taoThongBaoPhapLy,
  demThongBaoChuaDoc,
  layDanhSachThongBao,
  layChiTietThongBao,
  capNhatTrangThaiDoc,
} = require('../services/thong-bao-phap-ly-service');

function taoCsdlGiaLapThongBao() {
  const danhSachThongBao = [];
  const trangThaiDoc = new Map(); // khoa: `${maNguoiDung}:${maTbpl}`
  const danhSachLuat = [
    {
      id: 'nd_48_2026',
      so: '48/2026/NĐ-CP',
      ten: 'Nghị định sửa đổi, bổ sung một số điều của Nghị định 08/2022/NĐ-CP',
      link: 'https://www.luatmoitruong.vn/nghi-dinh-48-2026-nd-cp',
      status: 'con_hieu_luc',
      effective_date: '2026-03-01',
    },
  ];
  const danhSachQcvn = [
    {
      id: 'qcvn08_a',
      ten: 'QCVN 08:2023/BTNMT — Mức A',
      standard_code: 'QCVN 08:2023/BTNMT',
    },
  ];
  let maTuTang = 1;
  let maTrangThaiTuTang = 1;
  let giaLapLoiCsdl = false;

  const layBanGhiTrangThai = (maNguoiDung, maTbpl) => {
    return trangThaiDoc.get(`${maNguoiDung}:${maTbpl}`) || null;
  };

  return {
    danhSachThongBao,
    trangThaiDoc,
    datLoiCsdl(trangThai) {
      giaLapLoiCsdl = Boolean(trangThai);
    },
    async query(cauLenhSql, thamSo = []) {
      if (giaLapLoiCsdl) {
        throw new Error('MAT_KET_NOI_CSDL');
      }
      const chuanHoa = cauLenhSql.replace(/\s+/g, ' ').trim();

      if (chuanHoa.startsWith('INSERT INTO thong_bao_phap_ly')) {
        const khoa = thamSo[0];
        if (danhSachThongBao.some((tb) => tb.khoa_chong_trung === khoa)) {
          return { rowCount: 0, rows: [] };
        }
        const banGhi = {
          ma_tbpl: maTuTang++,
          khoa_chong_trung: khoa,
          loai_thay_doi: thamSo[1],
          trang_thai_xac_minh: thamSo[2],
          doi_tuong_nhan: thamSo[3],
          tieu_de: thamSo[4],
          mo_ta_ngan: thamSo[5],
          noi_dung_chi_tiet: thamSo[6],
          ma_luat: thamSo[7],
          ma_qcvn: thamSo[8],
          so_hieu_van_ban: thamSo[9],
          ten_van_ban_lien_quan: thamSo[10],
          lien_ket_van_ban_goc: thamSo[11],
          su_kien_nguon: thamSo[12],
          ma_bam_noi_dung: thamSo[13],
          phat_hien_luc: new Date('2026-12-05T00:00:00Z'),
          cong_bo_luc: thamSo[14],
          nguoi_tao: thamSo[15],
          tao_luc: new Date('2026-12-05T00:00:00Z'),
        };
        danhSachThongBao.push(banGhi);
        return { rowCount: 1, rows: [banGhi] };
      }

      if (chuanHoa.startsWith('SELECT COUNT(*)::int AS so_luong_chua_doc FROM thong_bao_phap_ly')) {
        const maNguoiDung = Number(thamSo[0]);
        const doiTuongHopLe = thamSo[1] || ['tat_ca'];
        const soLuong = danhSachThongBao.filter((tb) => {
          if (!doiTuongHopLe.includes(tb.doi_tuong_nhan)) return false;
          const tt = layBanGhiTrangThai(maNguoiDung, tb.ma_tbpl);
          return !(tt && tt.da_doc === true);
        }).length;
        return { rowCount: 1, rows: [{ so_luong_chua_doc: soLuong }] };
      }

      if (chuanHoa.startsWith('SELECT COUNT(*)::int AS tong_so FROM thong_bao_phap_ly')) {
        const maNguoiDung = Number(thamSo[0]);
        const doiTuongHopLe = thamSo[1] || ['tat_ca'];
        const locChuaDoc = chuanHoa.includes('COALESCE(tt.da_doc, FALSE) = FALSE');
        const locDaDoc = chuanHoa.includes('COALESCE(tt.da_doc, FALSE) = TRUE');
        const soLuong = danhSachThongBao.filter((tb) => {
          if (!doiTuongHopLe.includes(tb.doi_tuong_nhan)) return false;
          const daDoc = Boolean(layBanGhiTrangThai(maNguoiDung, tb.ma_tbpl)?.da_doc);
          if (locChuaDoc && daDoc) return false;
          if (locDaDoc && !daDoc) return false;
          return true;
        }).length;
        return { rowCount: 1, rows: [{ tong_so: soLuong }] };
      }

      if (
        chuanHoa.startsWith(
          'SELECT tb.*, COALESCE(tt.da_doc, FALSE) AS da_doc, tt.doc_luc FROM thong_bao_phap_ly tb LEFT JOIN trang_thai_thong_bao_nguoi_dung tt'
        )
      ) {
        const maNguoiDung = Number(thamSo[0]);
        const doiTuongHopLe = thamSo[1] || ['tat_ca'];
        const gioiHan = Number(thamSo[2]) || 20;
        const viTri = Number(thamSo[3]) || 0;
        const locChuaDoc = chuanHoa.includes('COALESCE(tt.da_doc, FALSE) = FALSE');
        const locDaDoc = chuanHoa.includes('COALESCE(tt.da_doc, FALSE) = TRUE');

        const ketQua = danhSachThongBao
          .filter((tb) => {
            if (!doiTuongHopLe.includes(tb.doi_tuong_nhan)) return false;
            const daDoc = Boolean(layBanGhiTrangThai(maNguoiDung, tb.ma_tbpl)?.da_doc);
            if (locChuaDoc && daDoc) return false;
            if (locDaDoc && !daDoc) return false;
            return true;
          })
          .sort((a, b) => b.ma_tbpl - a.ma_tbpl)
          .slice(viTri, viTri + gioiHan)
          .map((tb) => {
            const tt = layBanGhiTrangThai(maNguoiDung, tb.ma_tbpl);
            return { ...tb, da_doc: Boolean(tt?.da_doc), doc_luc: tt?.doc_luc || null };
          });
        return { rowCount: ketQua.length, rows: ketQua };
      }

      if (
        chuanHoa.startsWith(
          'SELECT tb.*, COALESCE(tt.da_doc, FALSE) AS da_doc, tt.doc_luc, l.so AS luat_so_hieu'
        )
      ) {
        const maTbpl = Number(thamSo[0]);
        const maNguoiDung = Number(thamSo[1]);
        const tb = danhSachThongBao.find((x) => x.ma_tbpl === maTbpl);
        if (!tb) return { rowCount: 0, rows: [] };
        const tt = layBanGhiTrangThai(maNguoiDung, maTbpl);
        const luat = danhSachLuat.find((l) => l.id === tb.ma_luat) || null;
        const qcvn = danhSachQcvn.find((q) => q.id === tb.ma_qcvn) || null;
        return {
          rowCount: 1,
          rows: [
            {
              ...tb,
              da_doc: Boolean(tt?.da_doc),
              doc_luc: tt?.doc_luc || null,
              luat_so_hieu: luat?.so || null,
              luat_ten: luat?.ten || null,
              luat_lien_ket: luat?.link || null,
              luat_trang_thai: luat?.status || null,
              luat_ngay_hieu_luc: luat?.effective_date || null,
              qcvn_ten: qcvn?.ten || null,
              qcvn_ma_tieu_chuan: qcvn?.standard_code || null,
            },
          ],
        };
      }

      if (
        chuanHoa.startsWith(
          'SELECT ma_tbpl, doi_tuong_nhan FROM thong_bao_phap_ly WHERE ma_tbpl = $1'
        )
      ) {
        const tb = danhSachThongBao.find((x) => x.ma_tbpl === Number(thamSo[0]));
        return {
          rowCount: tb ? 1 : 0,
          rows: tb ? [{ ma_tbpl: tb.ma_tbpl, doi_tuong_nhan: tb.doi_tuong_nhan }] : [],
        };
      }

      if (
        chuanHoa.startsWith(
          'INSERT INTO trang_thai_thong_bao_nguoi_dung (ma_nguoi_dung, ma_tbpl, da_doc, doc_luc, cap_nhat_luc) VALUES'
        )
      ) {
        const maNguoiDung = Number(thamSo[0]);
        const maTbpl = Number(thamSo[1]);
        const daDoc = Boolean(thamSo[2]);
        const docLuc = thamSo[3];
        const khoa = `${maNguoiDung}:${maTbpl}`;
        const cu = trangThaiDoc.get(khoa);
        trangThaiDoc.set(khoa, {
          ma_tttb: cu?.ma_tttb || maTrangThaiTuTang++,
          ma_nguoi_dung: maNguoiDung,
          ma_tbpl: maTbpl,
          da_doc: daDoc,
          doc_luc: daDoc ? cu?.doc_luc || docLuc : null,
        });
        return { rowCount: 1, rows: [] };
      }

      if (
        chuanHoa.startsWith(
          'INSERT INTO trang_thai_thong_bao_nguoi_dung (ma_nguoi_dung, ma_tbpl, da_doc, doc_luc, cap_nhat_luc) SELECT'
        )
      ) {
        const maNguoiDung = Number(thamSo[0]);
        const doiTuongHopLe = thamSo[1] || ['tat_ca'];
        let soCapNhat = 0;
        for (const tb of danhSachThongBao) {
          if (!doiTuongHopLe.includes(tb.doi_tuong_nhan)) continue;
          const khoa = `${maNguoiDung}:${tb.ma_tbpl}`;
          const cu = trangThaiDoc.get(khoa);
          if (!cu || !cu.da_doc) {
            trangThaiDoc.set(khoa, {
              ma_tttb: cu?.ma_tttb || maTrangThaiTuTang++,
              ma_nguoi_dung: maNguoiDung,
              ma_tbpl: tb.ma_tbpl,
              da_doc: true,
              doc_luc: cu?.doc_luc || new Date(),
            });
            soCapNhat++;
          }
        }
        return { rowCount: soCapNhat, rows: [] };
      }

      return { rowCount: 0, rows: [] };
    },
  };
}

function taoUngDungKiemThu(csdl) {
  const ungDung = express();
  ungDung.use(express.json());
  ungDung.use(cookieParser());

  // Nạp route dùng lại module thật và gắn csdl giả lập bằng cách mock require('../config/db')
  const duongDanDb = require.resolve('../config/db');
  const duongDanRoute = require.resolve('../routes/thong-bao-phap-ly');
  const dbCu = require.cache[duongDanDb];
  delete require.cache[duongDanRoute];
  require.cache[duongDanDb] = { id: duongDanDb, filename: duongDanDb, loaded: true, exports: csdl };

  const tuyenThongBao = require('../routes/thong-bao-phap-ly');
  ungDung.use('/api/thong-bao', tuyenThongBao);

  if (dbCu) {
    require.cache[duongDanDb] = dbCu;
  } else {
    delete require.cache[duongDanDb];
  }
  return ungDung;
}

function taoCookiePhien(nguoiDung) {
  const token = jwt.sign(nguoiDung, JWT_SECRET, { expiresIn: '1h' });
  return `${COOKIE_NAME}=${token}`;
}

async function goiApi(mayChu, phuongThuc, duongDan, { cookie = '', than = null } = {}) {
  const diaChi = mayChu.address();
  const url = `http://127.0.0.1:${diaChi.port}${duongDan}`;
  const tuyChon = {
    method: phuongThuc,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(than ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(than ? { body: JSON.stringify(than) } : {}),
  };
  const phanHoi = await fetch(url, tuyChon);
  const duLieu = await phanHoi.json().catch(() => ({}));
  return { trangThai: phanHoi.status, duLieu };
}

test('Kịch bản 1-5 & 8-10: Đếm chưa đọc, đánh dấu đã đọc, giữ trạng thái khi đăng nhập lại, cô lập 2 người dùng, phân quyền và liên kết văn bản', async () => {
  const csdl = taoCsdlGiaLapThongBao();

  // Tạo 2 thông báo chính thức và 1 thông báo chờ xác minh chỉ dành cho quản trị viên
  const tb1 = await taoThongBaoPhapLy({
    db: csdl,
    khoaChongTrung: 'van_ban:nd_48_2026:v1',
    loaiThayDoi: 'sua_doi_bo_sung',
    trangThaiXacMinh: 'da_xac_minh',
    doiTuongNhan: 'tat_ca',
    tieuDe: 'Cập nhật sửa đổi, bổ sung Nghị định 48/2026/NĐ-CP',
    moTaNgan: 'Đã xác minh nội dung sửa đổi bổ sung.',
    maLuat: 'nd_48_2026',
    soHieuVanBan: '48/2026/NĐ-CP',
    tenVanBanLienQuan: 'Nghị định 48/2026/NĐ-CP',
  });
  const tb2 = await taoThongBaoPhapLy({
    db: csdl,
    khoaChongTrung: 'qcvn:qcvn08_a:v1',
    loaiThayDoi: 'cap_nhat_du_lieu',
    trangThaiXacMinh: 'da_xac_minh',
    doiTuongNhan: 'tat_ca',
    tieuDe: 'Cập nhật dữ liệu QCVN 08:2023/BTNMT',
    moTaNgan: 'Cập nhật bảng thông số giới hạn.',
    maQcvn: 'qcvn08_a',
    soHieuVanBan: 'QCVN 08:2023/BTNMT',
  });
  const tbQuanTri = await taoThongBaoPhapLy({
    db: csdl,
    khoaChongTrung: 'crawl:cho_xac_minh:nd_99',
    loaiThayDoi: 'van_ban_moi',
    trangThaiXacMinh: 'cho_xac_minh',
    doiTuongNhan: 'quan_tri',
    tieuDe: '[Chờ xác minh] Phát hiện văn bản mới',
    moTaNgan: 'Chỉ hiển thị cho quản trị viên.',
    maLuat: 'nd_48_2026',
  });

  const ungDung = taoUngDungKiemThu(csdl);
  const mayChu = await new Promise((giaiQuyet) => {
    const srv = http.createServer(ungDung);
    srv.listen(0, '127.0.0.1', () => giaiQuyet(srv));
  });

  try {
    const cookieNguoiDungA = taoCookiePhien({
      id: 101,
      username: 'chuyenvien_a',
      fullName: 'Chuyên viên A',
      role: 'user',
    });
    const cookieNguoiDungB = taoCookiePhien({
      id: 202,
      username: 'chuyenvien_b',
      fullName: 'Chuyên viên B',
      role: 'user',
    });
    const cookieQuanTri = taoCookiePhien({
      id: 1,
      username: 'admin',
      fullName: 'Quản trị viên',
      role: 'admin',
    });

    // Kịch bản 1: Người dùng A có 2 thông báo chưa đọc -> badge trả về 2
    const demBanDauA = await goiApi(mayChu, 'GET', '/api/thong-bao/chua-doc', {
      cookie: cookieNguoiDungA,
    });
    assert.equal(demBanDauA.trangThai, 200);
    assert.equal(demBanDauA.duLieu.soLuongChuaDoc, 2);

    // Quản trị viên thấy cả thông báo chờ xác minh (tổng 3)
    const demBanDauAdmin = await goiApi(mayChu, 'GET', '/api/thong-bao/chua-doc', {
      cookie: cookieQuanTri,
    });
    assert.equal(demBanDauAdmin.duLieu.soLuongChuaDoc, 3);

    // Kịch bản 2: Đọc 1 thông báo -> giảm còn 1
    const docMot = await goiApi(
      mayChu,
      'PATCH',
      `/api/thong-bao/${tb1.thongBao.maThongBao}/trang-thai-doc`,
      {
        cookie: cookieNguoiDungA,
        than: { daDoc: true, user_id: 202, ma_nguoi_dung: 202 }, // cố tình truyền ID giả -> phải bị bỏ qua
      }
    );
    assert.equal(docMot.trangThai, 200);
    assert.equal(docMot.duLieu.soLuongChuaDoc, 1);

    // Kịch bản 5: Người dùng B vẫn độc lập (còn nguyên 2 chưa đọc)
    const demB = await goiApi(mayChu, 'GET', '/api/thong-bao/chua-doc', {
      cookie: cookieNguoiDungB,
    });
    assert.equal(demB.duLieu.soLuongChuaDoc, 2);

    // Kịch bản 3: Đọc thông báo cuối cùng -> badge về 0
    const docHai = await goiApi(
      mayChu,
      'PATCH',
      `/api/thong-bao/${tb2.thongBao.maThongBao}/trang-thai-doc`,
      {
        cookie: cookieNguoiDungA,
        than: { daDoc: true },
      }
    );
    assert.equal(docHai.trangThai, 200);
    assert.equal(docHai.duLieu.soLuongChuaDoc, 0);

    // Kịch bản 4: Đăng nhập lại (cookie mới của cùng user 101) -> giữ nguyên trạng thái đã đọc
    const cookieDangNhapLaiA = taoCookiePhien({
      id: 101,
      username: 'chuyenvien_a',
      fullName: 'Chuyên viên A',
      role: 'user',
    });
    const danhSachSauDangNhapLai = await goiApi(mayChu, 'GET', '/api/thong-bao?bo_loc=tat_ca', {
      cookie: cookieDangNhapLaiA,
    });
    assert.equal(danhSachSauDangNhapLai.duLieu.soLuongChuaDoc, 0);
    assert.equal(
      danhSachSauDangNhapLai.duLieu.danhSach.every((x) => x.daDoc === true),
      true
    );

    // Kịch bản 8: Người dùng thường không xem được thông báo chỉ dành cho quản trị viên (403) và chưa đăng nhập bị chặn (401)
    const chanNguoiDungThuong = await goiApi(
      mayChu,
      'GET',
      `/api/thong-bao/${tbQuanTri.thongBao.maThongBao}`,
      { cookie: cookieNguoiDungA }
    );
    assert.equal(chanNguoiDungThuong.trangThai, 403);
    const chanChuaDangNhap = await goiApi(mayChu, 'GET', '/api/thong-bao');
    assert.equal(chanChuaDangNhap.trangThai, 401);

    // Kịch bản 10: Chi tiết thông báo liên kết đúng văn bản pháp lý tương ứng
    const chiTiet = await goiApi(mayChu, 'GET', `/api/thong-bao/${tb1.thongBao.maThongBao}`, {
      cookie: cookieNguoiDungA,
    });
    assert.equal(chiTiet.trangThai, 200);
    assert.equal(chiTiet.duLieu.thongBao.maLuat, 'nd_48_2026');
    assert.equal(chiTiet.duLieu.thongBao.vanBanLienKet.soHieu, '48/2026/NĐ-CP');

    // Kịch bản 9: Lỗi CSDL trả về HTTP 500 kèm thông báo tiếng Việt hợp lệ
    csdl.datLoiCsdl(true);
    const loiApi = await goiApi(mayChu, 'GET', '/api/thong-bao', { cookie: cookieNguoiDungA });
    assert.equal(loiApi.trangThai, 500);
    assert.match(loiApi.duLieu.error, /Không thể tải danh sách thông báo pháp lý/);
  } finally {
    mayChu.close();
  }
});

test('Kịch bản 6 & 7: Chống trùng lặp thông báo và không tạo thông báo khi chỉ thay đổi sitemap/lastmod', async () => {
  const csdl = taoCsdlGiaLapThongBao();

  const vanBanGoc = {
    so: '08/2022/NĐ-CP',
    ten: 'Nghị định quy định chi tiết một số điều của Luật BVMT',
    type: 'nd',
    hieuluc: 'Đang có hiệu lực',
    status: 'con_hieu_luc',
    mo_ta: 'Quy định chi tiết thi hành Luật Bảo vệ môi trường.',
    dieu_khoang: [{ tieu_de: 'Điều 1', noi_dung: 'Phạm vi điều chỉnh' }],
  };

  // Kịch bản 7: Chỉ thay đổi lastmod trên sitemap nhưng nội dung pháp lý không đổi -> mã băm phải giống hệt
  const vanBanChiDoiLastmod = {
    ...vanBanGoc,
    last_crawled_mod: '2026-12-05T10:00:00Z',
  };
  assert.equal(taoMaBamNoiDungVanBan(vanBanGoc), taoMaBamNoiDungVanBan(vanBanChiDoiLastmod));

  // Kịch bản 6: Tạo cùng khoa_chong_trung nhiều lần khi crawler chạy lại -> chỉ tạo đúng 1 thông báo
  const maBam = taoMaBamNoiDungVanBan(vanBanGoc);
  const lan1 = await taoThongBaoPhapLy({
    db: csdl,
    khoaChongTrung: `crawl:AUTO_CRAWL_UPDATE:nd_08_2022:${maBam}`,
    loaiThayDoi: 'sua_doi_bo_sung',
    trangThaiXacMinh: 'cho_xac_minh',
    doiTuongNhan: 'quan_tri',
    tieuDe: '[Chờ xác minh] Cập nhật Nghị định 08/2022/NĐ-CP',
    moTaNgan: 'Phát hiện thay đổi nội dung thực tế.',
    maLuat: 'nd_08_2022',
  });
  const lan2 = await taoThongBaoPhapLy({
    db: csdl,
    khoaChongTrung: `crawl:AUTO_CRAWL_UPDATE:nd_08_2022:${maBam}`,
    loaiThayDoi: 'sua_doi_bo_sung',
    trangThaiXacMinh: 'cho_xac_minh',
    doiTuongNhan: 'quan_tri',
    tieuDe: '[Chờ xác minh] Cập nhật Nghị định 08/2022/NĐ-CP',
    moTaNgan: 'Phát hiện thay đổi nội dung thực tế.',
    maLuat: 'nd_08_2022',
  });

  assert.equal(lan1.daTaoMoi, true);
  assert.equal(lan2.daTaoMoi, false);
  assert.equal(csdl.danhSachThongBao.length, 1);

  const soChuaDocQuanTri = await demThongBaoChuaDoc({ db: csdl, maNguoiDung: 1, vaiTro: 'admin' });
  assert.equal(soChuaDocQuanTri, 1);

  const danhSach = await layDanhSachThongBao({ db: csdl, maNguoiDung: 1, vaiTro: 'admin' });
  assert.equal(danhSach.danhSach.length, 1);

  const chiTiet = await layChiTietThongBao({
    db: csdl,
    maThongBao: lan1.thongBao.maThongBao,
    maNguoiDung: 1,
    vaiTro: 'admin',
  });
  assert.equal(chiTiet.maLuat, 'nd_08_2022');

  const sauDoc = await capNhatTrangThaiDoc({
    db: csdl,
    maThongBao: lan1.thongBao.maThongBao,
    maNguoiDung: 1,
    vaiTro: 'admin',
    daDoc: true,
  });
  assert.equal(sauDoc.soLuongChuaDoc, 0);
});

test('Kịch bản 11: Tự động Việt hóa mã kỹ thuật (CLASSIFICATION_THRESHOLD) và loại bỏ [object Object] khi đọc/ghi', async () => {
  const csdl = taoCsdlGiaLapThongBao();
  const ketQua = await taoThongBaoPhapLy({
    db: csdl,
    khoaChongTrung: 'legacy:threshold:test',
    loaiThayDoi: 'cap_nhat_du_lieu',
    trangThaiXacMinh: 'da_xac_minh',
    doiTuongNhan: 'tat_ca',
    tieuDe: 'Cập nhật ngưỡng (CLASSIFICATION_THRESHOLD)',
    moTaNgan:
      'Quản trị viên đã phê duyệt cập nhật dữ liệu (CLASSIFICATION_THRESHOLD) theo căn cứ 02/2022/TT-BTNMT.',
    noiDungChiTiet: { summary: 'Điều chỉnh ngưỡng ngành dệt nhuộm.' },
  });

  assert.equal(ketQua.thongBao.tieuDe.includes('CLASSIFICATION_THRESHOLD'), false);
  assert.equal(ketQua.thongBao.moTaNgan.includes('CLASSIFICATION_THRESHOLD'), false);
  assert.equal(ketQua.thongBao.moTaNgan.includes('ngưỡng phân loại hồ sơ'), true);
  assert.equal(ketQua.thongBao.noiDungChiTiet, 'Điều chỉnh ngưỡng ngành dệt nhuộm.');

  // Mô phỏng bản ghi cũ trong DB bị lưu sẵn chuỗi '[object Object]' và 'CLASSIFICATION_THRESHOLD'
  csdl.danhSachThongBao[0].noi_dung_chi_tiet = '[object Object]';
  csdl.danhSachThongBao[0].mo_ta_ngan = 'Cập nhật (CLASSIFICATION_THRESHOLD)';
  const danhSach = await layDanhSachThongBao({ db: csdl, maNguoiDung: 1, vaiTro: 'admin' });
  assert.equal(danhSach.danhSach[0].noiDungChiTiet, 'Cập nhật (ngưỡng phân loại hồ sơ)');
  assert.equal(danhSach.danhSach[0].moTaNgan, 'Cập nhật (ngưỡng phân loại hồ sơ)');
});
