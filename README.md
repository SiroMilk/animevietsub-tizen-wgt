# AnimeVietsub TV v2.5 (`.wgt`)

Ứng dụng giải trí 10-foot cho Smart Hub TV Samsung (Tizen 3.0 / 4.0+ — Chromium 47/56), gồm:
- **Anime Vietsub**: 3 nguồn API JSON sạch (**KKPhim**, **OPhim**, **NguonC**), giao diện kiểu Netflix, phát `.m3u8` bằng **Samsung Hardware `webapis.avplay`** (dự phòng HTML5 `<video>`).
- **Siêu Thể Thao v2.5.0**: nút thứ 8 **Thể Thao** trên Top Navbar — **đa môn / đa giải** (bóng đá, bóng rổ, tennis, bóng chuyền, võ thuật, bóng bầu dục, khúc côn cầu…), lọc theo **môn / giải / ngày**, live hero, **Xem lại / Highlights** (ScoreBat miễn phí + VTV Go VOD 1080p gói ONE VTV SPORT), nhắc trận và OSD tỷ số khi phát live.
- **Truyền hình (VTV, địa phương, cáp, Disney/kids)**: thuộc **Pha 2 → v2.6.0** (đang triển khai tiếp).

## Điểm nổi bật
### Anime (giữ nguyên hành vi v2.4.0)
* Kho dữ liệu đa nguồn KKPhim / OPhim / NguonC, tự chuyển nguồn dự phòng, tìm kiếm song song 3 nguồn.
* Giao diện Netflix 10-foot: **Top Navbar ngang chữ trơn** (logo đỏ + tab, gạch chân đỏ active), **Hero full-bleed 100vh** với mô tả tự nạp theo focus, hàng poster artwork-first + **Tiếp tục xem** khổ 16:9, lưới Danh mục 7 cột, focus ring trắng, responsive 1080p/720p; 2 theme Netflix Đỏ / Crunchyroll Cam.
* Trình phát toàn màn hình: OSD tự ẩn 3.8s, tua `±10s`/`±30s`, **Bỏ qua Intro (+85s)**, thẻ **Tập tiếp theo** đếm ngược `scaleX`, ngăn kéo **Danh sách tập & Server**, lưu tiến độ xem dở.
* Chi tiết phim có thanh Franchise / Seasons, sắp xếp năm, lưới tập chống lỗi.

### Siêu Thể Thao v2 (v2.5.0)
* **Đa môn / đa giải:** mở toàn bộ dữ liệu Keovip `all.json` + `live.json` (không còn lọc chỉ EPL/La Liga). Fixture đo thật 2026-12-19: 21 trận / 7 môn (bóng đá, bóng rổ, tennis, bóng chuyền, võ thuật, bóng bầu dục, khúc côn cầu), hơn 10 giải (EPL, La Liga, Serie A, Bundesliga, V-League, Conference League, NBA, CBA, EuroLeague, NFL, NHL, SV.League…). Tên giải có thể vượt chuẩn (Seria A → Serie A, National Basketball Association → NBA…).
* **Hub v2:** header `Siêu Thể Thao` + badge `N LIVE` + giờ cập nhật + nhãn dữ liệu lưu tạm; 3 hàng chip **Môn / Giải / Ngày** (Hôm qua – Hôm nay – Ngày mai, giờ GMT+7); live hero nổi bật có `▶ Xem ngay` (`#nf-sports-hero-watch`) + `Chi tiết`; 3 khối **Đang trực tiếp / Sắp diễn ra / Kết thúc hôm nay** (FT chỉ trong ngày GMT+7); selector focus tự cuộn ngang hàng chip/thẻ bằng D-pad (`remote.js`).
* **Xem lại / Highlights (miễn phí):** hàng thẻ `▶ Xem lại` lấy từ ScoreBat `https://www.scorebat.com/video-api/v3/` (50 clip bóng đá mới nhất, CORS `*`), lọc theo giải bằng chip; bấm mở overlay iframe `https://www.scorebat.com/embed/v/<id>/` kèm nút **Mở trong trình duyệt** dự phòng. Clip khớp tên 2 đội cũng hiện ở trang trận (`#nf-match-highlights`).
* **VTV Go Thể Thao (VOD 1080p, cần gói ONE VTV SPORT):** hàng VTV Go VOD (LaLiga full/highlights, Ligue 1 highlights) badge `FHD` + `VIP`; bấm khi chưa đăng nhập → toast `Cần đăng nhập VTV Go VIP` (chưa phát VOD cho tới khi có luồng đăng nhập/playback ở Pha 2).
* **Trang trận v2:** badge môn + giải + vòng, scoreboard, chip chất lượng BLV (`FHD`/`HD`) + `Tiếng Việt`, trạng thái stream lỗi (cooldown 15s), nút **🔔 Nhắc tôi / Đã nhắc** (ẩn với trận đang live), tự cập nhật tỷ số/phút mỗi 30s mà không reset focus, highlight/VOD khớp trận.
* **Player live v2:** OSD thêm dòng `LIVE 67' • 2-1` (phút + tỷ số + vòng); trước lần retry thứ 2 tự gọi `onRefreshStream` lấy URL mới 1 lần/sự cố; giữ nguyên reconnect 1.5s/3s, `Thử lại` / `Đổi BLV`, không seek/không lưu lịch sử.
* **Nhắc trận:** lưu `avswgt_v2_sports_reminders`; khi trận sắp bắt đầu (trong 15 phút) → toast nhắc (không tự mở player).

