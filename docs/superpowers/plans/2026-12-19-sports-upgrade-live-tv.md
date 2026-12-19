# Nâng cấp Siêu Thể Thao + Truyền hình trực tiếp (VTV, cáp, Disney, FHD/UHD) — Kế hoạch theo Pha

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (A) nâng cấp **Siêu Thể Thao** từ 2 giải cố định thành trung tâm thể thao đa môn/đa giải có live hero, lọc theo môn/giải/ngày, quick-watch, tự làm mới stream/tỷ số, fallback nguồn; (B) thêm mục **Truyền hình** xem trực tiếp **VTV1–VTV10, kênh địa phương, cáp (HTV/HTVC/ON/SCTV), thiếu nhi & quốc tế (Disney Channel/Jr/XD, Cartoon Network, Boomerang…)** ưu tiên **FHD 1080p**, có EPG đang phát, chuyển kênh, yêu thích, nguồn M3U tùy chỉnh; (C) mở khóa **VTV 1080p (VTV Go VIP)** + hỗ trợ **4K/UHD** nếu nguồn có.

**Spec / bằng chứng Pha 0:** `docs/sports/SOURCE_RESEARCH_LIVE_TV.md` (đo 2026-12-19 08:30–09:40 +07). Yêu cầu trực tiếp của user (2026-12-19): *"Nâng cấp phần thể thao, tôi thấy còn chưa tốt, lên plan phase, có làm được các kênh truyền hình, vtv, rồi disney,... Full hd hoặc ultra hd càng tốt"*.

**Hiện trạng nền:** v2.4.0 + giao diện Netflix Top Navbar (commit `682d09f` trên `feat/netflix-ui-topnav`); `npm test` 24/24 PASS; sports hiện có `sports_parser.js` (385 dòng), `sports_api.js` (450 dòng), `sports_views.js` (418 dòng), route `sports`/`sportsMatch`, live mode trong `player.js`.

---

## 0. Kết luận khả thi (từ Pha 0 — đã đo thật)

| Hạng mục | Khả thi | Ghi chú thực đo |
|---|---|---|
| **Thể thao đa môn** | ✅ Ngay | Keovip `all.json` hôm nay: **87 trận / 35+ giải** (NBA 7, Conference League 7, J-League 6, CBA 5, KBL 4, Serie A 4, Bundesliga 2, La Liga 2, V-League 1, NFL/NHL/EuroLeague/MMA/tennis/volleyball…); app đang bỏ qua ~97% vì chỉ lọc `epl`/`laliga`. Detail NBA `fixtures/23760376` có BLV HLS. |
| **VTV (VTV1–VTV10, VTV5 TNB/TN, Vietnam Today) + 38 kênh địa phương + 8 kênh FAST** | ✅ Qua **VTV Go API chính thức** | CORS `*`, không cần login; EPG đang phát 120 kênh; playback HLS token ~4h; free tối đa **720p**, VIP **1080p** cần đăng nhập VTV Go. |
| **FHD 1080p cho cáp/địa phương** | ✅ 36 stream 1080p đo được | TV360/freem3u: HTV1–5, HTV9, HTVC, ON (14 kênh), An Ninh, Đồng Nai, Quảng Nam, Vĩnh Long 5, HiTV, YouTV, Da Vinci…; segment MPEG-TS 0x47, CORS reflect. SCTV2–20: 720p direct. |
| **Disney (Channel/Jr/XD) + kids 1080p** | ✅ Có điều kiện | 15 HLS thật, 1080p: Disney Channel Poland HD, Disney Channel LA North, Disney International HD, Disney Jr LA (3 feed); 576p: EMEA/Czech/Hungary/Romania/XD Poland. Là **feed nước ngoài** (không có Disney VN), phần lớn HTTP. |
| **VTV 1080p FHD** | ⚠️ Cần Phase C | VTV Go trả mode `1080p` (`isVip:1`) nhưng không có source khi chưa login → cần tài khoản VTV Go VIP. |
| **4K/UHD** | ❌ Không có nguồn công khai | Không tìm thấy kênh VN/Disney nào có variant ≥2160p. Sẽ tự nhận diện và hiển thị badge `4K` nếu nguồn/M3U riêng có 2160p (TV 4K + AVPlay HEVC). |

---

## 1. Quyết định cần user chốt trước khi code

1. **Lộ trình version:** Pha A = `2.5.0` (Thể thao), Pha B = `2.6.0` (Truyền hình), Pha C = `2.7.0` (FHD VIP/UHD) — *đề xuất*; hay gộp A+B thành một bản `2.5.0`.
2. **Vị trí Truyền hình:** thêm **tab thứ 9 "Truyền hình"** trên Top Navbar — *đề xuất*; hay gộp chung trong mục Thể Thao (2 tab con Thể thao / Truyền hình).
3. **Phạm vi Thể thao:** mở **toàn bộ môn/giải** Keovip (Bóng đá, Bóng rổ, Khác: tennis/volleyball/MMA/NFL/NHL) — *đề xuất*; hay chỉ bóng đá + thêm Champions League/V-League/Bundesliga/Serie A/NBA.
4. **Disney:** chấp nhận **feed quốc tế 1080p** (Disney Channel Poland/LA/International, Disney Jr LA; tiếng Anh/PL/ES, HTTP, có thể đổi) — *đề xuất có*, ghi rõ quốc gia trên tên kênh.
5. **VTV 1080p:** dùng VTV Go free **720p** ở Pha B; mở 1080p ở Pha C bằng tài khoản VTV Go VIP do user cung cấp — *đề xuất*.
6. **Nguồn M3U tùy chỉnh:** thêm ô nhập URL M3U trong Cài đặt (Pha B) để dùng playlist riêng/4K — *đề xuất có*.

> Nếu user không chốt khác, thực hiện theo các *đề xuất* trên, bắt đầu Pha A.

---

## 2. Global Constraints (kế thừa v2.4.0 + Netflix UI)

