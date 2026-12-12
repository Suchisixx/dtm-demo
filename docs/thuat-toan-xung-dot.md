# Thuật toán Giải quyết Xung đột và Chồng lấn Hiệu lực Văn bản Pháp luật

> **Triển khai mã nguồn:** [legal-conflict-service.js](../backend/services/legal-conflict-service.js) (facade), [conflict-config.js](../backend/services/legal-conflict/conflict-config.js), [conflict-resolver.js](../backend/services/legal-conflict/conflict-resolver.js).  
> **Kiểm thử đối chứng:** [legal-conflict-resolution.test.js](../backend/tests/legal-conflict-resolution.test.js).

---

## 1. Cấu hình Thứ tự Ưu tiên (`conflict-config.js`)

Toàn bộ trọng số thứ bậc văn bản và chuỗi tiêu chí giải quyết xung đột được tập trung tại một cấu hình duy nhất:

1. **Lọc hiệu lực theo thời gian (`[effectiveFrom, effectiveTo]`):** Chỉ giữ các quy định đang có hiệu lực tại `evaluationDate`.
2. **`transitionalClause` (Điều khoản chuyển tiếp):** Nếu ngữ cảnh là cơ sở hiện hữu (`isTransitionalContext = true`) và điều khoản chuyển tiếp vẫn nằm trong thời hạn chuyển tiếp tại `evaluationDate`, ưu tiên điều khoản chuyển tiếp. *(TODO-VERIFY: Xác nhận phạm vi ưu tiên điều khoản chuyển tiếp theo từng văn bản chuyên ngành).*
3. **`hierarchyRank` (Thứ bậc hiệu lực — *Lex superior*):** Văn bản cấp cao hơn thắng (`hien_phap: 100` > `luat: 90` > `nghi_dinh: 70` > `quyet_dinh_ttg: 60` > `thong_tu: 50` > `qcvn: 45` > `quyet_dinh: 40`). Văn bản hợp nhất (`vbhn`) **không xếp cấp riêng** mà kế thừa thứ bậc của văn bản gốc được hợp nhất (`baseDocType`). *(TODO-VERIFY: Xác nhận thứ bậc quy chuẩn `qcvn` khi đối chiếu với Thông tư).*
4. **`specializedScope` (Quy định chuyên ngành — *Lex specialis*):** Quy định chuyên ngành (`isSpecialized: true`) thắng quy định chung cùng bậc. *(TODO-VERIFY: Xác nhận ranh giới áp dụng lex specialis trong thủ tục ĐTM/GPMT/ĐKMT).*
5. **`newerIssuedDate` (Thời điểm ban hành — *Lex posterior*):** Văn bản có `issuedDate` (hoặc `effectiveFrom`) mới hơn thắng.
6. **`deterministicOrder` & `idTieBreaker`:** Dùng `tierOrder` và so sánh mã định danh khi mọi tiêu chí trên bằng nhau.

---

## 2. Mã giả (Pseudocode)

```text
HÀM resolveLegalConflicts(candidates, options):
  config <- createConflictConfig(options.priorityConfig)
  evalDate <- normalizeDateOnly(options.evaluationDate)
  active <- [], excluded <- [], steps <- []

  // Bước 1: Lọc theo cửa sổ hiệu lực [effectiveFrom, effectiveTo]
  CHO MỖI rule TRONG candidates:
    NẾU evalDate != NULL:
      NẾU rule.effectiveFrom != NULL VÀ evalDate < rule.effectiveFrom:
        GHI excluded += (rule, NOT_YET_EFFECTIVE)
        TIẾP TỤC
      NẾU rule.effectiveTo != NULL VÀ evalDate > rule.effectiveTo:
        GHI excluded += (rule, EXPIRED)
        TIẾP TỤC
    GHI active += rule

  NẾU active rỗng:
    TRẢ VỀ { winner: NULL, conflictDetected: FALSE, excluded, steps }  // Fail-closed

  NẾU active.length == 1:
    TRẢ VỀ { winner: active[0], conflictDetected: FALSE, excluded, steps }

  // Bước 2: Sắp xếp active theo chuỗi config.priorityOrder
  sorted <- SẮP XẾP active THEO compareRulesByConfig(a, b, context, config)
  winner <- sorted[0]

  CHO i TỪ 1 ĐẾN sorted.length - 1:
    loser <- sorted[i]
    decidingCriterion <- tiêu chí đầu tiên tạo khác biệt giữa winner và loser
    GHI excluded += (loser, OVERRIDDEN_BY_<decidingCriterion>, giải trình)
    GHI steps += (winner, loser, decidingCriterion)

  TRẢ VỀ { winner, conflictDetected: TRUE, excluded, resolutionSteps: steps, explanation }
```

---

## 3. Ba ví dụ xử lý cụ thể (trích từ unit test)

### Ví dụ 1: Xung đột thứ bậc pháp lý (`T1-01`)
- **Đầu vào (`evaluationDate = '2025-05-01'`):**
  - `rule-tt`: `02/2022/TT-BTNMT` (`docType = 'thong_tu'`, ban hành `2022-01-10`, bậc `50`)
  - `rule-luat`: `72/2020/QH14` (`docType = 'luat'`, ban hành `2020-11-17`, hiệu lực `2022-01-01`, bậc `90`)
- **Kết quả:** Chọn **`rule-luat` (`72/2020/QH14`)** dù ban hành trước `rule-tt`, vì `hierarchyRank` đứng trước `newerIssuedDate` (`bậc 90 > bậc 50`). `rule-tt` bị loại với `decidingCriterion = 'hierarchyRank'`.

### Ví dụ 2: Điều khoản chuyển tiếp theo ngữ cảnh cơ sở hiện hữu (`T1-04`)
- **Đầu vào (`evaluationDate = '2026-06-01'`):**
  - `qcvn-2025`: `QCVN 40:2025/BTNMT` (`isTransitional = false`, hiệu lực từ `2025-09-01`)
  - `qcvn-2011-chuyen-tiep`: `QCVN 40:2011/BTNMT` (`isTransitional = true`, hiệu lực `2012-02-15` đến `2031-12-31`)
- **Kết quả:**
  - Khi `isTransitionalContext = true`: chọn **`qcvn-2011-chuyen-tiep`** theo tiêu chí `transitionalClause`.
  - Khi `isTransitionalContext = false` (dự án mới): tiêu chí `transitionalClause` trả `0` cho cả hai, chuyển xuống `newerIssuedDate` và chọn **`qcvn-2025`**.

### Ví dụ 3: Chồng lấn biên thời gian — hết hạn giữa chừng & cùng ngày hiệu lực (`T1-05`)
- **Đầu vào:** `rule-het-han-30-06` (`effectiveTo = '2025-06-30'`), `rule-cung-ngay-thap-hon` (`thong_tu`, `effectiveFrom = '2025-07-01'`), `rule-cung-ngay-cao-hon` (`nghi_dinh`, `effectiveFrom = '2025-07-01'`).
- **Tại `2025-06-30`:** Hai quy tắc `2025-07-01` bị loại ở Bước 1 (`NOT_YET_EFFECTIVE`); chỉ còn **`rule-het-han-30-06`** (`conflictDetected = false`).
- **Tại `2025-07-01`:** `rule-het-han-30-06` bị loại (`EXPIRED`); hai quy tắc còn lại cùng `effectiveFrom = '2025-07-01'` nên phân giải theo `hierarchyRank`, chọn **`rule-cung-ngay-cao-hon`** (`nghi_dinh` thắng `thong_tu`).
