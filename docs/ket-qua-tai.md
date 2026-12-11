# Kết quả Kiểm thử Chịu tải API (`docs/ket-qua-tai.md`)

> **Thời điểm chạy:** 2026-12-11T16:07:41.436Z  
> **Cơ sở dữ liệu:** `etc_legalhub_test` (PostgreSQL/PostGIS cục bộ)  
> **Công cụ:** Bộ tạo tải HTTP Keep-Alive tích hợp Node.js (`backend/scripts/load-test.js`), 3s mỗi mức đồng thời.

## 1. Cấu hình máy thử nghiệm

- **Hệ điều hành:** win32 10.0.26200 (x64)
- **Node.js:** v24.11.0
- **CPU:** 11th Gen Intel(R) Core(TM) i5-11400H @ 2.70GHz (12 luồng)
- **RAM:** 15.7 GB

## 2. Kết quả đo ở 10 / 50 / 100 kết nối đồng thời

| Endpoint | Kết nối (CCU) | Tổng request | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Tỷ lệ lỗi (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/laws` | 10 | 10476 | 3489.6 | 2.54 | 4.21 | 5.06 | 0% |
| `GET /api/laws` | 50 | 10370 | 3444.2 | 13.14 | 23.77 | 30.55 | 0% |
| `GET /api/laws` | 100 | 9929 | 3292.5 | 28.1 | 46.18 | 65.16 | 0% |
| `POST /api/classification/evaluate` | 10 | 1700 | 565.2 | 17.33 | 20.2 | 24.12 | 0% |
| `POST /api/classification/evaluate` | 50 | 1556 | 507.9 | 95.41 | 127.19 | 163.86 | 0% |
| `POST /api/classification/evaluate` | 100 | 1674 | 531.5 | 185.63 | 204.36 | 225.97 | 0% |
| `GET /api/qcvns` | 10 | 1139 | 378 | 24.87 | 35.69 | 39.01 | 0% |
| `GET /api/qcvns` | 50 | 1250 | 401.7 | 123.61 | 136.56 | 139.33 | 0% |
| `GET /api/qcvns` | 100 | 1273 | 409.4 | 237.77 | 253.8 | 449.47 | 0% |
| `POST /api/qcvns/evaluate` | 10 | 973 | 323.3 | 30.34 | 35.32 | 43.45 | 0% |
| `POST /api/qcvns/evaluate` | 50 | 1000 | 332.5 | 150.68 | 162.38 | 163.95 | 0% |
| `POST /api/qcvns/evaluate` | 100 | 977 | 308.8 | 309.29 | 464.71 | 506.51 | 0% |
