# Siêu Thể Thao — Tích hợp nguồn bóng đá trực tiếp (EPL + La Liga, BLV tiếng Việt) vào AnimeTV Tizen

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm mục **Thể Thao** (tên hiển thị *Siêu Thể Thao*) vào app Tizen `animevietsub-tizen-wgt` v2.3.0 → v2.4.0 để xem trực tiếp bóng đá **Ngoại hạng Anh (EPL)** và **La Liga** với **bình luận viên tiếng Việt (BLV)**, kèm lịch thi đấu/tỷ số, không làm hỏng bất kỳ tính năng anime hiện có.

**Architecture:** Thêm 3 module ES5 mới (`sports_parser.js` chuẩn hoá dữ liệu thuần, `sports_api.js` XHR + cache + dedupe + failover nguồn, `sports_views.js` render hub/chi tiết trận) + route mới trong `app.js` + chế độ `live` trong `player.js` (AVPlay). Nguồn upstream thật và chiến lược CORS được **chốt ở Pha 0** trước khi viết code tính năng.

**Tech Stack:** ES5 thuần (Chromium 47/56 — Tizen 3.0/4.0+), `webapis.avplay` + HTML5 `<video>` fallback, Node assert-based test trong `scripts/verify.js`, đóng gói WGT bằng `scripts/package-wgt.js` + ký `scripts/sign-wgt.js`.

**Spec:** Yêu cầu trực tiếp của user (2026-12-18): *"tích hợp luôn nguồn mới gọi là siêu thể thao (epl, laliga, blv tiếng Việt) trước hết plan"*; "Siêu Thể Thao" là tên mục/user tự đặt, **không phải website có sẵn**. Baseline kỹ thuật: repo v2.3.0 (xem `README.md`, `app/js/*`, `scripts/verify.js`).

---

## Global Constraints

- **ES5 strict** mọi file `app/js/*.js`: cấm `const/let`, arrow `=>`, template literal `` ` ``, `class`, `async/await`, `for...of`, `.includes()`, `Array.from()`, `Object.assign()`, `?.`, `??` (`scripts/package-wgt.js` sẽ fail build nếu vi phạm).
- **CSS Chromium 47**: cấm `display:grid`, `var(--*)`, `backdrop-filter`, `gap`, `aspect-ratio`.
- **Network**: chỉ dùng `XMLHttpRequest` (không `fetch`); mọi request phải có handle `{ abort }`; có TTL cache + in-flight dedupe + failover giống `api.js`.
- **Playback**: ưu tiên `webapis.avplay` (HLS `.m3u8`); HTML5 `<video>` fallback. Live mode **không** tua, **không** lưu resume/Continue Watching, **không** Skip Intro/Next Episode.
- **Giữ nguyên**: app id `avstv20001.AnimeVietsubTV`, package `avstv20001`, `required_version="3.0"`, `<access origin="*" subdomains="true">`, toàn bộ luồng anime (home/search/detail/franchise/player VOD).
- **Version bump 2.4.0** đồng bộ: `package.json`, `app/config.xml`, `app/js/config.js`, `scripts/verify.js` (asserts hardcode 2.3.0), `README.md`.
- **Rail**: thêm nút thứ 8 `data-route="sports"`; cập nhật test đếm SVG 7 → 8; rail lấy động từ `.nf-rail-btn` nên `remote.js` không cần sửa index.
- **Timezone**: mọi giờ hiển thị GMT+7; sort theo `startTimeMs`; trận 00:00–05:00 giờ VN phải giữ đúng ngày thi đấu.
- **Polling**: chỉ khi route `sports` đang hiển thị **và** `document.hidden === false` **và** player không active; luôn clear timer khi rời route/Back.
- **Fixtures/tests**: mọi logic parse/normalize/format phải test bằng payload mẫu thật đã chụp ở Pha 0 (sanitize token).

## Review Focus (những ca dễ vỡ nhất — mỗi dòng phải có test ở task tương ứng)

1. **CORS trên Tizen WebView thật**: endpoint chạy bằng curl/desktop chưa chắc XHR trong widget đọc được — phải đo trên runtime Tizen trước khi code (Task 0.2); nếu chặn → proxy/JSONP/đổi nguồn.
2. **Token/referer của luồng live**: URL `.m3u8` hết hạn giữa trận hoặc cần Referer/UA mà AVPlay không gửi được → phải re-fetch detail + retry/switch BLV (Task 3.2).
3. **Lệch ngày/giờ kickoff**: trận 02:45/03:00 giờ VN bị rơi sang "hôm qua"/"ngày mai" sai; sort lộn (Task 1.2).
4. **Race khi đổi tab giải / poll về muộn**: response giải cũ ghi đè tab mới hoặc cướp focus; abort in-flight + token phiên (Task 2.4).
5. **AVPlay live state**: switch BLV/retry phải `close()` rồi `open()` đúng thứ tự, không gọi `seekTo` trên live, không mở chồng gây treo/tiếng đè (Task 3.1–3.2).
6. **Live stream kết thúc/rớt mạng**: `oncomplete` của AVPlay trên live không được hiện "Tập tiếp theo" hay lưu "đã xem" (Task 3.1–3.2).
7. **Vòng đời timer & bộ nhớ**: rời mục Thể Thao/Back/ẩn app phải clear poll timer; mở lại không nhân đôi timer (Task 2.4).
8. **Version/rail asserts cũ**: `verify.js` hardcode 2.3.0 + 7 icon + package.json → quên đồng bộ là `npm test`/build fail (Task 1.1, 2.1).

---

## Baseline v2.3.0 (điểm neo chính)

| File | Vai trò / anchor |
|---|---|
| `app/index.html` | Rail 7 nút `#nf-rail-menu` (dòng 24–60); script load cuối file (dòng ~199–208) |
| `app/js/config.js` | `WGT_CONFIG`: `version`, `providers` (anime), `cacheTtl`, `limits`, `storageKeys`, `keys` |
| `app/js/api.js` | Pattern XHR an toàn: `xhrJson` + `cacheMap/cacheOrder` + `inFlightMap` + `providerHealth` + handle `{abort}` |
| `app/js/parser.js` | Normalize dữ liệu anime (`parseList`, `parseDetail`), `getProviderDef` |
| `app/js/views.js` | Render home/grid/search/detail/settings + skeleton/loading/error |
| `app/js/app.js` | Router `pushRoute/goBack/renderRoute`, `bindRailAndModal.routesMap`, `launchPlayer`, `quickPlayCard` |
| `app/js/player.js` | `open/playEpisode/startAvplay/startHtml5Fallback/saveProgress/setup OSD/drawer`; export ở cuối file |
| `app/js/remote.js` | Spatial nav tổng quát cho `.nf-focusable`; `handlePlayerKey` gọi `WGT_PLAYER.seekBy/seekStep/stepEpisode` |
| `app/js/storage.js` | History/progress/theme/provider/mylist (localStorage keys `avswgt_v2_*`) |
| `scripts/verify.js` | 17 test suites assert-based (fake DOM/XHR); `testConfigXmlAndHtml` hardcode version 2.3.0 + đếm 7 SVG rail |
| `scripts/package-wgt.js` | Lint ES5/CSS toàn bộ file, zip `dist/AnimeVietsubTV-<version>.wgt` |
| `scripts/sign-wgt.js` | Ký ra `dist/AnimeVietsubTV.wgt` + `AnimeVietsubTV-Tizen7Plus.wgt`, copy `/storage/emulated/0/Download/` |

