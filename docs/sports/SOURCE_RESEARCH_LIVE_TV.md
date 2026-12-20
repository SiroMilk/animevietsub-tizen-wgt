# Pha 0 — Khảo sát nguồn Truyền hình (VTV, cáp, Disney…) & audit phần Thể thao

- **Thời điểm đo:** 2026-12-19 08:30–09:40 (+07, GMT+7), Termux Android ARM64, mạng mở, `curl`/`jq`/`node` + Chromium `headless_shell`.
- **Phạm vi:** khảo sát nguồn cho 2 hạng mục: (A) nâng cấp **Siêu Thể Thao**, (B) thêm **Truyền hình trực tiếp** (VTV, địa phương, cáp, quốc tế/thiếu nhi/Disney), ưu tiên chất lượng FHD/UHD. Chưa viết code tính năng.
- **Ký hiệu:** `[ĐO]` = chạy lệnh thật trong lượt này (HTTP code/header/body ghi kèm); `[SUY]` = suy luận, chưa kiểm chứng trực tiếp; `[TV]` = chưa thể kiểm chứng vì không có TV Tizen trong phiên.

## 1. Kết luận nhanh

### A. Thể thao — vì sao "chưa tốt"
- App v2.4.0 chỉ cấu hình **2 giải** (`epl`, `laliga`) và lọc bỏ mọi thứ khác, trong khi nguồn Keovip `all.json` hôm nay trả **87 trận thuộc 35+ giải/môn**: NBA 7, Europa Conference League 7, VĐQG Nhật Bản 6, CBA 5, KBL 4, Serie A 4, VĐQG Úc 3, Bundesliga 2, La Liga 2, NFL 2, NHL 2, EuroLeague 2, bóng chuyền 2, V-League 1, Ngoại hạng Anh 1, Cúp Liên Đoàn Anh 1, Champions League Nữ 1, MMA (ONE/PFL/Rizin/RAF/LION), tennis (WPT), v.v. → **bỏ phí ~97% dữ liệu nguồn** `[ĐO]`.
- `GET /api/fixtures/23760376` (NBA) vẫn trả `blv[]` HLS 720p (`blv-ben`) `[ĐO]` → nguồn Keovip hỗ trợ nhiều môn, không chỉ bóng đá.
- Chưa nối dự phòng Socolive JSONP (`all_live_rooms.json` hôm nay trả 36 phòng live: USA MLS 18, MEX WD1 15, NBA 3) `[ĐO]`.
- Không có: lọc theo môn/giải/ngày, live hero, quick watch, nhắc trận, tự refresh token/stream khi lỗi, auto-refresh tỷ số ở trang trận, hiển thị chất lượng thật.

### B. Truyền hình trực tiếp — khả thi và mức chất lượng
- **VTV Go official API** (`api.vtvdigital.org`) mở **CORS `*`**, **không cần đăng nhập** cho các kênh free:
  - 13 kênh VTV (VTV1–VTV10, VTV5 Tây Nam Bộ, VTV5 Tây Nguyên, Vietnam Today), 8 kênh VTVgo FAST, 38 kênh địa phương, 4 radio `[ĐO]`.
  - EPG "đang phát" cho 120 kênh (`channels/current-programs`: tiêu đề, giờ, `progressPercent`) `[ĐO]`.
  - `POST /live-channel/v21.0/playback/source {channelId}` trả HLS `sourceModes[].multiSource[].sources[].url` + `expire` (~14.410 giây ≈ 4 giờ); free mode tối đa **1280×720 H.264** (3 CDN); mode **1080p (`isVip:1`)** cần đăng nhập VTV Go `[ĐO]`.
  - Segment VTV1 720p trả 200 `video/mp2t` sync `0x47`, CORS `*` `[ĐO]`.
