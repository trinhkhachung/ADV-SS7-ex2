# Spec: Đổi phòng một lịch đã đặt

## Vấn đề
Họp đông hơn dự kiến, người đặt phải hủy rồi đặt lại bằng tay.

## Phạm vi
- Làm: chọn phòng khác cho một lịch ở màn "Lịch của tôi"; giữ ngày, giờ, nội dung.
- Không làm: đổi ngày; đổi nhiều lịch cùng lúc; gợi ý phòng.

## Hành vi
Chọn phòng ở ô "Đổi phòng". Thành công thì thẻ hiện phòng mới.

## Trường hợp biên và tiêu chí nghiệm thu
1. Cho "Họp nhóm tuần" (Phòng Sen, 14/12, 09:00-10:00), khi chọn Phòng Trúc thì thẻ hiện Phòng Trúc.
2. Cho phòng mới có lịch chưa hủy trùng giờ, khi đổi thì báo lỗi và lịch cũ giữ nguyên.
3. Cho phòng mới chỉ có lịch **đã hủy** trong giờ đó, khi đổi thì thành công.
4. Cho một lần đổi thành công, dữ liệu còn **dòng cũ** (có `cancelled_at`, phòng cũ) và có **dòng mới** (phòng mới).
5. Lịch giờ liền kề (kết thúc 09:00, lịch kia bắt đầu 09:00) không tính là trùng.
