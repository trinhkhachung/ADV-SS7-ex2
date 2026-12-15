# Session 07 — Bài 08 (Ex03): Lập plan từ spec và làm hai task đầu (`equipment-request`)

## 1. Cấu trúc thư mục
- `app/`: Bản sao `starter-booking-app` đã bổ sung:
  - `app/docs/specs/equipment-request.md`: Bản sao nguyên văn spec đã duyệt (không chỉnh sửa).
  - `app/docs/plans/equipment-request.md`: Kế hoạch triển khai theo thứ tự **Dữ liệu -> API -> Màn hình**, có mục **Cách kiểm** cho từng task và **Lịch sử rà soát & chỉnh sửa plan trước khi viết code**.
  - `app/server/db.js`: Đã hoàn thành **Task 1** (cột `equipment` + migration an toàn giữ nguyên dữ liệu cũ).
  - `app/server/index.js`: Đã hoàn thành **Task 2** (validate, lưu, trả về và giữ nguyên `equipment` khi đổi giờ).
  - `app/src/`: Giữ nguyên 3 màn cũ (Task 3 và Task 4 để ở trạng thái chưa làm theo đúng yêu cầu "làm hai task đầu").
- `ai-log.md`: Nhật ký giao việc theo mẫu `templates/ai-log.md`.
- `evidence/`: Ảnh chụp kiểm chứng 3 màn cũ sau khi hoàn thành Task 1 và Task 2.

## 2. Bảng kiểm từng task

| Task | Cách kiểm | Bạn đã làm gì | Thấy gì | Đạt? |
|---|---|---|---|---|
| 1 — Dữ liệu (`server/db.js`) | Chạy `npm run show:bookings` trước & sau sửa; kiểm `PRAGMA table_info(bookings)` bằng `node -e`; chạy lại lần 2 kiểm idempotent | Tạo `server/data.db` ban đầu (3 dòng `id = 1, 2, 3`), sửa `server/db.js` thêm cột `equipment TEXT NOT NULL DEFAULT '[]'` + `ALTER TABLE` migration, chạy `npm run show:bookings` (2 lần) và `PRAGMA table_info(bookings)` | Cột `equipment` xuất hiện (`TEXT`, `notnull = 1`, `dflt_value = "'[]'"`); 3 dòng cũ (`Họp nhóm tuần`, `Demo cho khách`, `Phỏng vấn`) còn nguyên vẹn với `equipment = '[]'`; chạy lần 2 không lỗi | Đạt |
| 2 — API (`server/index.js`) | Gọi `GET /api/bookings`, `POST /api/bookings` (với `["Micro", "Máy chiếu"]`, thiếu `equipment`, `["Tivi"]`, `"Máy chiếu"`, `null`), `PATCH /api/bookings/:id/reschedule`, chạy `npm run show:bookings` và `npm run build` | Khởi động `npm run server` (`5191`), gửi lần lượt các HTTP request kiểm tra hợp lệ, thứ tự spec, từ chối ngoài danh sách, đổi giờ giữ nguyên thiết bị, rồi kiểm lại `data.db` và build frontend | `GET` trả `200` (3 lịch cũ có `equipment: []`); `POST ["Micro","Máy chiếu"]` -> `201` và lưu/trả `["Máy chiếu","Micro"]`; `POST` thiếu `equipment` -> `201` (`[]`); `POST ["Tivi"]` / `"Máy chiếu"` / `null` -> `400` `{error: 'Thiết bị không hợp lệ'}`, không tạo dòng mới; `PATCH reschedule` giữ nguyên `["Máy chiếu","Micro"]` (lịch `id=6`) và `[]` (lịch `id=7`); `npm run build` pass | Đạt |

## 3. Kiểm tra dữ liệu cũ và 3 màn cũ
- **Dữ liệu cũ trong `server/data.db`**: Cả 3 bản ghi gốc (`id = 1`: *Họp nhóm tuần*, `id = 2`: *Demo cho khách*, `id = 3`: *Phỏng vấn*) vẫn còn nguyên dữ liệu gốc và có `equipment = '[]'`.
- **Ba màn hình cũ trên trình duyệt (`http://localhost:5190`)**:
  - `evidence/01-man-phong-hop.png`: Màn **Phòng họp** hiển thị đủ 3 thẻ phòng (Phòng Sen, Phòng Trúc, Phòng Mai), không lỗi console/network.
  - `evidence/02-man-dat-phong-cu.png`: Màn **Đặt phòng** đặt thử lịch `"Kiểm tra màn cũ"` ngày `2026-12-23` không cần gửi `equipment`, API trả `201` và hiện `"Đã đặt phòng"`.
  - `evidence/03-man-lich-cua-toi.png`: Màn **Lịch của tôi** hiển thị đầy đủ các lịch cũ và lịch mới đặt, không lỗi console/network.

## 4. Điểm spec chưa nói rõ (ghi lại để hỏi chị Linh, không tự sửa spec)
1. Khi `POST /api/bookings` không truyền trường `equipment`, API nên coi mặc định là `[]` hay bắt buộc phải truyền?
2. Khi gửi trùng tên thiết bị (vd `["Micro", "Micro"]`), nên tự khử trùng hay trả lỗi `400`?
3. Khi từ chối thiết bị lạ (vd `"Tivi"`), mã HTTP (`400` hay `422`) và câu thông báo lỗi tiếng Việt chuẩn là gì?

## 5. Cách chạy lại dự án
```bash
cd app
npm install
npm run server        # Terminal 1: API tại http://localhost:5191
npm run dev           # Terminal 2: Web tại http://localhost:5190
npm run show:bookings # Xem bảng bookings trong server/data.db
```
