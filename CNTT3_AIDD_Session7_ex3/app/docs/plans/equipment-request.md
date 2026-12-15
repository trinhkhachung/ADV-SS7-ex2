# Kế hoạch triển khai: Ghi thiết bị cần chuẩn bị (`equipment-request`)

> **Trạng thái hiện tại:** Đã duyệt spec, đã lập plan và rà soát + sửa 3 điểm trước khi viết code. Đã hoàn thành và kiểm đạt **2 task đầu** (Task 1: Dữ liệu, Task 2: API). Task 3 và Task 4 (Màn hình) giữ ở trạng thái chờ giai đoạn sau theo đúng phạm vi bài tập.

**Mục tiêu:** Bổ sung khả năng chọn thiết bị cần chuẩn bị (`Máy chiếu`, `Micro`, `Bảng trắng`) khi đặt phòng, bảo toàn khi đổi giờ, từ chối thiết bị lạ ở phía máy chủ và hiển thị trên thẻ lịch ở "Lịch của tôi".

**Kiến trúc tổng thể:** Lưu danh sách thiết bị dưới dạng JSON array string trong cột `equipment` của bảng `bookings` (SQLite), chuẩn hóa và kiểm tra hợp lệ tại API (`server/index.js`), sau đó cập nhật hai màn hình React (`BookingForm.jsx`, `MyBookings.jsx`).

**Tech Stack:** Node.js (`node:sqlite`, `node:http`), React 19, Vite 7.

**Spec tham chiếu:** [docs/specs/equipment-request.md](../specs/equipment-request.md) (giữ nguyên văn, không chỉnh sửa trong quá trình triển khai).

---

## Ràng buộc chung từ `AGENTS.md` và Spec

- Chữ trên giao diện và lời báo lỗi bằng tiếng Việt; tên biến, hàm, file bằng tiếng Anh.
- Nút chính màu `#b3121b`, bo góc `8px`.
- Danh sách phòng và lịch trình bày bằng thẻ, không dùng bảng.
- Không xóa dòng lịch đặt: đổi lịch thì hủy dòng cũ (`cancelled_at`) và thêm dòng mới.
- Danh sách thiết bị hợp lệ cố định và theo đúng thứ tự: `['Máy chiếu', 'Micro', 'Bảng trắng']`.
- Không làm trong phạm vi này: quản lý số lượng thiết bị, sửa thiết bị sau khi đặt, gửi thông báo.

## Điểm spec chưa nói rõ (ghi lại để hỏi, không tự sửa spec)

1. **Khi client không gửi trường `equipment` trong `POST /api/bookings`:** Spec chỉ nói *"Ba ô đánh dấu, mặc định không chọn"* và *"Máy chủ từ chối tên thiết bị ngoài ba loại trên"*. Cần hỏi lại chị Linh xem API có chấp nhận request thiếu trường `equipment` (coi như `[]`) để tương thích ngược với client cũ hay bắt buộc phải gửi mảng. *(Tạm chọn: chấp nhận `undefined` như `[]` để 3 màn cũ không bị gãy khi mới xong Task 1 & 2).*
2. **Trường hợp gửi trùng lặp tên thiết bị (vd `["Micro", "Micro"]`):** Cần hỏi lại nên tự loại trùng hay trả lỗi `400`. *(Tạm chọn: chuẩn hóa loại trùng và giữ đúng thứ tự spec).*
3. **Mã HTTP và nội dung thông báo lỗi khi gửi thiết bị lạ (`"Tivi"`):** Spec ghi *"bị từ chối"*, chưa chốt mã lỗi cụ thể (`400` hay `422`) và câu báo lỗi tiếng Việt. *(Tạm chọn: trả HTTP `400` với `{error: 'Thiết bị không hợp lệ'}`).*

---

## Danh sách Task (Dữ liệu -> API -> Màn hình)

### Task 1: Dữ liệu — Thêm cột `equipment` và migrate an toàn `server/data.db`

**Tệp liên quan:**
- Sửa: `server/db.js`

**Giao diện / Quy ước dữ liệu:**
- Bảng `bookings` có thêm cột `equipment TEXT NOT NULL DEFAULT '[]'`.
- Các dòng cũ trong `server/data.db` (`id = 1, 2, 3`) phải giữ nguyên hoàn toàn dữ liệu hiện có, và mọi giá trị `NULL` (nếu từng tồn tại) được chuẩn hóa về `'[]'`.

