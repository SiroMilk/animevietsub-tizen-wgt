# Nâng cấp Siêu Thể Thao + Truyền hình trực tiếp (VTV, cáp, Disney, FHD/UHD) — Kế hoạch 2 Pha

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal (2 pha theo yêu cầu user 2026-12-19):**
- **Pha 1 → v2.5.0 — Siêu Thể Thao v2 + Xem lại:** mở toàn bộ môn/giải Keovip (không chỉ EPL/La Liga), lọc theo môn/giải/ngày, live hero, quick watch, tự refresh tỷ số/token, nhắc trận, OSD tỷ số trong player; thêm **Xem lại / Highlights** (ScoreBat miễn phí + VTV Go VOD 1080p nếu có tài khoản VIP).
- **Pha 2 → v2.6.0 — Truyền hình (VTV, địa phương, cáp, Disney/kids) + FHD/UHD:** tab thứ 9 **Truyền hình**, EPG đang phát, chuyển kênh CH+/CH-, yêu thích, chất lượng (Tự động/FHD/720p/4K), M3U tùy chỉnh, tự đổi nguồn; **FHD 1080p** cho VTV (TV360 free qua proxy *hoặc* VTV Go VIP) và cáp/HTV/ON (TV360 CDN 1080p), Disney/kids 1080p; nhận diện 4K/UHD nếu nguồn & TV hỗ trợ; tool health-check nguồn.

**Spec / bằng chứng Pha 0:** `docs/sports/SOURCE_RESEARCH_LIVE_TV.md` (đo 2026-12-19 08:30–11:50 +07). Yêu cầu trực tiếp của user: *"Nâng cấp phần thể thao, tôi thấy còn chưa tốt, lên plan phase, có làm được các kênh truyền hình, vtv, rồi disney,... Full hd hoặc ultra hd càng tốt"* → *"Ko có nguồn vtv full hd sao. Với thể thao có xem lại ko. Tách 2 pha"*.

**Hiện trạng nền:** v2.4.0 + giao diện Netflix Top Navbar (commit `682d09f` trên `feat/netflix-ui-topnav`); `npm test` 24/24 PASS; sports hiện có `sports_parser.js` (385 dòng), `sports_api.js` (450 dòng), `sports_views.js` (418 dòng), route `sports`/`sportsMatch`, live mode trong `player.js`.

---

## 0. Kết luận khả thi (đo thật — cập nhật 2026-12-19 11:50)

### 0.1. Thể thao & **Xem lại**

| Hạng mục | Khả thi | Bằng chứng thực đo |
|---|---|---|
| **Đa môn/đa giải (Keovip)** | ✅ Ngay | `all.json` hôm nay **87 trận / 35+ giải**: NBA 7, Conference League 7, J-League 6, CBA 5, KBL 4, Serie A 4, Bundesliga 2, La Liga 2, V-League 1, NFL 2, NHL 2, EuroLeague 2, MMA/tennis/volleyball…; detail NBA `fixtures/23760376` có BLV HLS. App v2.4.0 chỉ lọc `epl`/`laliga` → bỏ ~97% dữ liệu. |
| **Socolive fallback** | ✅ | `all_live_rooms.json` JSONP trả 36 phòng live (MLS 18, Liga MX 15, NBA 3). |
| **Xem lại từ Keovip/Socolive** | ❌ Không có | Probe `highlights.json`, `videos.json`, `api/highlights`, `/api/fixtures/{id}/highlight|replay|video`, ... → toàn 404. |
| **Xem lại VTV Go (VOD thể thao 1080p)** | 💰 Có nhưng **trả phí** | VTV Go có **LALIGA 2026/27 – FULL TRẬN** (node 532641), **HIGHLIGHTS** (533519), **LIGUE 1 HIGHLIGHTS** (532138), definition `fhd` 1080p — nhưng 60/60 item mới nhất đều `planIDs:["vtvsport"]` (gói **ONE VTV SPORT 56.000đ/30 ngày**, cần đăng nhập VTV Go). |
| **Xem lại miễn phí (ScoreBat)** | ✅ Có | `GET https://www.scorebat.com/video-api/v3/` → HTTP 200, **CORS `*`**, `response[50]` highlight bóng đá mới nhất (EPL, La Liga, Serie A, Bundesliga, Ligue 1, FA Cup, Champions League…) kèm `title`, `competition`, `date`, `thumbnail`, `videos[].embed` (iframe scorebat embed). **Chưa test phát iframe trong WebView Tizen.** |
| **Tỷ số/stream tự làm mới, nhắc trận** | ✅ | Keovip `all.json` có `status_code` NS/FT/PEND + `live.json`; detail `blv[]` token ngắn. |

→ **Trả lời "Thể thao có xem lại không?": CÓ.** Pha 1 thêm mục **Xem lại / Highlights**: nguồn miễn phí ScoreBat (bóng đá, 50 clip mới nhất, lọc theo giải, mở trong iframe hoặc trình duyệt) + nguồn trả phí VTV Go VOD 1080p (nếu user có gói ONE VTV SPORT/VTVGO PLUS). Keovip/Socolive không có replay.

### 0.2. Truyền hình — **VTV Full HD** & 4K