- **iptv-org Vietnam** (`https://iptv-org.github.io/iptv/countries/vn.m3u`, CORS `*`, 112 mục): sau khi loại `dethich.pw` (chết: 302 `location: V` → 404) và raw RTP `antm.dynu.net` (không phải HLS):
  - **73 stream HLS thật** (`#EXTM3U`) `[ĐO]`: **36 stream có variant 1920×1080**, 20 stream 1280×720, 13 direct playlist, còn lại 540p/576p/480p.
  - Các kênh **1080p FHD** hoạt động qua `freem3u.xyz` → TV360 CDN (`*.tv360.vn`, Broadpeak, H.264/AAC, CORS reflect): HTV1–HTV5, HTV9, HTVC Plus/Pure Vietnamese/Travel & Life, ON BiBi/Cine/E Channel/Golf/Info/Kids/Life/Movies/Music/O2TV/Style/Trending/Vie Dramas/Vie Giải Trí, An Ninh TV, Đồng Nai 1–2, Quảng Nam, Vĩnh Long 5, HiTV, YouTV, Outdoor Channel Vietnam, TVB Vietnam, Da Vinci Asia VN, Asian Food Network VN `[ĐO]`.
  - SCTV2–SCTV20: 720p qua `vtvgolive-sctvdrm.vtvdigital.vn/manifest/sctvN/master.m3u8` (CORS `*`) `[ĐO]`.
  - Kênh địa phương direct 1080p: Cần Thơ TV 1–3, Đà Nẵng 1–2 (direct playlist), Đồng Nai, An Ninh…; một số 720p qua `vtvprime.vn` (Hà Nội 1, Đồng Tháp) `[ĐO]`.
  - FPT Play CDN (`vips-livecdn.fptplay.net`): 403 `INVALID_TOKEN` nếu không có token → **không dùng** `[ĐO]`.
- **Disney / Thiếu nhi quốc tế** (`iptv-org categories/kids.m3u`, CORS `*`): 29 mục Disney → 18 trả HTTP 200 → **15 HLS thật** `[ĐO]`:
  - **1080p**: Disney Channel Poland HD (segment 200 3.8 MB `video/MP2T`, CORS `*`), Disney Channel Latin America North, Disney International HD (Ấn Độ), Disney Jr. Latin America (3 feed 1080p) `[ĐO]`.
  - 576p–720p: Disney Channel Czech/Hungary/EMEA/Romania/Mexico/Latin America Center…, Disney XD Poland, Disney Junior Czech/Romania.
  - Ngoài Disney: Cartoon Network UK 1080p, Boomerang UK 1080p, Cartoon Network LA 1080p, Cartoonito, CBeebies, BabyTV, Da Vinci… `[ĐO]`.
  - Lưu ý: đây là **feed quốc gia** (tiếng Anh/BN/PL/ES…), không có Disney Channel Việt Nam; phần lớn là **HTTP** (không HTTPS), không cần UA/Referer khi đo bằng curl.
- **UHD 4K:** không tìm thấy nguồn 4K công khai nào cho kênh VTV/HTV/Disney trong lượt khảo sát. VTV Go VIP cũng chỉ tới 1080p. → Kế hoạch: hỗ trợ **FHD 1080p là mục tiêu thực tế**, tự nhận diện + hiển thị badge `4K` nếu nguồn/M3U riêng có variant ≥2160p (và TV 4K/AVPlay HEVC tương thích) `[SUY]`.

## 2. Bảng nguồn Truyền hình

