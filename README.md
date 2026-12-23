# QueenYTB

QueenYTB là ứng dụng tìm và xem video ngay trên máy của bạn. Dùng được trên **Windows**, **Linux** và **Android**.

## Tác dụng

- Tìm bài hát, karaoke hoặc video theo tên
- Mở video và xem ngay
- Phát tối đa 1080p
- Hình và tiếng đi cùng một trình phát
- Không có chức năng tải video

## Cách dùng

### Android

1. Chép file `dist/QueenYTB.apk` vào điện thoại hoặc máy Android.
2. Mở file APK và cho phép cài đặt.
3. Mở QueenYTB, nhập tên bài hát hoặc video, bấm **Tìm**.
4. Bấm một kết quả để xem.
5. Bấm **Quay lại** để về danh sách.

Cài xong là dùng được. Không cần Termux, Chrome hay Node.js.

### Windows

Cần Node.js 18 trở lên và FFmpeg.

1. Double-click `QueenYTB.bat`.
2. Trình duyệt sẽ mở trang QueenYTB.
3. Nhập tên bài hát hoặc video, bấm **Tìm**.
4. Bấm một kết quả để xem.

Nếu trang chưa tự mở, vào [http://127.0.0.1:3210](http://127.0.0.1:3210).

### Linux

Cần Node.js 18 trở lên và FFmpeg.

```bash
cd QueenYTB
bash start.sh
```

Sau đó mở [http://127.0.0.1:3210](http://127.0.0.1:3210), tìm video rồi bấm để xem.

## Lưu ý

- Bản Windows và Linux chỉ mở trên chính máy đang chạy
- Cần có mạng để tìm và xem video
- Khi mất mạng, ứng dụng báo lỗi rõ và cho tìm hoặc phát lại
- Không có nút tải video
