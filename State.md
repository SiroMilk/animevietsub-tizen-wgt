# STATE — animevietsub-tizen-wgt (AnimeTV Tizen .wgt)

## Rules
- Trả lời tiếng Việt có dấu; giữ nguyên code/lệnh.
- Tôn trọng `AGENTS.md` gốc; không tự hạ phạm vi (plan → code → test/build/sign thật khi được duyệt).
- Feature `Siêu Thể Thao` là hạng mục mới (không biến thành audit tĩnh); mọi thay đổi phải kèm test thật và build/sign thật.

## Kế hoạch 2 pha (chốt theo user 2026-12-19) — Thể thao+xem lại (v2.5.0) → Truyền hình+FHD/UHD (v2.6.0)
- **Plan 2 pha:** `docs/superpowers/plans/2026-12-19-sports-upgrade-live-tv.md` (viết lại theo yêu cầu "Tách 2 pha"): Pha 1 = Thể thao v2 + Xem lại (ScoreBat free + VTV Go VOD VIP) → 2.5.0; Pha 2 = Truyền hình (VTV/địa phương/cáp/Disney) + FHD/UHD + health tool → 2.6.0 (gộp Pha C cũ).
- **Bổ sung đo thật 11:15–11:55** (đã ghi vào `docs/sports/SOURCE_RESEARCH_LIVE_TV.md` §4):
  - **TV360 VTV1 free = 1080p** (master 1920×1080 4.0/6.1Mbps H.264), HTV4/HTVC 1080p free; API `get-link` mã hóa AES-128-ECB (key từ `SHA1("eNdtOeNDeNcRyPteDsCREt#2022")` 16B đầu), nhưng **403 với Origin khác `https://tv360.vn`** → Tizen cần proxy worker nhỏ; CDN `fo-hlc.tv360.vn` phát khi có URL.
  - **VTV Go VIP:** VTVGO PLUS 20k/30d, ONE VTV SPORT 56k/30d → 1080p; VOD thể thao LaLiga full/highlights + Ligue 1 highlights 60/60 item đều `planIDs:["vtvsport"]` (trả phí).
  - **Xem lại free:** ScoreBat `https://www.scorebat.com/video-api/v3/` HTTP 200 CORS `*`, 50 highlight bóng đá (iframe embed; chưa test WebView TV).
  - Keovip/Socolive không có replay; 4K công khai vẫn không có.

## Cập nhật 2026-12-20 — Pha 1 (v2.5.0) hoàn tất: Thể thao v2 + Xem lại
- **Code (trên nhánh `feat/sports-upgrade-live-tv`):** config sports v2 + version 2.5.0 (`package.json`, `app/config.xml`, `app/js/config.js`); `sports_parser.js` đa môn/đa giải + ScoreBat + VTV VOD + Socolive; `sports_api.js` `fetchAll`/`fetchHighlights`/`fetchVtvgoSportsVod`/Socolive JSONP/cooldown stream; `sports_views.js` Hub v2 (chip môn/giải/ngày, live hero, sections, highlights row, VOD row) + trang trận v2 + overlay highlight; `app.js` routes/poll 30s/reminder/quick-watch/overlay/hình thức lỗi; `player.js` OSD dòng tỷ số + `onRefreshStream`; `remote.js` cuộn ngang `overflow-x:auto` cho chip/thẻ; `storage.js` reminders; CSS v2.5.0 1080p/720p.
- **Fixtures:** `scripts/fixtures/sports/keovip_all_multi_20261219.json` (21 trận/7 môn), `keovip_detail_nba.json`, `socolive_rooms.json`, `scorebat_highlights.json`, `vtvgo_sports_vod_fixture.json`; cập nhật `expected_epl/laliga.json`; tài liệu §5 trong `docs/sports/SOURCE_RESEARCH_LIVE_TV.md`; README v2.5.0.
- **Kiểm thử:** `node scripts/verify.js` → **27/27 PASS** (rc=0), cuối `ALL V2.5.0 VERIFICATION CHECKS PASSED` (parser 63, API 76, views 150, routes 98, live player 54, remote horizontal 5, signed WGT 22 entries).
- **Build/sign (2026-12-20 19:13):**
  - `dist/AnimeVietsubTV-2.5.0.wgt` — 124,571 B, sha256 `558b822482c2ea3c1968f6c59aa75d174132eb6556470312684bc095476a4937`.
  - `dist/AnimeVietsubTV.wgt` — 131,216 B (CRYPTO PASS), sha256 `a3032c8e8b13eabc52151a84739666f7c6dc818ea0d9133fc92dd023faf1ddb5` → copy `/storage/emulated/0/Download/AnimeTV2.wgt`, `AnimeTV2-v2.5.0.wgt`.
  - `dist/AnimeVietsubTV-Tizen7Plus.wgt` — 131,870 B, sha256 `c955783d908e09ad608cf5161a9d5ad9fa5e6a84b3d5e8f2519244a7b7e79996`.