**Các bước thực hiện:**
- [x] Cập nhật câu lệnh `CREATE TABLE IF NOT EXISTS bookings` trong `server/db.js` để thêm cột `equipment TEXT NOT NULL DEFAULT '[]'`.
- [x] Thêm bước kiểm tra `PRAGMA table_info(bookings)`: nếu chưa có cột `equipment`, chạy `ALTER TABLE bookings ADD COLUMN equipment TEXT NOT NULL DEFAULT '[]'`.
- [x] Chạy câu lệnh an toàn `UPDATE bookings SET equipment = '[]' WHERE equipment IS NULL` sau migration để bảo đảm không có dòng cũ nào chứa `NULL`.
- [x] Đảm bảo logic seed chỉ chạy khi `rooms` rỗng nên không ảnh hưởng `server/data.db` đã có sẵn dữ liệu.

**Cách kiểm:**
1. Trước khi sửa, chạy `npm run show:bookings` để ghi nhận 3 dòng dữ liệu gốc (`id = 1, 2, 3`).
2. Sau khi sửa `server/db.js`, chạy `npm run show:bookings` và kiểm tra schema bảng `bookings` bằng `node -e` (`PRAGMA table_info(bookings)`).
3. **Kỳ vọng đạt:** Có cột `equipment`, 3 dòng cũ trong `server/data.db` còn nguyên vẹn không mất dữ liệu, chạy lại lần 2 không lỗi.

---

### Task 2: API — Nhận, kiểm tra, lưu và giữ nguyên thiết bị khi đổi giờ

**Tệp liên quan:**
- Sửa: `server/index.js`

**Giao diện / Quy ước dữ liệu:**
- `ALLOWED_EQUIPMENT = ['Máy chiếu', 'Micro', 'Bảng trắng']`.
- `POST /api/bookings`:
  - Nếu không truyền `equipment` (`undefined`), mặc định là `[]`.
  - Nếu truyền `equipment` nhưng **không phải mảng** (`!Array.isArray(equipment)`, ví dụ `null`, chuỗi `"Tivi"`, số...) -> trả `400` `{error: 'Thiết bị không hợp lệ'}`.
  - Mọi phần tử trong mảng phải là string và nằm trong `ALLOWED_EQUIPMENT`; nếu có giá trị lạ (vd `"Tivi"`) -> trả `400` `{error: 'Thiết bị không hợp lệ'}` và không chèn dòng mới.
  - Chuẩn hóa loại trùng và sắp xếp đúng thứ tự `ALLOWED_EQUIPMENT`, lưu `JSON.stringify(...)`.
- `GET /api/bookings`: parse `b.equipment` an toàn (bọc `try/catch`, fallback `[]`, lọc và giữ đúng thứ tự `ALLOWED_EQUIPMENT`) để không bao giờ lỗi 500 trên dữ liệu cũ.
- `PATCH /api/bookings/:id/reschedule`: khi tạo dòng mới từ dòng cũ, đọc `b.equipment` (fallback `'[]'` nếu `NULL`), sao chép nguyên sang dòng mới và trả về `booking` kèm `equipment` đã parse.

**Các bước thực hiện:**
- [x] Thêm `ALLOWED_EQUIPMENT`, `normalizeEquipmentInput` (validate chặt kiểu mảng + phần tử hợp lệ) và `parseEquipmentColumn` (parse an toàn cho dữ liệu đọc ra) trong `server/index.js`.
- [x] Cập nhật `BOOKING_SELECT` để lấy thêm `b.equipment`.
- [x] Cập nhật `GET /api/bookings` để map qua helper format trả về `equipment` dạng mảng.
- [x] Cập nhật `POST /api/bookings` để validate và lưu `equipment`.
- [x] Cập nhật `PATCH /api/bookings/:id/reschedule` để đọc `equipment` từ bản ghi cũ và chèn sang bản ghi mới.

**Cách kiểm:**
1. Khởi động `npm run server` tại `http://localhost:5191`.
2. Gọi `GET /api/bookings` -> `200`, 3 lịch cũ hiện bình thường với `equipment: []`.
3. Gọi `POST /api/bookings` với `equipment: ["Micro", "Máy chiếu"]` -> `201`, kiểm tra `GET /api/bookings` thấy `equipment: ["Máy chiếu", "Micro"]` (đúng thứ tự spec).
4. Gọi `POST /api/bookings` không truyền `equipment` (giống form cũ) -> `201`, `GET` trả `equipment: []`.
5. Gọi `POST /api/bookings` với `equipment: ["Tivi"]` và trường hợp sai kiểu `equipment: "Máy chiếu"` / `equipment: null` -> đều trả `400`, kiểm tra `npm run show:bookings` không có lịch mới nào được tạo.
6. Gọi `PATCH /api/bookings/:id/reschedule` lên lịch bước 3 (có thiết bị) và lên lịch cũ (không có thiết bị) -> `200`, `booking.equipment` giữ nguyên tương ứng (`["Máy chiếu", "Micro"]` và `[]`).
7. Mở giao diện `http://localhost:5190` kiểm tra cả 3 màn cũ (**Phòng họp**, **Đặt phòng**, **Lịch của tôi**) vẫn chạy bình thường, đặt thử 1 lịch từ màn **Đặt phòng** cũ vẫn thành công.