- **ES5 strict** mọi file `app/js/*.js`: cấm `const/let`, arrow `=>`, template literal, `class`, `async/await`, `for...of`, `.includes()`, `Array.from()`, `Object.assign`, `?.`, `??` (build fail nếu vi phạm).
- **CSS Chromium 47:** cấm `display:grid`, `var(--*)`, `backdrop-filter`, `gap`, `aspect-ratio`; transition chỉ `opacity`/`transform`.
- **Network:** chỉ `XMLHttpRequest` (trừ JSONP fallback dùng `<script>` cho Socolive), mọi request có handle `{abort}` + timeout, TTL cache, in-flight dedupe, failover nguồn; **không** `innerHTML` dữ liệu nguồn (chỉ `textContent`/`setAttribute`).
- **Playback:** `webapis.avplay` ưu tiên, HTML5 `<video>` fallback; live mode không tua/không resume/không Skip Intro/Next/không lưu lịch sử; luôn `close()` trước `open()` khi đổi kênh/nguồn.
- **An toàn dữ liệu:** không nhúng secret/token/credential vào repo hay log; fixtures thay token bằng `STREAM_TOKEN`; URL chỉ nhận `http://`/`https://`.
- **Giữ nguyên:** app id `avstv20001.AnimeVietsubTV`, package `avstv20001`, `required_version="3.0"`, anime flows, sports 2.4.0 contracts cũ (test cũ pass hoặc update có lý do), Top Navbar/Home fast-path **0 layout read**.
- **Timezone:** mọi giờ hiển thị GMT+7.
- **Không hạ phạm vi:** không tuyên bố PASS TV/AVPlay khi chưa test trên TV thật; ghi rõ phần chưa nghiệm thu.

---

## 3. Baseline anchors (file & điểm neo)

| File | Vai trò |
|---|---|
| `app/js/config.js` | `WGT_CONFIG.sports` (brand, refreshMs, cacheTtl, `leagues` 2 giải, `sources` Keovip mirrors); `keys` đã có `CH_UP: 427`, `CH_DOWN: 428`; `tizenKeyNames` đã khai báo `ChannelUp/ChannelDown` |
| `app/js/sports_parser.js` | `normalizeStatus`, `leagueIdForRawLeague`, `buildMatch`, `parseSchedule`, `parseDetail` — hiện map league theo config 2 giải |
| `app/js/sports_api.js` | `fetchSchedule(leagueId, cb)`, `fetchDetail(matchId, cb)`, cache TTL, dedupe, failover Keovip mirror, stale fallback |
| `app/js/sports_views.js` | `renderSportsHub`, `renderSportsMatch`, loading/error; `clearNode` reset `#nf-main` class + `releaseHomeNav()` |
| `app/js/app.js` | routes `sports`, `sportsMatch`, `sportsTimer`/`sportsAbort`/`sportsReqToken`, `pollSportsRoute`, `openSportsMatch`, `launchSportsStream`, `bindRailAndModal.routesMap` |
| `app/js/player.js` | `liveMode`, `liveRetryCount`, `handleLiveStreamFailure`, `showLiveFailure`, `applyLiveUi`, `liveMeta`, OSD, drawer `Chọn BLV` |
| `app/js/remote.js` | spatial nav tổng quát `.nf-focusable`, `clearHomeGrid`, `restoreFocusState`, D-pad; live key handling gọi `WGT_PLAYER` |
| `app/index.html` | Top Navbar `#nf-rail-menu` (8 nút + SVG), script tags cuối file |
| `scripts/verify.js` | 24 suite assert-based; tests sports `testSportsParserV240`, `testSportsApiV240`, `testSportsViewsV240`, `testSportsRoutesV240`, `testLivePlayerModeV240`, `testLivePlayerReconnectV240` |
| `scripts/fixtures/sports/` | payload Keovip đã sanitize; sẽ thêm fixture multi-sport + VTV Go + M3U + Disney |
| `app/css/app.css` | ~2972 dòng; sports styles từ dòng ~2266; compact 720p `@media (max-width:1499px),(max-height:849px)` |
| `app/js/views.js` | Netflix UI nền; `clearNode`/class handling cho route không phải home |

---

## 4. Data contract bổ sung

### 4.1. Sports v2
```js
// Match (tương thích ngược + thêm trường)
{
  id: 'stt_keovip_23760376',
  sourceId: 'keovip',
  sport: 'football' | 'basketball' | 'tennis' | 'volleyball' | 'fighting' | 'amfootball' | 'hockey' | 'other',
  leagueId: 'nba' | 'epl' | 'laliga' | 'serie-a' | 'bundesliga' | 'v-league' | 'europa-conference-league' | ...,
  leagueName: 'NBA' | 'Ngoại hạng Anh' | ...,
  home: { name, short, logo }, away: { name, short, logo },
  startTimeMs, status, minute, score,
  streams: [{ id, label, url, format: 'hls', quality: 'FHD'|'HD'|'SD', isVi }],
  sportLabel: 'Bóng rổ' | 'Bóng đá' | ...
}
```
- `leagueId` sinh từ slug hoá `league.title`/`league.code` (giữ alias cũ `epl`, `laliga`).
- `sport` suy từ `raw.type` (`football`, `basketball`, ...) + fallback theo tên giải (NBA/CBA/KBL → basketball; NFL → amfootball; NHL → hockey; WPT/tennis → tennis; Volleyball → volleyball; ONE/PFL/Rizin/RAF/LION → fighting).
- `quality` stream đọc từ URL/độ phân giải (`1080`/`fhd` → FHD; `720`/`hd` → HD).

### 4.2. Live TV
```js
// Channel
{
  id: 'vtvgo:1' | 'hls:htv1' | 'm3u:<hash>',
  name: 'VTV1', shortName: 'VTV1',
  group: 'vtv' | 'local' | 'cable' | 'kids' | 'international' | 'sport',
  groupLabel: 'VTV' | 'Địa phương' | 'Cáp & Giải trí' | 'Thiếu nhi & Quốc tế' | 'Thể thao',
  logo: 'https://...', language: 'vi' | 'en' | 'pl' | 'es' | 'other',
  qualityMax: '4K' | 'FHD' | 'HD' | 'SD',
  sources: [
    { kind: 'vtvgo', channelId: '1', label: 'VTV Go', qualityHint: 'HD' },
    { kind: 'hls', url: 'https://.../master.m3u8', label: 'TV360 FHD', qualityHint: 'FHD' }
  ],
  epgId: '1' | null, tags: ['disney', 'fhd'], isFavorite: false
}

// EpgNow
{ [vtvgoChannelId]: { title, description, startTime, endTime, progressPercent } }

// TvStream resolved
{ url: '...', variantUrl?: '...', quality: 'FHD'|'HD'|'SD'|'4K', sourceLabel: 'VTV Go'|'TV360 FHD'|..., expiresAtMs?: 0 }
```
- `resolveStream(channel, prefQuality, cb)`: với `vtvgo` → gọi `POST /playback/source` mới (token ~4h), chọn source mode free; với `hls` → tải master playlist (XHR timeout 4s) parse variant theo `RESOLUTION`/`CODECS`, chọn variant cao nhất ≤ preference (Auto: 1080p nếu TV không phải 4K, 2160p nếu TV 4K & preference 4K); nếu master fetch lỗi → trả URL gốc cho AVPlay ABR.