**Quan sát nhanh nguồn (chưa chốt, chỉ là dữ kiện Pha 0):**
- 3 provider anime hiện tại đều trả `access-control-allow-origin: *` → chạy XHR trực tiếp trên Tizen.
- Các site bóng đá VN mẫu đã thử (`cakhiatv.life`, `xembongda24h.net`/Sút Bóng TV, `nliveapp.com`) **không** trả `Access-Control-Allow-Origin` trên HTML (đã đo header 2026-12-18); `xoilacz` giải m3u8 qua repo cộng đồng cho ra link **FLV** có token (`live1.quickscoreboardz.com/live/channel*.flv?wsSecret=...`), không phải HLS.
- Kết luận tạm: **CORS + định dạng stream (HLS cho AVPlay) là 2 cổng Go/No-Go của Pha 0**, chưa được bỏ qua khi code.

## Data contract (chuẩn hoá nội bộ)

```js
// Match (item trong list)
{
  id: 'stt_<sourceId>_<rawMatchId>',
  sourceId: 'stt_xxx',
  leagueId: 'epl' | 'laliga',
  leagueName: 'Ngoại hạng Anh' | 'La Liga',
  home: { name: 'Arsenal', short: 'ARS', logo: 'https://...' },
  away: { name: 'Chelsea', short: 'CHE', logo: 'https://...' },
  startTimeMs: 1797700000000,
  status: 'scheduled' | 'live' | 'halftime' | 'finished' | 'postponed',
  minute: 67,                       // int | null
  score: { home: 2, away: 1 },     // null nếu chưa đá
  streams: [                       // lấy từ detail; có thể rỗng ở list
    { id: 'blv-1', label: 'BLV Batman', url: 'https://.../live.m3u8', format: 'hls', quality: 'HD', isVi: true }
  ]
}

// Detail = Match + streams đầy đủ (chỉ giữ stream format === 'hls' cho AVPlay MVP)
```

## UX Flow

- Rail nút 8 **Thể Thao** → hub **Siêu Thể Thao**: header brand + tab giải `[Ngoại hạng Anh] [La Liga]`; các khối:
  - **Đang trực tiếp** (ưu tiên đầu): thẻ trận có badge LIVE nhấp nháy + phút + tỷ số.
  - **Sắp diễn ra**: giờ `HH:mm · DD/MM` (GMT+7), tên 2 đội + crest/fallback chữ cái, badge `N BLV` nếu có.
  - **Kết thúc hôm nay**: tỷ số chung cuộc (thẻ mờ hơn).