| Hạng mục | Khả thi | Bằng chứng thực đo |
|---|---|---|
| **VTV Go free** | ✅ **720p** tối đa | API chính thức `api.vtvdigital.org` CORS `*`, không login: 13 kênh VTV + 8 FAST + 38 địa phương, EPG 120 kênh, `POST /live-channel/v21.0/playback/source {"channelId"}` → 3 CDN 360p/480p/**720p** H.264, token ~4h; segment VTV1 720p 200 `video/mp2t` 0x47. |
| **VTV Go VIP** | ✅ **1080p** (trả phí + đăng nhập) | Cùng API trả mode `1080p` (`isVip:1`, profile 1920×1080@3650k) khi tài khoản mua gói: **VTVGO PLUS 20.000đ/30 ngày**, **ONE VTV SPORT 56.000đ/30 ngày** (đo `payment/v21.0/payment-plan/plans?platform=6`). Kênh SCTV15/FTV → 401 `LOGIN_REQUIRED`. |
| **TV360 (VTV1, VTV…) — FHD 1080p MIỄN PHÍ** | ✅ **1080p** nhưng API khóa Origin | Mở `https://tv360.vn/tv/vtv1?ch=2` bằng Chromium: stream master có **1920×1080 H.264** (4.0 & 6.1 Mbps) + 720p + 480p. Gọi `GET /public/v1/composite/get-link?sq=…&secured=true` từ curl (Origin `https://tv360.vn`) → mã hóa AES-128-ECB (khóa tĩnh trích từ JS public env: `SHA1("eNdtOeNDeNcRyPteDsCREt#2022")` 16 byte đầu), params `id=2&type=live&mod=LIVE&t=<unix>&secured=true&…` → `data` giải mã ra `urlStreaming` (`https://fo-hlc.tv360.vn/bpk-tv/154/output/index.m3u8?auth=…` hoặc `rr1-ateme.tv360.vn/...`), master có 1920×1080; **id=2 VTV1, id=9 HTV4, id=11–13 HTVC…** free; id=6 → 401 cần đăng nhập. **Cảnh báo:** API trả **403 khi `Origin` khác `https://tv360.vn`** (đã thử `http://localhost`, `null`, `file://`, `https://example.com`) → Tizen WebView **không gọi trực tiếp được**, cần proxy nhỏ (Cloudflare Worker) hoặc dùng VTV Go VIP. CDN phát trực tiếp `fo-hlc.tv360.vn` (không chặn Origin khi đã có URL). |
| **Cáp/địa phương FHD 1080p** | ✅ 36 stream | TV360/freem3u (HTV1–5, HTV9, HTVC Plus/Pure/Travel, ON 14 kênh, Đồng Nai, An Ninh, Quảng Nam, Vĩnh Long 5, HiTV, YouTV, Da Vinci…) — master có variant 1920×1080, CORS reflect/`*`, segment 200 `video/MP2T`. SCTV2–20 720p. |
| **Disney / thiếu nhi** | ✅ 1080p (feed quốc tế) | 15 HLS thật: **1080p** Disney Channel Poland, Disney Channel LA North, Disney International HD (Ấn Độ), Disney Jr LA ×3; 576p Disney EMEA/Czech/Hungary/Romania/XD PL; kèm Cartoon Network UK/LA 1080p, Boomerang UK 1080p, CBeebies, BabyTV, Da Vinci… (phần lớn HTTP, không có Disney VN, chưa có phụ đề Việt). |
| **4K/UHD** | ❌ Không có nguồn công khai | Không tìm thấy kênh VN/Disney nào có variant ≥2160p (VTV Go VIP cũng chỉ 1080p). Sẽ tự nhận diện & gắn badge `4K` nếu nguồn/M3U riêng có 2160p + TV 4K/HEVC. |

→ **Trả lời "Không có nguồn VTV Full HD sao?": CÓ 2 đường 1080p** — (1) **TV360 miễn phí 1080p** (VTV1, HTV4, HTVC…) nhưng API bị khóa Origin nên app Tizen cần **proxy nhỏ** (Cloudflare Worker, miễn phí) để lấy link; (2) **VTV Go VIP 1080p** (20k–56k/30 ngày, đăng nhập trực tiếp, CORS `*`, không cần proxy). Nếu không dùng cả hai → mặc định VTV Go 720p. **4K thì chưa có nguồn công khai.**

---

## 1. Quyết định đã chốt theo user (2026-12-19)

- **Chia 2 pha:** Pha 1 = Thể thao + xem lại (`2.5.0`); Pha 2 = Truyền hình + FHD/UHD + ổn định (`2.6.0`). (Pha C cũ gộp vào Pha 2.)
- **Thực hiện theo đề xuất mặc định** (không hỏi lại):
  1. Tab **Truyền hình** riêng trên Top Navbar (9 tab), ở giữa Thể Thao và Cài đặt.
  2. Thể thao mở **toàn bộ môn/giải** Keovip, lọc môn/giải/ngày.
  3. Disney: nhận **feed quốc tế 1080p** (ghi rõ quốc gia trong tên kênh).
  4. Custom **M3U tùy chỉnh** trong Cài đặt.
  5. VTV FHD: làm **cả 2 adapter** — VTV Go VIP (login) + TV360 (qua proxy cấu hình được); mặc định free 720p, tự nâng FHD khi có nguồn.
  6. **Xem lại:** ScoreBat miễn phí (mặc định) + VTV Go VOD 1080p (khi đăng nhập VIP).
- Proxy TV360 (Cloudflare Worker): chỉ cần nếu user muốn VTV TV360 FHD miễn phí mà không mua VTV Go VIP — Pha 2 sẽ có adapter + tài liệu deploy worker ~30 dòng; nếu không deploy thì dùng VIP hoặc 720p.

---

## 2. Global Constraints (kế thừa v2.4.0 + Netflix UI)

- **ES5 strict** mọi file `app/js/*.js`: cấm `const/let`, arrow `=>`, template literal, `class`, `async/await`, `for...of`, `.includes()`, `Array.from()`, `Object.assign`, `?.`, `??`.
- **CSS Chromium 47:** cấm `display:grid`, `var(--*)`, `backdrop-filter`, `gap`, `aspect-ratio`; transition chỉ `opacity`/`transform`.
- **Network:** `XMLHttpRequest` (JSONP `<script>` chỉ cho Socolive), mọi request có handle `{abort}` + timeout, TTL cache, in-flight dedupe, failover; **không** `innerHTML` dữ liệu nguồn (chỉ `textContent`/`setAttribute`).
- **Playback:** `webapis.avplay` ưu tiên, HTML5 `<video>` fallback; live mode không tua/resume/Skip Intro/Next/không lưu lịch sử; luôn `close()` trước `open()` khi đổi kênh/nguồn.
- **An toàn dữ liệu:** không nhúng secret/token/credential vào repo hay log; fixtures thay token bằng `STREAM_TOKEN`; URL chỉ nhận `http://`/`https://`.
- **Giữ nguyên:** app id `avstv20001.AnimeVietsubTV`, package `avstv20001`, `required_version="3.0"`, anime flows, sports 2.4.0 contract cũ (test cũ pass hoặc update có lý do), Top Navbar/Home fast-path **0 layout read**.
- **Timezone:** mọi giờ hiển thị GMT+7.
- **Không tuyên bố PASS TV/AVPlay khi chưa test trên TV thật.**

---

## 3. Baseline anchors (file & điểm neo)

| File | Vai trò |
|---|---|
| `app/js/config.js` | `WGT_CONFIG.sports` (brand, refreshMs, cacheTtl, `leagues` 2 giải, `sources` Keovip); `keys` đã có `CH_UP: 427`, `CH_DOWN: 428`; `tizenKeyNames` có `ChannelUp/ChannelDown` |
| `app/js/sports_parser.js` | `normalizeStatus`, `leagueIdForRawLeague`, `buildMatch`, `parseSchedule`, `parseDetail` |
| `app/js/sports_api.js` | `fetchSchedule(leagueId, cb)`, `fetchDetail(matchId, cb)`, cache TTL, dedupe, failover Keovip, stale |
| `app/js/sports_views.js` | `renderSportsHub`, `renderSportsMatch`, loading/error; `clearNode` reset `#nf-main` class + `releaseHomeNav()` |
| `app/js/app.js` | routes `sports`, `sportsMatch`, `sportsTimer`/`sportsAbort`/`sportsReqToken`, `pollSportsRoute`, `openSportsMatch`, `launchSportsStream`, `bindRailAndModal.routesMap` |
| `app/js/player.js` | `liveMode`, `liveRetryCount`, `handleLiveStreamFailure`, `showLiveFailure`, `applyLiveUi`, `liveMeta`, OSD, drawer `Chọn BLV` |
| `app/js/remote.js` | spatial nav `.nf-focusable`, `clearHomeGrid`, `restoreFocusState`, D-pad; live key handling gọi `WGT_PLAYER` |
| `app/index.html` | Top Navbar `#nf-rail-menu` (8 nút + SVG), script tags cuối file |
| `scripts/verify.js` | 24 suite assert-based; tests sports `testSportsParserV240`, `testSportsApiV240`, `testSportsViewsV240`, `testSportsRoutesV240`, `testLivePlayerModeV240`, `testLivePlayerReconnectV240` |
| `scripts/fixtures/sports/` | payload Keovip sanitize |
| `app/css/app.css` | ~2972 dòng; sports từ ~2266; compact 720p `@media (max-width:1499px),(max-height:849px)` |
| `app/js/views.js` | Netflix UI nền; settings; `clearNode`/class handling |

---

## 4. Data contract bổ sung

### 4.1. Sports v2
```js
// Match (tương thích ngược + thêm trường)
{
  id: 'stt_keovip_23760376',
  sourceId: 'keovip' | 'socolive',
  sport: 'football' | 'basketball' | 'tennis' | 'volleyball' | 'fighting' | 'amfootball' | 'hockey' | 'other',
  leagueId: 'nba' | 'epl' | 'laliga' | 'serie-a' | 'bundesliga' | 'v-league' | 'europa-conference-league' | ...,
  leagueName: 'NBA' | 'Ngoại hạng Anh' | ...,
  home: { name, short, logo }, away: { name, short, logo },
  startTimeMs, status, minute, score,
  streams: [{ id, label, url, format: 'hls', quality: 'FHD'|'HD'|'SD', isVi }],
  sportLabel: 'Bóng rổ' | 'Bóng đá' | ...
}
// Highlight (ScoreBat)
{
  id: 'sb_69eede64541f0', source: 'scorebat',
  title: 'Angers - PSG', competition: 'FRANCE: Ligue 1', leagueKey: 'ligue-1',
  dateIso, dateMs, thumbnail, embedUrl: 'https://www.scorebat.com/embed/v/69eede64541f0/'
}
// VTV Go sports VOD (VIP)
{ id: 'vtv_58oZ', source: 'vtvgo', title, description, definition: 'fhd', durationSec, planIds: ['vtvsport'], requireLogin, thumbnail, availableDate }
```

### 4.2. Live TV
```js
// Channel
{
  id: 'vtvgo:1' | 'tv360:2' | 'hls:htv1' | 'm3u:<hash>',
  name: 'VTV1', shortName: 'VTV1',
  group: 'vtv' | 'local' | 'cable' | 'kids' | 'international' | 'sport',
  groupLabel: 'VTV' | 'Địa phương' | 'Cáp & Giải trí' | 'Thiếu nhi & Quốc tế' | 'Thể thao',
  logo, language: 'vi' | 'en' | 'pl' | 'es' | 'other',
  qualityMax: '4K' | 'FHD' | 'HD' | 'SD',
  sources: [
    { kind: 'vtvgo', channelId: '1', label: 'VTV Go', qualityHint: 'HD' },
    { kind: 'tv360', channelId: '2', label: 'TV360 FHD', qualityHint: 'FHD' },
    { kind: 'hls', url: 'https://...', label: 'TV360 FHD', qualityHint: 'FHD' },
    { kind: 'proxy', path: '/tv360-link?id=2', label: 'TV360 FHD' } // tùy chọn cấu hình proxyBase
  ],
  epgId: '1' | null, tags: ['vtv', 'fhd'], isFavorite: false
}
// EpgNow: { [vtvgoChannelId]: { title, description, startTime, endTime, progressPercent } }
// TvStream resolved: { url, variantUrl?, quality: '4K'|'FHD'|'HD'|'SD', sourceLabel, expiresAtMs? }
```
- `resolveStream(channel, prefQuality, cb)`:
  - `vtvgo` → gọi `POST /live-channel/v21.0/playback/source` mới (token ~4h); chọn mode free, hoặc mode VIP (1080p) nếu đã đăng nhập & gói còn hạn. Cache theo `expire` − 60s.
  - `tv360` → gọi proxy (nếu có `proxyBase`) hoặc bỏ qua (không gọi trực tiếp do 403 origin).
  - `hls` → XHR master (timeout 4s) parse variant theo `RESOLUTION`/`CODECS`, chọn cao nhất ≤ preference (Auto: 1080p nếu TV không 4K, 2160p nếu TV 4K & pref 4k); lỗi master → trả URL gốc cho AVPlay ABR.
- `tv360Link` (dùng trong worker hoặc Node tool): AES-128-ECB key = hex của `SHA1(PASS)` 16 byte đầu; `sq = base64(AES-ECB-PKCS7("id=<id>&type=live&mod=LIVE&t=<unix>&secured=true&drm=3%2C4&price=0&subInfo=3&llc=1&groupChannel=0"))`; gọi `get-link?sq=…&secured=true` với header `Origin: https://tv360.vn`; giải mã `data` → JSON → `urlStreaming`.

---

## 5. UX Flow tổng thể

- **Top Navbar:** thêm tab **Truyền hình** (`data-route="tv"`, icon TV) — 9 tab; compact 720p giảm padding/font, ẩn pill nguồn nếu tràn.
- **Thể thao hub v2:**
  - Header `Siêu Thể Thao` + badge LIVE count + giờ cập nhật; sub `Ngoại hạng Anh, La Liga, Champions League, NBA… • BLV tiếng Việt`.
  - Hàng chip môn: `Tất cả` / `Bóng đá` / `Bóng rổ` / `Khác`; hàng chip giải (cuộn ngang): `Tất cả giải` + các giải có trận trong ngày (EPL, La Liga, Champions League, V-League, NBA…).
  - Dải ngày: `Hôm qua` / `Hôm nay` / `Ngày mai` / `+2…`; mặc định `Hôm nay`.
  - **Live hero** (trận live đầu tiên): scoreboard lớn + phút + tỷ số + `▶ Xem ngay` / `Chi tiết`.
  - Khối `Đang trực tiếp` (thẻ live: LIVE + phút + tỷ số + N BLV), `Sắp diễn ra`, `Kết thúc` (cùng ngày GMT+7).
  - **Xem lại / Highlights** (`nf-sports-highlights`): horizontal row thẻ highlight ScoreBat (thumbnail 16:9, tiêu đề trận, giải, ngày); focus mở iframe player overlay (`nf-highlight-player`) hoặc trình duyệt; chip lọc giải; thông báo nếu WebView không phát được thì mở ngoài. Nếu user đã đăng nhập VTV Go VIP: thêm row **VTV Go Thể Thao** (full trận/highlights LaLiga, Ligue 1 1080p).
- **Trang trận v2:** scoreboard + meta giải/môn + trạng thái; tự poll 30s khi live/sắp đá; danh sách BLV có chip `FHD/HD` + `Tiếng Việt`; CTA `▶ Xem trực tiếp`; nút `🔔 Nhắc tôi`; nút `Xem lại / Highlights` (tìm clip ScoreBat theo tên đội; nếu có VTV Go VIP mở VOD). Thông báo rõ khi trận chưa có luồng.
- **Truyền hình hub:**
  - Header `Truyền hình` + sub `VTV • Địa phương • Cáp & Giải trí • Thiếu nhi & Quốc tế`; dòng "Đang phát" (VTV1/VTV3/VTV6… từ EPG: logo, tên chương trình, progress).
  - Chip nhóm: `Tất cả` / `VTV` / `Địa phương` / `Cáp & Giải trí` / `Thiếu nhi & Quốc tế` / `Thể thao`.
  - Hàng `Kênh yêu thích` (nếu có) + lưới kênh: logo 16:9 nền tối, tên kênh, badge `4K`/`FHD`/`HD`, chấm LIVE nếu có EPG; focus ring trắng.
  - Channel page: logo + tên + nhóm + EPG đang phát (progress) + danh sách nguồn (`VTV Go • HD 720p`, `TV360 • FHD 1080p`, …) + `▶ Xem trực tiếp` + `★ Yêu thích`.
  - Cài đặt thêm: `Chất lượng kênh TV` (Tự động / Ưu tiên FHD / 720p / 4K nếu TV hỗ trợ), `Nguồn M3U tùy chỉnh`, `Proxy TV360` (tùy chọn), `Đăng nhập VTV Go VIP` (tùy chọn).
- **TV player:** OSD trên (logo + tên kênh + `TRỰC TIẾP` + badge chất lượng), dưới (EPG đang phát + tiến độ); nút `Danh sách kênh` (drawer chuyển kênh), CH+/CH- chuyển kênh trước/sau có toast; lỗi → reconnect 3 lần → refresh token/đổi nguồn; Back về channel page giữ focus.

---

## 6. Review Focus (ca dễ vỡ — mỗi dòng phải có test)

1. **Race đổi môn/giải/ngày liên tục:** response cũ về muộn ghi đè tab mới → abort + token phiên (`sportsReqToken`).
2. **Token VTV Go hết hạn (~4h):** luôn gọi lại `playback/source` trước phát/reconnect; không cache quá `expire`; test mode VIP 1080p fallback 720p.
3. **Stream Keovip 403/404 trước giờ bóng lăn:** phải re-fetch detail 1 lần trước khi báo lỗi; auto-refresh danh sách BLV nếu rỗng.
4. **Channel switch AVPlay:** `close()` xong mới `open()`; CH+/CH- nhanh không rò timer/request.
5. **EPG timezone/lệch phút:** ISO UTC → GMT+7; `progressPercent` clamp 0–100; EPG lỗi không làm hỏng lưới kênh.
6. **M3U parser:** tên có dấu phẩy, attribute có/không ngoặc kép, `group-title`, BOM, CRLF, URL tương đối, dòng rác; giới hạn 400 kênh; chỉ nhận http/https.
7. **HTTP stream trên Tizen:** nhiều nguồn FHD/Disney là `http://` → xác nhận AVPlay/Tizen widget cho phép; ưu tiên HTTPS nếu bị chặn.
8. **9 tab Top Navbar ở 1280×720:** không tràn ngang (`scrollWidth === clientWidth`); đếm SVG 8 → 9.
9. **Home fast-path 0 layout read** giữ nguyên.
10. **Highlight iframe:** CSP/`allow-navigation` trong `config.xml`; nếu WebView không phát iframe → fallback mở trình duyệt, không treo UI.
11. **TV360 proxy/AES:** key & params đúng; 403 origin xử lý rõ; không log token; URL `urlStreaming` có hạn (~6h) → cache ngắn, refresh khi lỗi.
12. **Version consistency:** `package.json`, `app/config.xml`, `app/js/config.js`, `scripts/verify.js` đồng bộ từng pha.

---

## 7. PHA 1 — Nâng cấp Siêu Thể Thao + Xem lại → **v2.5.0**

### Task 1.1: Khảo sát bổ sung & fixtures
**Files:** Create `scripts/fixtures/sports/keovip_all_multi_20261219.json` (rút gọn ~20 trận đại diện EPL, La Liga, Conference League, Serie A, Bundesliga, V-League, NBA, CBA, NFL, NHL, EuroLeague, volleyball, MMA, tennis), `keovip_detail_nba.json` (URL stream thay `STREAM_TOKEN`), `socolive_rooms.json` (3 phòng, không token), `scorebat_highlights.json` (5–10 item thật, bỏ utm), `vtvgo_sports_vod_fixture.json` (2 item paid).
- [ ] Lưu fixtures sanitize từ dữ liệu thật trong `/data/data/com.termux/files/usr/tmp/` (`keo_all_today.json`, `keo_nba_detail.json`, `soco_rooms.txt`, `sb.json`, `vtvgo_laliga_highlights.json`, `vtv_vod_detail_58oZ.json`).
- [ ] Ghi rõ `type` raw + quy tắc suy `sport` từ `league.title`.

### Task 1.2: Task TV Tizen (không chặn code, chặn release)
- [ ] Trên TV: mở v2.4.0 xác nhận XHR `live-api.keovip88.net` + AVPlay `.m3u8` (ghi `State.md`).
- [ ] Trên TV: thử 1 URL HLS VTV Go 720p + 1 URL TV360/freem3u 1080p + 1 URL Disney 1080p (nếu HTTP bị chặn → danh sách HTTPS-only).

### Task 1.3: Config sports v2 + bump 2.5.0
**Files:** `app/js/config.js`, `app/config.xml`, `package.json`, `scripts/verify.js`
- [ ] `WGT_CONFIG.sports.version = 2`; `sports.sports` map nhãn môn (`football: 'Bóng đá'`, `basketball: 'Bóng rổ'`, `fighting: 'Võ thuật'`, `tennis: 'Tennis'`, `volleyball: 'Bóng chuyền'`, `amfootball: 'Bóng bầu dục'`, `hockey: 'Khúc côn cầu'`, `other: 'Khác'`); `defaultSport: 'all'`; `maxLeagues: 30`; giữ `leagues` cũ & `sources`; thêm `sourcesJsonp` (Socolive `https://json.vnres.co`), `detailPollMs: 30000`, `reminderLeadMin: 15`; `highlights: { scorebatUrl: 'https://www.scorebat.com/video-api/v3/', ttlMs: 600000, max: 50 }`; `vtvgoVodNodes: { laligaFull: '532641', laligaHighlights: '533519', ligue1Highlights: '532138' }`.
- [ ] Bump `2.5.0` đồng bộ 4 file; cập nhật assert version; `npm test`.

### Task 1.4: `sports_parser.js` đa môn/đa giải
**Files:** `app/js/sports_parser.js`, `scripts/verify.js`
- [ ] `slugifyLeague(title, code)` + `sportForRaw(raw)` + `leagueDisplayName` fallback title gốc; giữ `leagueIdForRawLeague` trả `epl`/`laliga` cũ.
- [ ] `parseSchedule` trả thêm `leagues: [{id,name,sport,count}]`, `sports: [{id,label,count}]`, `days: [{key,label,count}]` (giữ `{items, stale, fetchedAt}`); không lọc chỉ epl/laliga khi `options.allSports !== false`.
- [ ] `parseDetail` nhận detail mọi môn; map `blv[]` → `streams[]` (format hls, quality `FHD` nếu URL chứa 1080/fhd).
- [ ] `parseSocoliveRooms(text)` (strip JSONP → rooms → match live tối giản, `stream.hdM3u8`).
- [ ] `parseScorebatHighlights(json)`: trích `id` từ embed iframe `src`, `embedUrl`, `leagueKey` từ competition, lọc chỉ https; `matchHighlightsFor(highlights, homeName, awayName)` fuzzy so khớp tên đội.
- [ ] `parseVtvgoSportsVod(json)` → item có `planIds`, `definition`, `requireLogin`.
- [ ] Tests `testSportsV250Parser`: fixture ≥12 trận → đúng sport/leagueId/slug; EPL/La Liga giữ id cũ; sort GMT+7; ngày 00:00–05:00 không lệch; Socolive; ScoreBat; VTV Go VOD.

### Task 1.5: `sports_api.js` v2
**Files:** `app/js/sports_api.js`, `scripts/verify.js`
- [ ] `fetchSchedule(optsOrLeagueId, cb)` tương thích ngược; thêm `fetchAll(cb)` (gộp live.json + all.json, normalize đa môn, cache key `all`).
- [ ] `fetchDetail(matchId, cb, opts)` + `forceRefresh`.
- [ ] `fetchSocoliveLive(cb)` JSONP `<script>` (timeout 8s, cleanup).
- [ ] `markStreamFailed(url)` / `isStreamFailed(url)` (cooldown 15s).
- [ ] `fetchHighlights(cb, opts)` (ScoreBat, TTL 10 phút, cache localStorage, abort, timeout 8s, stale fallback).
- [ ] `fetchVtvgoSportsVod(cb, opts)` (3 node ids, list-vod, timeout 8s; lỗi → bỏ qua không chặn hub).
- [ ] Tests `testSportsV250Api`: dedupe live+all, abort, stale, JSONP, forceRefresh, highlights cached/timeout, VTV VOD.

### Task 1.6: `sports_views.js` Hub v2 + Xem lại + CSS
**Files:** `app/js/sports_views.js`, `app/css/app.css`, `scripts/verify.js`
- [ ] `renderSportsHub(data, state, handlers)` nhận state `{ activeSport, activeLeague, activeDay, nowMs, highlights, highlightsState, vtvVod, focusKey }`; handlers thêm `onSelectSport`, `onSelectLeague`, `onSelectDay`, `onOpenHighlight`, `onOpenVtvVod`.
- [ ] Header mới + badge LIVE; chip môn/giải/ngày (`nf-focusable`, `data-sports-sport|league|day`), chip active có style rõ.
- [ ] Live hero (`nf-sports-hero`): trận live đầu tiên; crest, tên đội, tỷ số, phút, CTA `▶ Xem ngay` (`#nf-sports-hero-watch`) + `Chi tiết`; ẩn nếu không có live.
- [ ] Card giữ class cũ (`nf-sports-card`, `nf-sports-live-badge`, `nf-sports-blv-pill`, `nf-sports-score`, `nf-sports-crest-fallback`), thêm `data-sport`, `data-league`.
- [ ] Sections live/upcoming/finished (finished cùng ngày GMT+7); empty text rõ.
- [ ] **Highlights row** (`nf-sports-highlights`): thẻ `nf-hl-card` (thumb, tiêu đề, giải, ngày, badge `▶ Xem lại`), loading/empty/error; chip lọc giải highlight; `data-hl-id`; focus ring trắng.
- [ ] Row **VTV Go Thể Thao** (chỉ khi có dữ liệu VOD): thẻ `nf-vod-card` badge `FHD` + `VIP` (`vtvsport`); bấm → mở VOD (nếu chưa đăng nhập → thông báo VIP).
- [ ] CSS mới 1080p + compact 720p, Chromium 47-safe, transition chỉ opacity/transform; giữ skeleton/spinner/error.
- [ ] Tests `testSportsV250Views`: chip/section/hero/filter; card thiếu logo; highlights row; VOD row; focus selectors.

### Task 1.7: Trang trận v2 + highlight overlay + CSS
**Files:** `app/js/sports_views.js`, `app/css/app.css`, `scripts/verify.js`
- [ ] Thêm badge môn/giải (`nf-match-sport`, `nf-match-league`), round nếu có; giữ `nf-match-scoreboard`, `nf-match-back`, `nf-stream-item`, `nf-stream-quality`, `nf-match-play`, `nf-match-retry`.
- [ ] Chip chất lượng stream (`FHD`/`HD`) + `Tiếng Việt`; nút `🔔 Nhắc tôi` (`#nf-match-remind`) đổi `Đã nhắc`.
- [ ] Nút/khu `Xem lại / Highlights` (`#nf-match-highlights`): list clip ScoreBat khớp tên 2 đội; nếu không có → ẩn; nếu có VOD VTV VIP → nút mở VOD.
- [ ] `renderHighlightOverlay(hl, onClose)`: overlay iframe `embedUrl` (sandbox/allowfullscreen), nút Đóng; lỗi tải → nút `Mở trong trình duyệt` (nếu có API) và thông báo; focus trap D-pad.
- [ ] Live update: score/minute update không reset danh sách BLV/focus; stream rỗng → `Chưa có luồng BLV, thử lại sau` + `Thử lại`.
- [ ] Tests: badge, remind toggle, quality chip, dynamic update, highlight list + overlay, escape/close.

### Task 1.8: Routes + polling + highlights state + reminder
**Files:** `app/js/app.js`, `scripts/verify.js`
- [ ] Route `sports` giữ state `{sport:'all', league:'all', day:'today'}`; `loadSportsRoute` gọi `fetchAll` (fallback Socolive khi lỗi) + `fetchHighlights` + `fetchVtvgoSportsVod` (không chặn nhau); filter ở view/state, không fetch lại theo chip.
- [ ] Poll 30s khi `!document.hidden` và không ở player; giữ focus theo `data-*`.
- [ ] `checkSportsReminders()`: localStorage `avswgt_v2_sports_reminders`, trận chuyển live → toast (không tự mở player).
- [ ] Route `sportsMatch`: poll detail 30s khi scheduled (trong 30 phút trước giờ) hoặc live/halftime; cập nhật score/status/streams không reset focus; dừng khi rời/ẩn.
- [ ] `launchSportsStream`: stream chọn + `forceRefresh` khi lỗi; `liveMeta` mở rộng `{scoreText, minute, round, sportLabel, onRefreshStream}`.
- [ ] Highlight overlay state + open/close; VOD open handler (chưa login → toast `Cần đăng nhập VTV Go VIP`).
- [ ] Tests `testSportsV250Routes`: đổi chip giữ data; poll 30s; detail poll; reminder toast; abort khi rời; highlight overlay mở/đóng.

### Task 1.9: Player live mode v2
**Files:** `app/js/player.js`, `app/js/remote.js`, `scripts/verify.js`
- [ ] OSD dòng phụ `LIVE 67' • 2-1` (nếu có `liveMeta.scoreText`/`minute`).
- [ ] `handleLiveStreamFailure`: trước retry lần 2 gọi `onRefreshStream` 1 lần; nếu URL mới khác cũ → thử luôn; giữ 3 retry + failure UI `Thử lại` / `Đổi BLV`.
- [ ] Giữ hành vi live không seek/resume/Next; CH_UP/CH_DOWN không đổi ở sports.
- [ ] Tests `testLivePlayerModeV250` / `testLivePlayerReconnectV250`.

### Task 1.10: QA + Build/Sign v2.5.0 + preview
- [ ] `npm test` toàn bộ PASS (24 suite cũ + suite mới); ES5 lint + CSS 47 check.
- [ ] Bump version `2.5.0`; build + sign; copy WGT sang `Download/`; cập nhật `README.md`, `State.md`.
- [ ] Preview `headless_shell`: Sports hub (live hero + chips + highlights row, 1080p + 720p), Match page, highlight overlay.
- [ ] Checklist TV thật (ghi rõ PASS/chưa đo): đa môn hiển thị; chip lọc D-pad; live hero xem ngay; OSD tỷ số; highlight iframe phát được; Back giữ focus.

---

## 8. PHA 2 — Truyền hình (VTV, cáp, Disney) + FHD/UHD + Ổn định → **v2.6.0**

### Task 2.1: Fixtures & catalog chốt
**Files:** Create `scripts/fixtures/tv/vtvgo_channels.json`, `vtvgo_epg.json`, `vtvgo_playback_vtv1.json`, `m3u_sample.m3u`, `scorebat_highlights.json` (đã có), `tv_sources_report.md`.
- [ ] Lưu payload VTV Go thật đã sanitize (`vtvgo_channels.json`, `vtvgo_home.json`, `vtvgo_now.json`, `vtv1_source.json` thay token).
- [ ] Tạo M3U mẫu: VTV Go (`vtvgo`), TV360 FHD (HTV1, ON Movies…), SCTV, Disney PL/LA/Intl/Jr, Cartoon Network/Boomerang; ghi host, chất lượng, HTTP/HTTPS.
- [ ] **TV360 adapter (Node tool, dùng chung):** viết `tools/tv360_link.js` (AES-128-ECB bằng `crypto` Node) để lấy/kiểm tra URL stream; ghi rõ 403 origin → chỉ dùng qua proxy hoặc server-side. (Kèm worker mẫu `tools/tv360_worker.js` ~40 dòng cho Cloudflare Worker: nhận `?id=`, gọi get-link với Origin `https://tv360.vn`, trả JSON `{url}` — user tự deploy nếu muốn TV360 FHD miễn phí.)

### Task 2.2: `tv_parser.js` (thuần, không DOM/XHR)
**Files:** Create `app/js/tv_parser.js`, `scripts/verify.js`
- [ ] `parseM3u(text)` → `{channels}`: attrs `tvg-id/tvg-logo/group-title/tvg-chno`, tên sau dấu phẩy cuối, bỏ comment/rác, URL tương đối, chỉ http/https, dedupe, giới hạn 400.
- [ ] `normalizeVtvgoChannel(raw)` + `parseVtvgoCatalogs(json)`: map group: "Kênh VTV" → `vtv`, "Kênh thiết yếu và địa phương" → `local`, "Chuỗi nội dung VTVgo" → `cable`/FAST, bỏ Radio/kênh `enabled:false`.
- [ ] `parseVtvgoEpg(json)` → `{[id]: {title, description, startTime, endTime, progressPercent}}`; clamp progress.
- [ ] `parseMasterPlaylist(text, baseUrl)` → `{variants: [{bandwidth,width,height,codecs,url}], mediaSequence, encrypted}`; `qualityLabel(width,height)` (`4K` ≥2160 / `FHD` ≥1920 / `HD` ≥1280 / `SD`); `pickBestVariant(variants, pref, deviceSupports4k)` (Auto ưu tiên ≤1080p; 4K chỉ khi pref 4k + device + có variant; tránh HEVC nếu không hỗ trợ).
- [ ] `resolveUrl(relative, base)`.
- [ ] `parseVtvgoPlayback(json)` → `{sources:[{url,quality,label,isVip}], expireSec, channelId, channelName}`: chọn mode free trước; nếu `opts.vip` chọn mode 1080p; fallback mode có source.
- [ ] `parseTv360Payload(json)` (JSON `{urlStreaming}` từ proxy/tool) → `{url, quality?}`; `parseVtvgoVodDetail(json)` → guard `planIds`/`requireLogin`.
- [ ] Tests `testTvParserV260`: M3U edge cases; VTV Go catalog/EPG/playback; master variant 480/720/1080/2160 + HEVC; TV360 payload; VOD guard.

### Task 2.3: `tv_api.js` (XHR + JSONP + cache + abort)
**Files:** Create `app/js/tv_api.js`, `scripts/verify.js`
- [ ] `fetchVtvgoCatalog(cb)` (TTL 6h, cache localStorage), `fetchVtvgoEpg(cb)` (TTL 60s), `fetchVtvgoSource(channelId, cb, opts)` (POST JSON `{"channelId": id}`, TTL theo `expire-60s`, `forceRefresh`, `vip` tùy chọn).
- [ ] `resolveHlsStream(url, cb, opts)` (XHR master, timeout 4s, TTL 10 phút → `{variantUrl, quality}`, lỗi → URL gốc).
- [ ] `fetchTv360Source(channelId, cb, opts)`: gọi `proxyBase + '/tv360-link?id=' + channelId` (chỉ khi user cấu hình proxyBase); lỗi → trả lỗi rõ, không chặn nguồn khác.
- [ ] `fetchCustomM3u(url, cb)` (XHR GET text, timeout 10s, abort; báo lỗi CORS/timeout).
- [ ] `getCatalog(cb)` = merge catalog curated (`tv_catalog.js`) + custom M3U + VTV Go động; dedupe; sort group/order.
- [ ] Health cooldown cho nguồn HLS (fail 2 lần → ưu tiên nguồn kế trong 60s); `clearCache()`.
- [ ] Tests `testTvApiV260`: mock XHR catalog/EPG/playback/master/custom; abort; dedupe; fallback; token expiry refresh; proxy TV360.

### Task 2.4: `tv_catalog.js` — catalog kênh tĩnh
**Files:** Create `app/js/tv_catalog.js` (`WGT_TV_CATALOG`), `scripts/verify.js`
- [ ] **Nhóm `vtv`:** VTV1–VTV10, VTV5 Tây Nam Bộ, VTV5 Tây Nguyên, Vietnam Today — nguồn `vtvgo` (channelId 1..163), `epgId`, `qualityHint: 'HD'`, tags `['vtv']`; bổ sung nguồn `tv360` (channelId) cho VTV1… với `qualityHint: 'FHD'` (chỉ phát khi có proxy hoặc VIP? TV360 free 1080p qua proxy).
- [ ] **Nhóm `local`:** 38 kênh địa phương VTV Go + nguồn FHD TV360/direct cho kênh trùng (Đồng Nai 1/2, An Ninh, Quảng Nam, Vĩnh Long 1/5, HiTV, YouTV…).
- [ ] **Nhóm `cable`:** HTV1–5, HTV9, HTVC Plus/Pure/Travel, ON 14 kênh (TV360 1080p), SCTV2–20 720p, 8 FAST.
- [ ] **Nhóm `kids`:** Disney Channel (PL FHD, LA North FHD, EMEA/Czech/Hungary/Romania SD, Mexico/Center), Disney International HD (India FHD), Disney Jr (LA ×3 FHD, Czech/Romania), Disney XD PL; Cartoon Network UK/LA FHD/Asia, Boomerang UK FHD, Cartoonito, CBeebies, BabyTV, Da Vinci Asia VN FHD; tags `['disney']`, language, quốc gia trong tên.
- [ ] **Nhóm `sport`:** ON Golf FHD, Outdoor Channel VN FHD.
- [ ] Fallback logo chữ cái (onerror), không innerHTML.
- [ ] Tests `testTvCatalogV260`: id duy nhất, name, group hợp lệ, ≥1 source, số kênh mỗi nhóm, không URL rỗng, Disney có tag.

### Task 2.5: Tool health-check nguồn TV
**Files:** Create `tools/check_tv_sources.js`, update `README.md`
- [ ] Đọc `app/js/tv_catalog.js` bằng VM/regex; probe song song (limit 8, timeout 10s) từng source HLS: HTTP 200, `#EXTM3U`, RESOLUTION max; với `vtvgo` gọi `playback/source` kiểm mode free + profile max; với `tv360` dùng `tools/tv360_link.js` kiểm nếu gọi được.
- [ ] Xuất bảng PASS/FAIL + chất lượng ra `docs/sports/TV_SOURCE_HEALTH.md` (hoặc `--json`).
- [ ] Chạy thật trước build/sign mỗi bản.

### Task 2.6: Top Navbar 9 tab + route `tv`/`tvChannel`
**Files:** `app/index.html`, `app/js/app.js`, `app/js/remote.js`, `app/js/views.js`, `scripts/verify.js`, `app/css/app.css`
- [ ] Thêm nút `#rail-tv` (`data-route="tv"`, SVG icon TV) vào `#nf-rail-menu` (sau Thể Thao, trước Cài đặt); label `Truyền hình` (compact 720p dùng `TV` nếu tràn — đo thực tế).
- [ ] Load script `tv_catalog.js`, `tv_parser.js`, `tv_api.js`, `tv_views.js` trước `app.js`; test đếm SVG 8 → 9 + script order.
- [ ] `routesMap` thêm `tv: renderTvRoute`, `tvChannel: renderTvChannelRoute`; clear timer/abort khi rời/ẩn.
- [ ] CSS Top Navbar compact cho 9 tab (đo `scrollWidth === clientWidth` ở 1280/1920); ẩn pill nguồn nếu cần.
- [ ] TV hub poll EPG 60s khi mở route & `!document.hidden` & không ở player.
- [ ] Tests: routes tv/tvChannel render/abort/focus restore; nav 9 nút; compact không tràn.

### Task 2.7: `tv_views.js` — Hub Truyền hình + Channel page
**Files:** Create `app/js/tv_views.js`, `app/css/app.css`, `scripts/verify.js`
- [ ] `renderTvHub(data, state, handlers)`: header `Truyền hình` + sub; chip nhóm (`data-tv-group`); strip `Đang phát` (VTV1/VTV3/VTV6/VTV8 + progress bar scaleX + LIVE dot); row `Kênh yêu thích`; lưới kênh (`nf-tv-card`, logo 16:9, tên, badge `4K`/`FHD`/`HD`, chip nhóm, focus trắng, `data-channel-id`, `data-focus-row/col`); empty/loading/error/stale; `releaseHomeNav()` + reset class.
- [ ] `renderTvChannelPage(channel, epgNow, state, handlers)`: logo lớn, tên, nhóm, language, EPG đang phát (title + progress + giờ GMT+7), danh sách nguồn (label + qualityHint, chọn được), CTA `▶ Xem trực tiếp` (`#nf-tv-play`), `★ Yêu thích` (`#nf-tv-fav`), `← Quay lại`.
- [ ] CSS 1080p + compact 720p, Chromium 47-safe, focus selectors `#nf-main .nf-tv-chip-active, #nf-main .nf-tv-card, #nf-main .nf-tv-play`.
- [ ] Tests `testTvViewsV260`: hub + EPG, chip lọc nhóm, badge, favorites, channel page, thiếu logo fallback.

### Task 2.8: Cài đặt TV + custom M3U + favorites + VIP
**Files:** `app/js/views.js` (settings), `app/js/storage.js`, `app/js/config.js`, `app/js/app.js`, `scripts/verify.js`
- [ ] `WGT_STORAGE`: `tvFavorites`, `tvQualityPref` (`auto`|`fhd`|`720`|`4k`), `tvCustomM3u`, `tvCustomChannels`, `tvProxyBase` (tùy chọn), `tvVtvgoSession` (token VIP nếu có — không log); keys `avswgt_v2_tv_*`; migrate an toàn.
- [ ] Settings: mục `Truyền hình`: chất lượng (Tự động / Ưu tiên FHD / 720p / 4K nếu TV hỗ trợ), `Nguồn M3U tùy chỉnh` (IME helper, lưu URL, nút `Tải lại danh sách`, lỗi CORS/timeout rõ), `Proxy TV360` (URL worker — tùy chọn), `Đăng nhập VTV Go VIP` (điện thoại/mật khẩu hoặc token — lưu localStorage, có `Đăng xuất`; không ghi vào log/transcript).
- [ ] Favorites toggle trên channel page + hub; sắp xếp favorites lên đầu.
- [ ] VIP flow: gọi API auth VTV Go (khảo sát thêm ở Task 2.10; nếu API phức tạp/OTP → cho nhập token thủ công hoặc bỏ qua, ghi rõ).
- [ ] Tests: storage keys/migration, favorite toggle, quality pref, custom M3U validate URL + merge + lỗi, proxyBase, VIP session guard, không log token (grep).

### Task 2.9: TV player (live mode mở rộng)
**Files:** `app/js/player.js`, `app/js/remote.js`, `app/js/app.js`, `scripts/verify.js`
- [ ] `WGT_PLAYER.openTvChannel({channel, source, epgNow, channelList, index, onSwitch, onFailRefresh})`: `liveMode=true`, `liveKind='tv'`.
- [ ] OSD: top `logo + tên kênh + TRỰC TIẾP + badge chất lượng`, bottom `Đang phát: <EPG title>`; ẩn scrubber/Next/Skip Intro; nút `Danh sách kênh` mở drawer chuyển kênh (tái dùng pattern `Chọn BLV`).
- [ ] CH_UP/CH_DOWN (427/428): chuyển kênh kế/trước, OSD toast 2s, `close()` rồi `open()` sạch, debounce khi bấm nhanh.
- [ ] Failover: reconnect 3 lần (1.5s/3s) → `onFailRefresh` (VTV Go re-fetch token; TV360 qua proxy; HLS chuyển nguồn kế trong `channel.sources`) → vẫn lỗi hiện `Thử lại` + `Đổi nguồn` (drawer nguồn).
- [ ] Không lưu lịch sử/resume; Back về channel page giữ focus.
- [ ] Tests `testTvPlayerV260`: OSD fields, CH+/CH- wrap-around, switch close-before-open, retry/reconnect, failover source, no seek/no history, back cleanup.

### Task 2.10: VTV FHD (VIP + TV360 proxy) & 4K detect
**Files:** `app/js/tv_api.js`, `app/js/tv_parser.js`, `app/js/player.js`, `tools/tv360_worker.js`, `scripts/verify.js`
- [ ] Khảo sát API login VTV Go (auth/token, OTP) — nếu khả thi: `tv_api.loginVtvgo(...)`; nếu OTP phức tạp: nhập token thủ công từ trình duyệt (hướng dẫn rõ), không lưu mật khẩu.
- [ ] Với VIP: `fetchVtvgoSource(id, {vip:true})` chọn mode 1080p (`isVip:1`); nếu token hết hạn/401 → fallback 720p + thông báo.
- [ ] `deviceSupports4k()`: heuristic từ `webapis.systeminfo`/`getAVPlayVersion`/model (ghi rõ chưa đo TV thật); pref `4k` chỉ chọn variant 2160p khi TV hỗ trợ + nguồn có; ngược lại fallback 1080p; badge `4K`/`FHD` đúng.
- [ ] `tools/tv360_worker.js`: Cloudflare Worker mẫu (nhận `id`, gọi get-link với Origin `https://tv360.vn`, trả `{url}`; CORS `*`; validate id số) + README hướng dẫn deploy 3 bước. Không nhúng key bí mật nào khác; key TV360 là public env trong JS của họ.
- [ ] Tests: variant 2160p/HEVC + fallback; VIP 1080p/fallback 720p; proxy URL builder; worker logic (Node test tách hàm thuần).

### Task 2.11: QA + Build/Sign v2.6.0 + preview + TV checklist
- [ ] `npm test` toàn bộ PASS (suite cũ + TV suites); ES5 lint + CSS 47.
- [ ] Bump `2.6.0`; build + sign; copy Download; cập nhật `README.md`, `State.md`.
- [ ] Preview `headless_shell`: TV hub (1080p + 720p), channel page, settings TV, 9 tab navbar 1280 không tràn.
- [ ] Checklist TV Tizen thật: VTV1–VTV10 720p; TV360 FHD (nếu proxy) hoặc VTV Go VIP 1080p; HTV1/ON Movies 1080p; Disney 1080p; EPG đúng giờ; CH+/CH-; reconnect; đổi nguồn; Back/focus; không rò timer.
- [ ] Chạy `tools/check_tv_sources.js` → `docs/sports/TV_SOURCE_HEALTH.md`.

---

## 9. Thứ tự thực thi & ước lượng

| Pha | Nội dung | Version | Tasks | Điều kiện xong |
|---|---|---|---|---|
| **1** | Thể thao đa môn/đa giải + lọc + live hero + poll/refresh + OSD tỷ số + nhắc trận + **Xem lại (ScoreBat + VTV Go VOD)** | **2.5.0** | 1.1–1.10 (~10) | Tests cũ + suite sports mới PASS; build/sign; preview; checklist TV ghi nhận |
| **2** | Truyền hình: 9 tab, VTV/địa phương/cáp/Disney, EPG, yêu thích, CH+/CH-, M3U tùy chỉnh, **FHD (TV360 proxy + VTV Go VIP)**, 4K detect, TV player, health tool | **2.6.0** | 2.1–2.11 (~11) | Tests TV PASS; 9 tab không tràn; build/sign; preview; checklist TV |

---

## 10. Rủi ro & phương án lùi

- **Nguồn IPTV public đổi/xoá:** catalog tĩnh + health tool + nhiều source/kênh + custom M3U.
- **VTV Go token ~4h / 401:** luôn re-fetch `playback/source` trước phát/reconnect; 401 `LOGIN_REQUIRED` (SCTV15/FTV) → báo rõ cần đăng nhập.
- **TV360 403 Origin:** chỉ dùng qua proxy (worker mẫu) hoặc bỏ; không cố gọi trực tiếp từ Tizen. Proxy chết → fallback VTV Go 720p/VIP.
- **HTTP stream trên Tizen:** nhiều nguồn FHD/Disney là HTTP → test TV (Task 1.2); nếu bị chặn → ưu tiên HTTPS.
- **ScoreBat iframe trong WebView Tizen:** chưa test; fallback mở trình duyệt; nếu iframe không dùng được → hiển thị danh sách highlight + nút mở ngoài (không chặn phần còn lại).
- **VTV Go VOD VIP:** playback endpoint VOD chưa xác định (chỉ live-session + playback/source đã đo); nếu không lấy được stream VOD → chỉ hiển thị highlight ScoreBat + link mở VTV Go.
- **Disney feed quốc tế:** không phải Disney VN, phần lớn HTTP, có thể geo-block.
- **4K:** không có nguồn công khai; chỉ detect qua M3U riêng.
- **Tizen/AVPlay chưa test:** mọi kết quả curl/headless chỉ là curl-level.
- **Bản quyền:** stream public trên internet, không ổn định; ghi rõ nguồn + cho phép M3U riêng; không nhúng kho nội dung.

---

## 11. Acceptance Criteria tổng

- **Pha 1 (v2.5.0):** vào Thể Thao thấy trận nhiều môn/giải (không chỉ EPL/La Liga); lọc môn/giải/ngày bằng D-pad; live hero + xem ngay; trang trận tự cập nhật tỷ số, re-fetch stream khi lỗi, nhắc trận; player OSD tỷ số/phút; mục **Xem lại / Highlights** hiển thị clip ScoreBat (mở overlay/mở ngoài) + row VTV Go VOD (badge VIP); toàn bộ test cũ + suite mới PASS; WGT 2.5.0 build/sign OK.
- **Pha 2 (v2.6.0):** Top Navbar tab **Truyền hình**; xem VTV1–VTV10 720p + địa phương + cáp (HTV/ON/SCTV) + Disney/kids 1080p; **VTV FHD 1080p** qua TV360 proxy hoặc VTV Go VIP; EPG hiển thị đúng giờ; CH+/CH-; đổi nguồn khi lỗi; yêu thích + chất lượng + custom M3U + proxy setting; badge 4K khi nguồn 2160p + TV hỗ trợ; health tool chạy thật; 9 tab không tràn 1280×720; WGT 2.6.0 build/sign OK.