## Cấu hình nhanh (`app/js/config.js` → `WGT_CONFIG.sports`)
```js
sports: {
  version: 2,
  brand: 'Siêu Thể Thao',
  railLabel: 'Thể Thao',
  refreshMs: 30000,
  detailPollMs: 30000,
  timeoutMs: 8000,
  reminderLeadMin: 15,
  defaultSport: 'all',
  maxLeagues: 30,
  streamFailCooldownMs: 15000,
  sports: { football: 'Bóng đá', basketball: 'Bóng rổ', tennis: 'Tennis', volleyball: 'Bóng chuyền', fighting: 'Võ thuật', amfootball: 'Bóng bầu dục', hockey: 'Khúc côn cầu', other: 'Khác' },
  showcaseLeagues: [ /* EPL, La Liga, Serie A, Bundesliga, V-League, Conference League, NBA, CBA, EuroLeague, NFL, NHL */ ],
  sources: [
    { id: 'keovip', name: 'Keovip', baseUrl: 'https://live-api.keovip88.net' },
    { id: 'keovip', name: 'Keonhacai', baseUrl: 'https://live-api.keonhacaitp.one' }
  ],
  sourcesJsonp: { socolive: { baseUrl: 'https://json.vnres.co', roomsPath: '/all_live_rooms.json', timeoutMs: 8000 } },
  highlights: { scorebatUrl: 'https://www.scorebat.com/video-api/v3/', ttlMs: 600000, staleMaxMs: 86400000, timeoutMs: 8000, max: 50 },
  vtvgoVodApi: 'https://api.vtvdigital.org/content/v21.0/vod/list-vod?nodeId=',
  vtvgoVodNodes: { laligaFull: '532641', laligaHighlights: '533519', ligue1Highlights: '532138' }
}
```
- Nguồn Keovip đạt CORS `*`; khi lỗi hoàn toàn, hub tự thử **Socolive JSONP** (chỉ trận live) rồi mới hiện màn lỗi + `Thử lại`.
- Dữ liệu lưu trong `localStorage`: `avswgt_v2_sports_reminders`, `avswgt_v2_sports_highlight_cache`, `avswgt_v2_cache_sports:*`.

## Build, Ký chứng chỉ & Kiểm thử
```bash
npm test        # 27 suite PASS (ESLint ES5, CSS Chromium 47, anime, sports v2.4/v2.5, live player, remote, WGT)
npm run build   # lint ES5 + Chromium 47 CSS → dist/AnimeVietsubTV-2.5.0.wgt + dist/AnimeVietsubTV.wgt
npm run sign    # ký → dist/AnimeVietsubTV.wgt + dist/AnimeVietsubTV-Tizen7Plus.wgt, copy sang Download
```
Bản mới nhất (v2.5.0 — build/sign 2026-12-21, gồm Netflix UI polish + OSD/icon/boot mới):
- `dist/AnimeVietsubTV-2.5.0.wgt` (chưa ký, 134,941 bytes) — sha256 `93747b78dabc32145db7fd293be60e1d565c7812f4a63ca950c65248409852da`
- `dist/AnimeVietsubTV.wgt` (đã ký, 141,769 bytes; `CRYPTO PASS` author-signature refs=19 + signature1 refs=20) — sha256 `8d0e877c35c407230b84d990cccc098b0e9ece24a2e35b2bd57581c824da5576` → đồng bộ `/storage/emulated/0/Download/AnimeTV2.wgt` và `AnimeTV2-v2.5.0.wgt`
- `dist/AnimeVietsubTV-Tizen7Plus.wgt` (đã ký cho Tizen 7+, 142,425 bytes) — sha256 `b5256397c8fb70835e5d351e007355e02504c4830c6125e1916e5f54d7dd8711`

Giữ nguyên app id `avstv20001.AnimeVietsubTV`, package `avstv20001`, `required_version="3.0"`.