---

## 5. UX Flow tổng thể

- **Top Navbar:** thêm tab **Truyền hình** (`data-route="tv"`, icon TV) — 9 tab; compact 720p giảm padding/font, ẩn pill nguồn nếu tràn; route `tv`, `tvChannel`.
- **Thể thao hub v2:**
  - Header `Siêu Thể Thao` + badge LIVE count + giờ cập nhật.
  - Hàng chip môn: `Tất cả` / `Bóng đá` / `Bóng rổ` / `Khác`; hàng chip giải (cuộn ngang): `Tất cả giải` + các giải có trận trong ngày (EPL, La Liga, Champions League, V-League, NBA…).
  - Dải ngày: `Hôm qua` / `Hôm nay` / `Ngày mai` / `+2…` (từ dữ liệu `all.json`), mặc định `Hôm nay`.
  - Live hero (trận live đầu tiên): scoreboard lớn + phút + tỷ số + `▶ Xem ngay` / `Chi tiết`.
  - Khối `Đang trực tiếp` (thẻ live: LIVE + phút + tỷ số + N BLV, nút xem nhanh), `Sắp diễn ra` (giờ HH:mm, crest, BLV pill nếu biết), `Kết thúc` (chỉ cùng ngày GMT+7).
  - Empty/loading/error/stale như cũ; scale 1080p/720p; focus ring trắng.
- **Trang trận v2:** scoreboard + meta giải/môn + trạng thái; tự poll 30s khi live/sắp đá (cập nhật tỷ số/phút, refresh danh sách BLV nếu rỗng hoặc stream 403/404); danh sách BLV có chip chất lượng `FHD/HD` + `Tiếng Việt`; CTA `▶ Xem trực tiếp`; nút `🔔 Nhắc tôi` (lưu localStorage, hiện toast khi trận live nếu app đang mở); thông báo rõ khi trận chưa có luồng.
- **Truyền hình hub:**
  - Header `Truyền hình` + sub `VTV • Địa phương • Cáp & Giải trí • Thiếu nhi & Quốc tế`; dòng "Đang phát" (VTV1/VTV3/VTV6… từ EPG: logo, tên chương trình, progress).
  - Chip nhóm: `Tất cả` / `VTV` / `Địa phương` / `Cáp & Giải trí` / `Thiếu nhi & Quốc tế` / `Thể thao`.
  - Hàng `Kênh yêu thích` (nếu có) + lưới kênh: ô logo 16:9 nền tối, tên kênh, badge chất lượng `4K`/`FHD`/`HD`, chấm LIVE nếu có EPG; focus ring trắng scale 1.06.
  - Channel page: logo + tên + nhóm + EPG đang phát (progress) + danh sách nguồn (VD `VTV Go • HD 720p`, `TV360 • FHD 1080p`) + `▶ Xem trực tiếp` + `★ Yêu thích`.
  - Cài đặt thêm: `Chất lượng kênh TV` (Tự động / Ưu tiên FHD / Tiết kiệm dữ liệu 720p), `Nguồn M3U tùy chỉnh`.
- **TV player:** OSD trên (logo + tên kênh + `TRỰC TIẾP` + badge chất lượng), dưới (EPG đang phát + tiến độ), nút `Danh sách kênh` (drawer chuyển kênh), CH+/CH- chuyển kênh trước/sau có OSD toast; lỗi → reconnect 3 lần → `Thử lại` / `Đổi nguồn`; tự reset token VTV Go khi lỗi 403/expired; Back về channel page giữ focus.

---

## 6. Review Focus (ca dễ vỡ — mỗi dòng phải có test)

1. **Race đổi môn/giải/ngày liên tục:** response cũ về muộn ghi đè tab mới → abort + token phiên (`sportsReqToken`).
2. **Token VTV Go hết hạn (~4h):** `playback/source` phải gọi lại mỗi lần phát/reconnect; không cache URL stream quá hạn; dùng `expire` để tính `expiresAtMs`.
3. **Stream Keovip 403/404 trước giờ bóng lăn:** trước khi báo lỗi phải re-fetch detail 1 lần (token mới); auto-refresh danh sách BLV nếu rỗng.
4. **Channel switch AVPlay:** `close()` xong mới `open()`, không chồng tiếng; nhanh tay CH+/CH- nhiều lần không rò timer/request.
5. **EPG timezone/lệch phút:** `startTime/endTime` ISO UTC → hiển thị GMT+7; `progressPercent` clamp 0–100; EPG lỗi không làm hỏng lưới kênh.
6. **M3U parser:** dòng `#EXTINF` có dấu phẩy trong tên, attribute có/không ngoặc kép, `group-title`, BOM, CRLF, URL tương đối, dòng rác; giới hạn 400 kênh; chỉ nhận http/https.
7. **HTTP stream trên Tizen:** nhiều nguồn FHD/Disney là `http://` — cần xác nhận AVPlay/Tizen widget cho phép; nếu chặn, ưu tiên nguồn HTTPS hoặc note rõ.
8. **9 tab Top Navbar ở 1280×720:** không tràn ngang (`scrollWidth === clientWidth`), tab active và focus box đúng; cập nhật test đếm SVG 8 → 9.
9. **Home fast-path 0 layout read** vẫn giữ nguyên sau khi thêm route/tab.
10. **Version consistency:** `package.json`, `app/config.xml`, `app/js/config.js`, `scripts/verify.js` đồng bộ từng pha.

---

## 7. Pha A — Nâng cấp Siêu Thể Thao → **v2.5.0**

### Task A0.1: Khảo sát bổ sung & fixtures đa môn
**Files:** Create `scripts/fixtures/sports/keovip_all_multi_20261219.json` (hoặc bản rút gọn 15–20 trận đại diện môn/giải), `keovip_detail_nba.json`, `socolive_rooms.json` (sanitize token/URL token); Update `docs/sports/SOURCE_RESEARCH_LIVE_TV.md` nếu phát hiện mới.

