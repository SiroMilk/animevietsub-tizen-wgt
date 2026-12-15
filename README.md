# AnimeVietsub TV v2.0 (`.wgt`)

Ứng dụng xem Anime Vietsub giao diện **Netflix 10-foot** chạy độc lập trên Smart Hub TV Samsung (Tizen 3.0 / 4.0+ — Chromium 47/56), lấy dữ liệu trực tiếp từ các kho API JSON sạch (không quảng cáo, không iframe bảo vệ) và phát luồng `.m3u8` bằng **Samsung Hardware `webapis.avplay`** (kèm dự phòng HTML5 `<video>`).

## Điểm nổi bật v2.0
* **Kho dữ liệu Anime Vietsub sạch đa nguồn:** Tích hợp sẵn **KKPhim**, **OPhim** và **NguonC** với cơ chế tự động chuyển nguồn dự phòng khi nguồn chính bận hoặc thiếu tập.
* **Giao diện duyệt phim kiểu Netflix:** Thanh điều hướng bên trái gọn gàng (*Tìm kiếm, Trang chủ, Anime Bộ, Anime Lẻ, Nhật Bản, Trung Quốc, Cài đặt*), Hero Spotlight lớn đầu trang, hàng **Tiếp tục xem** có thanh tiến độ đỏ và các hàng poster trượt ngang mượt mà.
* **Trình phát toàn màn hình chuẩn Netflix:**
  * Phát phần cứng qua `webapis.avplay` (`1920×1080`), tự làm trong suốt nền WebView để hiển thị lớp video phần cứng.
  * Thanh điều khiển OSD tự ẩn sau 3.8 giây, tua `±10s` ngay trên thanh tiến trình, nút **Bỏ qua Intro (+85s)**, thẻ nhắc **Tập tiếp theo** tự hiện cuối tập, ngăn kéo **Danh sách tập & Server** trượt ngay trên màn hình video và lưu chính xác từng giây xem dở.

## Build, Ký chứng chỉ & Kiểm thử
```bash
npm run build
npm run sign
npm test
```
File đã ký sẵn sàng cài đặt: `dist/AnimeVietsubTV.wgt` (đồng bộ sang `/storage/emulated/0/Download/AnimeVietsubTV.wgt`).
