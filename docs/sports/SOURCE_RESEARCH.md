# Siêu Thể Thao — Pha 0: Khảo sát nguồn bóng đá EPL / La Liga + BLV tiếng Việt

- **Thời điểm đo:** 2026-12-18 21:10–21:35 (+07, GMT+7), trên Termux Android ARM64 (mạng mở, `curl`/`jq`/`python3`).
- **Phạm vi Pha 0:** chỉ khảo sát nguồn, CORS, định dạng stream và chốt hợp đồng dữ liệu. Chưa viết code tính năng Pha 1–4.
- **Ký hiệu bằng chứng:** `[ĐO]` = đo bằng lệnh thật trong lượt này (command/HTTP code/header ghi kèm); `[SUY]` = suy luận/chưa kiểm chứng trực tiếp.

## 1. Kết luận nhanh

- **Nguồn chính (Go):** JSON API `live-api.keovip88.net` (mirror `live-api.keonhacaitp.one`) — cùng backend với site `keovip88.net` / `giovang.store` và plugin `colatv-live-plugin` của `bongdahomnay.biz` (Sút Bóng TV).
  - `GET /storage/livestream/all.json`: lịch + kết quả (FT/NS/PEND), có **EPL** ("Ngoại hạng Anh", `league.code=ENG PR`, id `97`) và **La Liga** (`SPA D1`, id `140`).
  - `GET /storage/livestream/live.json`: các trận đang trực tiếp (`is_live:true`, `status_code` 1H/2H/LIVE, `live_time` = phút).
  - `GET /api/fixtures/{id}`: chi tiết trận, có `blv[]` gồm `blv_key`, `blv_name`, `pc_stream_url`, `mobile_stream_url` (HLS `.m3u8`).
  - **CORS mở:** `all.json`/`live.json` trả `Access-Control-Allow-Origin: *`; `api/fixtures/{id}` phản chiếu (`reflect`) mọi `Origin` (kể cả `null`/`file://`) kèm `Access-Control-Allow-Credentials: true`; `.m3u8` và segment `.ts` trả `Access-Control-Allow-Origin: *`.
- **Nguồn dự phòng (live-only, JSONP):** Socolive `json.vnres.co/all_live_rooms.json` + `/room/{roomNum}/detail.json` — JSONP (không có ACAO), trả danh sách phòng live kèm BLV và `stream.hdM3u8` có `auth_key` TTL ~1 giờ; `.m3u8`/`.ts` trả `ACAO: *`.
- **Không chọn:** CakhiaTV, NLive, Xoilac, 90Phut, Khô Gà TV, Keolive (không có JSON API CORS mở/HLS đo được; chi tiết bảng dưới).
- **Chưa đo được:** XHR trong Tizen WebView thật và phát AVPlay trên TV — xem mục 6.

## 2. Bảng đánh giá ứng viên

