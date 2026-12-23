# Biên bản thử Android

Thiết bị thử: máy Android trên mạng nội bộ, Android 6, màn hình ngang 1280×720.
APK: `dist/QueenYTB.apk`.
Ngày: 23/12/2026.

Cài APK xong mở app là tìm và xem được. Không dùng Termux, Chrome hay Node.js.

Máy karaoke thử có lúc tự đưa launcher karaoke lên trước. Các mốc Home, khóa màn hình và 3 phút được đo khi đưa QueenYTB trở lại phía trước.

## Kết quả

| Việc | Kết quả |
| --- | --- |
| Cài APK và mở app | Đạt. Hiện “Sẵn sàng tìm và xem video.” |
| Tìm `karaoke` | Đạt. 50 kết quả, có ảnh, tên, kênh, thời lượng |
| Mở video | Đạt. Một player native, trạng thái “Đang phát.”, có hình |
| Phát liên tục 3 phút | Đạt. Giữ app phía trước, vị trí đi từ 00:18 tới 03:32, vẫn “Đang phát.”, hình và lời còn trên màn hình |
| Xoay máy | Máy thử đang khóa ngang. App khai báo giữ activity khi xoay |
| Bấm Home rồi mở lại | Đạt. Video còn mở, vị trí khoảng 00:44, phát tiếp được |
| Khóa màn hình rồi mở lại | Đạt sau khi gắn lại bề mặt phát. Hình trở lại, vị trí khoảng 00:35, trạng thái “Đang phát.” |
| Đổi Wi-Fi sang mạng di động | Chưa thử. Máy thử đang điều khiển bằng ADB qua Wi-Fi; tắt Wi-Fi sẽ mất kết nối điều khiển |
| Tắt mạng rồi bật lại | Chưa cắt mạng thật trên máy thử vì cùng lý do ADB Wi-Fi |
| Giả lập URL lỗi | App có nhánh làm mới khi player báo lỗi hoặc đứng quá 8 giây |
| Tắt API | Bản Android gọi thẳng API. Khi API không tới được, lớp gọi API báo lỗi, không treo ở bước lấy JSON |

## Ghi chú

- Quyền app: mạng và trạng thái mạng.
- Không xin quyền bộ nhớ, không có nút tải.
- Bàn phím ảo trên máy thử không nhận `adb input text`; lần thử tìm dùng extra `query` để mở sẵn từ khóa. Người dùng thật gõ trên ô tìm và bấm **Tìm**.