- Chọn trận → trang trận đấu: scoreboard lớn (crest, tên, tỷ số/phút/giờ), danh sách **BLV** (chip/card: tên BLV, quality), CTA `▶ Xem trực tiếp` (chọn stream mặc định BLV đầu tiên).
- Player live: OSD tiêu đề `Home vs Away`, phụ `BLV <tên> • TRỰC TIẾP`, ẩn/skip Intro, ẩn Next Episode, ẩn/vô hiệu thanh tua (hiển thị nhãn LIVE), nút Server/BLV để đổi luồng, lỗi → tự retry 3 lần rồi hiện `Thử lại` + `Đổi BLV`.
- Back: Player → trang trận (focus giữ trên BLV vừa xem) → Hub (giữ tab giải + focus thẻ vừa mở) → thoát theo navStack.
- Loading/Error/Empty: skeleton cho hub; error có `Thử lại` focusable; nguồn fail hết + có cache cũ → hiện dữ liệu stale kèm nhãn nhỏ "Dữ liệu lưu tạm".

---

## Pha 0 — Khảo sát nguồn & kiểm chứng (BẮT BUỘC trước khi code)

### Task 0.0: Sửa git index hỏng + chốt baseline

**Files:** `.git/index` (backup), repo trạng thái sạch commit.

- [ ] **Step 1:** Backup index hỏng (nếu có): `cp .git/index /data/data/com.termux/files/usr/tmp/opencode/av_git_index.bak` rồi `rm -f .git/index && git reset`.
- [ ] **Step 2:** Kiểm `git status --short`: thấy đúng các file v2.3.0 đang ở working tree; commit baseline: `git add -A && git commit -m "chore: baseline v2.3.0 before sports integration"`.
- [ ] **Step 3:** Chạy `npm test` → toàn bộ PASS (ghi lại số suite) làm mốc xanh trước khi sửa.

### Task 0.1: Khảo sát nguồn bóng đá EPL/La Liga + BLV tiếng Việt

**Files:** Create `docs/sports/SOURCE_RESEARCH.md`; Create `scripts/fixtures/sports/` (payload mẫu, đã sanitize token).

**Ứng viên cần thử (không giới hạn đúng list này):** CakhiaTV (`cakhiatv.life`/mirror), Sút Bóng TV (`xembongda24h.net`/`bongdahomnay.biz`), NLive (`nliveapp.com`), XoiLacZ/Xoilac, Socolive, 90Phut, Khô Gà TV, Keolive (nguồn lịch/tỷ số). Với mỗi nguồn ghi vào bảng: URL hoạt động, endpoint list theo giải, cách lọc EPL/La Liga, endpoint chi tiết trận, có BLV tiếng Việt (≥1 BLV/trận), URL stream lấy được là `.m3u8` hay `.flv`/iframe, token TTL, header CORS (`Access-Control-Allow-Origin`), cần login/captcha không, UA/Referer bắt buộc không.

- [ ] **Step 1:** Chụp payload list + detail thật cho ít nhất 1 trận EPL và 1 trận La Liga (mẫu có BLV) lưu `scripts/fixtures/sports/<source>_<list|detail>_<epl|laliga>.json`; xoá token/secret thật khỏi payload, giữ shape.
- [ ] **Step 2:** Viết bảng đánh giá + khuyến nghị **1 nguồn chính + 1 dự phòng** vào `docs/sports/SOURCE_RESEARCH.md` (kèm ngày giờ đo, không trộn với giá trị suy đoán).
- [ ] **Step 3:** Chốt có cần nguồn lịch/tỷ số riêng không (nếu site stream không đủ lịch EPL/La Liga).

### Task 0.2: Kiểm chứng CORS trên Tizen runtime + phát HLS bằng AVPlay

**Files:** Update `docs/sports/SOURCE_RESEARCH.md` (mục "CORS & AVPlay verdict"); nếu cần proxy: Create `tools/sports_proxy_worker.js` + `docs/sports/PROXY_DEPLOY.md`.

- [ ] **Step 1:** Đo XHR trực tiếp từ Tizen WebView (app hiện tại hoặc widget probe tạm, cùng `<access origin="*">` + privilege internet) tới endpoint list/detail đã chọn. Ghi rõ: status, có CORS header không, có bị mixed-content/CSP không. (Nếu không có TV debug được: ghi rõ "chưa đo được trên TV" và dùng nguồn có CORS `*`/JSONP.)
- [ ] **Step 2:** Nếu CORS chặn: chọn và ghi quyết định — (A) tìm endpoint/API có `ACAO: *`/JSONP, (B) dựng Cloudflare Worker proxy (code trong `tools/sports_proxy_worker.js`, user tự deploy, URL cấu hình trong `config.js`), (C) nguồn khác. Không code tính năng với nguồn chưa qua cổng này.
- [ ] **Step 3:** Thử phát 1 URL stream live thật bằng `webapis.avplay` trên TV (qua player hiện có hoặc probe); ghi kết quả: có phát được không, cần Referer/UA/token không, thời gian token sống. Nếu chỉ có FLV/iframe → đánh dấu nguồn đó KHÔNG đạt Go (trừ khi có chuyển đổi HLS).

