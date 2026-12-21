# Nghiên cứu: Icon & hoạt ảnh khởi động cho app Tizen/Samsung TV WGT (`avstv20001.AnimeVietsubTV`)

- **Ngày nghiên cứu:** 2026-12-20 (mọi URL dưới đây truy cập ngày 2026-12-20)
- **Phạm vi:** tài liệu tham khảo; Task B (2026-12-21) đã thay `app/icon.png` theo hướng dẫn dưới đây và thêm boot splash HTML/CSS trong app.
- **Hiện trạng repo (đã kiểm bằng lệnh):**
  - `app/config.xml` có `<icon src="icon.png"/>`; `id="avstv20001.AnimeVietsubTV"`, `package="avstv20001"`, `required_version="3.0"`, `tizen:profile name="tv-samsung"`.
  - `app/icon.png`: PNG 512×512, bit depth 8, color type 6 (RGBA), 21.130 bytes (icon mới Task B).
  - `scripts/package-wgt.js` bắt buộc có `icon.png` ở gốc `app/` và đưa `icon.png` vào gốc ZIP `.wgt` (cùng cấp `config.xml`).
  - `scripts/verify.js` chỉ kiểm `icon.png` là PNG hợp lệ (magic `\x89PNG`), không kiểm kích thước/hình học.
  - Chưa có `tizen:launch_screen` / `tizen:video_splash_screen` trong `config.xml`.

## 1. Kết luận ngắn

| Câu hỏi | Kết luận | Độ tin cậy |
|---|---|---|
| Đổi/set custom icon cho app WGT được không? | **CÓ.** Thay file PNG được `<icon src="...">` trỏ tới (hiện là `icon.png` ở gốc package), build lại `.wgt`, tăng version, ký lại, cài/ghi đè lên TV. Không cần API đặc biệt. | Cao (tài liệu Tizen + cấu trúc package hiện tại) |
| Icon nằm đâu, tên gì, định dạng gì? | `icon.png` ở **gốc package** (cùng thư mục `config.xml`); PNG; nên là PNG RGBA. `<icon>` W3C có `src`, `width`, `height` nhưng thực tế TV chỉ dùng file theo `src`; nhúng `icon.svg` không hiển thị. | Cao (riêng `width/height` bị bỏ qua: 1 báo cáo forum) |
| Kích thước icon? | Không có một chuẩn duy nhất cho WGT sideload: launcher cũ tham chiếu **117×117**; model mới dùng ảnh vuông 128/256/512; **512×512 RGBA** hiện tại là lựa chọn an toàn. Ảnh **16:9 (1920×1080)** có thể thành tile ngang trên một số TV (báo cáo cộng đồng), ảnh vuông thành tile vuông. Store: logo 1920×1080 (foreground, PNG ≤300 KB), background 1920×1080, thêm icon 512×423 PNG ≤300 KB. | Trung bình–cao; hành vi crop/tile trên từng đời TV chưa đo |
| Icon động / animation ở cấp OS? | **KHÔNG** có API/manifest để animate icon trên launcher Samsung/Tizen TV. Launcher vẽ icon tĩnh do OS quản lý; hiệu ứng focus/nhấn là của OS. Chỉ có thể: (a) splash/launch screen của OS (tĩnh hoặc video trên một số TV), (b) màn hình boot HTML/CSS/JS bên trong WebView của app. | Cao cho phần “không có API icon động”; splash có bằng chứng cộng đồng |
| Splash/launch animation? | Có 2 cơ chế khai báo trong `config.xml`: `<tizen:launch_screen>` (tài liệu chính thức Tizen, `ready_when="first-paint|complete|custom"`) và `<tizen:video_splash_screen>` (mở rộng Samsung TV, có `video="*.mp4"`). Tuy nhiên cộng đồng báo `<tizen:launch_screen>` không chạy trên Tizen 3/4, chỉ chạy trên Tizen 5; spinner “Loading…” native của Samsung vẫn có thể hiện trước. **Chưa kiểm chứng trên TV thật của dự án.** | Thấp–trung bình cho TV thật (chưa test) |