| Nguồn | Endpoint / playlist `[ĐO]` | CORS | Nội dung | Chất lượng | Kết luận |
|---|---|---|---|---|---|
| **VTV Go API (chính thức)** | `GET https://api.vtvdigital.org/display/v21.0/catalogs/with-channels` (112 KB, 12 catalog); `GET /display/v21.0/channels/current-programs` (23 KB, 120 kênh); `POST /live-channel/v21.0/playback/source` body `{"channelId":"1"}` | `access-control-allow-origin: *` cho cả 3; cho phép `POST` + `Content-Type` | 59 kênh free: VTV 13 + FAST 8 + địa phương 38; EPG hiện tại; VTVcab/SCTV/quốc tế phần lớn `mustLogin:true` (SCTV15, Fashion TV trả 401 `LOGIN_REQUIRED` dù catalog ghi free) | Free 360p/480p/720p H.264 (3 CDN); VIP 1080p cần login; token URL ~4h | **CHỌN — nguồn chính VTV + địa phương + EPG** |
| **TV360 / freem3u** | `https://freem3u.xyz/api/live/play.m3u8?vid=190` (HTV1), `vid=191` (HTV2)… → master Broadpeak `ec01-pop4-hlc.tv360.vn` | reflect `Origin` hoặc `*`; segment `video/MP2T` CORS reflect | HTV1–5, HTV9, HTVC, ON 16 kênh, Vĩnh Long 5, Đồng Nai, An Ninh, Quảng Nam, HiTV, YouTV, Da Vinci, Outdoor… | **480p/720p/1080p H.264** (có variant 1920×1080) | **CHỌN — nguồn FHD cho cáp/địa phương** |
| **SCTV DRM endpoint** | `https://vtvgolive-sctvdrm.vtvdigital.vn/manifest/sctvN/master.m3u8` | `*` | SCTV2,3,4,6,7,9,11,12,13,14,18,19,20 | 720p | **CHỌN — nguồn SCTV 720p** |
| **iptv-org VN / kids** | `iptv-org.github.io/iptv/countries/vn.m3u`, `.../categories/kids.m3u` | `*` | 112 mục VN + 457 mục kids | 1080p/720p/direct | **CHỌN — nguồn danh mục tham chiếu + Disney/kids** |
| **freem3u / TV360** (Disney) | `http://185.227.34.179:8080/disney-channel-hd/index.m3u8` (PL, 1080p), `http://138.121.15.230:9002/DISNEY-CHANNEL/index.m3u8` (LA North, 1080p), `http://58.147.140.106:8000/play/a0bi/index.m3u8` (Disney Intl HD 1080p), Disney Jr LA `a02d/a073/a016` | `*` | Disney Channel, Disney Jr, Disney XD + Cartoon Network/Boomerang | 1080p (một số feed 576p) | **CHỌN — nhóm Quốc tế/Thiếu nhi** (feed nước ngoài, HTTP) |
| FPT Play CDN | `vips-livecdn.fptplay.net/live/media/vtvN/live247-hls-avc/index.m3u8` | `*` | VTV1–9 | — | **LOẠI** — 403 `INVALID_TOKEN` |
| `dethich.pw` | `https://dethich.pw/vtv1/index.m3u8` | `*` | VTV/HTV/THVL cũ trong iptv-org | — | **LOẠI** — 302 `location: V` → 404 |
| `antm.dynu.net:14285` | raw RTP `rtp/232.84.1.x` | — | ON Sports, HBO, Cartoon Network VN… | — | **LOẠI** — `application/octet-stream`, không phải HLS |
| `125hvt.ddns.net:21585` | `http://125hvt.ddns.net:21585/vtv2/playlist.m3u8` | `*` | VTV2, VTV3 | 1024×576 / 576p | Dự phòng thấp (HTTP, 576p) |

### 2.1. Lệnh đo tiêu biểu (tái lập)

