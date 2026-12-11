# Kết quả Kiểm thử Chịu tải API theo Quy mô Dữ liệu (`docs/ket-qua-tai.md`)

> **Thời điểm chạy:** 2026-12-11T17:37:46.530Z  
> **Cơ sở dữ liệu:** `etc_legalhub_test` (PostgreSQL/PostGIS cục bộ)  
> **Seed dữ liệu giả lập:** `20261212` (`backend/scripts/seed-load-data.js`)  
> **Công cụ:** Bộ tạo tải HTTP Keep-Alive tích hợp Node.js (`backend/scripts/load-test.js`), 2s mỗi mức đồng thời (10 / 50 / 100 CCU).

## 1. Cấu hình máy thử nghiệm

- **Hệ điều hành:** win32 10.0.26200 (x64)
- **Node.js:** v24.11.0
- **CPU:** 11th Gen Intel(R) Core(TM) i5-11400H @ 2.70GHz (12 luồng)
- **RAM:** 15.7 GB

## 2. Kết quả đo theo quy mô dự án (100 / 1.000 / 10.000 dự án)

### Quy mô 100 dự án (12 dự án đã xác minh nhạy cảm)

| Endpoint | Nhóm nghiệp vụ | CCU | Tổng request | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi (%) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/laws` | Thư viện văn bản | 10 | 7586 | 3790.4 | 2.42 | 3.79 | 4.35 | 0% |
| `GET /api/laws` | Thư viện văn bản | 50 | 7493 | 3735.3 | 12.34 | 19.19 | 25.08 | 0% |
| `GET /api/laws` | Thư viện văn bản | 100 | 7632 | 3787.6 | 25.09 | 34.87 | 49.15 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 10 | 1170 | 584.5 | 16.64 | 18.71 | 27.27 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 50 | 1133 | 546.4 | 89.44 | 108.74 | 115.79 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 100 | 1033 | 481.6 | 188.92 | 317.85 | 354.98 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 10 | 849 | 423.6 | 22.81 | 28.21 | 34.77 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 50 | 900 | 427.7 | 115.17 | 131.12 | 139.99 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 100 | 972 | 443.4 | 222.74 | 231.4 | 400.87 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 10 | 690 | 343.2 | 27.81 | 37.68 | 41.2 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 50 | 700 | 344.4 | 144.5 | 153.62 | 156.77 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 100 | 775 | 352.6 | 277.15 | 320.5 | 484.44 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 10 | 140 | 68.2 | 144.14 | 165.97 | 166.8 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 50 | 150 | 68.2 | 732.39 | 746.66 | 747.17 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 100 | 201 | 67.8 | 1455.32 | 1684.56 | 1685.7 | 0% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 10 | 150 | 74 | 130.53 | 165.05 | 165.45 | 0% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 50 | 167 | 72 | 703.05 | 800.25 | 809.65 | 0% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 100 | 201 | 72.1 | 1288.03 | 1709.92 | 1734.27 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 10 | 254 | 123.1 | 75.87 | 111.38 | 199.09 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 50 | 276 | 115 | 418.6 | 483.87 | 513.9 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 100 | 310 | 112.1 | 879.3 | 956.53 | 978.74 | 0% |

### Quy mô 1,000 dự án (118 dự án đã xác minh nhạy cảm)

| Endpoint | Nhóm nghiệp vụ | CCU | Tổng request | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi (%) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/laws` | Thư viện văn bản | 10 | 8770 | 4381.1 | 2.15 | 3.06 | 3.64 | 0% |
| `GET /api/laws` | Thư viện văn bản | 50 | 8330 | 4150.8 | 11.86 | 13.61 | 15.56 | 0% |
| `GET /api/laws` | Thư viện văn bản | 100 | 7719 | 3816.4 | 24.93 | 36.03 | 43.62 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 10 | 1200 | 596.1 | 16.36 | 21.13 | 27.22 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 50 | 1175 | 571 | 86.95 | 100.17 | 112.45 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 100 | 1214 | 569 | 173.5 | 189.55 | 200.48 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 10 | 869 | 431.9 | 22.78 | 26.54 | 29.25 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 50 | 899 | 429.2 | 115.12 | 128.66 | 154 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 100 | 877 | 429.9 | 229.55 | 237.37 | 417.58 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 10 | 700 | 348.2 | 28.17 | 32.06 | 36.27 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 50 | 750 | 351.6 | 141.58 | 153.32 | 154.22 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 100 | 672 | 334.1 | 290.08 | 334.66 | 482.94 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 10 | 20 | 8.2 | 1242.44 | 1250.28 | 1250.28 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 50 | 50 | 8.3 | 5992.99 | 6011.2 | 6012.5 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 100 | 100 | 10.4 | 9573.91 | 9618.8 | 9622.59 | 23% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 10 | 20 | 8.6 | 1078.75 | 1298.75 | 1298.75 | 0% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 50 | 50 | 8.7 | 5700.52 | 5760.31 | 5760.76 | 0% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 100 | 100 | 8.6 | 11619.04 | 11682.94 | 11687.07 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 10 | 35 | 14 | 678.56 | 818 | 818.07 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 50 | 61 | 12.4 | 3871.75 | 4076.15 | 4076.65 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 100 | 119 | 10.6 | 7188.42 | 9927.78 | 9928.33 | 0% |