## 2. Nguồn tham khảo (URL + ngày truy cập 2026-12-20)

1. Tizen Docs — Web Application Configuration (`<icon>`, `<tizen:launch_screen>`): https://raw.githubusercontent.com/Samsung/tizen-docs/master/docs/application/web/reference/config-xml.md
2. Tizen Docs — Create Your First Tizen TV Web Application (`icon.png` ở project root): https://docs.tizen.org/application/web/get-started/tv/first-app/
3. Tizen Developer — Icons (main icon PNG nền trong suốt; mobile 117×117; Tizen Store 512×512; chiếu sáng 90° từ trên): https://developer.tizen.org/documentation/icons
4. Samsung Developer Forums — “Application icon size for Tizen 8 (One UI)” (SVG không hiển thị; `width/height` trong `<icon>` bị bỏ qua, chỉ dùng `icon.png`; 128/256/512): https://forum.developer.samsung.com/t/detail?id=8085-Application-icon-size-for-Tizen-8-%28One-UI%29
5. Samsung Developer — Application Publication Process (icon foreground/background 1920×1080 PNG ≤300 KB; icon 512×423 PNG ≤300 KB): https://developer.samsung.com/tv-seller-office/application-publication-process.html
6. Samsung Developer — UX Checklist (1.1 “Application icons must be 1920 x 1080 pixels”): https://developer.samsung.com/SmartTV/design/ux-checklist.html
7. EaselTV — Samsung Tizen submission (logo ≤512×423 đặt giữa khung 1920×1080, chừa khoảng trống quanh logo, nền riêng 1920×1080): https://docs.easeltv.com/docs/samsung-tizen-submission
8. Jellyfin Tizen PR #177 — Add launch screen (splash) (`tizen:launch_screen`; hoạt động trên emulator Tizen 5, không hiện trên TV Tizen 4, không tự ẩn trên emulator Tizen 3): https://github.com/jellyfin/jellyfin-tizen/pull/177
9. `devnull-tv` — `app/config.xml` thực tế dùng `<tizen:video_splash_screen ready_when="first-paint">` + `<tizen:vss_default video="splash/intro.mp4" background_image=... background_color=... image=... image_border="0px stretch"/>`: https://raw.githubusercontent.com/HelgeSverre/devnull-tv/main/app/config.xml
10. Stack Overflow 74017053 — mẫu `tizen:video_splash_screen ready_when="video-finished"` với `video="intro.mp4"`: https://stackoverflow.com/questions/74017053/multitasking-and-app-visibility-on-a-tizen-app-not-working
11. YTV-Plus (fork TizenTube) — mô tả “16:9 launcher icon (declared first in config.xml for proper TV tile display)”: https://github.com/xiiixviiixi/YTV-Plus
12. Sonance3 — `icon.png` 256×256 cho tile vuông; `icon.png` 1920×1080 cho tile ngang 16:9 trên home row: https://github.com/MrSimmo/sonance3
13. Layerico — Samsung Tizen icon sizes (117×117 Smart Hub launcher; 512×423 store; 1920×1080 Seller Office; mỗi file <300 KB): https://layerico.com/samsung-tizen-app-icon-generator
14. Samsung Developer — Add a Splash Screen to Tizen .NET app (tham khảo định dạng ảnh splash `*.png/*.jpg/*.edj`, chỉ hiện khi mở từ app list, lần đầu; nền tảng .NET không áp dụng trực tiếp cho WGT): https://developer.samsung.com/tizen/blog/en/2019/08/08/add-a-splash-screen-to-your-tizen-net-application

## 3. Cấu hình/asset icon cụ thể (hướng dẫn, không thực thi)