```bash
# 1) VTV Go catalog + EPG (CORS *)
curl -sS -D - -o /tmp/vtv_channels.json -H "Origin: https://vtvgo.vn" \
  https://api.vtvdigital.org/display/v21.0/catalogs/with-channels | grep -iE "^HTTP/|access-control-allow-origin"
# → HTTP/2 200 ; access-control-allow-origin: *

curl -sS -H "Origin: https://vtvgo.vn" \
  https://api.vtvdigital.org/display/v21.0/channels/current-programs | head -c 300
# → {"data":{"1":{"title":"Truyền hình trực tiếp",...},"3":{"title":"Giai điệu kết nối","progressPercent":...}}}

# 2) VTV Go playback/source (POST JSON, không cần auth cho kênh free)
curl -sS -X POST https://api.vtvdigital.org/live-channel/v21.0/playback/source \
  -H "Content-Type: application/json" -d '{"channelId":"1"}'
# → sourceModes[0] (default, isVip 0): 3 multiSource HLS, profiles 640x360/854x480/1280x720
#   sourceModes[1] (1080p, isVip 1): profiles tới 1920x1080@3650k, KHÔNG có source khi chưa login
#   drmInfo: {"drmType":"none","expire":14410} ; SCTV15/FTV → 401 LOGIN_REQUIRED

# 3) VTV1 720p variant + segment
# master: https://vtvgolive-vtv02.vtvdigital.vn/<tok>/<ts>/hls/vtv/live/vtv1/free/master.m3u8 (CORS *)
# variant ../../../../vtv/live/vtv1__vtv720p-h264/index.m3u8 → 200 #EXTM3U, CORS *
# segment seg-*.ts → 200 video/mp2t, CORS *, 4 byte đầu: 47 40 00 10 (MPEG-TS sync 0x47)

# 4) TV360/freem3u 1080p (HTV1)
curl -sS -H "Origin: http://localhost" "https://freem3u.xyz/api/live/play.m3u8?vid=190"
# → #EXTM3U 4 variant: 854x480, 1280x720, 1920x1080 (BANDWIDTH 4.2M & 6.3M) trên ec01-pop4-hlc.tv360.vn
# segment 1080p → 200 video/MP2T ~909 KB, CORS reflect

# 5) Disney Channel PL 1080p
curl -sS -L "http://185.227.34.179:8080/disney-channel-hd/index.m3u8"
# → 3 variant 1024x576 / 1280x720 / 1920x1080, CORS *
# segment 1080p .../tracks-v3a1/2026/12/19/02/12/14-06000.ts → 200 video/MP2T 3.8 MB, CORS *

# 6) Keovip all.json (audit thể thao)
curl -sS -H "Origin: http://localhost" https://live-api.keovip88.net/storage/livestream/all.json \
  | node -e '...đếm theo league.title/status_code...'
# → 87 trận: NS 35, FT 51, PEND 1; 35+ giải: NBA 7, Europa Conference League 7, J-League 6, CBA 5, ...
```

### 2.2. Danh sách kênh 1080p đo được từ iptv-org VN (loại dethich/antm)

`[ĐO]` 36 stream có `RESOLUTION=1920x1080` trong master playlist:

- **HTV/HTVC:** HTV1 (vid 190), HTV2 (191), HTV3 (192), HTV4 (9), HTV5 (151), HTV9 (194), HTVC Plus (132), HTVC Pure Vietnamese (13), HTVC Travel and Life (133).
- **ON/VTVcab:** ON BiBi (178), ON Cine (176), ON E Channel (182), ON Golf (`vmttv.dpdns.org/tv360/?id=vtvcab-23-golf-channel`), ON Info TV (189), ON Kids (179), ON Life (188), ON Movies (181), ON Music (185), ON O2TV (136), ON Style TV (184), ON Trending TV (186), ON Vie Dramas (177), ON Vie Giải Trí (180).
- **Địa phương/khác:** An Ninh TV HD (20), Đồng Nai TV 1 (53), Đồng Nai TV 2 (255), Quảng Nam TV (80), Vĩnh Long TV 5 (91), HiTV (32), YouTV (31), Outdoor Channel Vietnam (216), TVB Vietnam, Da Vinci Asia Vietnam (`vmttv.dpdns.org/tv360?id=davinci-hd`), Asian Food Network Vietnam (215), Lạng Sơn TV, Điện Biên TV, Cần Thơ TV 1–3, Đà Nẵng TV 1–2 (direct playlist).

### 2.3. Nhóm Disney/Kids đo được

`[ĐO]` 15 HLS thật (trong 18 mục HTTP 200):