### Task 0.3: Chốt mapping + hợp đồng dữ liệu (Go/No-Go)

**Files:** Update `docs/sports/SOURCE_RESEARCH.md`; Create `scripts/fixtures/sports/expected_*.json` (kết quả normalize mong đợi).

- [ ] **Step 1:** Ghi mapping field raw → `Match`/`streams` (bảng cụ thể từng field), quy tắc BLV label, quality, id ổn định.
- [ ] **Step 2:** Ghi quyết định Go/No-Go từng cổng (list, detail BLV, CORS path, AVPlay HLS). Ghi rõ phương án lùi nếu No-Go (nguồn user cung cấp / M3U trực tiếp).
- [ ] **Step 3:** Cập nhật `State.md` dự án + root; **dừng báo cáo user nếu No-Go**.

---

## Pha 1 — Data layer

### Task 1.1: Config sports + bump version 2.4.0

**Files:**
- Modify: `package.json`, `app/config.xml`, `app/js/config.js`, `scripts/verify.js` (`testConfigXmlAndHtml`), `README.md`

**Interfaces:** `WGT_CONFIG.sports = { brand, railLabel, leagues, refreshMs, cacheTtl, timeoutMs, sources }`; `WGT_CONFIG.storageKeys.sportsLeague = 'avswgt_v2_sports_league'`.

- [ ] **Step 1 (test):** Sửa `testConfigXmlAndHtml` kỳ vọng `2.4.0` ở package/config.xml/config.js; thêm assert `WGT_CONFIG.sports.leagues` có `epl` (Ngoại hạng Anh) + `laliga` (La Liga), `brand === 'Siêu Thể Thao'`, `storageKeys.sportsLeague` tồn tại. Chạy `npm test` → FAIL (đang 2.3.0).
- [ ] **Step 2:** Nâng `version: '2.4.0'` ở 3 file + `config.xml` description; thêm block `sports` vào `config.js` với dữ liệu nguồn chốt từ Pha 0: `leagues: [{id:'epl',name:'Ngoại hạng Anh'},{id:'laliga',name:'La Liga'}]`, `refreshMs: 30000`, `cacheTtl: { schedule: 120000, detail: 20000, staleMax: 1800000 }`, `timeoutMs: 8000`, `sources: [...]`.
- [ ] **Step 3:** `npm test` + `node scripts/package-wgt.js` (build lint) → PASS.
- [ ] **Step 4:** Commit `feat: config sports section and bump v2.4.0`.

### Task 1.2: `app/js/sports_parser.js` (thuần, không DOM/XHR)

**Files:**
- Create: `app/js/sports_parser.js`
- Test: `scripts/verify.js` thêm `testSportsParserV240()` dùng fixtures Pha 0

**Interfaces (toàn bộ ES5, gán `window.WGT_SPORTS_PARSER` hoặc global `var WGT_SPORTS_PARSER` giống `WGT_PARSER`):**
- `formatKickoff(ms)` → `{ time: 'HH:mm', date: 'DD/MM' }` theo GMT+7 (cộng 7h vào ms rồi lấy UTC getters).
- `normalizeStatus(rawStatus, nowMs, startTimeMs)` → `'scheduled'|'live'|'halftime'|'finished'|'postponed'` (fallback theo giờ nếu raw trống là nguồn+thời điểm có nguồn: chỉ khi raw trống).
- `formatStatus(match, nowMs)` → chuỗi hiển thị (`'LIVE 67\''`, `'HT'`, `'FT'`, `'20:00'`…), không throw khi thiếu field.
- `parseMatchList(raw, sourceId, leagueId)` → `{ leagueId, updatedAt, items: [Match] }`: map field, bỏ item thiếu tên đội/id, dedupe theo `id`, sort `startTimeMs` tăng dần, `score: null` nếu chưa đá; không throw với raw lỗi (trả `items: []`).
- `parseMatchDetail(raw, sourceId, match)` → Match + `streams[]` chỉ giữ `format === 'hls'`; sort stream `isVi` trước rồi label; dedupe URL.
- `toPlayerDetail(detail, streamIdx)` → payload cho `WGT_PLAYER.open`: `{ live:true, title:'Home vs Away', lang:'Trực tiếp', servers: streams.map(s=>({name:s.label, episodes:[{name:'TRỰC TIẾP', m3u8:s.url, live:true}]})), preferredServerIdx: streamIdx }`.

- [ ] **Step 1 (test):** Viết `testSportsParserV240()` với `expected_*.json`: kiểm giờ GMT+7 (ca 03:00 sáng không lệch ngày), sort, status mapping, score/minute, lọc stream HLS + sort BLV, raw rác không throw, `toPlayerDetail` map đúng server/episode và `live: true`.
- [ ] **Step 2:** Chạy `npm test` → FAIL do chưa có `WGT_SPORTS_PARSER`.
- [ ] **Step 3:** Viết `sports_parser.js` đủ các hàm trên (thuần, không side effect), thêm `<script src="js/sports_parser.js">` tạm vào `index.html` sau `js/parser.js` (sẽ hoàn thiện Task 2.1).
- [ ] **Step 4:** `npm test` → PASS toàn bộ; commit `feat(sports): parser and fixtures`.

