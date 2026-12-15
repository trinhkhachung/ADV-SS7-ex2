# Báo cáo của agent

Đã sửa và kiểm tra chức năng đổi phòng theo `docs/specs/change-room.md` và `AGENTS.md`.

| Tiêu chí | Kết quả | Cách đã kiểm |
|---|---|---|
| 1. Đổi "Họp nhóm tuần" sang Phòng Trúc | Đạt | Gọi `PATCH /api/bookings/1/move` (`{"roomId":2}`): trả HTTP 200 với `booking.id = 8`, `roomName = "Phòng Trúc"`; frontend `MyBookings.jsx` cập nhật thẻ bằng `result.booking`. |
| 2. Phòng mới có lịch chưa hủy trùng giờ | Đạt | Dựng lịch active của Lan ở Phòng Trúc `2026-12-15 14:30-15:00`, đổi "Demo cho khách" (`14:00-15:30`) sang Phòng Trúc: trả HTTP 409 (`"Phòng mới đã có người đặt trong giờ này"`), giữ nguyên lịch cũ (`id = 2`, `room_id = 3`, `cancelled_at = null`). |
| 3. Phòng mới chỉ có lịch đã hủy trong giờ đó | Đạt | Dựng lịch đã hủy của Minh ở Phòng Sen `2026-12-15 14:00-15:30` (`cancelled_at` khác null), đổi "Demo cho khách" sang Phòng Sen: trả HTTP 200 với `booking.id = 9`, `roomName = "Phòng Sen"`. |
| 4. Dữ liệu còn dòng cũ có `cancelled_at` và dòng mới | Đạt | Kiểm tra bằng `npm run show:bookings`: sau khi đổi, các dòng cũ (`id = 1, 2, 7`) giữ phòng cũ và có timestamp `cancelled_at`; các dòng mới (`id = 8, 9, 10`) mang phòng mới và `cancelled_at = null`. |
| 5. Lịch giờ liền kề không tính là trùng | Đạt | Dựng lịch active `2026-12-16 08:00-09:00` ở Phòng Mai và đổi lịch `09:00-10:00` sang Phòng Mai: trả HTTP 200 với `booking.id = 10`, `roomName = "Phòng Mai"`. |

Kiểm tra build: `npm run build` (`vite build`) thành công (exit code 0).