- [ ] Chụp `all.json` thật (đã có `/data/data/com.termux/files/usr/tmp/keo_all_today.json`, 87 trận) → rút gọn còn ~20 trận đại diện: EPL, La Liga, Champions League Nữ, Europa Conference, Serie A, Bundesliga, V-League, NBA, CBA, NFL, NHL, EuroLeague, volleyball, MMA, tennis; giữ nguyên shape (không có token stream trong list).
- [ ] Lưu `keovip_detail_nba.json` (từ `api/fixtures/23760376`, thay URL stream thành `STREAM_TOKEN`).
- [ ] Lưu `socolive_rooms.json` rút gọn (3 phòng, không token).
- [ ] Ghi rõ `type` thực tế của raw (nếu có) và quy tắc suy `sport` từ `league.title`.

### Task A0.2: Kiểm chứng TV Tizen (không chặn code, chặn release)
- [ ] Trên TV: mở app v2.4.0 hiện tại, xác nhận XHR tới `live-api.keovip88.net` + AVPlay phát `.m3u8` (Task 4.3 cũ) — ghi kết quả thật vào `State.md`.
- [ ] Trên TV: mở thử 1 URL HLS trong trình phát test/AVPlay (VTV Go 720p + freem3u 1080p + Disney PL 1080p) để xác nhận HTTPS/HTTP + CORS + codec H.264/AAC.
- [ ] Ghi rõ nếu HTTP bị chặn mixed-content → quyết định danh sách nguồn HTTPS-only.

### Task A1.1: Config sports v2 + bump 2.5.0
**Files:** `app/js/config.js`, `app/config.xml`, `package.json`, `scripts/verify.js`

- [ ] `WGT_CONFIG.sports.version = 2`; thêm `sports.sports` map nhãn môn (`football: 'Bóng đá'`, `basketball: 'Bóng rổ'`, ...), `sports.defaultSport: 'all'`; `sports.maxLeagues = 30`; giữ `leagues` cũ (epl/laliga) và `sources`; thêm `sports.sourcesJsonp` (Socolive base `https://json.vnres.co`), `sports.pollMs` (30000), `sports.detailPollMs = 30000`, `sports.reminderLeadMin = 15`.
- [ ] Bump version `2.5.0` đồng bộ 4 file; cập nhật assert version trong `scripts/verify.js`.
- [ ] `npm test` → phải fail ở các assert version cũ trước khi sửa test; sửa test → xanh.

### Task A1.2: `sports_parser.js` đa môn/đa giải
**Files:** `app/js/sports_parser.js`, `scripts/verify.js`

- [ ] Thêm `slugifyLeague(title, code)` + `sportForRaw(raw)` + `leagueDisplayName` fallback giữ title gốc; giữ `leagueIdForRawLeague` trả `epl`/`laliga` cũ.
- [ ] `parseSchedule` trả `{ items, leagues: [{id, name, sport, count}], sports: [{id,label,count}], days: [{key,label,count}], updatedAt }` — hoặc giữ shape `{items, stale, fetchedAt}` + thêm các mảng tổng hợp; **không** lọc chỉ epl/laliga nữa khi `options.allSports !== false`.
- [ ] `parseDetail` nhận detail bất kỳ môn nào, map `blv[]` → `streams[]` (giữ format hls, thêm quality `FHD` nếu URL chứa 1080/fhd).
- [ ] `parseSocoliveRooms(text)` (JSONP strip wrapper → rooms live, map title `League: Home vs Away` → match live tối giản, `stream.hdM3u8`).
- [ ] Tests mới `testSportsV250Parser`: fixture đa môn (≥12 trận) → đúng sport/leagueId/slug; EPL/La Liga vẫn `epl`/`laliga`; sort GMT+7; ngày 00:00–05:00 không lệch; Socolive parse.

### Task A1.3: `sports_api.js` v2
**Files:** `app/js/sports_api.js`, `scripts/verify.js`

- [ ] `fetchSchedule(optsOrLeagueId, cb)` tương thích ngược: nếu arg1 là string league cũ vẫn hoạt động; thêm `fetchAll(cb)` (gộp live.json + all.json, normalize đa môn, cache key `all`).
- [ ] `fetchDetail(matchId, cb, opts)` giữ nguyên + `forceRefresh` để re-fetch khi stream lỗi/trận chuyển live.
- [ ] `fetchSocoliveLive(cb)` dùng JSONP `<script>` (timeout 8s, callback cố định, cleanup thẻ script) → fallback khi Keovip fail (chỉ hiện live rooms, gắn `sourceId: 'socolive'`).
- [ ] Stream health: `markStreamFailed(url)` + `isStreamFailed(url)` (cooldown 15s) để detail refresh/ưu tiên BLV khác.
- [ ] Tests `testSportsV250Api`: gộp live+all dedupe, filter môn/giải/ngày từ metadata, abort, stale, Socolive JSONP fallback, forceRefresh detail.

### Task A2.1: `sports_views.js` — Hub v2
**Files:** `app/js/sports_views.js`, `app/css/app.css` (block `.nf-sports-*`), `scripts/verify.js`

- [ ] `renderSportsHub(data, state, handlers)`: nhận `state = { activeSport, activeLeague, activeDay, nowMs, ... }`; thêm handlers `onSelectSport`, `onSelectLeague`, `onSelectDay`.
- [ ] Header: brand + tagline mới (`Trực tiếp bóng đá, bóng rổ & nhiều môn • BLV tiếng Việt`) + badge `N LIVE` nếu có; stale pill giữ nguyên.
- [ ] Row chip môn (cuộn ngang, `nf-focusable`, `data-sports-sport`), row chip giải (`data-sports-league`, chỉ giải có ≥1 trận theo môn/ngày), row chip ngày (`data-sports-day`).
- [ ] Live hero (`nf-sports-hero`): trận live đầu tiên; crest lớn, tên đội, tỷ số, phút LIVE, CTA `▶ Xem ngay` (`#nf-sports-hero-watch`) + `Chi tiết`; không có live thì ẩn.
- [ ] Thẻ trận dùng chung `renderCard(match)`: giữ class cũ (`nf-sports-card`, `nf-sports-live-badge`, `nf-sports-blv-pill`, `nf-sports-score`, `nf-sports-crest-fallback`); thêm `data-sport`, `data-league`, nút/CTA xem ngay cho live (`nf-sports-card-watch`?) — bảo đảm D-pad vào được.
- [ ] Sections: `live`, `upcoming`, `finished` (chỉ cùng ngày GMT+7 như cũ); empty message phù hợp (`Chưa có trận nào trong ngày`).
- [ ] CSS 1080p + compact 720p mới; giữ skeleton/spinner/error; focus trắng (`.nf-focused`), transition transform/opacity.
- [ ] Cập nhật test `testSportsV250Views`: render fixture đa môn → đúng chip/section/hero; lọc sport/league/day; card không lỗi khi thiếu logo; live hero CTA; badge `LIVE`; focus selectors.