| Nguồn / domain đo | HTTP + CORS (`Origin: http://localhost`) `[ĐO]` | List theo giải / endpoint | Detail + BLV tiếng Việt | Stream | Kết luận |
|---|---|---|---|---|---|
| **Keovip / Keonhacai (nguồn chính)** `live-api.keovip88.net`, `live-api.keonhacaitp.one` | `all.json` 200, `ACAO: *`; `live.json` 200, `ACAO: *`; `api/fixtures/{id}` 200, `ACAO` reflect Origin + credentials true; `.m3u8`/`.ts` 200, `ACAO: *` | `GET /storage/livestream/all.json` (121 trận: 85 FT, 33 NS, 3 PEND); lọc `type==='football'` + `league.title==='Ngoại hạng Anh'` hoặc `'La Liga'` (hoặc `league.code` `ENG PR`/`SPA D1`). `GET /storage/livestream/live.json` cho trận live. | `GET /api/fixtures/{id}` → `response.blv[]` có `blv_name` (vd EPL: "Đầu cầu cò: Trĩ + Tỵ"; La Liga: "Bee"); 1 BLV/trận mẫu. | `blv[].pc_stream_url` / `mobile_stream_url` là `.m3u8` (HLS). Trận live mẫu (giải Ả Rập Xê Út) trả `#EXTM3U` 200 + `.ts` 2.4 MB sync `0x47`. Trận EPL/La Liga sắp đá (20-12) trả URL `.m3u8` nhưng hiện **404** (token/placeholder chưa active). | **CHỌN — nguồn chính** |
| **Sút Bóng TV** `xembongda24h.net` → `bongdahomnay.biz` (plugin ColaTV) | HTML 200, **không ACAO** (`text/html`, 528 KB). API nền `api.gvapi.cc` / `api.cltvlv.com` trả `ACAO: *`. `api.colaapis6.com` resolver trả `ACAO: *`. | `GET https://api.gvapi.cc/api/matches` (mirror `api.cltvlv.com`) 200 `ACAO: *`, `data` 100 trận; lọc `competitionName` chứa "Ngoại hạng Anh"/"Vô địch Quốc gia Tây Ban Nha". `GET /api/match/detail_live` 200 `ACAO: *` nhưng là livescore toàn cầu, không phải detail trận. | `anchorAppointmentVoList[].nickName` (BLV), `playStreamAddress2`/`servers[]` `.m3u8`; nhưng đối chiếu thấy gán BLV có vẻ lệch (BLV REVIVE gắn Liverpool–Tottenham nhưng `houseName` là "AFF U19 Indonesia U19 vs Viet Nam U19"). | `.m3u8`/`.flv` trên `live05.wecile.app`; `.m3u8` live mẫu 200 `#EXTM3U` `ACAO` reflect Origin. | Dự phòng cấp 2; chất lượng gán BLV chưa đáng tin `[ĐO]` |
| **Socolive (JSONP backend)** `json.vnres.co` | `all_live_rooms.json` 200 `content-type: application/json`, **không ACAO**; trả JSONP `all_live_rooms({...})`. `/room/{n}/detail.json` 200 JSONP `detail({...})`, không ACAO. `.m3u8`/`.ts` trên `pull.niues.live` 200 `ACAO: *`. | `GET /all_live_rooms.json?v=<ts>`: 72 phòng đang live; tiêu đề dạng `KSA PR: Al Khaleej vs Diraiyah`; không có lịch sắp tới. | `GET /room/532081/detail.json?v=<ts>` → `data.room.anchor.nickName` ("BLV ALEX"), `data.room.title`; `data.stream.hdM3u8`. Phải dùng `<script>` JSONP (không XHR được vì thiếu ACAO). | `stream.hdM3u8` = `https://pull.niues.live/live/stream-<room>_lhd.m3u8?auth_key=…`; 200 `#EXTM3U`; `.ts` 859 KB sync `0x47`; `auth_key` hết hạn ~1 giờ (expiry đo được tại 21:20 +07). | **CHỌN — dự phòng live-only** |
| **CakhiaTV** `cakhiatv.life` → `cakhia5.live` | 200 HTML 185,816 B, **không ACAO**. | HTML WordPress, thấy chuỗi `ajax.php`, `wp-json`; chưa thấy JSON API công khai ổn định. | Chưa có endpoint detail JSON đo được. | Không đo được `.m3u8` trực tiếp; player nhúng/iframe `[SUY]`. | Không chọn (cần scrape/iframe) |
| **Xoilac** `xoilac-tv-ttbd.live` → `xoi-lac.lat`; `xoilacz.io`, `xoiche1.live`, `xoilaczaz.cc` | `xoi-lac.lat` 200 HTML 475 KB, **không ACAO**; các domain `xoilacz.io`/`xoiche1.live`/`xoilaczaz.cc` trả lỗi kết nối `000` lúc đo. | Repo cộng đồng `csev7n/xoilacz-iptv` (cập nhật 18-12-2026) `playlist.m3u`: link `.flv` `live1.quickscoreboardz.com/live/channel*.flv?wsSecret=…&wsABSTime=…` kèm `Referer` xlz + UA bắt buộc. Repo `hn029271-prog/xoilac-playlist` dùng Playwright bắt `.m3u8` trên `xoiche1.live` (domain chết lúc đo). | Playlist có group-title (Football…) nhưng không có BLV label rõ ràng; repo `hoangcon1808/xoilac` (16-10-2026) dùng `xoilacz.io`/`devolvedai.com` sinh `matches.json` + URL FLV. | FLV (không phải HLS) là định dạng chính; cần headless browser/Playwright để bắt `.m3u8` `[ĐO từ repo]`. | Không chọn — FLV/iframe, không đạt cổng HLS AVPlay |
| **NLive** `nliveapp.com` | 200 HTML 368 KB, **không ACAO**; Next.js. | Theo ghi chú State cũ: dùng api-sports.io league id 39/140 `[SUY/chưa đo lại]`; HTML chỉ thấy `_next/image`, `/api/go?tenant=seo_matrix`. | Chưa đo được BLV. | Chưa đo được `.m3u8`. | Không chọn (chưa qua cổng CORS/HLS) |
| **90Phut** `90phut.us` / `90phut.tv` / `90phut.live` / `90phut.xyz` | `90phut.us` 403 CF (5,683 B); các domain còn lại `000`. | — | — | — | Không truy cập được |
| **Khô Gà TV** `khogatv.com` / `.tv` / `.net` / `.live` | Tất cả lỗi kết nối `000`. | — | — | — | Không truy cập được |
| **Keolive** `keolive.com` | 200 HTML 943 B (landing link `keolive.net`), **không ACAO**. | Chỉ trang giới thiệu/chuyển hướng lúc đo. | — | — | Không chọn |