### Task 1.3: `app/js/sports_api.js` (XHR + cache + dedupe + abort + failover)

**Files:**
- Create: `app/js/sports_api.js`
- Test: `scripts/verify.js` thêm `testSportsApiV240()`

**Interfaces:**
- `WGT_SPORTS_API.fetchSchedule(leagueId, onOk, onErr, opts)` → `{ abort }`; `onOk({ leagueId, sourceId, items, stale, updatedAt })`.
- `WGT_SPORTS_API.fetchMatchDetail(match, onOk, onErr, opts)` → `{ abort }`; `onOk(detail)` (có `streams`); nếu fail hết và không có cache → `onErr(msg)`.
- `WGT_SPORTS_API.clearCache()`.
- `opts`: `{ bypassCache, timeoutMs }`.

**Hành vi bắt buộc:** TTL cache (key `sports:schedule:<leagueId>`, `sports:detail:<id>`); in-flight dedupe cùng URL; abort xoá waiter/không gọi callback; duyệt sources theo thứ tự health (fail 2 lần → cooldown 45s, giống `api.js`); tất cả fail + còn cache trong `staleMax` → gọi `onOk` với `stale: true`; không dùng `fetch`, không ES6.

- [ ] **Step 1 (test):** Viết `testSportsApiV240()` với `FakeXHR` (theo mẫu `testApiCacheDedupAbort`): gọi lần 1 phát 1 XHR; gọi lần 2 trong TTL không phát thêm; 2 gọi song song cùng URL dùng chung 1 XHR; abort không gọi callback; nguồn 1 lỗi → nguồn 2 thành công + `sourceId` nguồn 2; tất cả lỗi + cache cũ → `stale: true`; detail trả streams đã parse.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `sports_api.js` (dựa pattern `xhrJson`/`cacheMap`/`inFlightMap` của `api.js`, không copy nguyên file anime), thêm script vào `index.html` sau `sports_parser.js`.
- [ ] **Step 4:** `npm test` → PASS; commit `feat(sports): API with cache and failover`.

---

## Pha 2 — UI & Navigation

### Task 2.1: Rail nút 8 + script tags + test vỏ app

**Files:** Modify `app/index.html`, `scripts/verify.js`.

- [ ] **Step 1 (test):** Cập nhật `testConfigXmlAndHtml`: đếm `<svg ` trong `#nf-rail-menu` = **8**; assert `js/sports_parser.js`, `js/sports_api.js`, `js/sports_views.js` được load (đúng thứ tự sau `js/api.js`, trước `js/app.js`); assert nút `data-route="sports"` tồn tại. `npm test` → FAIL.
- [ ] **Step 2:** Thêm nút `#rail-sports` (`data-route="sports"`) + SVG bóng đá + label `Thể Thao` vào `#nf-rail-menu`; thêm script `js/sports_views.js` placeholder (khai báo module rỗng nếu Task 2.2 chưa xong); sửa CSS rail nếu 8 nút tràn 1080px (giảm padding/margin trong `.nf-rail-btn`).
- [ ] **Step 3:** `npm test` + `node scripts/package-wgt.js` → PASS; commit `feat(sports): rail entry and scripts`.

### Task 2.2: `app/js/sports_views.js` — Hub (tab giải + 3 khối trận) + CSS

**Files:** Create `app/js/sports_views.js`; Modify `app/css/app.css` (block `/* Sports v2.4.0 */`); Test `testSportsViewsV240()` trong `scripts/verify.js`.

**Interfaces:**
- `WGT_SPORTS_VIEWS.renderSportsLoading(leagueId)`
- `WGT_SPORTS_VIEWS.renderSportsError(leagueId, errMsg, handlers)` → `handlers.onRetry()`
- `WGT_SPORTS_VIEWS.renderSportsHub(data, state, handlers)` → `data={leagueId, items, stale}`, `state={leagueId, activeTab, focus?}`; `handlers={onSelectLeague(id), onOpenMatch(match), onRetry()}`.
- DOM: root trong `#nf-main`, class `.nf-sports-hub`; brand `Siêu Thể Thao`; tab `.nf-sports-tab.nf-focusable` `data-sports-league="epl|laliga"` + `.nf-sports-tab-active`; 3 section `data-section="live|upcoming|finished"`; thẻ `.nf-sports-card.nf-focusable` `data-match-id`; badge live `.nf-sports-live-badge`; crest `<img>` fallback khối chữ cái `.nf-sports-crest-fallback`; badge BLV `.nf-sports-blv-pill` (`streams.length` nếu có, hoặc `hasStreams` từ list). Chỉ dùng `textContent`/API DOM, không `innerHTML` với dữ liệu nguồn.
- CSS: flexbox + margin (không grid/gap/var/aspect-ratio/backdrop-filter); tái dùng `.nf-btn`, `.nf-focusable`, theme body class; animation live pulse bằng opacity (an toàn Chromium 47).