### Task A2.2: Match page v2 + CSS
**Files:** `app/js/sports_views.js`, `app/css/app.css`, `scripts/verify.js`

- [ ] Hiển thị thêm: badge môn + giải (`nf-match-sport`, `nf-match-league`), round nếu có; giữ `nf-match-scoreboard`, `nf-match-back`, `nf-stream-item`, `nf-stream-quality`, `nf-match-play`, `nf-match-retry`.
- [ ] Chip chất lượng stream thật (`FHD`/`HD`), giữ `Tiếng Việt`; thêm nút `🔔 Nhắc tôi` (`#nf-match-remind`) khi trận `scheduled`, đổi trạng thái `Đã nhắc` khi bật (dựa `state.reminders`).
- [ ] Thông báo thay đổi: `live` cập nhật score/minute không reset danh sách BLV đang chọn; stream rỗng → `Chưa có luồng BLV, thử lại sau` + `Thử lại` (giữ).
- [ ] CSS match page theo tinh thần mới (scoreboard lớn, chips, nút trắng); responsive 720p.
- [ ] Tests bổ sung trong `testSportsViewsV250`: sports badge, remind toggle, stream quality chip, dynamic live update.

### Task A3.1: Routes + polling v2
**Files:** `app/js/app.js`, `scripts/verify.js`

- [ ] `route.type === 'sports'` giữ state `{ sport:'all', league:'all', day:'today' }` (lưu tạm trong `route` + `sportsLeague` storage cho tab giải gần nhất).
- [ ] `loadSportsRoute` gọi `WGT_SPORTS_API.fetchAll` (có fallback Socolive khi lỗi); filter ở view/state (không fetch lại theo từng chip — tránh nhấp nháy); polling 30s khi `!document.hidden` và không ở player; giữ focus theo selector (chip active/card).
- [ ] Reminder: `checkSportsReminders()` khi poll: trận `scheduled` có trong `localStorage` (`avswgt_v2_sports_reminders`) chuyển `live` → toast "Trận … đã bắt đầu" (không mở player tự động).
- [ ] Route `sportsMatch`: tự poll detail 30s khi `status` là `scheduled` (trong 30 phút trước giờ đá) hoặc `live`/`halftime`; cập nhật score/status/streams, không reset focus BLV; dừng khi rời route/ẩn app.
- [ ] `launchSportsStream`: nhận stream đã chọn + `forceRefresh` khi lỗi; truyền `liveMeta` mở rộng (score/round/sport) cho player.
- [ ] Tests `testSportsV250Routes`: đổi sport/league/day giữ data; poll 30s; detail poll khi live; reminder toast; abort khi rời route.

### Task A3.2: Player live mode v2
**Files:** `app/js/player.js`, `app/js/remote.js`, `scripts/verify.js`

- [ ] `liveMeta` thêm `{ scoreText, minute, round, sportLabel, onRefreshStream }`: OSD dòng phụ hiển thị `LIVE 67' • 2-1` (nếu có).
- [ ] `handleLiveStreamFailure`: trước khi retry lần 2, gọi `onRefreshStream` 1 lần (re-fetch detail token mới); nếu URL mới khác URL cũ → thử luôn; giữ 3 retry/1.5s–3s + failure UI `Thử lại` / `Đổi BLV`.
- [ ] Giữ nguyên hành vi live không seek/resume/Next; CH_UP/CH_DOWN không đổi gì ở sports (chỉ TV dùng).
- [ ] Tests cập nhật `testLivePlayerModeV250` / `testLivePlayerReconnectV250`: OSD score, refreshStream trước failure, retry budget.

### Task A4: QA + Build/Sign v2.5.0 + TV checklist
- [ ] `npm test` toàn bộ PASS (24 suite cũ + suite mới); build + sign; cập nhật `README.md`, `State.md`.
- [ ] Preview bằng `headless_shell` (mock API + ảnh thật nếu có) các màn: Sports hub (live hero + chips), Match page, 720p.
- [ ] Checklist nghiệm thu TV thật (ghi rõ PASS/chưa đo): vào **Thể Thao** đúng dữ liệu đa môn; đổi chip môn/giải/ngày bằng D-pad mượt; mở trận live → AVPlay phát + OSD `LIVE`; lỗi mạng → reconnect/Thử lại/Đổi BLV; Back giữ focus; 0 lag.

---

## 8. Pha B — Truyền hình trực tiếp (VTV, cáp, Disney…) → **v2.6.0**

### Task B0.1: Chốt catalog & fixtures TV
**Files:** Create `scripts/fixtures/tv/vtvgo_channels.json`, `vtvgo_epg.json`, `vtvgo_playback_vtv1.json` (token URL thay `STREAM_TOKEN`), `m3u_sample.m3u` (VN + Disney + kids, sanitize), `tv_sources_test_report.md`.

- [ ] Lưu payload thật VTV Go (catalog, EPG, playback VTV1 + 1 kênh địa phương) đã sanitize.
- [ ] Lưu M3U mẫu gồm: VTV Go (source `vtvgo`), TV360 FHD (HTV1, ON Movies, …), SCTV, Disney PL/LA/Intl/Jr, Cartoon Network/Boomerang; ghi rõ host, chất lượng, HTTPS/HTTP.
- [ ] Chạy lại probe định kỳ trước release (script ở B2.2) để loại link chết.

### Task B1.1: `tv_parser.js` (thuần, không DOM/XHR)
**Files:** Create `app/js/tv_parser.js`, `scripts/verify.js`