### 3.1 Đóng gói trong `.wgt`
- File: `app/icon.png` → trong `.wgt` là `icon.png` ở **gốc archive** (cạnh `config.xml`). `config.xml` giữ `<icon src="icon.png"/>` (đường dẫn tương đối theo gốc package).
- Định dạng: PNG 8-bit RGBA (color type 6). Không dùng SVG/JPG cho `icon.png`.
- Kích thước khuyến nghị cho bản sideload hiện tại: **512×512** (giữ nguyên như hiện tại để không rủi ro crop/tile). Nếu muốn thử tile ngang 16:9 kiểu Sonance3: ảnh 1920×1080 (hoặc 1280×720) đặt tên `icon.png`; **hành vi này chưa kiểm chứng trên TV mục tiêu**.
- Có thể giữ nhiều kích thước bằng nhiều `<icon>` (ví dụ thêm `<icon src="icon-1920x1080.png" width="1920" height="1080"/>`), nhưng báo cáo forum cho thấy TV có thể chỉ đọc file khớp `src` đầu tiên/tên `icon.png`; không nên trông cậy vào `width/height` để TV tự chọn.
- Trong gói nên có thêm `icon.png` với kích thước thật khớp metadata; không thay đổi tên package/app id để TV coi là cùng app và cập nhật/ghi đè được icon cũ.
- Store (nếu sau này nộp Samsung Seller Office): foreground 1920×1080 PNG có alpha ≤300 KB, background 1920×1080 PNG, và icon 512×423 PNG ≤300 KB; logo chính đặt giữa, **≤512×423 px** trong bố cục 1920×1080, chừa lề xung quanh.

### 3.2 Thiết kế icon (khuyến nghị cho launcher TV 10-foot)
- Phong cách Tizen: 2D phẳng, khối đơn giản, dễ nhận ra ở khoảng cách xa; ánh sáng chiếu từ trên xuống (90°); nền tương phản tốt để không chìm vào nền tối của Smart Hub.
- Vùng an toàn (khuyến nghị, không phải spec OS đã đo):
  - Icon vuông 512×512: giữ nội dung chính trong vùng trung tâm ~**400×400** (lề ≥56 px mỗi cạnh, ~11%); bo góc/góc tròn ≤ ~96 px bán kính để tránh bị mask che nếu launcher cắt góc.
  - Logo theo chuẩn Samsung: nằm giữa khung 1920×1080, kích thước logo ≤512×423 px (≈27% chiều rộng, 39% chiều cao), lề rộng quanh logo.
- Kiểm tra ở 117×117 và 128×128: chi tiết mảnh, chữ nhỏ sẽ mất; nên có 1–2 khối màu + biểu tượng chính.
- Chừa vùng cho badge tập (nếu muốn đồng bộ `ANIMETV` đỏ/đen/trắng hiện tại của app): nền tối `#111`/đỏ `#E50914`, chữ trắng.

### 3.3 Kích hoạt/ghi đè icon trên TV
1. Thay `app/icon.png` (không làm ở nhiệm vụ này).
2. Tăng `version` trong `config.xml` + `package.json` để TV nhận bản cập nhật (giữ nguyên `id`/`package`).
3. `node scripts/package-wgt.js` → kiểm ZIP có `icon.png` gốc; ký bằng cert Samsung có DUID TV (`tizen package -t wgt -s <profile>` hoặc script sign hiện có).
4. Cài/ghi đè bằng `tizen install -n ... -- <TV>` hoặc USB. Nếu TV cache icon cũ: gỡ app rồi cài lại (mất dữ liệu local nếu không backup) hoặc khởi động lại TV.

## 4. Hoạt ảnh: OS/launcher vs splash vs trong app

- **Launcher icon động:** không có cơ chế Tizen TV nào cho phép app cung cấp icon động/Lottie/video cho icon trên Smart Hub; icon là ảnh tĩnh do OS vẽ, animation focus/phóng to là của OS. Kết luận: **không khả thi ở cấp OS**.
- **Splash/launch screen mở rộng chính thức của Tizen (`.wgt`):**
  ```xml
  <tizen:launch_screen ready_when="first-paint">
    <tizen:ls_default background_image="splash/bg.png" background_color="#000000"
                       image="splash/logo.png" image_border="0px stretch"/>
    <tizen:ls_landscape background_image="splash/bg.png" background_color="#000000"
                        image="splash/logo.png" image_border="0px stretch"/>
  </tizen:launch_screen>
  ```
  - `ready_when`: `first-paint` (ẩn khi frame đầu), `complete` (khi load xong), `custom` (ẩn khi app gọi `window.screen.show()` — Tizen 6.0+, cho phép app tự vẽ splash/hoạt ảnh bằng HTML/CSS/JS rồi tự ẩn).
  - Ảnh splash thường 1920×1080 (logo đặt giữa), PNG.
  - Bằng chứng thực tế: PR Jellyfin cho biết chạy trên emulator Tizen 5 nhưng **không hiện trên TV Tizen 4** và **không tự ẩn trên emulator Tizen 3** → rủi ro cao với `required_version="3.0"`.