- [ ] **Step 1 (test):** `testSportsViewsV240` (fake DOM): render hub với fixture có 1 live + 1 scheduled + 1 finished → assert 2 tab, đúng section, thẻ live có badge `LIVE` + phút + score, thẻ scheduled có giờ `HH:mm`, thiếu logo → fallback chữ cái, bấm tab gọi `onSelectLeague('laliga')`, click thẻ gọi `onOpenMatch(match)`, stale → có nhãn dữ liệu tạm, error view có nút retry focusable.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Viết `sports_views.js` + CSS; chạy `npm test` (gồm check CSS) + `node scripts/package-wgt.js` → PASS.
- [ ] **Step 4:** Commit `feat(sports): hub view`.

### Task 2.3: `sports_views.js` — Trang trận đấu (scoreboard + danh sách BLV + CTA)

**Files:** Modify `app/js/sports_views.js`, `app/css/app.css`; Test bổ sung trong `testSportsViewsV240()`.

**Interfaces:** `WGT_SPORTS_VIEWS.renderSportsMatch(detail, handlers)` → `handlers={onPlay(streamIdx), onRetry(), onBack()}`; DOM class `.nf-match-page`: scoreboard (`.nf-match-team`, score `.nf-match-score`, status `.nf-match-status`), danh sách `.nf-stream-item.nf-focusable` `data-stream-idx`, `data-stream-id` (label BLV + quality + badge `Tiếng Việt`), nút `.nf-match-play` (CTA xem BLV đang chọn; click → `onPlay(idx)`); trạng thái chưa có stream → thông báo "Chưa có luồng BLV, thử lại sau"+ retry; loading/error riêng.

- [ ] **Step 1 (test):** Bổ sung test: render detail 2 BLV → đúng 2 `.nf-stream-item`, thứ tự BLV Việt trước, click CTA gọi `onPlay(0)`, chọn BLV thứ 2 rồi CTA gọi `onPlay(1)`, detail không stream → hiện thông báo + retry, `onBack` gọi được.
- [ ] **Step 2:** `npm test` → FAIL; viết code; `npm test` + build lint → PASS.
- [ ] **Step 3:** Commit `feat(sports): match detail view`.

### Task 2.4: Route `sports` / `sportsMatch`, polling, focus/back, lưu tab giải

**Files:** Modify `app/js/app.js`, `app/js/storage.js`; Test `testSportsRoutesV240()` trong `scripts/verify.js`.

**Interfaces:**
- `WGT_STORAGE.getSportsLeague()` / `setSportsLeague(id)` (validate chỉ `epl|laliga`, fallback `epl`, key `avswgt_v2_sports_league`).
- `app.js`: `routesMap.sports = function(){ pushRoute({ type:'sports', leagueId: WGT_STORAGE.getSportsLeague() }); }`; `setActiveRail('sports')`; route `sports` gọi `WGT_SPORTS_API.fetchSchedule`, `WGT_SPORTS_VIEWS.renderSportsHub`; route `sportsMatch` nhận `{ matchId, leagueId, match, streamIdx }` gọi `fetchMatchDetail` + `renderSportsMatch`.
- `launchSportsPlayer(detail, streamIdx)`: `var payload = WGT_SPORTS_PARSER.toPlayerDetail(detail, streamIdx); WGT_PLAYER.open(payload, streamIdx, 0, 0, { onFocusRequest: ..., onClose: function(){ renderRoute(currentRoute, true); } });`
- Polling: biến `sportsTimer`; hàm `scheduleSportsPoll(route)` (setTimeout `WGT_CONFIG.sports.refreshMs`) chỉ chạy khi `currentRoute.type==='sports'` + `!document.hidden` + `!WGT_PLAYER.isActive()`; trước khi re-render lưu `WGT_REMOTE.captureFocusState()`, sau render gọi `restoreFocusState`; đổi tab/giải hoặc rời route (`pushRoute`, `goBack`, visibilitychange hidden) → `clearTimeout(sportsTimer)` + abort handle cũ. Bỏ qua repaint nếu dữ liệu không đổi (so timestamp/score/status).
- Back từ `sportsMatch` → `sports` giữ `leagueId`; back từ `sports` theo navStack như các route khác.

- [ ] **Step 1 (test):** `testSportsRoutesV240`: storage league persist/validate; `routesMap` có `sports`; (fake DOM nhẹ theo mẫu các test app/router hiện có) gọi route `sports` → gọi `fetchSchedule` + render hub; chọn tab → lưu league + fetch league mới; chọn trận → route `sportsMatch` → fetchDetail + render match; `launchSportsPlayer`/`toPlayerDetail` tạo payload `live: true` + đúng server; rời route clear timer (assert qua hook/export test hoặc fake timer).
- [ ] **Step 2:** `npm test` → FAIL; viết code app.js/storage.js; `npm test` → PASS.
- [ ] **Step 3:** Commit `feat(sports): routes, polling and focus`.