### 2.1. Lệnh đo tiêu biểu (tái lập)

```bash
# 1) List + CORS
curl -s -D - -o all.json -H "Origin: http://localhost" \
  https://live-api.keovip88.net/storage/livestream/all.json | grep -iE "^HTTP/|access-control"
# → HTTP/2 200 ; access-control-allow-origin: *

# 2) Detail + CORS reflect
curl -s -D - -o detail.json -H "Origin: http://localhost" \
  https://live-api.keovip88.net/api/fixtures/6b1c8eb165527268f9cd0ac1 | grep -iE "^HTTP/|access-control"
# → HTTP/2 200 ; access-control-allow-origin: http://localhost ; access-control-allow-credentials: true
# Origin: null / file:// / https://example.com đều được reflect tương ứng (đã đo).

# 3) HLS live sample (cùng API, trận VĐQG Ả Rập Xê Út id 6b0776c424d46db870f94bcf)
curl -s -D - -o live.m3u8 -A "" -H "Origin: http://localhost" \
  "https://pzhgifbkllliv.vcdn.cloud/STREAM_TOKEN_hd/STREAM_TOKEN_hd@720p.m3u8" | grep -iE "^HTTP/|access-control|content-type"
# → HTTP/2 200 ; content-type: application/vnd.apple.mpegurl ; access-control-allow-origin: *
# → nội dung bắt đầu "#EXTM3U"
# Segment .ts đầu tiên: HTTP/2 200 ; content-type: video/mp2t ; access-control-allow-origin: * ; byte đầu 0x47 (MPEG-TS)

# 4) Socolive JSONP (không ACAO → dùng JSONP script tag)
curl -s -D - -o sc.txt -H "Origin: http://localhost" \
  "https://json.vnres.co/room/532081/detail.json?v=$(date +%s)" | grep -iE "^HTTP/|access-control"
# → HTTP/2 200 ; content-type: application/json ; KHÔNG có access-control-allow-origin
# → body: detail({"code":200,...}) 
```

- `ffprobe` trên máy này lỗi liên kết động (`CANNOT LINK EXECUTABLE "ffprobe": library "libavdevice.so.63" not found`) `[ĐO]` → kiểm HLS bằng HTTP header + `#EXTM3U` + chữ ký byte `0x47` của segment `.ts`.
- Không cần UA/Referer/cookie/login/captcha cho các endpoint API và `.m3u8` của nguồn chính (đã thử `-A ""`, không Referer → 200) `[ĐO]`.
- Logo đội (`images.keovip88.net/images/teams/*.png`) trả 200 `image/png` `[ĐO]`; `<img>` trên Tizen không cần CORS.