- **Video splash của Samsung TV (mở rộng, không thấy trong tài liệu chuẩn Tizen):**
  ```xml
  <tizen:video_splash_screen ready_when="first-paint">
    <tizen:vss_default video="splash/intro.mp4" background_image="splash/bg.png"
                       background_color="#111112" image="splash/logo.png"
                       image_border="0px stretch"/>
  </tizen:video_splash_screen>
  ```
  - `ready_when` có biến thể `video-finished` (chờ hết video). Có thể phát MP4 intro ngắn thay vì ảnh tĩnh → đây là cách duy nhất có bằng chứng cộng đồng cho “hoạt ảnh splash” ở cấp OS, nhưng phụ thuộc firmware và có thể bị TV bỏ qua với app sideload; TV 2021 (devnull-tv) vẫn hiện spinner “Loading…” native trước splash.
- **Trong app (WebView) — an toàn nhất và luôn kiểm soát được:** giữ splash HTML/CSS/JS phủ toàn màn hình ngay trong `index.html`, ẩn khi app/data sẵn sàng; có thể làm logo động (SVG/CSS/Canvas) mà không cần video. Nếu dùng `launch_screen ready_when="custom"` thì cần test kỹ để không bị treo splash trên Tizen 3/4.

## 5. Tạo PNG bằng công cụ có trên máy (khảo sát 2026-12-20)

| Công cụ | Trạng thái đo được | Cách dùng |
|---|---|---|
| ImageMagick (`magick`/`convert`/`gm`) | Không có (`which` rc=3) | — |
| `ffmpeg` | Hỏng: thiếu `libavdevice.so.63` (`CANNOT LINK EXECUTABLE`) | Không dùng được |
| Python `PIL` 13.0.0 | `from PIL import Image` báo thiếu `libjpeg.so.8`; **workaround chạy được**: tạo symlink `$T/lib/libjpeg.so.8 -> $PREFIX/lib/libjpeg.so.8.3.2` rồi `LD_LIBRARY_PATH=$T/lib python3 ...` → tạo/lưu/mở lại PNG RGBA 512×512 OK | **Khả thi** (không cần sửa hệ thống) |
| Node v24.22.3 + `zlib` | **Đã test thực**: script tự ghi PNG 512×512 RGBA bằng `zlib.deflateSync` + CRC32, 2.200 bytes, magic hợp lệ, ct=6 | **Khả thi**, không dependency |
| `headless_shell` Chromium 157 | Chạy rc=0 nhưng test `--screenshot` không tạo file ảnh trong temp | Chưa tin cậy để render SVG→PNG |
| `/usr/lib/chromium/chrome` | Hỏng: thiếu `libcairo.so.2` | Không dùng được |

Ghi chú: mọi test tạo file chỉ làm trong thư mục tạm `/data/data/com.termux/files/usr/tmp/opencode/`, **không đụng** `app/icon.png` hay repo.

Ví dụ lệnh PIL (khi cần tạo icon, không chạy trong nhiệm vụ này):
```bash
T=/data/data/com.termux/files/usr/tmp/opencode
mkdir -p "$T/lib" && ln -sf /data/data/com.termux/files/usr/lib/libjpeg.so.8.3.2 "$T/lib/libjpeg.so.8"
LD_LIBRARY_PATH="$T/lib" python3 - <<'PY'
from PIL import Image, ImageDraw
im = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.rounded_rectangle((56, 56, 456, 456), radius=96, fill=(17, 17, 17, 255))
d.rectangle((96, 200, 416, 320), fill=(229, 9, 20, 255))
im.save('icon-draft.png')
PY
```
Hoặc dùng Node thuần (đã kiểm chứng chạy được) nếu không có font/PIL; để có chữ/logo phức tạp nên thiết kế SVG rồi rasterize bằng PIL/Node hoặc công cụ khác.

