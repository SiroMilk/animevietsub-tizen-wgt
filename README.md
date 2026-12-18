# AnimeVietsub TV v2.4 (`.wgt`)

Ứng dụng giải trí 10-foot cho Smart Hub TV Samsung (Tizen 3.0 / 4.0+ — Chromium 47/56), gồm:
- **Anime Vietsub**: 3 nguồn API JSON sạch (**KKPhim**, **OPhim**, **NguonC**), giao diện kiểu Netflix, phát `.m3u8` bằng **Samsung Hardware `webapis.avplay`** (dự phòng HTML5 `<video>`).
- **Siêu Thể Thao (v2.4.0)**: nút thứ 8 **Thể Thao** trên thanh rail, xem **trực tiếp + lịch/tỷ số Ngoại hạng Anh (EPL) & La Liga** với **bình luận viên tiếng Việt**.

## Điểm nổi bật
### Anime (giữ nguyên hành vi v2.3.0)
* Kho dữ liệu đa nguồn KKPhim / OPhim / NguonC, tự chuyển nguồn dự phòng, tìm kiếm song song 3 nguồn.
* Giao diện Netflix 10-foot: **Top Navbar ngang chữ trơn** (logo đỏ + tab, gạch chân đỏ active), **Hero full-bleed 100vh** với mô tả tự nạp theo focus, hàng poster artwork-first + **Tiếp tục xem** khổ 16:9, lưới Danh mục 7 cột, focus ring trắng, responsive 1080p/720p; 2 theme Netflix Đỏ / Crunchyroll Cam; giữ nguyên **Siêu Thể Thao** (Thể Thao là tab thứ 8 trên Top Navbar).
* Trình phát toàn màn hình: OSD tự ẩn 3.8s, tua `±10s`/`±30s`, **Bỏ qua Intro (+85s)**, thẻ **Tập tiếp theo** đếm ngược `scaleX`, ngăn kéo **Danh sách tập & Server**, lưu tiến độ xem dở.
* Chi tiết phim có thanh Franchise / Seasons, sắp xếp năm, lưới tập chống lỗi.

### Siêu Thể Thao (v2.4.0)
* **Nguồn chính:** Keovip JSON API `https://live-api.keovip88.net` (mirror dự phòng `https://live-api.keonhacaitp.one`), cấu hình trong `WGT_CONFIG.sports.sources`:
  * `GET /storage/livestream/all.json` — lịch & kết quả (lọc `Ngoại hạng Anh` / `ENG PR` và `La Liga` / `SPA D1`).
  * `GET /storage/livestream/live.json` — các trận đang trực tiếp (gộp, ưu tiên trạng thái live, dedupe theo id).
  * `GET /api/fixtures/{id}` — chi tiết trận + danh sách BLV (`blv_name`, `pc_stream_url`/`mobile_stream_url` HLS `.m3u8`).
* **Hub Thể Thao:** 2 tab giải EPL / La Liga, 3 khối **Đang trực tiếp / Sắp diễn ra / Kết thúc hôm nay** (chỉ lọc trận FT cùng ngày GMT+7); thẻ trận có badge `LIVE` + phút + tỷ số, giờ kickoff theo **GMT+7** (không lệch ngày với trận 00:00–05:00), logo đội fallback chữ cái khi thiếu ảnh.
* **Polling thông minh:** tự cập nhật mỗi 30s (`WGT_CONFIG.sports.refreshMs`) khi đang mở route Thể Thao, không tăng ca khi ẩn app hoặc đang phát player; bỏ qua repaint nếu dữ liệu không đổi, giữ focus/scroll; đổi tab/rời route/Back sẽ hủy request cũ + dừng timer.
* **Trang trận đấu:** scoreboard, trạng thái/phút/tỷ số, danh sách BLV tiếng Việt (HD/SD), CTA **Xem trực tiếp** mở đúng BLV đang chọn.
* **Chế độ phát Live:** OSD hiển thị `TRỰC TIẾP`, ẩn thanh tua / nút tập tiếp theo / Skip Intro; không tua, không lưu lịch sử hay Tiếp tục xem; tự kết nối lại tối đa 3 lần (sau 1.5s / 3s) rồi hiện **Thử lại** + **Đổi BLV**; ngăn kéo live hiển thị **Chọn BLV**; đổi BLV đóng/mở AVPlay đúng thứ tự; phím media/Back/Play-Pause hoạt động an toàn (LEFT/RIGHT/GREEN/CH_UP/CH_DOWN bị bỏ qua khi live).
* **Dự phòng / chưa nối:** Socolive JSONP (`json.vnres.co`) và Cloudflare Worker proxy **chưa được nối** trong bản này — Keovip hiện đạt cổng CORS (curl-level). Chi tiết xem `docs/sports/SOURCE_RESEARCH.md`.