- **Preview:** `/storage/emulated/0/Download/AnimeTV-Preview/sports-01..08-*.png` (hub 1080p/720p, highlights, VTV VOD, match page, overlay).
- **Chưa nghiệm thu TV Tizen thật:** XHR Keovip/ScoreBat/VTV trong WebView, AVPlay live + refresh URL, OSD tỷ số, iframe ScoreBat, D-pad cuộn ngang trên remote thật.
- **Chưa nối:** VTV Go VIP login + VOD playback (Pha 2); TV360 proxy worker (Pha 2).
- **Yêu cầu mới của user (2026-12-20 tối):** UI/UX mới ~7/10, còn bug/thiếu chiều sâu/chưa mượt như Netflix native → research UI Netflix + giao subagent `coder2` nâng cấp độ sâu thị giác + hiệu ứng chuyển tiếp/mượt (sẽ làm ở nhánh riêng sau khi commit Pha 1).

## Kế hoạch cũ 3 pha — Nâng cấp Thể thao + Truyền hình (VTV, cáp, Disney, FHD/UHD)
- **Pha 0 xong:** `docs/sports/SOURCE_RESEARCH_LIVE_TV.md` — đo thật nguồn + audit thể thao.
  - Thể thao: Keovip `all.json` hôm nay **87 trận / 35+ giải/môn** (NBA 7, Conference League 7, J-League 6, CBA 5, KBL 4, Serie A 4, Bundesliga 2, La Liga 2, V-League 1, NFL/NHL/EuroLeague/MMA/tennis/volleyball…), detail NBA có BLV HLS — app v2.4.0 chỉ lọc EPL/La Liga nên bỏ phí ~97% dữ liệu.
  - Truyền hình: **VTV Go API chính thức** (`api.vtvdigital.org`, CORS `*`, không auth) — 13 kênh VTV + 8 FAST + 38 địa phương + EPG 120 kênh; playback HLS 720p free (segment 0x47 OK), mode **1080p VIP** cần login. **36 stream 1080p** VN đo được qua TV360/freem3u (HTV1–5, HTV9, HTVC, ON 14 kênh, địa phương…), SCTV2–20 720p. **Disney/kids**: 15 HLS thật, 1080p (Disney Channel PL/LA North/International HD, Disney Jr LA ×3), 576p (EMEA/Czech/Hungary/Romania/XD PL). **Không có 4K/UHD công khai** cho kênh VN/Disney; FPT Play CDN 403 token; dethich.pw chết.
- **Kế hoạch 3 pha:** `docs/superpowers/plans/2026-12-19-sports-upgrade-live-tv.md`
  - **Pha A → v2.5.0:** Thể thao đa môn/đa giải (config v2, parser/API đa môn + Socolive JSONP fallback, hub chips môn/giải/ngày + live hero + quick watch, match page tự poll/refresh token, live player OSD score, reminder).
  - **Pha B → v2.6.0:** Truyền hình (tab thứ 9 Top Navbar; `tv_catalog/parser/api/views`; VTV Go adapter + EPG + TV360/SCTV HLS + Disney/kids; channel page + chất lượng + yêu thích; custom M3U; TV player CH+/CH-, OSD, failover nguồn).
  - **Pha C → v2.7.0:** VTV Go VIP 1080p (tài khoản user), nhận diện 4K/UHD nếu nguồn & TV hỗ trợ, tool health-check nguồn.
