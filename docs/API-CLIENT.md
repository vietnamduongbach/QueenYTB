# API mà client QueenYTB đang gọi

Gốc: `https://youtubeapi.queensoft.me`

Client chỉ lấy JSON. Video và âm thanh được máy người dùng tải từ URL mà API đã trả.

## Các lời gọi

| Việc | Client gọi | Client đọc |
| --- | --- | --- |
| Kiểm tra | `GET /api/health` | `ok`, `mode`, `maxQuality` |
| Tìm | `GET /api/search?q=` | `relatedItems` |
| Mở video | `GET /api/streams/:videoId` | `selected.videoStream.url`, `selected.audioStream.url` |

Mỗi lần mở một video, client gọi `/api/streams/:videoId` một lần lúc đầu. Nếu luồng hỏng, đứng hình, hoặc mạng vừa trở lại, client gọi lại đúng API đó rồi phát tiếp từ vị trí đang xem.

## Thời gian chờ và thử lại

- `/api/health`: 8 giây
- `/api/search`: 15 giây
- `/api/streams/:videoId`: 20 giây

Được thử lại tối đa 2 lần khi mất mạng, hết thời gian chờ, hoặc HTTP 503 với mã `PROXY_TIMEOUT`, `PROXY_CONNECTION`, `PROXY_UNAVAILABLE`, `STREAM_TIMEOUT`, `STREAM_LOOKUP_FAILED`. Cách nhau 1 giây rồi 2 giây.

Không thử lại khi HTTP 400, HTTP 404, hoặc API trả về nhưng thiếu cặp `selected`.

## Cách phát

- Android gọi thẳng API, rồi một trình phát native nhận đồng thời URL hình và URL tiếng trong `selected`.
- Windows và Linux mở server tại `127.0.0.1:3210`. Server này chuyển tiếp JSON sang API, tải hai URL trên máy người dùng, ghép thành một luồng phát cho trình duyệt.

Client không gọi `/api/mp4`, `/api/stream` hay `/api/media`. Client không tự tách YouTube và không chuyển tiếp video qua máy chủ API.