## Cấu hình nhanh
Trong `app/js/config.js`, khối `WGT_CONFIG.sports`:
```js
sports: {
  brand: 'Siêu Thể Thao',
  railLabel: 'Thể Thao',
  refreshMs: 30000,
  timeoutMs: 8000,
  cacheTtl: { schedule: 120000, detail: 20000, staleMax: 1800000 },
  leagues: [
    { id: 'epl', name: 'Ngoại hạng Anh', aliases: ['Ngoại hạng Anh', 'Premier League', 'ENG PR'], rawIds: ['97'] },
    { id: 'laliga', name: 'La Liga', aliases: ['La Liga', 'LaLiga', 'SPA D1'], rawIds: ['140'] }
  ],
  sources: [
    { id: 'keovip', name: 'Keovip', baseUrl: 'https://live-api.keovip88.net' },
    { id: 'keovip', name: 'Keonhacai', baseUrl: 'https://live-api.keonhacaitp.one' }
  ]
}
```
Tab giải đang chọn được lưu ở `localStorage` khóa `avswgt_v2_sports_league` (chỉ nhận `epl` | `laliga`).

## Build, Ký chứng chỉ & Kiểm thử
```bash
npm test        # 24 suite PASS (18 suite cũ + 6 suite v2.4.0 Sports/Player)
npm run build   # lint ES5 + Chromium 47 CSS → dist/AnimeVietsubTV-2.4.0.wgt + dist/AnimeVietsubTV.wgt
npm run sign    # ký → dist/AnimeVietsubTV.wgt + dist/AnimeVietsubTV-Tizen7Plus.wgt
```
Bản mới nhất (v2.4.0):
- `dist/AnimeVietsubTV-2.4.0.wgt` (chưa ký, 96,370 bytes)
- `dist/AnimeVietsubTV.wgt` (đã ký, 102,723 bytes) → đồng bộ `/storage/emulated/0/Download/AnimeTV2.wgt` và `AnimeTV2-v2.4.0.wgt`
- `dist/AnimeVietsubTV-Tizen7Plus.wgt` (đã ký cho Tizen 7+, 103,382 bytes)

Giữ nguyên app id `avstv20001.AnimeVietsubTV`, package `avstv20001`, `required_version="3.0"`.

## Nghiệm thu TV còn lại (PENDING)
Chưa có TV Tizen trong phiên phát triển nên **chưa kiểm chứng**:
- XHR thực tế từ Tizen WebView tới `live-api.keovip88.net` (header CORS đã đo đạt bằng curl, gồm `all.json`, `live.json`, `api/fixtures/{id}`, `.m3u8`, `.ts`).
- Phát `.m3u8` live bằng `webapis.avplay` trên TV (kể cả trận EPL/La Liga khi vào giờ thi đấu; URL detail của trận chưa đá trả 404 lúc khảo sát).
- Checklist nghiệm thu chi tiết: Task 4.3 trong `docs/superpowers/plans/2026-12-18-sieu-the-thao-sports.md` và `State.md`.