### Quy mô 10,000 dự án (1259 dự án đã xác minh nhạy cảm)

| Endpoint | Nhóm nghiệp vụ | CCU | Tổng request | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi (%) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/laws` | Thư viện văn bản | 10 | 8480 | 4237.9 | 2.25 | 2.91 | 3.67 | 0% |
| `GET /api/laws` | Thư viện văn bản | 50 | 8178 | 4074.5 | 11.86 | 13.98 | 22.59 | 0% |
| `GET /api/laws` | Thư viện văn bản | 100 | 8000 | 3971.2 | 24.65 | 28.22 | 34.46 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 10 | 1230 | 611.8 | 16.25 | 17.48 | 18.57 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 50 | 1182 | 572.7 | 87.11 | 98.18 | 110.75 | 0% |
| `POST /api/classification/evaluate` | Phân loại hồ sơ | 100 | 1208 | 567 | 174.09 | 193.44 | 204.34 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 10 | 870 | 434.2 | 22.37 | 26.55 | 33.52 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 50 | 900 | 445.2 | 112.3 | 117.84 | 121.43 | 0% |
| `GET /api/qcvns` | Danh mục QCVN | 100 | 975 | 445 | 221.1 | 231.46 | 409.99 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 10 | 700 | 349.1 | 28.37 | 30.83 | 35.07 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 50 | 700 | 347.6 | 143.46 | 153.68 | 153.74 | 0% |
| `POST /api/qcvns/evaluate` | Đối chiếu QCVN | 100 | 775 | 349.6 | 285.94 | 301.14 | 497.83 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 10 | 10 | 0.8 | 11865.4 | 12313.78 | 12313.78 | 0% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 50 | 50 | 2.6 | 7199.37 | 19549.54 | 19557.79 | 68% |
| `GET /api/dashboard/stats` | Dashboard thống kê | 100 | 100 | 5.1 | 7441.23 | 19178.99 | 19629.73 | 84% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 10 | 10 | 0.9 | 10292.62 | 11183.73 | 11183.73 | 0% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 50 | 50 | 2.2 | 6226.48 | 22372.06 | 22841.71 | 60% |
| `GET /api/projects/geo` | Bản đồ (danh sách dự án) | 100 | 100 | 4.3 | 6032.34 | 23032.46 | 23053.22 | 80% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 10 | 10 | 1.5 | 6664.74 | 6797.14 | 6797.14 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 50 | 50 | 3.6 | 6681.24 | 13848.5 | 13895.91 | 0% |
| `POST /api/classification/spatial-check` | Truy vấn GIS lân cận | 100 | 100 | 4.8 | 13886.49 | 20986.99 | 21031.61 | 0% |

## 3. Hạn chế của phép đo

- **Công cụ tải chạy cùng máy:** Bộ sinh tải, máy chủ Express và PostgreSQL chạy chung trên một máy cục bộ nên cạnh tranh CPU, bộ nhớ và I/O đĩa khi ở mức 100 CCU và 10.000 bản ghi.
- **Tải vòng kín (closed-loop):** Mỗi worker chỉ gửi request kế tiếp sau khi request trước hoàn tất; thông lượng đo được phản ánh mô hình vòng kín thay vì tốc độ đến độc lập ngoài thực tế.
- **Dữ liệu giả lập:** Tọa độ phân cụm trong lãnh thổ Việt Nam, công suất và tỷ lệ xác minh nhạy cảm được sinh theo PRNG seed cố định (`20261212`), chưa phản ánh đầy đủ phân bố hồ sơ thực tế tại cơ quan quản lý.

## 4. Ghi nhận điểm chậm (`p95 > 1.000 ms`) hoặc lỗi (`> 0%`) và `EXPLAIN ANALYZE`

| Quy mô | Endpoint | CCU | p95 (ms) | Lỗi (%) |
| :---: | :--- | :---: | :---: | :---: |
| 100 | `GET /api/dashboard/stats` | 100 | 1684.56 | 0% |
| 100 | `GET /api/projects/geo` | 100 | 1709.92 | 0% |
| 1000 | `GET /api/dashboard/stats` | 10 | 1250.28 | 0% |
| 1000 | `GET /api/dashboard/stats` | 50 | 6011.2 | 0% |
| 1000 | `GET /api/dashboard/stats` | 100 | 9618.8 | 23% |
| 1000 | `GET /api/projects/geo` | 10 | 1298.75 | 0% |
| 1000 | `GET /api/projects/geo` | 50 | 5760.31 | 0% |
| 1000 | `GET /api/projects/geo` | 100 | 11682.94 | 0% |
| 1000 | `POST /api/classification/spatial-check` | 50 | 4076.15 | 0% |
| 1000 | `POST /api/classification/spatial-check` | 100 | 9927.78 | 0% |
| 10000 | `GET /api/dashboard/stats` | 10 | 12313.78 | 0% |
| 10000 | `GET /api/dashboard/stats` | 50 | 19549.54 | 68% |
| 10000 | `GET /api/dashboard/stats` | 100 | 19178.99 | 84% |
| 10000 | `GET /api/projects/geo` | 10 | 11183.73 | 0% |
| 10000 | `GET /api/projects/geo` | 50 | 22372.06 | 60% |
| 10000 | `GET /api/projects/geo` | 100 | 23032.46 | 80% |
| 10000 | `POST /api/classification/spatial-check` | 10 | 6797.14 | 0% |
| 10000 | `POST /api/classification/spatial-check` | 50 | 13848.5 | 0% |
| 10000 | `POST /api/classification/spatial-check` | 100 | 20986.99 | 0% |

### `EXPLAIN (ANALYZE, BUFFERS)` — `GET /api/dashboard/stats`

```text
Sort  (cost=1275.47..1300.47 rows=10001 width=187) (actual time=3.430..4.063 rows=10001 loops=1)
  Sort Key: t.tao_luc DESC
  Sort Method: quicksort  Memory: 2549kB
  Buffers: shared hit=511
  ->  Seq Scan on du_an t  (cost=0.00..611.01 rows=10001 width=187) (actual time=0.008..1.791 rows=10001 loops=1)
        Buffers: shared hit=511