## 3. Payload thật đã lưu (fixtures, đã sanitize)

Thư mục `scripts/fixtures/sports/` (giữ nguyên shape gốc, thay token stream bằng `STREAM_TOKEN`):

| File | Nội dung |
|---|---|
| `keovip_list_epl.json` | `all.json` đã lọc còn trận EPL duy nhất trong cửa sổ: Liverpool vs Tottenham Hotspur (`id=6b1c8eb165527268f9cd0ac1`, `time_start=1797701400`, `status_code=NS`, `blv=["daucauliver"]`). |
| `keovip_detail_epl.json` | Detail trận trên: `blv[0].blv_name="Đầu cầu cò: Trĩ + Tỵ"`, URL `.m3u8` đã sanitize. |
| `keovip_list_laliga.json` | `all.json` đã lọc 2 trận La Liga: Osasuna vs Villarreal (`…ac5`, 00:30 20-12, `blv=["blv-beo"]`) và Barcelona vs Real Sociedad (`…b63`, 03:00 20-12, `blv=["blv-nem"]`). |
| `keovip_detail_laliga.json` | Detail Osasuna vs Villarreal: `blv[0].blv_name="Bee"`, URL `.m3u8` đã sanitize. |
| `keovip_list_live_sample.json` | Trận live mẫu cùng API (`Al Khaleej Club vs Al-Draih`, `status_code=2H`, `live_time=56`, `is_live=true`, score 1–3) — dùng cho test trạng thái live/minute/stats. |
| `keovip_detail_live_sample.json` | Detail trận live mẫu: `blv[0].blv_name="Tèo"`, URL `.m3u8` đã sanitize. |
| `expected_epl.json` / `expected_laliga.json` | Kết quả normalize mong đợi theo Data contract (xem mục 4). |

Lưu ý dữ liệu đo `[ĐO]`:
- Cửa sổ lịch `all.json` tại 21:16 +07 phủ 17-12 → 20-12 (121 mục, gồm nhiều môn). **EPL chỉ có 1 trận**, La Liga 2 trận trong cửa sổ; không phải toàn bộ vòng đấu EPL/La Liga. Nguồn phụ `gvapi.cc` có nhiều trận EPL/La Liga hơn (9 trận) nhưng gán BLV chưa nhất quán (xem bảng).
- Trận chưa đá (NS) trả `score` là mảng rỗng `[]`; trận FT/live trả `score.fulltime.{home,away}` dạng số đôi khi là chuỗi (`detail` trận NS trả `"0","0"` chuỗi).
- Trận chưa đá có URL `.m3u8` trong detail nhưng **HTTP 404** lúc đo (cùng lúc trận live cùng API trả 200). Cần re-fetch detail khi trận bắt đầu/khi live; chưa chứng minh được URL EPL/La Liga live cho tới 20-12 00:30 (giờ VN).

## 4. Mapping raw → `Match` / `streams` (Data contract)

### 4.1. Quy tắc chung