## Kiểm chứng & Preview
- `node scripts/verify.js` → **27/27 PASS**, rc=0, dòng cuối `ALL V2.5.0 VERIFICATION CHECKS PASSED`:
  - Parser v2.5 (63/63): 21 trận/7 môn, meta giải/môn/ngày GMT+7, NBA detail, Socolive JSONP, ScoreBat fuzzy highlights, VTV Go VOD.
  - API v2.5 (76/76): `fetchAll` gộp live+all, `forceRefresh`, cooldown stream 15s, Socolive timeout/cleanup, ScoreBat cache/stale/abort, VTV VOD fan-in 3 node.
  - Views v2.5 (150/150): chip/hero/section, highlight + VOD row, match page badges/remind/quality/dynamic update, overlay fallback + focusable.
  - Routes v2.5 (98/98): fetch song song, filter phía client, poll 30s giữ focus, reminder toast, `liveMeta` + `onRefreshStream`, detail poll, quick-watch autoplay, Socolive fallback, VOD VIP guard, overlay/abort.
  - Live Player v2.5 (54/54): dòng OSD tỷ số, refresh URL 1 lần/sự cố trước retry #2, phát ngay URL mới, reset budget.
  - Remote horizontal rails (5/5): focus chip/thẻ vượt khung tự cuộn `overflow-x: auto` vào tầm nhìn.
  - Signed `.wgt` v2.5.0: 22 entries, chữ ký hợp lệ.
- **Preview thực tế** (`headless_shell` 1920×1080 & 1280×720, fixtures thật + điều chỉnh giờ/tỷ số cho minh họa live, ảnh tại `/storage/emulated/0/Download/AnimeTV-Preview/`):
  - `sports-01-hub-top-1920.png` — Hub: header, chip môn/giải/ngày, live hero, Đang trực tiếp.
  - `sports-02-hub-highlights-1920.png` — Xem lại / Highlights + chip giải + VTV Go Thể Thao.
  - `sports-03-hub-vtv-vod-1920.png` — hàng VTV Go VOD (FHD/VIP).
  - `sports-04-match-page-1920.png` — Trang trận: badge, scoreboard LIVE, BLV FHD/HD, Xem lại/VOD.
  - `sports-06-highlight-overlay-1920.png` — Overlay highlight ScoreBat (iframe + nút Đóng/Mở trình duyệt).
  - `sports-07-hub-1280x720.png`, `sports-08-highlights-1280x720.png` — bố cục compact 720p.

## Chưa nghiệm thu trên TV Tizen thật (PENDING)
Chưa có TV Tizen trong phiên phát triển nên **chưa kiểm chứng** (không gọi PASS):
- XHR thực tế từ Tizen WebView tới `live-api.keovip88.net` (all/live/detail), `www.scorebat.com/video-api/v3/`, `api.vtvdigital.org` (CORS đã đo bằng curl/Chromium).
- Phát `.m3u8` live + URL refresh bằng `webapis.avplay`; hiển thị dòng OSD tỷ số; hành vi khi mất mạng ngắn/dài.
- **Iframe ScoreBat** (`www.scorebat.com/embed/v/<id>/`) phát được trong WebView Tizen 3.0/4.0; nếu bị chặn, overlay có nút **Mở trong trình duyệt**.
- D-pad cuộn ngang hàng chip/thẻ trên remote thật (đã test bằng mô phỏng DOM/VM; chưa bấm remote TV).
- Thông báo nhắc trận (toast) khi app đang mở — không phải push notification khi app tắt.

## Pha 2 — Truyền hình + FHD/UHD (v2.6.0, tiếp theo)
- Tab thứ 9 **Truyền hình** trên Top Navbar (giữa Thể Thao và Cài đặt).
- Nguồn: **VTV Go** (13 kênh VTV + 38 địa phương + 8 FAST + EPG, 720p free; **1080p cần VIP** VTVGO PLUS 20k/30d hoặc ONE VTV SPORT 56k/30d), **TV360 free 1080p** (VTV1, HTV4, HTVC… qua proxy Cloudflare Worker ~40 dòng do khóa Origin), **SCTV 2–20** (720p), **Disney Channel / Disney Jr / Disney XD / Cartoon Network / Boomerang / Catoonito / CBeebies / Da Vinci** (feed quốc tế 1080p/576p, HTTP/HTTPS), **M3U tùy chỉnh**.
- **4K/UHD:** không có nguồn công khai ≥2160p; app sẽ tự nhận diện variant 2160p/HEVC trong master playlist (M3U tùy chỉnh) và chỉ chọn khi người dùng bật 4K + TV hỗ trợ.
- Kế hoạch chi tiết Task 2.1–2.11: `docs/superpowers/plans/2026-12-19-sports-upgrade-live-tv.md`; nghiên cứu nguồn: `docs/sports/SOURCE_RESEARCH_LIVE_TV.md`.
