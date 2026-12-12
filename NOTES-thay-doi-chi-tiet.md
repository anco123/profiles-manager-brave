# Điểm danh thay đổi so với profile manager gốc

Báo cáo này liệt kê mọi thay đổi so với **profile manager gốc**: bản chạy Chrome Portable, commit `184142d` (merge PR #39, ngày 2026-11-08). Không ghi mật khẩu, mã đăng nhập hay khoá bí mật.

Các thay đổi chia làm 2 phần:

- **Đã commit:** 9 commit từ `1dc6128` đến `7db948b` (22–25/11/2026). Đây là phần chuyển sang Brave và vá fingerprint; `NOTES-brave.md` đã tóm tắt phần này.
- **Chưa commit:** những gì đang nằm trong thư mục làm việc. Gồm 3 phần:
  - Tích hợp Telegram Portable.
  - Proxy xoay cho Telegram và `changeProxy`.
  - File cấu hình `.env`, cùng việc sắp xếp lại thư mục `scripts/` và công cụ trace / eslint.

Thống kê dòng code:

| Phần | Số file | Dòng thêm / xoá |
|---|---|---|
| Đã commit (`184142d..HEAD`) | 25 | +486 / −5774 (phần lớn số dòng xoá là file sao lưu thừa) |
| Chưa commit, file đã theo dõi | 51 | +1913 / −3877 (đa số là file chuyển sang thư mục con nên tính là "xoá") |
| Chưa commit, file mới | `scripts/telv/` (6 file, khoảng 1330 dòng), `scripts/common/`, `scripts/xlv/`, `scripts/needToSet/`, `scriptsPath.js`, `trace.js`, `eslint.config.js` | — |

---

## 1. Ngôn ngữ đã dùng

| Ngôn ngữ | Dùng ở đâu |
|---|---|
| **JavaScript (Node.js, CommonJS)** | `server.js`, `fingerprint.js`, `chrome-version-check.js`, mọi file `scripts/**/*.js`, `trace.js`, `scriptsPath.js`, `eslint.config.js`, test |
| **JavaScript (trình duyệt, không framework)** | Giao diện: `public/app.js`, `public/editor.js`, `public/fncatalog.js`, `public/fntransform.js`, `public/shared.js`. Code chèn vào trang (lớp fingerprint) |
| **HTML / CSS** | `public/index.html`, `public/style.css`: nút ✈ ✎ 🌐, bảng "Change Tele proxy" |
| **PowerShell 5.1** | `scripts/telv/telv_portable.ps1` (điều khiển cửa sổ Telegram), `scripts/telv/telv_firewall.ps1` (luật firewall). Server cũng gọi PowerShell để tìm tiến trình, đọc kết nối mạng và đóng Telegram |
| **C# (nhúng trong PowerShell bằng `Add-Type`)** | Lớp `TgUi` trong `telv_portable.ps1`: gọi thẳng Win32 API qua P/Invoke (`SendInput`, `PrintWindow`, `SetForegroundWindow`…) |
| **JSON / .env** | `machines.json`, `.env`, `.env.example`, `profiles.json`, `gpu-cache.json`, `proxy-pool.json` |

## 2. Kỹ thuật / kỹ năng đã dùng

| Kỹ thuật | Dùng để làm gì | File |
|---|---|---|
| **Playwright** (`chromium.launchPersistentContext`) | Mở Brave như Chrome, chạy script người thật | `server.js` |
| **Chrome DevTools Protocol (CDP)**: `Target.setAutoAttach` + `waitForDebuggerOnStart`, `Runtime.evaluate` | Chèn lớp fingerprint vào Worker / Service Worker (CSP của web không chặn được) | `server.js` (`attachWorkerPatch`) |
| **Che dấu vết hàm JS**: `Function.prototype.toString`, `Object.getOwnPropertyDescriptor`, xử lý stack trace | Hàm bị thay trông như hàm gốc (method, `length`, `Illegal invocation`, stack không lộ) | `fingerprint.js` (`markNative`, `origGet`) |
| **User-Agent Client Hints + thuật toán GREASE của Chromium** | Header `Sec-CH-UA` khớp Brave thật | `fingerprint.js` (`greasedBrands`, `uaMetadataFor`) |
| **WebGL `WEBGL_debug_renderer_info`** | Dò GPU thật, chọn GPU giả cùng hãng, cùng đời | `fingerprint.js` (`gpuTier`, `parseGpu`, `adaptGpuToHost`) |
| **Bảo vệ API cục bộ**: kiểm tra header `Host`, `Sec-Fetch-Site`, `Origin` | Chống DNS rebinding, chặn web lạ gọi API server | `server.js` (`isLocalHostHeader` + middleware `app.use`) |
| **Giao thức SOCKS5** (RFC 1928) + đăng nhập user/pass (RFC 1929) | Cầu nối cục bộ cho Telegram; script đo IP | `telv_bridge.js`, `telv_checkIp.js` |
| **HTTP CONNECT tunnel** | Đưa kết nối của Telegram qua proxy HTTP (Squid chỉ cho đi kiểu này) | `telv_bridge.js` (`httpConnect`) |
| **TLS thủ công** (`tls.connect` trên socket đã có đường hầm) | Hỏi `ipinfo.io` / `api.ipify.org` qua đúng đường của Telegram | `telv_checkIp.js` |
| **Định dạng lưu cục bộ của Telegram Desktop**: Qt `QDataStream` (big-endian, `QByteArray`/`QString`), mã hoá **AES-256-IGE** với khoá suy ra bằng SHA-1 / MD5 | Đọc / ghi proxy trong `tdata\settingss` khi Telegram đang đóng (không gọi API Telegram) | `telv_proxy.js` (`decryptSettings`, `encryptSettings`, `prepareAES`, `igeDecrypt`, `igeEncrypt`, `findProxyBlock`…) |
| **Win32 API qua P/Invoke**: `SendInput` (chuột / phím thật), `PrintWindow` (chụp cửa sổ), `SetForegroundWindow`… | Thao tác Telegram Portable như người thật | `telv_portable.ps1` (lớp C# `TgUi`) |
| **OCR offline của Windows** (`Windows.Media.Ocr`, WinRT gọi từ PowerShell) | Đọc số điện thoại, mã đăng nhập và chữ trên màn hình Telegram, rồi bấm theo toạ độ chữ | `telv_portable.ps1` (`Read-Screen`, `Click-Text`) |
| **Windows Firewall** (module `NetSecurity`: `New-NetFirewallRule`) | Telegram Portable chỉ được nối tới 127.0.0.1, không thể đi bằng IP thật | `telv_firewall.ps1` |
| **Đọc tiến trình / kết nối Windows**: `Get-CimInstance Win32_Process`, `Get-NetTCPConnection` | Tìm đúng Telegram của từng folder (theo `-workdir`); phát hiện kết nối lộ IP | `server.js` (`findTgPid`, `tgDirectConns`, `/tg-ip`), `telv_proxy.js` (`isTgRunning`) |
| **Mô phỏng hành vi người**: đi chuột kiểu Fitts, nhịp gõ riêng từng profile | Đăng nhập Telegram Web | `telv1_loginWeb.js` (dùng `clickEl`, `typeEl` của `common/xlv1_actions`) |
| **Node `AsyncLocalStorage` + hook `Module`** | Ghi vết cây gọi hàm khi chạy script (TRACE) | `trace.js` |
| **`NODE_PATH` + `Module._initPaths()`** | `require('common/...')`, `require('xlv/...')` chạy được ở mọi file | `scriptsPath.js` |
| **ESLint (flat config) + luật `no-restricted-syntax` tự viết** | Bắt lỗi quên `await` khi gọi hàm async | `eslint.config.js` |
| **Băm SHA-256** (`crypto`) | Sinh user/pass riêng cho cầu nối của từng Portable từ 1 khoá bí mật | `server.js` (`tgBridgeAuth`) |

## 3. Thư viện

| Thư viện | Loại | Trạng thái | Dùng cho |
|---|---|---|---|
| `playwright` ^1.47 | dependency | có từ bản gốc | Điều khiển Brave / Chrome |
| `express` ^4.19 | dependency | có từ bản gốc | Web server + API |
| `googleapis` ^183 | dependency | có từ bản gốc | Google Sheet |
| `@e965/xlsx` ^0.20 | dependency | có từ bản gốc | Đọc / ghi Excel (bao gồm cột `GX` = folder Telegram) |
| `eslint` ^9.39, `@eslint/js`, `globals` ^16.5 | devDependency | **mới, chưa commit** | Quét code tìm lỗi thiếu `await` |
| Module có sẵn của Node: `net`, `tls`, `crypto`, `child_process`, `fs`, `path`, `async_hooks`, `module` | — | — | Cầu nối, đo IP, mã hoá config Telegram, trace |
| .NET / WinRT có sẵn của Windows: `System.Drawing`, `System.Runtime.WindowsRuntime`, `Windows.Media.Ocr` | — | — | Chụp cửa sổ + OCR trong `telv_portable.ps1` |

Phần Telegram không cài thêm thư viện npm nào: SOCKS5, AES-IGE và QDataStream đều tự viết bằng module có sẵn.

---

## 4. Chi tiết từng phần

### A. Chuyển sang Brave + vá fingerprint (ĐÃ COMMIT)

| Commit | Thay đổi | Hàm / chỗ sửa | File |
|---|---|---|---|
| `1dc6128` | Trình duyệt mặc định là Brave portable, tự dò thư mục `brave-v…-win32-x64` cạnh project | `autoDetectPortableBrave`, `resolveChromePath`, `isBraveExe`, `braveOpts` | `chrome-version-check.js`, `server.js`, `update-chrome-portable.js` |
| `a1edda4` | Client Hints khớp Brave (brand `"Brave"`, GREASE đúng Chromium) | `greasedBrands`, `uaMetadataFor` | `fingerprint.js` |
| `3918e32` | Canvas / Audio / Font mặc định TẮT khi chạy Brave; dò GPU thật, chọn GPU giả hợp máy; thêm 7 GPU đời cũ | `FP_LAYERS[].braveDef`, `fpLayerDef`, `fpLayersFor`, `fpLayersOf`, `realGpuReady`, `getRealGpu`, `effectiveGpuOf`, `gpuTier`, `parseGpu`, `adaptGpuToHost`, endpoint `GET /api/fp-layers` | `fingerprint.js`, `server.js`, `public/app.js` |
| `fd86096` | Sửa lỗi bật fingerprint làm hỏng web: chèn vào Worker qua CDP thay vì `blob:`; `markNative` chuẩn hơn; bỏ lọc extension WebGL | `attachWorkerPatch`, `buildWorkerPatchSource`, `markNative`, `origGet` | `server.js`, `fingerprint.js` |
| `b4cbf34` | Folder profile chung ở ổ F; mỗi lần mở chỉ 1 tab | `session.restore_on_startup = 5`, xoá `Sessions` / `Current Tabs`… trước khi mở | `machines.json`, `server.js` |
| `ac428d3` | Thêm `NOTES-brave.md` | — | `NOTES-brave.md` |
| `7c405c9` | Chặn web lạ gọi API; dọn 12 file sao lưu thừa; `check-chrome` nhận Brave; `npm audit fix` | `isLocalHostHeader`, middleware `app.use(...)` đầu `server.js` | `server.js`, `.gitattributes`, `package-lock.json`, xoá `* - Copy.js`, `public.zip`, `scripts_backup.rar`… |
| `bb95a49` | CreepJS hết bắt được (stack trace, iframe `about:blank`); chế độ test ẩn | `markNative` (giữ dòng native trong stack), vá iframe cùng origin, `REG_KEY`, biến `PM_TEST_HEADLESS` | `fingerprint.js`, `server.js` |
| `7db948b` | `changeProxy`: proxy `sp07v2-02:37238`, sửa lỗi thiếu `http://` nên không tra ra link reset | `getProxyResetUrl` | `scripts/xlv1_changeProxy.js` (nay là `scripts/common/`) |

### B. Tích hợp Telegram Portable (CHƯA COMMIT)

Mục tiêu: mỗi profile Brave gắn với 1 Telegram Desktop Portable (`<gốc>\1`, `<gốc>\2`…). Telegram đi đúng proxy của profile và không thể lộ IP thật. Đăng nhập Telegram Web trên Brave được tự động bằng mã lấy từ Portable.

#### B1. Module mới trong `scripts/telv/`

| File | Ngôn ngữ | Hàm chính (đầu vào → đầu ra) | Việc làm |
|---|---|---|---|
| `telv_proxy.js` (293 dòng) | JS | `readTgProxy(dir)` → `{settings, selected, list}`; `writeTgProxy(dir, px\|null)`; `matches(blk, px)`; `describe(blk)`; nội bộ: `decryptSettings`, `encryptSettings`, `prepareAES`, `igeDecrypt`, `igeEncrypt`, `findProxyBlock`, `serializeBlock`, `spliceBlock`, `isTgRunning`, `pruneBackups` | Đọc / ghi proxy trong `tdata\settingss` khi Telegram **đang đóng**. Trước khi ghi thì sao lưu thành `settingss.bak-<giờ>` (giữ 5 bản), ghi xong đọc lại kiểm tra, sai thì khôi phục. Từ chối ghi khi Telegram của folder đó đang chạy |
| `telv_bridge.js` (143 dòng) | JS | `startBridge(port, getUpstream, log, auth)`, `stopBridge(port)`, `bridgePortFor(folder, base)`, `httpConnect(up, host, port)`; nội bộ `handleClient` | Cầu nối SOCKS5 trên `127.0.0.1:<47100+N>`. Mỗi kết nối của Telegram thành 1 đường hầm HTTP CONNECT qua proxy thật. Proxy phía sau được tra lại mỗi kết nối mới; không có proxy thì từ chối, không đi thẳng |
| `telv_checkIp.js` (97 dòng, **mới nhất**) | JS | `checkIp(px, {timeoutMs})` → `{ip, country, city, org, source}`; nội bộ `socks5Connect`, `tunnel`, `lookupOnce` | Đo IP ra ngoài thật: đi đúng đường Telegram (cầu nối hoặc proxy) rồi hỏi `ipinfo.io`, lỗi thì hỏi `api.ipify.org` |
| `telv1_loginWeb.js` (323 dòng) | JS | `loginTelegramWeb(page, context, log, require, portableProfile?, opts?)` → `{status}`; phụ: `runPortable`, `configPasswords`, `maskPhone` | Đăng nhập Telegram Web A trên Brave: đọc số điện thoại ở Portable → gõ vào web → đọc mã mới trong chat 777000 của Portable → gõ vào web → thử lần lượt các mật khẩu 2 lớp. 14 mã trạng thái (`Done_TG`, `TG_Code_Timeout`, `TG_2FA_Failed`…). Log che số điện thoại |
| `telv_portable.ps1` (414 dòng) | PowerShell + C# | Action `shot` / `phone` / `code` / `dark`; hàm `Read-Screen`, `Click-Text`, `Ensure-Front`, `Safe-Click`, `Need-Front`, `Open-Menu`, `Key`, `Await`; lớp C# `TgUi` | Điều khiển Telegram Portable bằng chuột / phím thật + chụp cửa sổ + OCR. Khoá đúng cửa sổ theo `-workdir` (nhận cả dạng `C:/…/Telegram/` khi Telegram tự mở lại). Dòng cuối luôn là `RESULT {json}` |
| `telv_firewall.ps1` (60 dòng) | PowerShell | `-Action on` / `off` / `status` | Nhóm luật `TelegramPortableLock`: 2 luật chặn chiều ra (IPv4 / IPv6) cho `_Base_Telegram_File\Telegram.exe`, trừ loopback. Cần quyền Admin (UAC). **Đã bật trên máy này** |

#### B2. `server.js` (phần Telegram)

| Hàm / hằng | Việc làm |
|---|---|
| `TG_PORTABLE_ROOT`, `tgWorkdir`, `tgExeFor`, `tgDirOk` | Đường dẫn gốc / workdir / exe; kiểm tra folder hợp lệ (chặn ký tự lạ) |
| `tgExcelMap()` | Đọc cột Excel `TG_FOLDER_COLUMN` (GX) → folder Portable của từng dòng |
| `tgPortableOf(p)` | Portable của profile, theo thứ tự ưu tiên: Excel → sửa tay (`p.tgPortable`) → số cuối tên profile |
| `findTgPid(dir)` | Tìm PID Telegram theo `-workdir` (nhận dấu ngoặc kép, `/`, `\` cuối, tham số thêm) |
| `startTg(dir)`, `stopTg(dir)` | Mở (phóng to cửa sổ) / đóng đúng Telegram của folder |
| `guardTg(dir)` + `tgDirectConns(pid)` + `tgGuardAlerts` | Canh lộ IP sau khi mở (1 s…60 s): config bị đổi hoặc có kết nối thẳng ra ngoài thì **đóng Telegram ngay** và ghi lý do |
| `tgBridgeAuth(folder)` | User `tgp<folder>`, pass = SHA-256(khoá bí mật \| folder), lấy 24 ký tự đầu |
| `tgTargetFor(tg, px)` | Proxy ghi thật vào Telegram: proxy HTTP + bật cầu nối → `SOCKS5 127.0.0.1:<cổng>` |
| `startTgBridgeFor(id, port, auth)` + khối `setTimeout` lúc khởi động | Bật cầu nối; server khởi động thì bật lại mọi cầu nối cần có |
| `parseTgProxyLine(line)` | Đọc dòng proxy dán vào: `host:port`, `host:port:user:pass`, `user:pass@host:port`, `http://`, `socks5://`, `off` |
| `expectedTgProxy(p)` | Proxy đúng của Portable: `p.tgProxy` → proxy của Brave profile → không ép |
| `describePx`, `withTgLock` | Hiển thị proxy (che user/pass); mỗi folder chỉ 1 thao tác tại một thời điểm |
| `ensureTgProxy(p, {reopen, start})`, `ensureTgProxyOnly` | Đảm bảo Portable dùng đúng proxy: lệch thì đóng → ghi → (mở lại) |
| Bộ đọc `.env`: `MULTI_LINE_ENV` | `TG_2FA_PASSWORD` viết nhiều dòng được (mỗi dòng 1 mật khẩu) |

**API mới:**

| Endpoint | Đầu vào | Đầu ra / việc làm |
|---|---|---|
| `POST /api/profiles/:id/telegram-dir` | `{dir}` | Lưu `p.tgPortable` (nút ✎) |
| `POST /api/profiles/:id/telegram` | — | Nút ✈: chỉnh proxy cho đúng rồi mở / đưa cửa sổ lên trước |
| `POST /api/tg-proxy/status` | `{ids}` | Bảng "Change Tele proxy": proxy đang dùng / phải dùng của từng Portable |
| `POST /api/profiles/bulk-tg-proxy` | `{items:[{id, line}]}` | Lưu `p.tgProxy` + ghi vào Telegram |
| `POST /api/profiles/:id/tg-ip` (**mới nhất**) | — | Nút 🌐: `{ip, country, city, org, via, running, conns:{viaBridge, direct}}` |

#### B3. Giao diện

| File | Thay đổi |
|---|---|
| `public/index.html` | Dòng `tg-row` trên thẻ profile: ✈ (mở), đường dẫn, ✎ (sửa), **🌐 (đo IP)**. Nút "Change Tele proxy…" + bảng `bulkTgProxyPanel` |
| `public/app.js` | `setupTgRow`, `openTelegramPortable`, **`checkTelegramIp`**, `tgpInputs`, `tgpRenderRows`, `openBulkTgProxyPanel`, `closeBulkTgProxyPanel` + lưu (dán nhiều dòng thì tự rải xuống các hàng như Excel). `showToast(msg, isError, ms)` thêm tham số thời gian hiện |
| `public/style.css` | `.tg-row`, `.tg-path`, `.tg-input`, `.btn-tg-edit.is-save`, `.panel-wide`, `.tgp-*` (bảng proxy) |

#### B4. `scripts/main.js`

- Hằng `RUN_TELEGRAM` lấy từ `.env`.
- Khối "Telegram Web" chạy **trước** phần X: gọi `loginTelegramWeb(page, context, log, require)`. Lỗi chỉ ghi log rồi đi tiếp phần X.

### C. Proxy xoay (CHƯA COMMIT): `scripts/common/xlv1_changeProxy.js`

| Hàm | Thay đổi |
|---|---|
| `getProxyResetUrl(...)` | Thêm proxy `s1.poolviettel.com:20001` → link xoay ip2.vn |
| `nextAllowedSecFrom(bodyText)` (mới) | Đọc số giây phải chờ từ JSON: `next_allowed_in` / `retry_after` / `wait` / `wait_seconds` / `cooldown` |
| `openResetLink(...)` | Trả `{nextAllowedSec}`; coi `ok:false` / `success:false` là thất bại; gắn `err.nextAllowedSec` khi lỗi |
| `changeProxy(...)` | Chờ = max(`retryDelayMs`, giây nhà cung cấp yêu cầu + 2 s): khoảng 182 s với ip2.vn, 40 s với v98 |

### D. Cấu hình chung `.env` (CHƯA COMMIT)

| File | Thay đổi |
|---|---|
| `.env` (**không có trong git**) | Mọi thông số của máy: Telegram, cầu nối, `RUN_TELEGRAM`, `TG_2FA_PASSWORD`, phần Brave / server (để `#`) |
| `.env.example` | Mẫu có chú thích cho mọi biến |
| `machines.json` | Chỉ còn `DATA_DIR` theo tên máy (`"*"` → ổ F) + ghi chú trỏ sang `.env` |
| `telv_portable.ps1`, `telv_firewall.ps1` | Không truyền `-Root` / `-Exe` thì tự đọc `TG_PORTABLE_ROOT` từ `.env` |

### E. Sắp xếp lại `scripts/`, trace, eslint (CHƯA COMMIT)

Phần này có trong thư mục làm việc từ trước các việc Telegram ở trên. Tôi ghi lại theo những gì thấy trong code, không theo người làm.

| Thay đổi | Chi tiết |
|---|---|
| Chia thư mục | `scripts/common/` (hàm dùng chung: `helpers`, `xlv1_actions`, `xlv1_humanInput`, `xlv1_changeProxy`, Excel…), `scripts/xlv/` (X / Twitter), `scripts/telv/` (Telegram), `scripts/dislv/` (trống), `scripts/needToSet/` (file cũ / chưa xếp) |
| `scriptsPath.js` | Thêm `scripts/` vào `NODE_PATH` để viết `require('common/helpers')`. `server.js` gọi file này đầu tiên; test thì `require('../scriptsPath')` |
| Sửa đường dẫn `require` | `scripts/core.js`, `scripts/main.js`, `loginTask.js`, `recorder.js`, `public/editor.js`, `public/fncatalog.js`, `public/fntransform.js`, 5 file test: `./xlv1_actions` → `common/xlv1_actions`… |
| `trace.js` | Chế độ TRACE (bật bằng file `data/TRACE`): ghi `calls.log`, `report.txt`, `playwright.zip` vào `data/trace-runs/…`. `server.js` gọi `TRACE.install`, `startRun`, `instrument`, `finishRun` |
| Trace Playwright khi lỗi | Biến `PM_TRACE` (mặc định bật): lưu `data/traces/*.zip`, giữ 30 file |
| `eslint.config.js` | Luật bắt lỗi gọi hàm async / lệnh Playwright mà thiếu `await` |

---

## 5. Biến cấu hình

| Biến | Nơi đặt | Mặc định | Ý nghĩa |
|---|---|---|---|
| `DATA_DIR` | `machines.json` (theo tên máy) | `F:\AdditionSolfware\An_AntiDetectTool\Profile` | Folder dữ liệu profile |
| `CHROME_PATH` | `.env` | tự dò `brave-v…` cạnh project | Đường dẫn trình duyệt |
| `PORT` / `HOST` | `.env` | 3000 / 127.0.0.1 | Web server |
| `SHOW_CURSOR` | `.env` | tắt | Chấm đỏ con trỏ khi debug |
| `PM_TRACE` | `.env` | bật | Trace Playwright khi lỗi |
| `PM_TEST_HEADLESS` | biến môi trường | tắt | Launch Brave ẩn (test) |
| `TG_PORTABLE_ROOT` | `.env` | `..\tele_portable_data_2PF` | Gốc các Telegram Portable |
| `TG_FOLDER_COLUMN` | `.env` | tìm cột "Tele Folder Name" | Cột Excel ghi folder Portable (`GX`) |
| `TG_HTTP_BRIDGE` | `.env` | 1 | Bật cầu nối (bắt buộc khi có firewall) |
| `TG_BRIDGE_BASE_PORT` | `.env` | 47100 | Folder N → cổng 47100+N |
| `RUN_TELEGRAM` | `.env` | 1 | `main.js` có đăng nhập Telegram Web hay không |
| `TG_2FA_PASSWORD` | `.env` (nhiều dòng) | — | Mật khẩu 2 lớp, thử từ trên xuống |

## 6. Dữ liệu và nơi lưu

| Dữ liệu | Nơi lưu | Ai ghi | Có trong git? |
|---|---|---|---|
| Danh sách profile, gồm trường mới `tgPortable` (folder Portable sửa tay) và `tgProxy` (`{type,host,port,user,pass}` hoặc `{off:true}`) | `<DATA_DIR>\profiles.json` | server | Không |
| Khoá bí mật cầu nối | `<DATA_DIR>\tg-bridge.secret` | server (tạo lần đầu) | Không |
| GPU thật đã dò | `<DATA_DIR>\gpu-cache.json` | server | Không |
| Danh sách proxy cho Queue | `<DATA_DIR>\proxy-pool.json` | server | Không |
| Config proxy của Telegram | `<gốc>\<N>\Telegram\tdata\settingss` (+ `settingss.bak-<giờ>`, giữ 5 bản) | `telv_proxy.js` | Không |
| Folder Portable của từng dòng Excel | cột `GX` trong file Excel đã import (snapshot trong `data/`) | người dùng | Không |
| Trace | `data/TRACE` (công tắc), `data/trace-runs/…`, `data/traces/*.zip` | `trace.js`, server | Không |
| Luật firewall | Windows Firewall, nhóm `TelegramPortableLock` | `telv_firewall.ps1` (Admin) | — |
| Cấu hình máy | `.env` | người dùng | **Không** |
| Mẫu cấu hình | `.env.example`, `machines.json` | — | Có |
| Proxy ip2.vn + link xoay | ghi thẳng trong `scripts/common/xlv1_changeProxy.js` | — | Có (bạn đã đồng ý) |

## 7. Chưa commit / chưa kiểm

- Toàn bộ phần B, C, D, E **chưa commit**.
- Thư mục rác nên loại trước khi commit: `scripts - Copy/`, `.vscode/`, `scripts/test.js`, `scripts/TestAir.js`, `scripts/testAir2.js`.
- Đã thử trên P2: cầu nối, đổi proxy, Telegram tự mở lại vẫn nhận ra đúng, nút 🌐.
- Chưa thử:
  - `changeProxy` với profile thật.
  - Đăng nhập Telegram Web đầy đủ qua `main.js` trên P2.
  - P1: đang đăng xuất, proxy vẫn là v98.
- Lệch tài liệu: thư mục Brave hiện có là `brave-v1.102.32`, nhưng `NOTES-brave.md` và `.env.example` vẫn ghi `1.102.28`. Server tự dò nên vẫn chạy được.
- Brave_P_1 và Brave_P_2 dùng chung 1 cổng proxy poolviettel: xoay IP cho profile này thì profile kia (và Telegram P2) cũng đổi IP theo.