| Trường đích | Nguồn raw (keovip) | Quy tắc |
|---|---|---|
| `id` | `response.id` / `response.fi` | `'stt_<sourceId>_<rawId>'`; `sourceId = 'keovip'` ⇒ vd `stt_keovip_6b1c8eb165527268f9cd0ac1`. |
| `sourceId` | — | hằng `'keovip'`. |
| `leagueId` | `league.title` / `league.code` | `'Ngoại hạng Anh'`/`ENG PR`/id `97` → `'epl'`; `'La Liga'`/`SPA D1`/id `140` → `'laliga'`. |
| `leagueName` | — | `'Ngoại hạng Anh'` cho `epl`; `'La Liga'` cho `laliga`. |
| `home.name` / `away.name` | `teams.home.name` / `teams.away.name` | lấy nguyên văn, trim. |
| `home.short` / `away.short` | — | 3 ký tự đầu (chữ in hoa, bỏ khoảng trắng/phi chữ): `Liverpool→LIV`, `Tottenham Hotspur→TOT`, `Osasuna→OSA`, `Villarreal→VIL`, `Barcelona→BAR`, `Real Sociedad→REA`. |
| `home.logo` / `away.logo` | `teams.home.logo` / `teams.away.logo` | URL ảnh; rỗng → `''` (UI fallback chữ cái). |
| `startTimeMs` | `time_start` (giây) | `time_start * 1000`. Giá trị API đã là epoch của giờ VN (vd `1797701400` = 20-12-2026 00:30 +07); hiển thị `HH:mm`/`DD/MM` bằng GMT+7 (cộng 7h rồi đọc UTC getters). |
| `status` | `status_code` + `status` | `NS`→`scheduled`; `1H`/`2H`/`LIVE` hoặc `is_live===true`→`live`; `HT`→`halftime`; `FT`→`finished`; `PEND`/`POSTP`/`CANC`→`postponed`. Nếu `status_code` trống: fallback chuỗi tiếng Việt ("Chưa bắt đầu"/"Đang diễn ra"/"Kết thúc"/"Bị hoãn"), cuối cùng fallback theo giờ (`now < start` scheduled; `now <= start+150m` live; còn lại finished). |
| `minute` | `live_time` | Chỉ `live`/`halftime`: số nguyên (`live_time`, vd 56); `HT` → `45`; trạng thái khác → `null`. |
| `score` | `score.fulltime` | Chỉ khi `live`/`halftime`/`finished` và có `fulltime`: `{ home: Number(fulltime.home), away: Number(fulltime.away) }`; `scheduled`/`postponed` → `null` (kể cả detail NS có `"0","0"`). |
| `streams` (list) | — | `[]` (chỉ detail mới có stream). |
| `streams[].id` | `blv[].blv_key` | `'blv-' + blv_key.strip(/^blv-/)` ⇒ `daucauliver→blv-daucauliver`, `blv-beo→blv-beo`. |
| `streams[].label` | `blv[].blv_name` | nguyên văn (vd `Đầu cầu cò: Trĩ + Tỵ`, `Bee`). |
| `streams[].url` | `blv[].pc_stream_url` trước, fallback `mobile_stream_url`, `link_stream_hd`, `link_stream_sd` | lấy URL đầu tiên không rỗng. |
| `streams[].format` | URL | chứa `.m3u8` → `'hls'`; `.flv` → `'flv'`; khác → `'other'`. Chỉ giữ `format==='hls'` cho MVP. |
| `streams[].quality` | URL / `link_stream_hd` | URL chứa `_hd`/`@720p` hoặc `link_stream_hd` non-empty → `'HD'`; còn lại `'SD'`. |
| `streams[].isVi` | — | `true` (nguồn BLV tiếng Việt; xem mục 5). |
| Thứ tự stream | — | lọc `hls`, dedupe URL, sort `isVi` trước rồi `label` tăng dần. |
| Thứ tự list | — | sort `startTimeMs` tăng dần; dedupe `id`. |

### 4.2. Trạng thái live / halftime (từ mẫu live)

- `keovip_list_live_sample.json`: `status_code:"2H"`, `is_live:true`, `live_time:56`, `score.fulltime:{home:1,away:3}` ⇒ `status:'live'`, `minute:56`, `score:{home:1,away:3}`.
- `HT` dự kiến có `status_code:"HT"` + `live_time:45` `[SUY từ khung mã status_code]`; parser vẫn nhận cả text "Hiệp 1"/"Nghỉ giữa hiệp"/"Hiệp 2".
- `live.json` chỉ chứa trận đang live; `all.json` chứa NS/FT/PEND ⇒ pha 1 sẽ gộp `live.json` (ưu tiên trạng thái live) + `all.json`, dedupe theo `id`.