- **Chờ user chốt:** lộ trình version, tab Truyền hình riêng hay gộp Thể Thao, phạm vi môn, Disney feed quốc tế, VTV VIP 1080p, custom M3U. Mặc định thực hiện theo đề xuất và bắt đầu Pha A.

## Cập nhật 2026-12-19 — Redesign Netflix UI (Top Navbar + Hero full-bleed + lưới 7 cột)
- Nhánh `feat/netflix-ui-topnav` (từ `b44ff82`), giữ nguyên v2.4.0 + toàn bộ Siêu Thể Thao.
- **Top Navbar ngang** thay rail trái 84px: `#nf-rail` fixed top 92px (compact 76px), panel nền `#111111` fade bằng opacity khi focus/focus trong nội dung (`.nf-nav-solid` / `.nf-rail-expanded`), logo đỏ `ANIMETV`, tab chữ trơn + gạch chân đỏ active, focus box trắng bo góc 4px, pill nguồn + đồng hồ bên phải; `#nf-main` margin-left 0; ẩn navbar/clock khi phát video (`html.nf-playing`).
- **Hero full-bleed 100vh**: backdrop phủ trọn màn hình + gradient trái/đáy, kicker đỏ, tiêu đề 78px (48px compact), meta row (Vietsub/xuất xứ/năm/FHD/tập), mô tả 3 dòng clamp tự nạp qua `WGT_API.fetchDetail` (debounce 320ms + abort token), 3 nút `Phát` / `+ Danh sách` (toggle My List + toast) / `Thông tin thêm`, badge `FHD` bên phải.
- **Shelf artwork-first**: poster 2:3 bo góc 8px, focus ring trắng `#ffffff` (Crunchyroll `#f47521`), badge đỏ tập, thanh tiến độ; **ẩn tiêu đề dưới poster ở Home shelf** (tiêu đề nằm ở Hero), riêng hàng Tiếp tục xem khổ 16:9 giữ tiêu đề; nút "Xem tất cả" cuối hàng.
- **Responsive compact** (`max-width:1499px` / `max-height:849px`): navbar 76px, hero title 48px, portrait 164px / wide 268px, lưới 7 cột thu nhỏ, ẩn tiêu đề hàng kế tiếp đúng khung.
- **Lưới Danh mục/Search/MyList**: 7 cột, tiêu đề clamp 2 dòng cố định chiều cao để các hàng thẳng nhau; focus ring trắng.
- **Detail**: backdrop rõ hơn (opacity 0.8 + scrim nhẹ), hero panel kính tối, giữ nguyên franchise bar, 24-ep tabs, My List, duration pill.
- **D-pad** (`remote.js`): UP từ hàng 0 vào Top Navbar; trong navbar LEFT/RIGHT đổi tab, DOWN trở lại hàng 0; HOME giữ nguyên focus kiểu mới; home fast-path vẫn **0 `getBoundingClientRect`, 0 `getComputedStyle`**.
- **Tests**: `npm test` → **24/24 PASS**, `ALL V2.4.0 VERIFICATION CHECKS PASSED`; đã cập nhật assert giao diện mới trong `scripts/verify.js` (`testV230CssAndShellFixes`, `testHomeFastPathZeroLayoutThrash`).
- **Preview thực tế** (headless_shell + JSON/ảnh KKPhim thật, 12 ảnh trong `preview/`): Hero 1920×1080, Hero 1280×720, hàng Tiếp tục xem, My List poster, Anime mới, Top Navbar focus, Catalog 7 cột, Search, Detail; bản copy tại `/storage/emulated/0/Download/AnimeTV-Preview/`.
- **Build/sign mới (2026-12-19 06:56):**
  - `dist/AnimeVietsubTV-2.4.0.wgt` — 99,751 bytes (unsigned), sha256 `51dc1e02ac441ce9fd60ad0a88412ac8c26c1e926018a5d5734e8990537cc84f`.
  - `dist/AnimeVietsubTV.wgt` — 106,088 bytes (signed, CRYPTO PASS), sha256 `b5ae58aa5b9fe81fccd0f7af57d76da0d0bc2af02b9e4749a22601dab342b96f`.
  - `dist/AnimeVietsubTV-Tizen7Plus.wgt` — 106,745 bytes (signed, CRYPTO PASS), sha256 `047a4c9e6ef44c8c8effec2d5f6f39a41be3335bab9bce73fd6c57ac26bb91e7`.
  - Copy Download: `/storage/emulated/0/Download/AnimeTV2.wgt`, `AnimeTV2-v2.4.0.wgt` (cùng sha256 `b5ae58aa…b96f`).