---

## Pha 3 — Player live mode

### Task 3.1: `player.js` — chế độ live cơ bản

**Files:** Modify `app/js/player.js`; Test `testLivePlayerModeV240()`.

**Interfaces:** `WGT_PLAYER.isLive()` (export); nhận diện live từ `state.detail.live === true` hoặc episode `.live === true`.

**Hành vi:**
- `playEpisode`: khi live — `resumeSec = 0`; không gọi `saveProgress`; `hideSkipIntro()`; `hideNextPrompt(false)`; không set `introSkippedOrPassed` timer; OSD title = `detail.title`, sub = server name + ` • TRỰC TIẾP`; hiện nhãn `LIVE` (ẩn/disable `.nf-scrubber`, `#nf-time-cur/#nf-time-dur` hoặc hiển thị `LIVE`), ẩn nút `#nf-osd-next`; `updateTimelineUI` chạy nhánh live không đọc duration/không seek.
- `saveProgress`/`markEpisodeWatchedFromPlayer`/`getSavedProgress`: early-return khi live (không ghi history, không lưu vị trí).
- `seekBy/seekStep`: live → no-op (không gọi avplay.seekTo/html5 currentTime).
- `handleStreamEnded`: live → không hiện Next Prompt, không auto-next (xử lý reconnect ở Task 3.2).
- `close`: live → `stopEngines()` + đóng UI, không lưu progress.
- Luồng VOD giữ nguyên 100% hành vi.

- [ ] **Step 1 (test):** `testLivePlayerModeV240` (dùng harness fake DOM/avplay như `testPhase3PlayerOsdUpgrades`): open payload live → `isLive()===true`, avplay open/play gọi đúng URL m3u8, `#nf-skip-intro-float` & `#nf-next-card` ẩn/không mở, `saveProgress` không ghi localStorage history, `seekBy(10)`/`seekStep(1)` không gọi seekTo, `handleStreamEnded` không mở next prompt; mở VOD (detail.live không có) → hành vi cũ giữ nguyên.
- [ ] **Step 2:** `npm test` → FAIL; implement; `npm test` → PASS.
- [ ] **Step 3:** Commit `feat(player): live mode core`.

### Task 3.2: Live reconnect, đổi BLV, drawer live, thông báo lỗi

**Files:** Modify `app/js/player.js`; Test bổ sung `testLivePlayerReconnectV240()`.

**Hành vi:**
- Khi live và AVPlay/HTML5 báo lỗi hoặc `oncomplete` bất thường: overlay buffering với text `Mất tín hiệu — đang kết nối lại (n/3)...`; tự thử lại cùng URL sau 1500ms, 3000ms (tối đa 3 lần); hết lượt → hiện `#nf-player-err-actions` với text phù hợp live ("Không thể phát luồng trực tiếp") + nút `Thử lại` (reset retry, play lại stream hiện tại) + nút `Đổi BLV` (gọi `cycleServer()`/mở drawer).
- `cycleServer`/nút `#nf-osd-server` đổi BLV kế tiếp (gọi `playEpisode(newServerIdx, 0)`), reset retry count; khi live OSD server label = tên BLV.
- Drawer khi live: tiêu đề `Chọn BLV`, chỉ hiện danh sách server/BLV (ẩn grid tập nếu mỗi server chỉ 1 episode), chọn BLV → play luôn + đóng drawer.
- `startAvplay`/`startHtml5Fallback` khi switch stream: bảo đảm `stopEngines()`/`close()` trước khi `open()` mới; không gọi chồng.
- Cập nhật `isLive` khi đổi BLV/stream vẫn true.

- [ ] **Step 1 (test):** `testLivePlayerReconnectV240`: giả lập avplay `onerror` 2 lần rồi thành công → đếm retry 2, text đúng, lần 3 play lại URL; lỗi 4 lần → `#nf-player-err-actions` hiện, nút Thử lại reset & play, nút Đổi BLV gọi `cycleServer()`; drawer live hiện title `Chọn BLV` + chọn BLV đổi đúng URL; `playEpisode` switch gọi close/open không double.
- [ ] **Step 2:** `npm test` → FAIL; implement; `npm test` → PASS (kể cả VOD cũ).
- [ ] **Step 3:** Commit `feat(player): live reconnect and BLV switch`.

### Task 3.3: Rà soát key remote cho live (không đổi nếu không cần)

**Files:** Modify `app/js/remote.js` chỉ khi test chứng minh cần; Test bổ sung trong `testLivePlayerModeV240`.