### 4.3. Ví dụ normalize (trong `expected_*.json`)

- EPL: Liverpool vs Tottenham, `startTimeMs=1797701400000` → GMT+7 `00:30 · 20/12`; list `status:'scheduled'`, `score:null`; detail `streams:[{id:'blv-daucauliver', label:'Đầu cầu cò: Trĩ + Tỵ', format:'hls', quality:'HD', isVi:true}]`.
- La Liga: Osasuna vs Villarreal (00:30 20/12, `blv-beo`/`Bee`) và Barcelona vs Real Sociedad (`startTimeMs=1797710400000` = 03:00 20/12 GMT+7 — ca kiểm tra không lệch ngày).

## 5. Cổng Go/No-Go Pha 0

| Cổng | Kết quả | Bằng chứng đo | Điều kiện / rủi ro còn lại |
|---|---|---|---|
| **1. Danh sách giải EPL/La Liga** | **GO** | `all.json` 200 `ACAO:*`; lọc được 1 trận EPL (Liverpool–Tottenham) + 2 trận La Liga; payload thật lưu fixtures. | Độ phủ lịch trong cửa sổ ~3 ngày chỉ có các trận nguồn đăng (không đầy đủ mọi vòng đấu). Có thể gộp `live.json` khi trận đang đá. |
| **2. Chi tiết có BLV tiếng Việt** | **GO** | `api/fixtures/{id}` 200; EPL có `blv_name="Đầu cầu cò: Trĩ + Tỵ"`; La Liga có `blv_name="Bee"`; 1 BLV/trận mẫu. | Tên BLV là biệt danh tiếng Việt; không phải mọi trận đều có nhiều BLV (mẫu 1). Cần re-fetch detail khi mở trang trận. |
| **3. CORS path** | **GO (đo bằng curl)** | `all.json`/`live.json` `ACAO:*`; detail reflect mọi Origin (kể cả `null`, `file://`) + credentials; `.m3u8`/`.ts` `ACAO:*`; không cần header tùy biến ⇒ XHR GET đơn giản không preflight. | **Chưa đo XHR trong Tizen WebView thật** (không có TV trong phiên) — cần xác nhận khi cài WGT. Nếu Tizen chặn bất thường dù header mở: fallback JSONP Socolive hoặc Cloudflare Worker proxy (phương án lùi, chưa viết vì cổng đạt). |
| **4. Stream HLS `.m3u8` khả thi cho AVPlay** | **GO có điều kiện** | Cùng endpoint detail: trận live mẫu trả `.m3u8` 200 `#EXTM3U`, `content-type: application/vnd.apple.mpegurl`, segment `.ts` 200 `video/mp2t` byte sync `0x47`, `ACAO:*`. Nguồn dự phòng Socolive cũng 200 `#EXTM3U` + `.ts` 0x47. EPL/La Liga BLV URLs đều là `.m3u8`. | URL `.m3u8` của trận EPL/La Liga **chưa đá hiện 404** (đã đo 21:17); chỉ khẳng định được khi trận live (20-12 00:30/03:00 GMT+7) hoặc khi triển khai TV. **Chưa test AVPlay trên TV** (không có TV trong phiên). Không dùng được `ffprobe` trên máy này (`libavdevice.so.63` thiếu). |

**Quyết định Pha 0: GO (có điều kiện) sang Pha 1** với nguồn chính Keovip (`live-api.keovip88.net`, mirror `live-api.keonhacaitp.one`) + dự phòng live Socolive JSONP (`json.vnres.co`). Hai điều kiện nghiệm thu còn lại (không chặn viết code theo plan):
1. Xác nhận XHR + AVPlay trên TV Tizen thật (Task 4.3/0.2 bước TV).
2. Khi trận EPL/La Liga bắt đầu, xác nhận detail trả `.m3u8` 200 `#EXTM3U`; nếu vẫn 404/không phát được → chuyển sang fallback Socolive/gvapi hoặc yêu cầu user cung cấp nguồn/M3U.