| Kênh | Chất lượng master | URL |
|---|---|---|
| Disney Channel (Poland) HD | 1080p | `http://185.227.34.179:8080/disney-channel-hd/index.m3u8` |
| Disney Channel Latin America North | 1080p | `http://138.121.15.230:9002/DISNEY-CHANNEL/index.m3u8` |
| Disney International HD (India) | 1080p (direct) | `http://58.147.140.106:8000/play/a0bi/index.m3u8` |
| Disney Jr. Latin America (3 feed) | 1080p (direct) | `http://190.14.10.19:16000/play/a02d/index.m3u8`, `http://181.78.14.26:4000/play/a073/index.m3u8`, `http://45.185.163.75:8000/play/a016/index.m3u8` |
| Disney Channel Latin America Center/Mexico | direct / 720p | `http://181.78.8.199:8000/play/a0dn/index.m3u8`, `http://45.166.93.156:9999/play/a0f3/index.m3u8` |
| Disney Channel EMEA / Czech / Hungary / Romania | 576p | `http://5.57.74.130/Disney/index.m3u8`, `http://88.212.15.50/live/test_disney/playlist.m3u8`, `http://88.212.7.14/live/disney_channel_hun/index.m3u8`, `https://rundle.tv/proxy5.php?src=...` |
| Disney XD Poland | 576p | `http://185.227.34.179:8080/disney-xd/index.m3u8` |
| Disney Junior Czech / Romania | 576p | `http://88.212.15.50/live/test_disney_junior/playlist.m3u8`, `https://rundle.tv/proxy5.php?src=...` |

- **Không có** Disney Channel Việt Nam trong bất kỳ nguồn nào ở trên; các feed là bản quốc gia (không phụ đề Việt).
- 6 URL HTTP thất bại/timeout/403 khi đo (Portugal, Japan, Panregional HD, South, US…) — sẽ không đưa vào catalog.

## 3. Hợp đồng dữ liệu đề xuất

### 3.1. Channel (Truyền hình)
```js
{
  id: 'vtvgo:1' | 'hls:htv1',
  name: 'VTV1',
  shortName: 'VTV1',
  group: 'vtv' | 'local' | 'cable' | 'kids' | 'international' | 'sport',
  groupLabel: 'VTV' | 'Địa phương' | 'Cáp & Giải trí' | 'Thiếu nhi & Quốc tế' | 'Thể thao',
  logo: 'https://...',
  language: 'vi' | 'en' | 'pl' | 'es' | 'other',
  qualityMax: '4K' | 'FHD' | 'HD' | 'SD',      // lấy từ manifest thực tế khi resolve
  sources: [
    { kind: 'vtvgo', channelId: '1', label: 'VTV Go', qualityHint: 'HD' },
    { kind: 'hls', url: 'https://freem3u.xyz/api/live/play.m3u8?vid=190', label: 'TV360 FHD', qualityHint: 'FHD' }
  ],
  epgId: '1' | null,
  tags: ['disney', 'fhd']
}
```

### 3.2. Match (Thể thao v2)
```js
{
  id: 'stt_keovip_23760376',
  sourceId: 'keovip',
  sport: 'football' | 'basketball' | 'tennis' | 'volleyball' | 'fighting' | 'amfootball' | 'hockey' | 'other',
  leagueId: 'nba' | 'epl' | 'laliga' | 'serie-a' | 'bundesliga' | 'v-league' | ... (slug sinh từ raw league title/code),
  leagueName: 'NBA',
  round: '',                        // nếu raw có
  home: { name, short, logo }, away: { name, short, logo },
  startTimeMs, status, minute, score,
  streams: [ { id, label, url, format: 'hls', quality: 'HD'|'FHD', isVi } ]
}
```

## 4. Cổng Go/No-Go