- [ ] **Step 1 (test):** Giả lập phím trong live: `LEFT/RIGHT` khi OSD ẩn/hiện không gọi `seekBy/seekStep` có tác dụng (no-op), `GREEN/CH_UP` không đổi tập gây lỗi, `BACK` đóng player sạch, `ENTER` toggle play/pause vẫn hoạt động; `PLAY_PAUSE` vẫn hoạt động.
- [ ] **Step 2:** Nếu test fail → sửa nhỏ trong `remote.js` (`handlePlayerKey` gọi `WGT_PLAYER.isLive()` để bỏ qua seek/step; giữ nguyên key khác). `npm test` → PASS.
- [ ] **Step 3:** Commit `fix(remote): live player key handling` (chỉ khi có sửa).

---

## Pha 4 — QA, Build, Deploy, Tài liệu

### Task 4.1: Chạy toàn bộ verify + lint

- [ ] **Step 1:** `npm test` → toàn bộ suite PASS (cũ + mới), ghi số test.
- [ ] **Step 2:** Kiểm thủ công grep cấm: `grep -nE "\b(const|let)\s|=>|\`|\.includes\(|Array\.from|Object\.assign" app/js/sports_*.js` → rỗng (hoặc dùng lint của package-wgt).
- [ ] **Step 3:** Commit nếu còn thay đổi test.

### Task 4.2: Build + ký WGT v2.4.0

- [ ] **Step 1:** `npm run build` → PASS, sinh `dist/AnimeVietsubTV-2.4.0.wgt` + `dist/AnimeVietsubTV.wgt`.
- [ ] **Step 2:** `npm run sign` → PASS, sinh `dist/AnimeVietsubTV.wgt` + `dist/AnimeVietsubTV-Tizen7Plus.wgt`, copy `/storage/emulated/0/Download/`.
- [ ] **Step 3:** Kiểm archive: `tar -tf dist/AnimeVietsubTV-2.4.0.wgt | grep -E "sports_|config.xml|index.html"` đủ file; `ls -l dist/*2.4.0*`.

### Task 4.3: Nghiệm thu trên TV Tizen thật (thủ công)

Checklist ghi kết quả từng mục (không tự `screencap`):
- [ ] Cài/update WGT giữ nguyên app id; app mở bình thường; anime home/search/detail/phát VOD vẫn hoạt động (regression check).
- [ ] Rail có 8 nút, D-pad lên/xuống tới **Thể Thao**, mở hub đúng brand + 2 tab giải.
- [ ] Tab EPL/La Liga đổi đúng danh sách; giờ hiển thị GMT+7 đúng; trận 00:00–05:00 không lệch ngày; sắp xếp theo giờ.
- [ ] Trận live hiện badge LIVE + phút + tỷ số; sau `refreshMs` cập nhật; rời mục/ẩn app timer dừng (không log request tiếp).
- [ ] Mở trận → chọn BLV → AVPlay phát mượt; OSD hiện `TRỰC TIẾP`; LEFT/RIGHT không tua; không thêm vào Tiếp tục xem.
- [ ] Đổi BLV giữa chừng OK; ngắt mạng ngắn → hiện reconnect rồi tự phát lại; lỗi hẳn → hiện Thử lại/Đổi BLV; Back thoát sạch (không còn tiếng/AVPlay treo).
- [ ] Nguồn chậm/lỗi → error view + Thử lại hoạt động; stale cache hiện nhãn dữ liệu tạm (nếu có).
- [ ] Ghi kết quả thực đo vào `State.md` dự án (không gọi PASS khi chưa đo).

### Task 4.4: Tài liệu & tri thức

- [ ] Cập nhật `README.md` (mô tả mục Thể Thao v2.4.0, cấu hình nguồn, build/sign).
- [ ] Cập nhật `animevietsub-tizen-wgt/State.md` (baseline, quyết định Pha 0, kết quả test/deploy).
- [ ] Thêm bài học mới vào `exp.md` nếu Pha 0/3 phát hiện điều tái dùng được (CORS Tizen, AVPlay live, token stream).

---

## Quyết định cần user chốt trước khi thực thi

1. **Nguồn upstream thật**: "Siêu Thể Thao" không có website — đồng ý để mình khảo sát các site bóng đá VN có EPL + La Liga + BLV tiếng Việt (CakhiaTV, Sút Bóng TV, NLive, XoiLac/Socolive/90Phut…) rồi chọn nguồn đạt cổng Pha 0, hay bạn có nguồn/playlist M3U/tài khoản riêng muốn chỉ định?
2. **CORS**: nếu Tizen WebView chặn XHR trực tiếp, bạn có đồng ý phương án Cloudflare Worker proxy miễn phí (mình viết code + hướng dẫn deploy) không, hay ưu tiên nguồn có CORS mở/JSONP?
3. **Phạm vi MVP**: chỉ trực tiếp (live) + lịch/tỷ số EPL & La Liga, chưa highlight/xem lại — đúng ý bạn?
4. **Tên & version**: rail label "Thể Thao", tiêu đề mục "Siêu Thể Thao", version `2.4.0` — ổn không?

Sau khi duyệt plan, chọn cách thực thi: **Native** (mình làm tuần tự trong phiên này — đề xuất vì các module nhỏ liên kết chặt và có gate thiết bị) hay **Subagent-driven** (mỗi task một subagent + reviewer riêng).