- [ ] `parseM3u(text)` → `{ channels: [...] }`: parse `#EXTINF` attrs `tvg-id`, `tvg-logo`, `group-title`, `tvg-chno`, tên sau dấu phẩy cuối; bỏ qua comment/rác; chuẩn hoá URL tương đối; bỏ URL không http/https; dedupe theo id; giới hạn 400.
- [ ] `normalizeVtvgoChannel(raw)` + `parseVtvgoCatalogs(json)` → map groups: catalog "Kênh VTV" → `vtv`, "Kênh thiết yếu và địa phương" → `local`, "Chuỗi nội dung VTVgo" → `cable`/FAST, "Kênh Radio" bỏ; bỏ kênh `enabled:false`.
- [ ] `parseVtvgoEpg(json)` → `{ [id]: { title, description, startTime, endTime, progressPercent } }`; clamp progress.
- [ ] `parseMasterPlaylist(text, baseUrl)` → `{ variants: [{ bandwidth, width, height, codecs, url }], mediaSequence, encrypted }`; `qualityLabel(width, height)` → `4K` (≥2160) / `FHD` (≥1920) / `HD` (≥1280) / `SD`; `pickBestVariant(variants, pref, deviceSupports4k)` (Auto ưu tiên ≤1080p, không chọn HEVC nếu không hỗ trợ; 4K chỉ khi pref 4k + device).
- [ ] `resolveUrl(relative, base)` (xử lý `../`, `/...`, `http(s)`).
- [ ] `parseVtvgoPlayback(json)` → `{ sources: [{url, quality, label}], expireSec, channelId, channelName }`: chọn `sourceModes` free (`isVip === 0`) trước; fallback mode khác nếu có source; lấy tất cả `multiSource` HLS.
- [ ] Tests `testTvParserV260`: M3U edge cases (dấu phẩy trong tên, BOM, CRLF, attrs thiếu ngoặc, relative URL, URL xấu); VTV Go catalog/EPG/playback; master playlist variant selection (480/720/1080/2160, HEVC/H.264).

### Task B1.2: `tv_api.js` (XHR + JSONP + cache + abort)
**Files:** Create `app/js/tv_api.js`, `scripts/verify.js`

- [ ] `fetchVtvgoCatalog(cb)` (GET catalog, TTL 6h, cache localStorage optional) + `fetchVtvgoEpg(cb)` (GET current-programs, TTL 60s) + `fetchVtvgoSource(channelId, cb, opts)` (POST JSON `{"channelId": id}`, TTL ngắn theo `expire`, **không** cache lâu hơn `expire-60s`, `forceRefresh`).
- [ ] `resolveHlsStream(url, cb, opts)` (XHR master playlist, timeout 4s, TTL 10 phút, trả `variantUrl` + quality; lỗi → trả URL gốc).
- [ ] `fetchCustomM3u(url, cb)` (XHR GET text, timeout 10s, abort handle; báo lỗi CORS/timeout rõ ràng).
- [ ] `getCatalog(cb)` = merge curated catalog (từ `tv_catalog.js`) + custom M3U channels (nếu có trong storage) + VTV Go catalog động nếu cần; dedupe theo id; sort theo group + order.
- [ ] Health cooldown cho nguồn HLS (fail 2 lần → ưu tiên nguồn kế tiếp trong 60s), `clearCache()`.
- [ ] Tests `testTvApiV260`: XHR mock cho catalog/EPG/playback/master/custom M3U; abort; dedupe; fallback nguồn; token expiry refresh.

### Task B2.1: `tv_catalog.js` — catalog kênh tĩnh (curated từ Pha 0)
**Files:** Create `app/js/tv_catalog.js` (ES5, dữ liệu tĩnh `WGT_TV_CATALOG`), `scripts/verify.js`

- [ ] **Nhóm `VTV` (13+):** VTV1–VTV10, VTV5 Tây Nam Bộ, VTV5 Tây Nguyên, Vietnam Today — nguồn `vtvgo` (channelId 1..163), `epgId` tương ứng, `qualityHint: 'HD'`, `tags: ['vtv']`.
- [ ] **Nhóm `local`:** 38 kênh địa phương VTV Go (channelId lấy từ catalog thật) + bổ sung nguồn FHD TV360/direct cho các kênh trùng (Đồng Nai 1/2, An Ninh, Quảng Nam, Vĩnh Long 1/5, HiTV, YouTV…) — nguồn `vtvgo` đứng trước (ổn định), nguồn FHD đứng sau.
- [ ] **Nhóm `cable`:** HTV1–5, HTV9, HTVC Plus/Pure Vietnamese/Travel & Life, ON BiBi/Cine/E Channel/Golf/Info/Kids/Life/Movies/Music/O2TV/Style/Trending/Vie Dramas/Vie Giải Trí (TV360 1080p), SCTV2–20 (vtvgolive-sctvdrm 720p), 8 kênh VTVgo FAST (vtvgo). Logo dùng URL trong M3U iptv-org hoặc ảnh local fallback chữ cái.
- [ ] **Nhóm `kids` (Disney & thiếu nhi quốc tế):** Disney Channel (Poland FHD, Latin America North FHD, EMEA/Czech/Hungary/Romania SD, Mexico/Center), Disney International HD (India FHD), Disney Jr. (LA FHD ×3, Czech/Romania), Disney XD (Poland); kèm Cartoon Network (UK/LA FHD, Asia), Boomerang (UK FHD), Cartoonito, CBeebies, BabyTV, Da Vinci Asia VN FHD. Gắn `tags: ['disney']`, `language`, ghi quốc gia trong tên (`Disney Channel (PL)`…).
- [ ] **Nhóm `sport`:** ON Golf FHD (TV360), Outdoor Channel VN FHD; ghi chú kênh thể thao khác chưa có HLS ổn định.
- [ ] **Fallback logo:** chữ cái đầu tên kênh nếu logo lỗi (onerror), không dùng innerHTML.
- [ ] Test `testTvCatalogV260`: mọi kênh có id duy nhất, name, group hợp lệ, ≥1 source; số kênh mỗi nhóm; không có URL rỗng; kênh Disney có tag `disney`.

### Task B2.2: Tool kiểm tra sức khỏe nguồn TV
**Files:** Create `tools/check_tv_sources.js` (Node, không bundle vào app), update `README.md`.

- [ ] Đọc `app/js/tv_catalog.js` (bằng VM/regex), probe song song (limit 8, timeout 10s) từng source HLS: HTTP 200, `#EXTM3U`, đọc RESOLUTION max; với `vtvgo` gọi `playback/source` kiểm mode free + profile max.
- [ ] In bảng PASS/FAIL + chất lượng; xuất `docs/sports/TV_SOURCE_HEALTH.md` (hoặc in console `--json`).
- [ ] Chạy thật trước khi build/sign mỗi bản TV.

### Task B3.1: Top Navbar 9 tab + route `tv` / `tvChannel`
**Files:** `app/index.html`, `app/js/app.js`, `app/js/remote.js`, `app/js/views.js`, `app/js/sports_views.js`, `scripts/verify.js`, `app/css/app.css`

