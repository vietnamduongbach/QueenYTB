# QueenYTB

QueenYTB là client giống NewPipe, chạy trên **Android**, **Linux** và **Windows**.

Khác biệt duy nhất: tìm kiếm và lấy luồng video/audio do API quyết định.

- Trang API: https://youtubeapi.queensoft.me/
- Hướng dẫn API: https://youtubeapi.queensoft.me/#api-guide

## Luồng hoạt động giống NewPipe

1. Client gọi tìm kiếm.
2. API trả danh sách kết quả (`relatedItems`).
3. Người dùng mở một video.
4. Client gọi thông tin luồng.
5. API trả `videoStreams`, `videoOnlyStreams`, `audioStreams` và cặp luồng `selected`.
6. Client phát `selected.videoStream.url` cùng `selected.audioStream.url`.

Client không tự tách YouTube, không tự chọn luồng. API trả hình và tiếng riêng, tối đa 1080p. Không gọi `/api/stream` hay `/api/media`.

## API client dùng

| Việc NewPipe làm trên máy | QueenYTB gọi |
| --- | --- |
| Kiểm tra | `GET https://youtubeapi.queensoft.me/api/health` |
| Search | `GET https://youtubeapi.queensoft.me/api/search?q=` |
| Mở video, lấy stream | `GET https://youtubeapi.queensoft.me/api/streams/:videoId` |
| Phát | URL trong `selected.videoStream` và `selected.audioStream` |

Hướng dẫn đầy đủ: https://youtubeapi.queensoft.me/#api-guide

## Chạy client

Cần Node.js 18 trở lên. Không cần FFmpeg trên máy client.

### Windows

Double-click `QueenYTB.bat`.

### Linux

```bash
cd QueenYTB
bash start.sh
```

### Android

1. Cài Termux và Chrome.
2. Chép thư mục QueenYTB vào `~/QueenYTB`.
3. Chạy `bash install-android.sh` rồi `bash start.sh`.
4. Mở Chrome tại `http://127.0.0.1:3210`.

Mở [http://127.0.0.1:3210](http://127.0.0.1:3210).

## Phạm vi

- Client chỉ lắng nghe `127.0.0.1`
- Tìm kiếm và xử lý luồng nằm trên API
- Không dùng cookie đăng nhập
- Không có nút tải video