| Cổng | Kết quả | Bằng chứng | Rủi ro còn lại |
|---|---|---|---|
| **1. VTV Go API mở (catalog + EPG + playback)** | **GO** | 3 endpoint 200, CORS `*`, không cần auth cho VTV1–10/local/FAST; segment 720p 0x47 | Token URL hết hạn ~4h → phải gọi lại `playback/source` trước mỗi lần phát/reconnect; **chưa test XHR/AVPlay trên TV Tizen** `[TV]` |
| **2. Nguồn FHD 1080p cho kênh VN** | **GO (có điều kiện)** | 36 stream 1080p H.264 từ TV360/freem3u + direct CDN; segment 200 MPEG-TS | Nguồn public có thể đổi/xoá; cần catalog tĩnh + health-check tool; VTV 1080p cần login VIP VTV Go; nhiều nguồn dùng HTTP |
| **3. Disney/kids 1080p** | **GO (có điều kiện)** | 15 HLS thật, 4+ feed 1080p, segment 200 3.8 MB | Là feed nước ngoài (không phải Disney VN), HTTP-only, có thể geo-block/đổi |
| **4. UHD 4K** | **NO-GO (nguồn công khai)** | Không tìm thấy kênh VN/Disney nào có variant ≥2160p; VTV Go VIP max 1080p | Chỉ hỗ trợ nếu user có M3U 4K riêng + TV 4K; sẽ tự nhận diện & badge `4K` |
| **5. Thể thao đa môn từ Keovip** | **GO** | `all.json` 87 trận / 35+ giải; detail NBA có BLV stream | Một số môn/giải ít trận hoặc không có BLV; cần lọc "có BLV" / báo "chưa có luồng" |
| **6. CORS + AVPlay Tizen thật** | **CHƯA ĐO** | curl-level đạt; `[TV]` | Cần checklist nghiệm thu trên TV trước khi chốt phát hành |

**Quyết định:** đủ dữ liệu để lập kế hoạch Phase A (Thể thao v2.5.0) → Phase B (Truyền hình v2.6.0) → Phase C (FHD/UHD & ổn định v2.7.0). Không tuyên bố PASS Tizen/AVPlay khi chưa đo trên TV.

---

## 4. Bổ sung khảo sát 2026-12-19 11:15–11:55 (+07) — VTV FHD & xem lại thể thao

### 4.1. TV360 — VTV1 **1080p miễn phí** (phát hiện mới)
- `[ĐO]` Mở `https://tv360.vn/tv/vtv1?ch=2` bằng `headless_shell` (Chromium): stream master `https://pop5-ec2-ateme.tv360.vn/tok_<jwt>/live/eds/154/HLS_Clean_MHL_2s/154.m3u8?...` có variant **`RESOLUTION=1920x1080`** (BANDWIDTH 4.077M & 6.175M, `avc1.640028`, 25fps) + `1280x720` + `854x480`. Trang ghi "VTV1 HD … chất lượng Full HD", catalog TV360 `isFree: 1`.
- `[ĐO]` API lấy link: `GET https://tv360.vn/public/v1/composite/get-link?sq=<enc>&secured=true`
  - Request/response mã hóa **AES-128-ECB PKCS7**, key = 16 byte đầu của `SHA1("eNdtOeNDeNcRyPteDsCREt#2022")` (public env `EETEK_LIUYBLNB` trong JS bundle) → hex `a21e90440380f84988dc1df95cdae8ca`. Params giải mã từ `sq` thật: `id=2&type=live&mod=LIVE&t=<unix>&secured=true&drm=3%2C4&price=0&subInfo=3&llc=1&groupChannel=0`; header `Origin: https://tv360.vn`, `startTime`, `tz`.
  - Response `data` giải mã → JSON có `urlStreaming` (ví dụ `https://fo-hlc.tv360.vn/bpk-tv/154/output/index.m3u8?auth=<JWT>&minrate=0&maxrate=12000000`, `overlay:{name:"VTV1",channelId:"11",streamId:"2"}`). Master `fo-hlc` cũng có `1920x1080` (qua redirect 307).
  - Quét nhanh id: `2`=VTV1 (1080p, free), `9`=HTV4 (1080p), `11`=HTVC gia đình (1080p), `12`=HTVC phụ Nữ (1080p), `13`=HTVC thuần việt (1080p); `6`/`8` → 401 `Đăng nhập để sử dụng dịch vụ.(D-164)`; `3/4/5/7/10` → 404.
