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
- 3 provider anime trả `access-control-allow-origin: *`; các site bóng đá VN mẫu (`cakhiatv.life`, `xembongda24h.net`, `nliveapp.com`) **không** trả ACAO trên HTML → **CORS trên Tizen WebView là cổng Go/No-Go Pha 0**.
- Nghiên cứu thô: `xoilacz` (repo hoangcon1808/xoilac) stream ra FLV `live1.quickscoreboardz.com/live/channel*.flv?wsSecret=...&wsABSTime=...` (token TTL) — không phải HLS; NLive dùng Next.js + league id api-sports.io (39=EPL, 140=La Liga); CakhiaTV là WordPress + ajax.php.
- `verify.js` hardcode version 2.3.0 + đếm 7 SVG rail → bump 2.4.0 + thêm nút rail thứ 8 phải cập nhật test.
- `scripts/package-wgt.js` tự lint ES5/CSS toàn bộ `app/js/*.js`, `app/css/*.css` khi build.

## Next steps
1. Chờ user duyệt plan + trả lời 4 quyết định (nguồn upstream, CORS proxy, MVP scope, tên/version).
2. Chọn cách thực thi (đề xuất Native). Nếu duyệt: bắt đầu Task 0.0 (backup/rebuild git index + baseline commit + `npm test`), rồi Pha 0.