## 6. Rủi ro

1. **Icon không đổi ngay:** TV có thể cache icon theo package; cần tăng version, ký lại, cài đè; nếu vẫn cũ phải gỡ/cài lại (mất dữ liệu local như My List/lịch sử nếu không xuất).
2. **Sai tỉ lệ:** đổi sang 16:9 có thể thành tile ngang (nếu TV hỗ trợ) hoặc bị crop/letterbox; ảnh vuông 512×512 là mặc định an toàn nhất.
3. **Alpha/nền:** icon có nền trong suốt có thể chìm trên nền tối Smart Hub; nên có nền/hình khối đặc, kiểm tra cả nền sáng/tối.
4. **Store review (chỉ khi nộp store):** Samsung yêu cầu bộ asset 1920×1080 foreground/background + 512×423, mỗi file ≤300 KB; icon sideload không thay thế asset store.
5. **`launch_screen` / `video_splash_screen`:**
   - Không chạy hoặc treo trên Tizen 3/4 (bằng chứng Jellyfin PR), mà app khai báo `required_version="3.0"`.
   - Có thể làm chậm khởi động, nháy hình, hoặc TV bỏ qua hoàn toàn với app sideload.
   - Video MP4 làm tăng kích thước `.wgt`, cần codec TV hỗ trợ; `ready_when="custom"` có thể treo splash nếu app lỗi trước khi gọi `window.screen.show()`.
6. **Không thể animate icon launcher** bằng bất kỳ config nào; mọi “icon động” chỉ là splash hoặc UI trong app.
7. **Không tuyên bố PASS TV:** mọi kết luận về kích thước hiển thị/crop/tile và splash đều từ tài liệu/báo cáo cộng đồng, chưa đo trên TV thật của dự án.

## 7. Phần chưa kiểm chứng trên TV thật

- Kích thước pixel thực tế launcher Samsung cấp cho `icon.png` (117/128/256/512) và có crop góc/bo tròn không, trên Tizen 3.0, 5.5, 6.0+.
- `icon.png` 16:9 (1920×1080) có tạo tile ngang trên model TV mục tiêu không, hay bị ép vuông/crop.
- Cơ chế cache icon khi cài đè cùng package id nhưng tăng version.
- `<tizen:launch_screen>` (first-paint/complete/custom) có hiển thị và tự ẩn đúng trên TV mục tiêu không (đặc biệt Tizen 3.0).
- `<tizen:video_splash_screen>` + `<tizen:vss_default>` có được firmware TV mục tiêu chấp nhận với `.wgt` sideload, phát MP4 H.264 được không, và spinner native có bị thay thế không.
- Thời gian hiển thị splash, tương tác D-pad trong lúc splash, và ảnh hưởng tới thời gian khởi động app.

## 8. Khuyến nghị (không thực thi trong nhiệm vụ này)

- Giữ `icon.png` **512×512 RGBA**, `config.xml` giữ `<icon src="icon.png"/>`; chỉ thay nội dung ảnh khi được duyệt, theo phong cách 2D phẳng/nền đặc, kiểm ở 117×117.
- Không thêm `tizen:launch_screen`/`video_splash_screen` vào bản chính trước khi có TV thật để test; ưu tiên splash HTML/CSS/JS trong app (ẩn khi app sẵn sàng) vì chắc chắn hoạt động trên WebView Tizen 3.0+.
- Nếu muốn thử splash OS: tạo nhánh thử nghiệm riêng, giữ `required_version="3.0"` cẩn thận với `ready_when="custom"` (chỉ dùng từ Tizen 6.0), và luôn có fallback splash trong app.