---

### Task 3: Màn hình Đặt phòng — Thêm 3 ô đánh dấu chọn thiết bị

**Tệp liên quan:**
- Sửa: `src/BookingForm.jsx`, `src/styles.css`

**Các bước thực hiện:**
- [ ] Thêm state `equipment: []` (mặc định không chọn ô nào) trong `BookingForm`.
- [ ] Hiển thị 3 checkbox theo đúng thứ tự: `Máy chiếu`, `Micro`, `Bảng trắng`.
- [ ] Gửi `equipment` trong body `POST /api/bookings` kèm header `content-type: application/json`, và reset `equipment` về `[]` sau khi đặt phòng thành công.

**Cách kiểm:**
1. Mở màn **Đặt phòng**: thấy 3 ô đánh dấu `Máy chiếu`, `Micro`, `Bảng trắng`, mặc định chưa chọn.
2. Chọn `Micro` và `Máy chiếu`, đặt lịch -> Request `POST /api/bookings` gửi `equipment` hợp lệ, nhận `201`, màn báo `"Đã đặt phòng"`.
3. Đặt lịch không chọn ô nào -> Request thành công, lưu `equipment: []`.

---

### Task 4: Màn hình Lịch của tôi — Hiển thị dòng `Cần: ...` và giữ nguyên khi đổi giờ

**Tệp liên quan:**
- Sửa: `src/MyBookings.jsx`, `src/styles.css`

**Các bước thực hiện:**
- [ ] Trên mỗi `booking-card`, nếu `Array.isArray(booking.equipment) && booking.equipment.length > 0`, hiển thị `<p className="booking-equipment">Cần: {booking.equipment.join(', ')}</p>`; nếu rỗng thì không hiển thị.
- [ ] Kiểm tra luồng đổi giờ (`saveTimeChange`) cập nhật card bằng `result.booking` trả về từ API đã có đủ `equipment`.

**Cách kiểm:**
1. Mở màn **Lịch của tôi**:
   - Lịch đặt chọn `Micro` và `Máy chiếu` hiện dòng `Cần: Máy chiếu, Micro`.
   - Lịch không chọn thiết bị và các lịch cũ có từ trước không hiện dòng `Cần:`.
2. Thực hiện **Đổi giờ** cho lịch có thiết bị -> sau khi lưu, thẻ lịch mới vẫn hiện đúng `Cần: Máy chiếu, Micro`.
3. Chạy `npm run build` thành công.

---

## Lịch sử rà soát & chỉnh sửa plan (trước khi viết code)

| Lần rà soát | Chỗ phát hiện thiếu / rủi ro trong bản nháp | Đã sửa trong plan |
|---|---|---|
| 1 (trước Task 1) | Task 1 dùng `TEXT DEFAULT '[]'` không có `NOT NULL` và chưa xử lý trường hợp có dòng cũ mang giá trị `NULL`. | Sửa thành `TEXT NOT NULL DEFAULT '[]'` và bổ sung `UPDATE bookings SET equipment = '[]' WHERE equipment IS NULL` sau `ALTER TABLE`. |
| 2 (trước Task 1) | Task 2 chưa kiểm tra kiểu `Array.isArray(equipment)` (dễ lỗi 500 hoặc duyệt từng ký tự nếu client gửi `"Tivi"` hoặc `null`), và chưa bọc `try/catch` khi parse `b.equipment` lúc đọc dữ liệu cũ; mục "Cách kiểm" cũng thiếu test payload sai kiểu và thiếu test đặt thử trên màn Đặt phòng cũ. | Bổ sung validate chặt `!Array.isArray(equipment)`, helper `parseEquipmentColumn` an toàn khi đọc, và bổ sung 2 ca kiểm tương ứng vào mục Cách kiểm Task 2. |
| 3 (trước Task 1) | Task 3 chưa ghi rõ reset 3 ô đánh dấu về `[]` sau khi đặt thành công. | Chốt rõ reset `equipment` về `[]` và truyền `content-type: application/json`. |