- `[ĐO]` **Chặn CORS/Origin:** gọi get-link với `Origin: http://localhost`, `null`, `file://`, `https://example.com` → tất cả **HTTP 403**, không có `Access-Control-Allow-Origin`. Với `Origin: https://tv360.vn` → 200. ⇒ Tizen WebView (origin local) **không gọi trực tiếp được**; cần proxy nhỏ (Cloudflare Worker) hoặc dùng VTV Go VIP. CDN stream (`fo-hlc.tv360.vn`) phát được khi đã có URL.

### 4.2. VTV Go — gói VIP 1080p & VOD thể thao trả phí
- `[ĐO]` `GET https://api.vtvdigital.org/payment/v21.0/payment-plan/plans?platform=6` (CORS `*`) → các gói:
  - **VTVGO PLUS** — 20.000đ / 30 ngày — "Xem video chất lượng đến 1080p", kho phim VTV, xem lại 7 ngày, 4 thiết bị.
  - **ONE VTV SPORT** — 56.000đ / 30 ngày — Champions League (C1), LaLiga, Ligue 1, 8 kênh thể thao, **chất lượng đến 1080p**, kho VOD thể thao.
  - ONE VTV MAX 95.000đ/30 ngày; Vé nhà hát 99.000đ/6 ngày.
- `[ĐO]` VOD thể thao (`content/v21.0/vod/list-vod?nodeId=…`):
  - `532641` **LALIGA 2026/27 – FULL TRẬN** (20 item, definition `fhd`)
  - `533519` **LALIGA 2026/27 – HIGHLIGHTS** (20 item, `fhd`)
  - `532138` **LIGUE 1 2026/2027 – HIGHLIGHTS** (20 item, `fhd`)
  - 60/60 item mới nhất đều `planIDs: ["vtvsport"]`, `requireLogin: false`, `definition: fhd` → **yêu cầu gói ONE VTV SPORT** (chưa có playback endpoint VOD công khai trong chunk đã tải; chỉ thấy `playback/source` cho live và `playback/live-session`).

### 4.3. Xem lại miễn phí — ScoreBat
- `[ĐO]` `GET https://www.scorebat.com/video-api/v3/` → HTTP 200, `content-type: application/json`, **`access-control-allow-origin: *`**, ~79 KB, `response[50]` item gần nhất: `title` ("Angers - PSG"), `competition` ("FRANCE: Ligue 1"), `date`, `thumbnail`, `matchviewUrl`, `videos[]` mỗi video có `id`, `title` ("Highlights"), `embed` chứa `<iframe src="https://www.scorebat.com/embed/v/<id>/...">`. Giải có: Ligue 1, Bundesliga, La Liga, Premier League, Serie A, FA Cup, Champions League…
- `[ĐO]` Trang embed `https://www.scorebat.com/embed/v/69eede64541f0/` → HTTP 200, dùng `youtube.com/iframe_api` + `d37kf7rs4g1hyv.cloudfront.net` (video phát trong iframe; **chưa test trong WebView Tizen**).

### 4.4. Cập nhật kết luận
- **VTV FHD 1080p:** có 2 nguồn thật — TV360 free (cần proxy do khóa Origin) + VTV Go VIP (20k–56k/30 ngày, CORS `*`). Mặc định không mua/không proxy = VTV Go 720p.
- **Thể thao xem lại:** Keovip/Socolive không có; VTV Go VOD 1080p cần gói ONE VTV SPORT; ScoreBat miễn phí (CORS `*`) có 50 highlight bóng đá mới nhất dạng iframe.
- **4K/UHD:** vẫn không tìm thấy nguồn công khai nào ≥2160p.