**Phương án lùi nếu Tizen/CORS hoặc HLS thất bại ở nghiệm thu TV:**
- Dùng JSONP `<script>` cho Socolive `json.vnres.co` (live-only; cần map tiêu đề `ENG PR`/`ESP D1` chưa kiểm chứng).
- Hoặc Cloudflare Worker proxy GET allowlist domain (chưa viết vì chưa cần theo điều kiện Pha 0; khi cần sẽ tạo `tools/sports_proxy_worker.js` + `docs/sports/PROXY_DEPLOY.md`).
- Hoặc user cung cấp nguồn/playlist M3U riêng.

## 6. CORS & AVPlay verdict — giới hạn đo trên điện thoại

- **Đã đo được (curl trên Android/Termux):** header CORS của các endpoint và `.m3u8`/`.ts` ở mục 2–3; HLS trả `#EXTM3U` + segment MPEG-TS `0x47`.
- **Chưa thể đo:** XHR thực tế trong Tizen WebView trên TV (app WGT, `<access origin="*">` + privilege internet) và phát `webapis.avplay` trên TV — phiên này không có TV Tizen. **Không tuyên bố đã PASS Tizen/AVPlay.**
- **Cần user xác nhận ở bước nghiệm thu TV:** mở app trên TV, kiểm XHR tới `live-api.keovip88.net` (all.json, live.json, api/fixtures/{id}) không bị chặn CORS/mixed-content, và AVPlay phát được `.m3u8` live (kể cả khi cần Referer/UA — hiện curl không cần).
- **Proxy:** không tạo `tools/sports_proxy_worker.js` trong lượt này vì nguồn chính đã có `Access-Control-Allow-Origin` mở/reflect và nguồn dự phòng có JSONP, đúng điều kiện "nếu không tìm được nguồn nào có CORS mở/JSONP mới viết proxy".

## 7. Điểm tồn đọng / việc Pha sau cần lưu ý

- Nguồn chính có `blv` ở list chỉ là **mảng key** (vd `["daucauliver"]`), không có tên BLV/stream; tên + URL chỉ có ở detail ⇒ badge "N BLV" ở hub chỉ biết số lượng key (đếm `blv.length`), còn tên/URL cần fetch detail khi mở trận.
- Domain/API có thể đổi (2 mirror `keovip88.net` / `keonhacaitp.one` đã đo cùng payload; nên cấu hình danh sách mirror + failover).
- Token thời gian trong URL `.m3u8` của nguồn chính (`<timestamp>_hd/...`) có thể là placeholder trước trận; Pha 3 cần re-fetch detail khi lỗi/retry thay vì cache URL vô hạn.
- Socolive JSONP token `auth_key` hết hạn ~1h; dự phòng live-only.
- Không có secret/token thật nào được ghi vào repo; fixtures đã thay bằng `STREAM_TOKEN`.

## 8. Trạng thái triển khai sau Pha 1–4 (v2.4.0)

- **Đã nối:** Keovip `live-api.keovip88.net` + mirror `live-api.keonhacaitp.one` (cùng parser `sports_parser.js`/`sports_api.js`; gộp `live.json` + `all.json`; detail `api/fixtures/{id}`; cache TTL/dedupe/abort/failover/stale fallback; polling 30s).
- **Chưa nối:** Socolive JSONP (`json.vnres.co`) và Cloudflare Worker proxy — giữ làm phương án dự phòng theo quyết định Pha 0 (nguồn chính đạt cổng CORS curl-level).
- **Chưa kiểm chứng:** XHR/AVPlay thật trên TV Tizen (Task 4.3 PENDING); URL `.m3u8` của trận EPL/La Liga chưa đá vẫn cần xác nhận khi live.
- **Sai lệch nhỏ khi implement (theo dữ liệu đo thật):** giữ đúng field fixtures Pha 0; list Keovip chỉ có mảng key `blv` nên badge số BLV trên hub chỉ hiện khi match có `streams`, còn tên/URL BLV lấy ở trang trận từ detail.