- **Chưa nghiệm thu trên TV Tizen thật** (không có TV trong phiên); preview là Chromium `headless_shell` 1920×1080 & 1280×720 với dữ liệu KKPhim thật.

## Hiện trạng (2026-12-18)
- Repo: `/storage/emulated/0/projects/animevietsub-tizen-wgt` — **v2.4.0** (`package.json`, `app/config.xml`, `app/js/config.js`); app id `avstv20001.AnimeVietsubTV`, package `avstv20001`, `required_version="3.0"`; Tizen 3.0+ Chromium 47/56, strict ES5.
- Tính năng: Anime Vietsub 3 nguồn (KKPhim/OPhim/NguonC) + Netflix UI, AVPlay hardware, franchise bar, player OSD; **Siêu Thể Thao (mới)**: rail **Thể Thao** (nút thứ 8), hub 2 tab EPL/La Liga + 3 khối trận, trang trận + chọn BLV, player live (reconnect 3 lần, Thử lại/Đổi BLV, drawer Chọn BLV), polling 30s có kiểm soát.
- Kiểm thử: `npm test` → **24/24 suite PASS**, rc=0, dòng cuối `ALL V2.4.0 VERIFICATION CHECKS PASSED` (18 suite cũ + `testSportsParserV240`, `testSportsApiV240`, `testSportsViewsV240`, `testSportsRoutesV240`, `testLivePlayerModeV240`, `testLivePlayerReconnectV240`).
- Build/sign mới nhất (2026-12-18 23:53, sau review-fix):
  - `dist/AnimeVietsubTV-2.4.0.wgt` — 97,022 bytes (unsigned), sha256 `a4d80a734a194659c4258f4e4faf98b995e532af35a408161475c9d79bd6ab93`.
  - `dist/AnimeVietsubTV.wgt` — 103,369 bytes (signed; author-signature.xml refs=19 + signature1.xml refs=20, CRYPTO PASS), sha256 `4c827043ee4ea4e84424bab41e5ed762d8b7c719e748f5597b856d256c23b585`.
  - `dist/AnimeVietsubTV-Tizen7Plus.wgt` — 104,029 bytes (signed, CRYPTO PASS), sha256 `805551a2e26e3ef5593595fc4df3889e10f3442d124d554c2c9398385a49376d`.
  - Bản copy Download: `/storage/emulated/0/Download/AnimeTV2.wgt` và `AnimeTV2-v2.4.0.wgt` (103,369 bytes, cùng sha256 `4c827043…c23b585`).