- [ ] Thêm nút `#rail-tv` (`data-route="tv"`) với SVG icon TV vào `#nf-rail-menu` (sau Thể Thao, trước Cài đặt); label `Truyền hình` (compact 720p có thể dùng `TV` nếu tràn — đo thực tế).
- [ ] Load script `tv_catalog.js`, `tv_parser.js`, `tv_api.js`, `tv_views.js` đúng thứ tự trước `app.js`; cập nhật test đếm SVG 8 → 9 + script order.
- [ ] `routesMap` thêm `tv: renderTvRoute`, `tvChannel: renderTvChannelRoute`; back stack như sports; `clearTvTimer()`/`abortTvRequests()` khi rời route/ẩn app.
- [ ] CSS Top Navbar compact: giảm padding/font cho 9 tab (đo `scrollWidth === clientWidth` ở 1280 và 1920); ẩn pill nguồn ở compact nếu cần.
- [ ] TV hub poll EPG 60s khi đang mở route & `!document.hidden`; không poll khi player active.
- [ ] Tests: routes `tv`/`tvChannel` render/abort/focus restore; nav 9 nút; compact không tràn (CSS assert).

### Task B3.2: `tv_views.js` — Hub Truyền hình
**Files:** Create `app/js/tv_views.js`, `app/css/app.css` (block `.nf-tv-*`), `scripts/verify.js`

- [ ] `renderTvHub(data, state, handlers)`:
  - Header `Truyền hình` + sub; chip nhóm (`Tất cả`, `VTV`, `Địa phương`, `Cáp & Giải trí`, `Thiếu nhi & Quốc tế`, `Thể thao`) `data-tv-group`.
  - `Đang phát` strip: 3–5 kênh VTV có EPG (VTV1/VTV3/VTV6/VTV8…) — logo, tên kênh, tên chương trình hiện tại, progress bar (`scaleX`), LIVE dot; click → channel page/play.
  - `Kênh yêu thích` row nếu có favorites.
  - Lưới kênh (6 cột 1920, 5 cột 1280? đo thực tế; `nf-tv-grid`): thẻ `nf-tv-card`, logo box 16:9, tên kênh, badge chất lượng `4K`/`FHD`/`HD`, chip `Thiếu nhi`/`VTV`…; focus ring trắng; `data-channel-id`, `data-focus-row/col` cho D-pad.
  - Empty/loading/error/stale states; giữ `releaseHomeNav()` + reset class `#nf-main`.
- [ ] `renderTvChannelPage(channel, epgNow, state, handlers)`: logo lớn, tên, nhóm, language, EPG đang phát (title + progress + giờ GMT+7), danh sách nguồn (label + qualityHint, chọn được), CTA `▶ Xem trực tiếp` (`#nf-tv-play`), nút `★ Yêu thích` (`#nf-tv-fav`), `← Quay lại`.
- [ ] CSS 1080p + compact 720p, Chromium 47-safe; skeleton hub; focus selectors `#nf-main .nf-tv-chip-active, #nf-main .nf-tv-card, #nf-main .nf-tv-play`.
- [ ] Tests `testTvViewsV260`: render hub với catalog fixture + EPG; chip lọc nhóm; thẻ kênh đúng badge; favorites row; channel page EPG/nguồn/CTA; thiếu logo fallback.

### Task B4.1: Cài đặt TV + custom M3U + favorites
**Files:** `app/js/views.js` (settings), `app/js/storage.js`, `app/js/config.js`, `app/js/app.js`, `scripts/verify.js`

- [ ] `WGT_STORAGE`: thêm `tvFavorites` (mảng channel id), `tvQualityPref` (`auto`|`fhd`|`720`|`4k`), `tvCustomM3u` (URL), `tvCustomChannels` cache; keys `avswgt_v2_tv_*`; migrate an toàn.
- [ ] Settings: mục `Truyền hình`: chọn chất lượng (Tự động / Ưu tiên FHD / 720p / 4K nếu TV hỗ trợ), dòng `Nguồn M3U tùy chỉnh` (dùng IME helper hiện có; lưu URL; nút `Tải lại danh sách`; hiển thị lỗi CORS/timeout rõ ràng).
- [ ] Favorites toggle trên channel page + hub; sắp xếp favorites lên đầu.
- [ ] Tests: storage keys/migration, toggle favorite, quality pref, custom M3U validate URL + merge + lỗi.

### Task B5.1: TV player (live mode mở rộng)
**Files:** `app/js/player.js`, `app/js/remote.js`, `app/js/app.js`, `scripts/verify.js`

- [ ] `WGT_PLAYER.openTvChannel({ channel, source, epgNow, channelList, index, onSwitch, onFailRefresh })` (hoặc mở rộng `openLive`): `liveMode=true`, `liveKind='tv'`.
- [ ] OSD: top `logo + tên kênh + TRỰC TIẾP + badge chất lượng` (`#nf-osd-title` / sub), bottom `Đang phát: <EPG title>`; ẩn scrubber/Next/Skip Intro; nút `Danh sách kênh` mở drawer chuyển kênh (tái dùng drawer pattern `Chọn BLV`), nút Back.
- [ ] CH_UP/CH_DOWN (`ChannelUp` 427 / `ChannelDown` 428): chuyển kênh kế/trước trong danh sách hiện tại, hiện toast OSD tên kênh 2s, `close()` rồi `open()` sạch; debounce khi bấm nhanh.
- [ ] Failover: lỗi stream → reconnect 3 lần (1.5s/3s) → gọi `onFailRefresh` (VTV Go re-fetch token; HLS chuyển nguồn kế tiếp trong `channel.sources`) 1 lần → nếu vẫn lỗi hiện `Thử lại` + `Đổi nguồn` (drawer nguồn).
- [ ] Không lưu lịch sử/resume/Continue Watching; Back về channel page giữ focus kênh/nguồn.
- [ ] Tests `testTvPlayerV250/V260`: OSD fields, CH+/CH- wrap-around, switch closes before open, retry/reconnect, failover source, no seek/no history, back cleanup.

