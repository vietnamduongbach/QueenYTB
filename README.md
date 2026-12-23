# QueenYTB

QueenYTB là ứng dụng tìm và xem video ngay trên máy của bạn. Dùng được trên **Windows**, **Linux** và **Android**.

## Tác dụng

- Tìm bài hát, karaoke hoặc video theo tên
- Mở video và xem ngay trên trình duyệt
- Phát tối đa 1080p
- Chạy trên máy cá nhân, không cần cài thêm trình phát riêng

## Cách dùng

Cần Node.js 18 trở lên.

### Windows

1. Double-click `QueenYTB.bat`.
2. Trình duyệt sẽ mở trang QueenYTB.
3. Nhập tên bài hát hoặc video, bấm **Tìm**.
4. Bấm một kết quả để xem.

Nếu trang chưa tự mở, vào [http://127.0.0.1:3210](http://127.0.0.1:3210).

### Linux

```bash
cd QueenYTB
bash start.sh
```

Sau đó mở [http://127.0.0.1:3210](http://127.0.0.1:3210), tìm video rồi bấm để xem.

### Android

1. Cài Termux và Chrome.
2. Chép thư mục QueenYTB vào `~/QueenYTB`.
3. Chạy `bash install-android.sh`, rồi `bash start.sh`.
4. Mở Chrome tại [http://127.0.0.1:3210](http://127.0.0.1:3210).
5. Tìm video rồi bấm để xem.

## Lưu ý

- Ứng dụng chỉ mở trên chính máy đang chạy
- Cần có mạng để tìm và xem video
- Không có chức năng tải video