## Quyết định / kết quả Pha 0–4
- **Pha 0 (đã duyệt):** nguồn chính Keovip (`live-api.keovip88.net`, mirror `live-api.keonhacaitp.one`); list `all.json`+`live.json`, detail `api/fixtures/{id}`; CORS đạt curl-level (`ACAO:*`/reflect, `.m3u8`/`.ts` `ACAO:*`); fixtures + `docs/sports/SOURCE_RESEARCH.md`.
- **Task 0.0:** baseline commit `7237d7e`; sửa `verify.js` dùng `unzip` (`c1e57bb`); Pha 0 docs/fixtures commit `c86e1f8`.
- **Pha 1–4 commit:** `d52e6b4` config sports/version 2.4.0 → `50f9338` sports_parser → `52e0f8b` sports_api → `0bd2ef2` rail entry/scripts → `f50a347` hub+match views → `72e1797` routes/polling/focus/storage league → `546b693` live player core → `b227391` reconnect/BLV switch → `3a0f1d0` remote live keys → `bbb7423` build ZIP validation + v2.4.0 archive test → `13c0fa1` docs.
- **Master review fixes (2026-12-18 23:xx, TDD):**
  - `af47705` **HIGH** — `sports_views.js` `clearNode` gọi `WGT_REMOTE.clearHomeGrid()` (guard) ở mọi render entry loading/error/hub/match/loading match/error match → hết bị `moveHomeFast` nuốt D-pad khi vào Thể Thao từ Home; test thêm 7 assert `clearHomeGrid` (37/37).
  - `1e65e0d` **MEDIUM** — `player.js` live reset `liveRetryCount = 0` khi playback tiến triển ổn định (`oncurrentplaytime`/`ontimeupdate` ms>0, `onplaying` HTML5) → mỗi sự cố mới đủ 3 retry (1.5s/3s), không reset ngay lúc prepare nên chuỗi lỗi nhanh vẫn đủ 3 lần rồi failure UI; test mới scenario recovery reset (47/47).
  - `e22fc36` **MEDIUM** — `sports_parser.js` thêm `dayKeyGmt7(ms)`/`isSameGmt7Day(ms, nowMs)`; `sports_views.js` lọc `finished` chỉ cùng ngày GMT+7 với `state.nowMs` (mặc định `Date.now()`), bỏ FT ngày cũ khỏi "Kết thúc hôm nay" (parser 27/27, views 40/40).
  - `6408e66` **LOW** — focus ưu tiên active tab `#nf-main .nf-sports-tab-active, #nf-main .nf-sports-card`; match detail ưu tiên `#nf-main .nf-stream-item-active, #nf-match-play` (fallback `#nf-match-retry, #nf-match-back` khi không có stream); match error chỉ `#nf-match-retry`; player live open focus `#nf-osd-playpause, #nf-osd-back` (VOD giữ `#nf-scrubber`) (routes 32/32, live player 44/44).
- **Lỗi môi trường đã xử lý:** `scripts/package-wgt.js` trước đây chấp nhận output `tar --format zip` (GNU tar 1.35 không tạo ZIP, magic `"co"`); đã sửa kiểm magic `PK` sau từng attempt để fallback sang `zip` Info-ZIP. `scripts/verify.js` `testSignedWgtArchive` đã cập nhật version 2.4.0 + sports modules + kiểm `dist/AnimeVietsubTV-2.4.0.wgt`.
- **Quyết định triển khai:** Socolive JSONP (`json.vnres.co`) và Cloudflare Worker proxy **chưa nối** (ghi rõ trong `docs/sports/SOURCE_RESEARCH.md` mục 8 + `README.md`); giữ làm phương án lùi nếu TV chặn CORS/AVPlay. Không dùng `fetch`, không `innerHTML` dữ liệu nguồn; dữ liệu fixtures giữ sanitize `STREAM_TOKEN`.

## Findings / rủi ro còn lại
- **Đã sửa theo Master review (4 phát hiện):** (1) clear `homeGrid` khi render mọi sports view; (2) reset retry budget sau khi live phát lại ổn định; (3) lọc FT cùng ngày GMT+7 cho "Kết thúc hôm nay"; (4) focus active tab/match CTA/stream và live OSD visible. Chi tiết commit ở trên. **Vẫn chưa test TV.**
- **Chưa test trên TV Tizen thật:** Tizen WebView XHR tới `live-api.keovip88.net` và `webapis.avplay` phát `.m3u8` live **chưa được kiểm chứng** (không có TV trong phiên); CORS chỉ đo curl. Không tuyên bố PASS TV/AVPlay.
- **URL `.m3u8` trận EPL/La Liga chưa đá** trả 404 lúc khảo sát Pha 0; cần xác nhận khi live (20-12 00:30/03:00 GMT+7) — player live sẽ tự reconnect/Thử lại/Đổi BLV nhưng nếu detail không trả stream sẽ hiện "Chưa có luồng BLV, thử lại sau".
- List Keovip chỉ có mảng key `blv`; parser giữ đúng fixture Pha 0 (không thêm field lạ) nên pill "N BLV" trên hub chỉ xuất hiện khi match đã có streams; tên/URL BLV lấy ở trang trận từ detail.
- `ffprobe` trên máy hỏng (`libavdevice.so.63`), không dùng được để kiểm codec sâu hơn.

