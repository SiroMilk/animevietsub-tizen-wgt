# STATE — animevietsub-tizen-wgt (AnimeTV Tizen .wgt)

## Rules
- Trả lời tiếng Việt có dấu; giữ nguyên code/lệnh.
- Tôn trọng `AGENTS.md` gốc; không tự hạ phạm vi (plan → code → test/build/sign thật khi được duyệt).
- Baseline v2.3.0 hiện có trong working tree (chưa commit hết); `.git/index` từng hỏng (`bad signature`) — Task 0.0 backup + rebuild trước khi commit.

## Hiện trạng (2026-12-18)
- Repo: `/storage/emulated/0/projects/animevietsub-tizen-wgt` (project.json version **2.3.0**; app id `avstv20001.AnimeVietsubTV`; Tizen 3.0+ Chromium 47/56, ES5 strict).
- Tính năng: Anime Vietsub 3 nguồn (KKPhim/OPhim/NguonC) + Netflix UI, AVPlay hardware, franchise bar, FOV/player OSD v2.3.0. `npm test` (scripts/verify.js, 17 suite), `npm run build` (package-wgt.js), `npm run sign` (sign-wgt.js → dist + Download).
- Build mới nhất: `dist/AnimeVietsubTV-2.3.0.wgt` (18-12 20:37), signed `dist/AnimeVietsubTV.wgt` (20:46).
- Chưa có mục Thể Thao / nguồn bóng đá.

## Yêu cầu đang làm (2026-12-18)
- User muốn tích hợp nguồn bóng đá mới tự đặt tên **"Siêu Thể Thao"**: EPL (Ngoại hạng Anh) + La Liga, **BLV tiếng Việt**. "Siêu Thể Thao" không phải website có sẵn — phải khảo sát/chọn nguồn upstream thật.
- Bước hiện tại: **PLAN trước** — đã lưu kế hoạch chi tiết tại `docs/superpowers/plans/2026-12-18-sieu-the-thao-sports.md` (Pha 0 khảo sát/CORS/AVPlay → Pha 1 data layer → Pha 2 UI/route → Pha 3 player live → Pha 4 QA/build/sign). **CHƯA code gì.**

## Findings / quyết định
- **Pha 0 HOÀN TẤT (2026-12-18 21:35 +07)** — chi tiết trong `docs/sports/SOURCE_RESEARCH.md` + fixtures `scripts/fixtures/sports/`.
- **Task 0.0:** `.git/index` hỏng đã backup `/data/data/com.termux/files/usr/tmp/opencode/av_git_index.bak`, dựng lại index từ HEAD; commit baseline `7237d7e` (`chore: baseline v2.3.0 before sports integration`). Baseline `npm test` lỗi do `verify.js` dùng `tar` đọc WGT zip (Termux toybox tar không đọc zip) → sửa dùng `unzip` (`c1e57bb`), sau đó **18/18 PASS lines, rc=0** (`ALL V2.3.0 VERIFICATION CHECKS PASSED`).
- **Nguồn chính chọn:** JSON API `https://live-api.keovip88.net` (mirror `https://live-api.keonhacaitp.one`) — `GET /storage/livestream/all.json` (lịch/FT/NS, EPL `ENG PR` + La Liga `SPA D1`), `/storage/livestream/live.json` (live, `live_time` phút, `status_code` 1H/2H/LIVE), `GET /api/fixtures/{id}` (`blv[].blv_name`, `pc_stream_url`/`mobile_stream_url` `.m3u8`). CORS: all/live `ACAO:*`; detail reflect mọi Origin (kể cả `null`/`file://`); `.m3u8`/`.ts` `ACAO:*`. Không cần UA/Referer/login/captcha.
- **Nguồn dự phòng live-only:** Socolive JSONP `https://json.vnres.co/all_live_rooms.json?v=<ts>` + `/room/{roomNum}/detail.json?v=<ts>` (không ACAO → phải `<script>` JSONP; `auth_key` TTL ~1h; `.m3u8`/`.ts` `ACAO:*`).
- **Không chọn:** CakhiaTV/NLive/Xoilac/90Phut/Khô Gà/Keolive (HTML không ACAO hoặc domain chết; Xoilac chủ yếu FLV/Playwright; `gvapi.cc` có EPL/La Liga + `ACAO:*` nhưng gán BLV lệch, chỉ để dự phòng cấp 2).
- **Payload đo:** EPL mẫu Liverpool–Tottenham (`6b1c8eb165527268f9cd0ac1`, 00:30 20-12, BLV "Đầu cầu cò: Trĩ + Tỵ"); La Liga Osasuna–Villarreal (`…ac5`, 00:30 20-12, BLV "Bee"), Barcelona–Real Sociedad (`…b63`, 03:00 20-12, `blv-beo`/`blv-nem`). Fixtures đã sanitize token → `STREAM_TOKEN`.
- **Cổng Go/No-Go:** (1) list EPL/La Liga **GO**; (2) detail BLV **GO**; (3) CORS path **GO (curl-level)**; (4) HLS `.m3u8` **GO có điều kiện** — trận live mẫu cùng API + Socolive đều 200 `#EXTM3U` + `.ts` sync `0x47`, nhưng URL `.m3u8` EPL/La Liga chưa đá hiện 404; **chưa test Tizen WebView XHR / AVPlay TV** (không có TV trong phiên) — cần user xác nhận khi cài WGT TV.
- `verify.js` hardcode version 2.3.0 + đếm 7 SVG rail → bump 2.4.0 + thêm nút rail thứ 8 phải cập nhật test.
- `scripts/package-wgt.js` tự lint ES5/CSS toàn bộ `app/js/*.js`, `app/css/*.css` khi build.

## Next steps
1. **Chờ Master/user duyệt chuyển Pha 1** (chưa code Pha 1–4 trong lượt Pha 0): Task 1.1 config sports + bump 2.4.0 → 1.2 `sports_parser.js` + fixture tests → 1.3 `sports_api.js` (XHR mirror keovip + `live.json`+`all.json` merge, cache TTL/dedupe/abort/failover; fallback Socolive JSONP nếu cần).
2. Khi user mở app TV: xác nhận XHR tới `live-api.keovip88.net` không bị chặn, AVPlay phát `.m3u8` live; khi có trận EPL/La Liga live (20-12 00:30/03:00 GMT+7) xác nhận detail trả `.m3u8` 200 `#EXTM3U`. Nếu fail: chuyển Socolive JSONP hoặc viết Cloudflare Worker proxy allowlist (chưa tạo file vì cổng CORS hiện đạt).
