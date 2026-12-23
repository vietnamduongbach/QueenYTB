# Biên bản thử Windows

Máy thử: Windows, Chrome, QueenYTB tại `http://127.0.0.1:3210`.
Ngày: 23/12/2026.

Linux dùng cùng mã server và cùng trang. Lần này chưa chạy lại trên máy Linux riêng.

## Kết quả

| Việc | Kết quả |
| --- | --- |
| Mở trang, kiểm tra sẵn sàng | Đạt. Hiện “Sẵn sàng tìm và xem video.” |
| Tìm `karaoke` | Đạt. Có danh sách kết quả |
| Mở video | Đạt. Một thẻ phát, hình 1920×1080 |
| Phát liên tục 3 phút | Đạt. Tới 180,7 giây, không lỗi, trạng thái “Đang phát.” |
| Mở video khác | Đạt. Video sau phát được; phiên phát cũ trả 404 |
| Tắt API | Đạt. `/api/health` và `/api/search` trả JSON lỗi “Không gọi được máy chủ.” |
| Giả lập URL lỗi | Một phần. Khi ghép luồng lỗi, trang báo không tải được luồng và gọi lại để làm mới |

## Ghi chú

- Trang chỉ dùng một thẻ `video`.
- Server local ghép hai URL API trên máy người dùng.
- Khi đang ghép, thời lượng trên thanh phát tăng dần theo phần đã ghép. Tua xa khi file chưa ghép xong sẽ chờ rồi mở lại.