---

## 5. Pha 1 đã triển khai (v2.5.0, 2026-12-20) — Thể thao v2 + Xem lại

### 5.1. Fixtures & quy tắc chuẩn hóa
- Fixture sanitize trong `scripts/fixtures/sports/` (mọi token thật thay bằng `STREAM_TOKEN`):
  - `keovip_all_multi_20261219.json` — 21 trận thật cắt từ `keo_all_today.json` (7 môn / 12 giải: EPL, La Liga, Serie A, Bundesliga, V-League, Conference League, VĐQG Nhật, NBA, CBA, EuroLeague, NFL, NHL, SV.League, LION Championship, WPT).
  - `keovip_detail_nba.json` — detail NBA Charlotte Hornets vs Portland Trail Blazers (môn `basketball`, giải `National Basketball Association`, BLV HLS).
  - `socolive_rooms.json` — 3 phòng JSONP `json.vnres.co/all_live_rooms.json` (không token).
  - `scorebat_highlights.json` — 10 highlight thật (Ligue 1, Bundesliga, La Liga, Premier League, Serie A, FA Cup), `thumbnail` http(s), `embed` iframe `www.scorebat.com/embed/v/<id>/`.
  - `vtvgo_sports_vod_fixture.json` — 2 item VOD thật (`planIDs:["vtvsport"]`, `definition:"fhd"`).
  - `expected_epl.json` / `expected_laliga.json` — sinh lại kèm `sport`, `sportLabel`, `leagueCode`, `round`.
- **Quy tắc suy `sport`:** ưu tiên `raw.type` (`basketball`, `tennis`, `volleyball`, `bongchuyen`, `vothuat`, `football`, `rugby`, `esport`, `hockey`…); thiếu `type` → suy từ `league.title`/`league.code` bằng bảng từ khóa (`sports_parser.js` `sportForRaw`), mặc định `other`.
- **Quy tắc `leagueId/slug`:** `leagueIdForRawLeague` giữ `epl`/`laliga` cho tương thích v2.4.0; giải khác slug hóa từ `league.code` rồi `league.title` (bỏ dấu tiếng Việt), fallback `other`; `showcaseLeagues` trong config cung cấp tên hiển thị đẹp (NBA, Serie A, V-League…).
- **Ngày/giờ:** mọi mốc kickoff quy đổi **GMT+7**; khóa ngày `YYYY-MM-DD` theo GMT+7; meta `days` gồm Hôm qua / Hôm nay / Ngày mai.

### 5.2. Kết quả kiểm chứng
- `npm test` → **27/27 suite PASS**, `ALL V2.5.0 VERIFICATION CHECKS PASSED` (rc=0), gồm parser/API/views/routes v2.5, live player v2, remote cuộn ngang hàng chip/thẻ, signed WGT v2.5.0.
- Build/sign v2.5.0: `dist/AnimeVietsubTV-2.5.0.wgt` (124,571 B), `dist/AnimeVietsubTV.wgt` (131,216 B, CRYPTO PASS), `dist/AnimeVietsubTV-Tizen7Plus.wgt` (131,870 B); bản copy `/storage/emulated/0/Download/AnimeTV2.wgt` + `AnimeTV2-v2.5.0.wgt`.
- Preview `headless_shell`: `sports-01..08-*.png` tại `/storage/emulated/0/Download/AnimeTV-Preview/` (hub 1080p/720p, highlights, VTV VOD, trang trận, overlay).
- **Chưa test TV Tizen thật** (`[TV]`): XHR Keovip/ScoreBat/VTV trong WebView, AVPlay live + refresh URL, OSD tỷ số, iframe ScoreBat, D-pad cuộn ngang trên remote thật. Không có mục nào được gọi PASS.
- **Chưa nối:** đăng nhập VTV Go VIP + endpoint playback VOD (Pha 2); TV360 proxy worker (Pha 2).