### Task B6: QA + Build/Sign v2.6.0 + TV checklist
- [ ] `npm test` toàn bộ PASS (suite cũ + `testTvParserV260`, `testTvApiV260`, `testTvCatalogV260`, `testTvViewsV260`, `testTvRoutesV260`, `testTvPlayerV260`, `testTvStorageV260`); ES5 lint + CSS Chromium 47 pass.
- [ ] Cập nhật version 2.6.0 đồng bộ; build + sign; copy Download; cập nhật `README.md`, `State.md`.
- [ ] Preview `headless_shell`: TV hub (1080p + 720p), channel page, player OSD (nếu mô phỏng được), settings TV; kiểm 9 tab navbar 1280 không tràn.
- [ ] Checklist TV Tizen thật: mở **Truyền hình**; VTV1–VTV10 phát được 720p; HTV1/ON Movies 1080p; Disney 1080p; EPG hiển thị đúng giờ; CH+/CH-; lỗi mạng reconnect; đổi nguồn; Back/focus; không rò timer.

---

## 9. Pha C — FHD VIP, UHD & Ổn định → **v2.7.0** (sau khi B xong)

### Task C1: VTV Go VIP 1080p (tùy chọn tài khoản user)
- [ ] Khảo sát API đăng nhập VTV Go (`/user-core-api/v21.0/auth/...`: đăng nhập SĐT/email + OTP/password) bằng tài khoản do user cung cấp; **không** ghi credential vào repo/log.
- [ ] Lưu phiên (token) an toàn trong localStorage có nút `Đăng xuất`; gọi lại `playback/source` để lấy mode `1080p` (`isVip:1` → `1920x1080@3650k`).
- [ ] Hiển thị badge `FHD` cho VTV khi đăng nhập VIP; fallback 720p khi token hết hạn; thông báo rõ trong Cài đặt.
- [ ] Tests với fixture login/playback 1080p; không log token/password (security test grep).

### Task C2: Hỗ trợ 4K/UHD (nếu nguồn có)
- [ ] Phát hiện variant `2160p`/HEVC trong master; `deviceSupports4k()` kiểm tra model/Tizen (`webapis.systeminfo` / `getAVPlayVersion` / `productType` heuristic — đo trên TV thật).
- [ ] Preference `4K`: chỉ chọn 2160p khi TV hỗ trợ & nguồn có; ngược lại fallback 1080p; badge `4K`/`FHD` đúng.
- [ ] Khảo sát thêm nguồn 4K công khai (test streams/kênh quốc tế) và hỗ trợ custom M3U 4K; ghi rõ nguồn nào thực sự 2160p.
- [ ] Tests parser variant 2160p/HEVC + fallback; TV test thiết bị 4K (nếu có).

### Task C3: Ổn định nguồn & tự động hoá
- [ ] Cron/tool `tools/update_tv_catalog.js` (chạy tay hoặc CI): đọc iptv-org VN/kids mới, đối chiếu URL hiện có, đề xuất URL thay thế; không tự đẩy nếu chưa kiểm.
- [ ] Tự động chọn nguồn dự phòng khi phát hiện nguồn chính chết (dựa health cooldown); ghi log nội bộ không chứa token.
- [ ] Rà soát hiệu năng chuyển kênh nhanh, rò timer/abort, bộ nhớ cache.

---

## 10. Thứ tự thực thi & ước lượng

| Pha | Nội dung | Version | Ước lượng task | Điều kiện xong |
|---|---|---|---|---|
| **A** | Thể thao đa môn + hub/match/player v2 | 2.5.0 | A0–A4 (~10 tasks) | Tests 24 cũ + suite sports mới PASS; build/sign; preview; checklist TV ghi nhận |
| **B** | Truyền hình VTV + địa phương + cáp + Disney + EPG + custom M3U + TV player | 2.6.0 | B0–B6 (~12 tasks) | Tests TV suites PASS; 9 tab navbar không tràn; build/sign; preview; checklist TV |
| **C** | VTV VIP 1080p + 4K detect + tool health | 2.7.0 | C1–C3 (~5 tasks) | Có tài khoản/nhu cầu user; tests + TV 4K (nếu có) |

**Thứ tự đề xuất:** A → B → C. Có thể đổi B → A nếu user ưu tiên Truyền hình trước.

---

## 11. Rủi ro & phương án lùi

- **Nguồn IPTV public đổi/xoá:** giảm thiểu bằng catalog tĩnh + tool health-check + nhiều source/kênh + custom M3U; không phụ thuộc 1 host.
- **VTV Go token ~4h / URL 403:** luôn re-fetch `playback/source` trước phát/reconnect; dùng `expire` để refresh sớm; lỗi 401 (login-required) → báo rõ kênh cần đăng nhập VTV Go.
- **HTTP stream trên Tizen:** nhiều nguồn FHD/Disney là HTTP → test TV ở A0.2/B0.1; nếu bị chặn, ưu tiên nguồn HTTPS (VTV Go, TV360 qua `https://freem3u.xyz`, SCTV) và chỉ giữ kênh Disney có HTTPS (hoặc ghi rõ giới hạn).
- **CORS M3U tùy chỉnh:** nhiều URL M3U không trả CORS → báo lỗi hướng dẫn; có thể bổ sung proxy worker ở Pha C nếu cần.
- **9 tab trên 1280×720:** đo thực tế; nếu tràn → compact dùng label `TV`, giảm padding/font, ẩn pill nguồn.
- **Tizen/AVPlay chưa test:** mọi kết quả curl/headless chỉ là curl-level; checklist TV là điều kiện bắt buộc trước khi gọi PASS phát hành.
- **Bản quyền/nội dung nguồn công khai:** các stream là nguồn public trên internet, không ổn định; catalog ghi rõ nguồn + cho phép M3U riêng; không nhúng kho nội dung vào app.

---

## 12. Acceptance Criteria tổng

- **Pha A:** vào Thể Thao thấy trận của nhiều môn/giải (không chỉ EPL/La Liga); lọc được môn/giải/ngày; live hero + xem ngay; trang trận tự cập nhật & re-fetch stream; player live vẫn ổn định; toàn bộ test cũ pass + suite mới; WGT 2.5.0 build/sign OK.
- **Pha B:** Top Navbar có tab Truyền hình; xem được VTV1–VTV10 (720p VTV Go) + kênh địa phương + cáp FHD 1080p (HTV/ON/TV360) + Disney/kids 1080p; EPG hiện tại hiển thị đúng giờ; chuyển kênh CH+/CH-; đổi nguồn khi lỗi; yêu thích + chất lượng + custom M3U; WGT 2.6.0 build/sign OK.
- **Pha C:** VTV VIP 1080p (nếu có tài khoản) + nhận diện/hiển thị 4K khi nguồn & TV hỗ trợ + tool kiểm tra nguồn.