## Next steps
1. **UI/UX Netflix polish (user 2026-12-20):** research UI Netflix + gọi subagent `coder2` nâng độ sâu thị giác, sửa bug UI, làm mượt chuyển cảnh/focus/chuyển trang; giữ ES5 + Chromium 47 CSS + test/preview.
2. **Pha 2 → v2.6.0 — Truyền hình + FHD/UHD:** Task 2.1–2.11 trong `docs/superpowers/plans/2026-12-19-sports-upgrade-live-tv.md` (tab thứ 9 **Truyền hình**, `tv_catalog/parser/api/views`, VTV Go + TV360 worker + Disney/kids, TV player CH+/CH-, 4K detect, health-check).
3. **Nghiệm thu TV Tizen thật (PENDING):** dùng `/storage/emulated/0/Download/AnimeTV2-v2.5.0.wgt` kiểm checklist Task 1.10/Task 1.2: XHR Keovip/ScoreBat/VTV, AVPlay live + URL refresh, OSD tỷ số, highlight iframe, D-pad cuộn ngang; ghi kết quả thực đo vào `State.md` (không gọi PASS khi chưa đo).
4. Nếu TV lỗi CORS/AVPlay: chuyển phương án lùi — Socolive JSONP live-only / Cloudflare Worker proxy allowlist (TV360).

## Cập nhật 2026-12-21 — Task B: Motion 60fps + Player OSD VOD/LIVE + Boot splash + Icon mới
- Nhánh `feat/netflix-ui-polish` (giữ nguyên Task A: `app/css/app.css`, `app/js/views.js`; không revert).
- **A. Motion**: focus ring fade 0.32s + card scale 0.24s (transform/opacity), row translate cubic-bezier 0.26s, route/page enter `nfPageIn` 0.3s, hero copy fade-up, hero Ken Burns 22s scale 1→1.055, skeleton shimmer pseudo-element translateX 1.7s (không background-position), OSD top/bottom trượt nhẹ khi ẩn. Home fast-path vẫn 0 `getBoundingClientRect`/`getComputedStyle`.
- **B. Player OSD**: scrim gradient trên/dưới, kicker `ĐANG PHÁT`/`TRỰC TIẾP`, title/sub to, LIVE pill + live line tỷ số dạng pill đỏ có dot pulse, `#nf-time-cur` LIVE pill qua class `.nf-live-mode`, scrubber buffered layer (`#nf-scrubber-buffered`, scaleX; chỉ có dữ liệu khi engine HTML5), buffering/error card có kicker `ĐANG TẢI`/`LỖI PHÁT`, drawer Chọn BLV nền đục, giữ nguyên mọi ID/6 SVG/handler và text test.
- **C. Boot splash**: `#nf-boot` phủ full-screen (logo ANIMETV đỏ/trắng + tagline + progress bar), fade/scale, `pointer-events:none`, z-index 99500; `app.js` tự ẩn bằng class `nf-boot-out` lúc 700ms và `display:none` lúc 1000ms; không thêm `tizen:launch_screen`/video splash.
- **D. Icon**: `app/icon.png` mới 512×512, PNG 8-bit RGBA (21.130 bytes), nền #111 bo góc 88, badge play đỏ #E50914 + wordmark ANIMETV (trắng/đỏ), progress bar; nội dung trong vùng an toàn ~384px; preview 117/128 + sheet tại `/data/data/com.termux/files/usr/tmp/netflix-preview-motion/icon-*.png`.
- **Verify**: `node scripts/verify.js` → 27/27 PASS, dòng cuối `ALL V2.5.0 VERIFICATION CHECKS PASSED` (không sửa test nào). Không đụng `dist/`, không commit.
- **Preview headless** (`headless_shell` 1920×1080, KKPhim thật): `00-boot-splash.png`, `00b-after-boot.png`, `01-home-hero.png`, `02-home-row-focus.png`, `03a-route-enter.png`, `03b-catalog.png`, `04-detail.png`, `05-vod-osd.png`, `05b-vod-error.png`, `06-live-osd.png`, `06b-live-drawer.png` + icon sheet trong `/data/data/com.termux/files/usr/tmp/netflix-preview-motion/`. Đo runtime: boot pointer-events none/display none sau 1s; hero `nfKenBurns 22s`; page `nfPageIn 0.3s`; VOD 6 SVG + fill `scaleX(0.3375)`; LIVE line `LIVE 12' • 1 - 0 • Vòng 17`, class `nf-live-mode`, drawer `Chọn BLV`.
- **Chưa nghiệm thu trên TV Tizen thật**: chưa đo cảm giác 60fps, AVPlay HLS, OSD trên TV; icon/crop/tile 117px và splash timing cần kiểm trên thiết bị thật.