Planning Time: 0.076 ms
Execution Time: 4.528 ms
```

### `EXPLAIN (ANALYZE, BUFFERS)` — `GET /api/projects/geo`

```text
Sort  (cost=3713.62..3738.62 rows=10001 width=523) (actual time=6.265..6.571 rows=10001 loops=1)
  Sort Key: t.tao_luc DESC
  Sort Method: quicksort  Memory: 2832kB
  Buffers: shared hit=512
  ->  Hash Left Join  (cost=24.41..690.16 rows=10001 width=523) (actual time=0.029..4.052 rows=10001 loops=1)
        Hash Cond: (t.ma_du_an = latest_qs.project_id)
        Buffers: shared hit=512
        ->  Hash Left Join  (cost=11.12..650.61 rows=10001 width=417) (actual time=0.020..3.130 rows=10001 loops=1)
              Hash Cond: (t.ma_nguoi_dung = t_1.ma_nguoi_dung)
              Buffers: shared hit=512
              ->  Seq Scan on du_an t  (cost=0.00..611.01 rows=10001 width=203) (actual time=0.008..1.571 rows=10001 loops=1)
                    Filter: ((vi_do IS NOT NULL) AND (kinh_do IS NOT NULL))
                    Buffers: shared hit=511
              ->  Hash  (cost=10.50..10.50 rows=50 width=222) (actual time=0.009..0.009 rows=1 loops=1)
                    Buckets: 1024  Batches: 1  Memory Usage: 9kB
                    Buffers: shared hit=1
                    ->  Seq Scan on nguoi_dung t_1  (cost=0.00..10.50 rows=50 width=222) (actual time=0.005..0.005 rows=1 loops=1)
                          Buffers: shared hit=1
        ->  Hash  (cost=12.66..12.66 rows=50 width=110) (actual time=0.006..0.007 rows=0 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 8kB
              ->  Subquery Scan on latest_qs  (cost=11.91..12.66 rows=50 width=110) (actual time=0.005..0.006 rows=0 loops=1)
                    ->  Unique  (cost=11.91..12.16 rows=50 width=110) (actual time=0.005..0.006 rows=0 loops=1)
                          ->  Sort  (cost=11.91..12.04 rows=50 width=110) (actual time=0.005..0.006 rows=0 loops=1)
                                Sort Key: t_2.ma_du_an, t_2.tao_luc DESC
                                Sort Method: quicksort  Memory: 25kB
                                ->  Seq Scan on mau_quan_trac_qcvn t_2  (cost=0.00..10.50 rows=50 width=110) (actual time=0.002..0.002 rows=0 loops=1)
                                      Filter: (ma_du_an IS NOT NULL)
Planning:
  Buffers: shared hit=4
Planning Time: 0.230 ms
Execution Time: 7.466 ms
```

### `EXPLAIN (ANALYZE, BUFFERS)` — `POST /api/classification/spatial-check`

```text
Seq Scan on du_an t  (cost=0.00..611.01 rows=10001 width=81) (actual time=0.005..1.637 rows=10001 loops=1)
  Filter: ((vi_do IS NOT NULL) AND (kinh_do IS NOT NULL))
  Buffers: shared hit=511
Planning Time: 0.067 ms
Execution Time: 1.845 ms
```

### Phân tích ngắn từ `EXPLAIN ANALYZE`

- Truy vấn SQL đơn lẻ trên PostgreSQL ở quy mô 10.000 bản ghi thực thi rất nhanh (`4.528 ms` cho `/api/dashboard/stats`, `7.466 ms` cho `/api/projects/geo`, `1.845 ms` cho phần lọc tọa độ của `/api/classification/spatial-check`, toàn bộ dùng `shared hit` trong bộ nhớ đệm).
- Độ trễ `p95 > 1.000 ms` và lỗi `timeout exceeded when trying to connect` ở mức 50–100 CCU chủ yếu xuất phát từ việc tầng Node.js phải lặp tính toán lại từng dự án trên tập toàn bộ 1.000–10.000 bản ghi (chưa phân trang) và tranh chấp `pg-pool` khi 50–100 yêu cầu đồng thời cùng truy vấn PostGIS/CSDL. Theo phạm vi T7, báo cáo chỉ ghi nhận hiện trạng mà không tối ưu mã hay thêm chỉ mục.
