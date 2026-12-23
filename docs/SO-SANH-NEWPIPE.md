# So sánh QueenYTB với NewPipe

Hai ứng dụng đều là client xem video. Khác nhau ở chỗ ai tìm video, ai chọn luồng, và dữ liệu video đi đường nào.

## Giống nhau

- Người dùng tìm video, chọn một kết quả, rồi xem.
- Hình độ phân giải cao thường đi riêng với tiếng; trình phát phải ghép lại.
- Máy người dùng tải dữ liệu video từ máy chủ chứa file, không bắt một trang web phát hộ nếu đã có URL trực tiếp.
- Không cần tài khoản để tìm và xem các video công khai theo luồng hiện tại của QueenYTB.
- Không có nút tải video trong bản QueenYTB hiện tại.

## Khác nhau

| Việc | NewPipe | QueenYTB |
| --- | --- | --- |
| Nơi chạy chính | Ứng dụng Android | Android APK, Windows, Linux |
| Tìm video | Ứng dụng tự đọc YouTube trên máy | Ứng dụng gọi API QueenSoft |
| Chọn chất lượng và cặp luồng | Ứng dụng tự chọn theo bộ tách trên máy | API trả sẵn `selected` |
| Lấy URL phát | Bộ tách nằm trong ứng dụng | `GET /api/streams/:videoId` |
| Phát | Trình phát Android ghép hình và tiếng | Android ghép trong một player; Windows/Linux ghép trên máy rồi đưa một luồng cho trình duyệt |
| Phụ thuộc | Phụ thuộc bộ tách trong app khi YouTube đổi cách lấy luồng | Phụ thuộc API còn sống và URL API trả về còn dùng được |
| Cookie đăng nhập YouTube | Có thể có tùy bản và tùy chọn | Không dùng |
| Tải video | NewPipe có chức năng tải | QueenYTB không có |
| Máy chủ trung gian | Không bắt buộc | Cần `youtubeapi.queensoft.me` để tìm và lấy URL |
| Băng thông máy chủ | Không áp dụng | Máy chủ chỉ trả JSON; không chuyển tiếp video |

## Hệ quả khi dùng

NewPipe tự làm việc nặng trên điện thoại: tìm, tách trang, chọn luồng. Khi YouTube đổi, bản NewPipe phải cập nhật bộ tách.

QueenYTB để việc tìm và chọn luồng ở API. Máy người dùng chỉ tìm bằng API, nhận đúng cặp URL đã chọn, rồi tự tải và phát. Nếu API chọn 1080p60 kèm tiếng AAC, client phát đúng cặp đó.

NewPipe tiện khi muốn một app Android độc lập, có thêm tính năng như tải hoặc đăng ký kênh. QueenYTB tiện khi muốn cùng một cách tìm và chọn luồng trên Android, Windows và Linux, còn việc tách YouTube nằm ngoài máy người dùng.

## Những việc QueenYTB không làm giống NewPipe

- Không nhúng bộ tách YouTube vào app.
- Không tự mở trang YouTube để lấy luồng.
- Không đồng bộ lịch sử, đăng ký kênh hay tải file như NewPipe.
- Không dùng hai thẻ phát rời rồi tự kéo thời gian cho khớp.