## Cập nhật 2026-12-21 — Master review fixes sau Task A/B (đã verify)
- **MEDIUM — Detail mô tả bị cắt:** `.nf-detail-info` max-width 1180px → **1440px**; preview `netflix-preview-polish-final/08-detail-1920.png` hiện đủ synopsis (kết thúc "…sự sụp đổ của thế giới."), không còn "…kể cả…".
- **LOW — Hero title lộ dòng 3:** thêm `display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2` cho `.nf-hero-title`; preview `02/04` không còn sliver, có ellipsis.
- **LOW — Hero meta mất chip chất lượng:** bỏ lookup `card.country/countries` (dead trên Home) và trả lại chip `quality` (FHD) trước `epBadge` trong `renderHeroMeta` (`views.js`); badge góc phải `#nf-hero-quality` vẫn giữ.
- **LOW — Focus ring lệch radius:** tách `.nf-btn::after` = **7px** (nút radius 4px, ring offset -3px), giữ `.nf-page-btn::after`/`.nf-server-tab::after` = 9px.
- **LOW — Boot splash fallback:** thêm inline timer 1800ms trong `index.html` tự thêm `nf-boot-out` + `display:none` nếu `app.js` chưa kịp ẩn (vẫn giữ `dismissBootSplash()` 700/1000ms).
- **Docs:** cập nhật `docs/ui/TIZEN_ICON_ANIMATION_RESEARCH.md` icon mới 21.130 bytes + ghi Task B đã thay icon/boot splash.
- **Còn tồn tại có chủ ý:** `#nf-scrubber-buffered` chỉ có dữ liệu khi engine HTML5; AVPlay không trả buffered ranges nên trên TV thật lớp này đứng yên (không gây lỗi). Chưa test TV Tizen thật.
- **Verify:** `node scripts/verify.js` → 27/27 PASS, `ALL V2.5.0 VERIFICATION CHECKS PASSED`; preview mới tại `/data/data/com.termux/files/usr/tmp/netflix-preview-polish-final/` (12 ảnh 1920/1280).
- **Build/sign lại (2026-12-21 17:04, gồm Task A+B + fixes):** `AnimeVietsubTV-2.5.0.wgt` 134,941 B sha256 `93747b78dabc32145db7fd293be60e1d565c7812f4a63ca950c65248409852da`; `AnimeVietsubTV.wgt` 141,769 B (CRYPTO PASS) sha256 `8d0e877c35c407230b84d990cccc098b0e9ece24a2e35b2bd57581c824da5576` → copy `/storage/emulated/0/Download/AnimeTV2.wgt`, `AnimeTV2-v2.5.0.wgt`; `AnimeVietsubTV-Tizen7Plus.wgt` 142,425 B sha256 `b5256397c8fb70835e5d351e007355e02504c4830c6125e1916e5f54d7dd8711`. Verify sau build: 27/27 PASS (22 entries).
