# QueenYTB

QueenYTB là ứng dụng tìm và phát video YouTube trên thiết bị của bạn. Cùng một mã nguồn chạy trên **Windows**, **Linux** và **Android**.

Ứng dụng chỉ mở tại `http://127.0.0.1:3210` trên chính máy đang chạy. Máy khác trong mạng không vào được.

## Yêu cầu chung

- Node.js 18 trở lên
- FFmpeg để ghép video 1080p
- Trình duyệt: Chrome, Edge, Firefox hoặc trình duyệt Android

## Windows

1. Cài Node.js từ https://nodejs.org
2. Double-click `QueenYTB.bat`
3. Trình duyệt mở `http://127.0.0.1:3210`

## Linux

```bash
sudo apt update
sudo apt install -y nodejs npm ffmpeg
cd QueenYTB
bash start.sh
```

Mở `http://127.0.0.1:3210`.

## Android

Android chạy QueenYTB qua Termux:

1. Cài [Termux](https://f-droid.org/packages/com.termux/) và Chrome.
2. Chép thư mục QueenYTB vào máy, ví dụ `~/QueenYTB`.
3. Trong Termux:

```bash
bash install-android.sh
bash start.sh
```

4. Mở Chrome tại `http://127.0.0.1:3210`.
5. Có thể chọn **Thêm vào màn hình chính** để mở như ứng dụng.

Giữ Termux chạy khi đang xem video.

## Cách dùng

1. Nhập tên bài hát hoặc video.
2. Bấm **Tìm kiếm**.
3. Bấm **Phát**.
4. Tua bằng thanh thời gian khi file phát đã sẵn sàng.

Chất lượng tối đa là 1080p. File tạm để tua nằm trong `data/cache` trên thiết bị đang chạy.

## Phạm vi

- Chỉ lắng nghe `127.0.0.1`
- Không dùng cookie đăng nhập
- Không có nút tải video
- Nội dung thuộc chủ sở hữu trên YouTube. Hãy xem trên thiết bị của bạn và tuân thủ điều khoản YouTube
