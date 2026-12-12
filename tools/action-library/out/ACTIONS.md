# Thư viện action -- profiles-manager-brave

Sinh tự động từ code (2026-12-09T02:14:56.029Z, commit 7db948b (+ thay đổi chưa commit), mã nguồn 1cbf5c7ad6f8). ĐỪNG sửa tay -- sửa chú thích trong code rồi chạy `npm run actions`.
Quy tắc viết script: xem tab "Hướng dẫn" của Google Sheet "Brave PJ Action".

## Action chuẩn

### clickEl -- clickEl -- Click
lăn tới, đi chuột thật, nhấn kiểu người

```js
const { clickEl } = require('common/xlv1_actions');
await clickEl(page.locator('SELECTOR'));
```

### typeEl -- typeEl -- Gõ chữ
click vào ô rồi gõ kiểu người (xoá chữ cũ trước)

```js
const { typeEl } = require('common/xlv1_actions');
await typeEl(page.locator('SELECTOR'), 'TEXT');
```

### typeElEnter -- typeEl + Enter
gõ xong nhấn Enter

```js
const { typeEl } = require('common/xlv1_actions');
await typeEl(page.locator('SELECTOR'), 'TEXT', { enter: true });
```

### hoverEl -- hoverEl -- Rê chuột tới
đi chuột thật tới phần tử (không click)

```js
const { hoverEl } = require('common/xlv1_actions');
await hoverEl(page.locator('SELECTOR'));
```

### dblClickEl -- dblClickEl -- Nhấp đúp
đi chuột thật rồi nhấn 2 lần sát nhau

```js
const { dblClickEl } = require('common/xlv1_actions');
await dblClickEl(page.locator('SELECTOR'));
```

### rightClickEl -- rightClickEl -- Chuột phải
đi chuột thật rồi nhấn chuột phải

```js
const { rightClickEl } = require('common/xlv1_actions');
await rightClickEl(page.locator('SELECTOR'));
```

### checkEl -- checkEl -- Tick chọn
tick checkbox / radio (đang tick rồi thì thôi)

```js
const { checkEl } = require('common/xlv1_actions');
await checkEl(page.locator('SELECTOR'));
```

### uncheckEl -- checkEl(false) -- Bỏ tick
bỏ tick (đang bỏ rồi thì thôi)

```js
const { checkEl } = require('common/xlv1_actions');
await checkEl(page.locator('SELECTOR'), false);
```

### scrollEl -- scrollEl -- Cuộn tới
lăn chuột thật cho tới khi phần tử hiện trong màn hình

```js
const { scrollEl } = require('common/xlv1_actions');
await scrollEl(page.locator('SELECTOR'));
```

### pressKeyEl -- Click + nhấn phím
click vào phần tử rồi nhấn 1 phím (TEXT = tên phím)

```js
const { clickEl } = require('common/xlv1_actions');
await clickEl(page.locator('SELECTOR')); await page.keyboard.press('Enter');
```

### selectOption -- selectOption -- Chọn option
đi chuột tới ô chọn rồi chọn giá trị

```js
const { hoverEl } = require('common/xlv1_actions');
await hoverEl(page.locator('SELECTOR')); await page.locator('SELECTOR').selectOption('VALUE');
```

### setInputFiles -- setInputFiles -- Tải file lên
đưa file vào ô chọn file (TEXT = đường dẫn)

```js
await page.locator('SELECTOR').setInputFiles('duong/dan/file');
```

### getText -- getText -- Lấy chữ
chữ của phần tử ('' nếu không có)

```js
const { getText } = require('common/xlv1_actions');
const text = await getText(page.locator('SELECTOR'));
```

### getAttribute -- getAttribute -- Lấy thuộc tính
giá trị 1 thuộc tính (TEXT = tên thuộc tính, mặc định href)

```js
const v = await page.locator('SELECTOR').getAttribute('href');
```

### count -- count -- Đếm
số phần tử khớp selector

```js
const n = await page.locator('SELECTOR').count();
```

### isShown -- isShown -- Đang hiện?
kiểm tra ngay, không chờ (true / false)

```js
const { isShown } = require('common/xlv1_actions');
const shown = await isShown(page.locator('SELECTOR'));
```

### waitEl -- waitEl -- Chờ hiện
chờ phần tử hiện ra (true / false, không ném lỗi)

```js
const { waitEl } = require('common/xlv1_actions');
await waitEl(page.locator('SELECTOR'), 15000);
```

### waitGone -- waitGone -- Chờ mất
chờ phần tử biến mất (loading, popup...)

```js
const { waitGone } = require('common/xlv1_actions');
await waitGone(page.locator('SELECTOR'), 15000);
```

### ifClick -- If hiện → Click
chờ tối đa 5s, có thì click, không thì bỏ qua

```js
const { waitEl, clickEl } = require('common/xlv1_actions');
if (await waitEl(page.locator('SELECTOR'), 5000)) await clickEl(page.locator('SELECTOR'));
```

### ifType -- If hiện → Gõ
chờ tối đa 5s, có thì gõ

```js
const { waitEl, typeEl } = require('common/xlv1_actions');
if (await waitEl(page.locator('SELECTOR'), 5000)) await typeEl(page.locator('SELECTOR'), 'TEXT');
```

### ifHover -- If hiện → Hover
chờ tối đa 5s, có thì rê chuột tới

```js
const { waitEl, hoverEl } = require('common/xlv1_actions');
if (await waitEl(page.locator('SELECTOR'), 5000)) await hoverEl(page.locator('SELECTOR'));
```

### ifShownBlock -- if (isShown) { ... }
khối if theo phần tử đang hiện

```js
const { isShown } = require('common/xlv1_actions');
if (await isShown(page.locator('SELECTOR'))) {
  
}
```

### ifElse -- if / else if / else
rẽ nhánh theo phần tử nào đang hiện

```js
const { isShown } = require('common/xlv1_actions');
if (await isShown(page.locator('SELECTOR'))) {
  
} else if (await isShown(page.locator('SELECTOR_B'))) {
  
} else {
  log('Không thấy phần tử nào');
}
```

### waitAny -- waitAny -- Nhánh: cái nào hiện trước
chờ nhiều phần tử, cái nào hiện trước thì làm việc của nó

```js
const { waitAny } = require('common/xlv1_actions');
const which = await waitAny([page.locator('SELECTOR'), page.locator('SELECTOR_B')], 15000);
if (which === 0) {
  
} else if (which === 1) {
  
} else {
  log('Không thấy cái nào');
}
```

### whileTrue -- while (true) -- lặp tới khi break
mỗi vòng xét lần lượt các if, gặp cái nào thì làm rồi quét lại

```js
const { isShown, clickEl, pause } = require('common/xlv1_actions');
while (true) {
  if (await isShown(page.locator('SELECTOR'))) { await clickEl(page.locator('SELECTOR')); continue; }
  if (await isShown(page.locator('SELECTOR_DONE'))) break;
  await pause(page, 400, 800);
}
```

### forEachItem -- for ... of -- với từng item
làm 1 việc trên từng item của danh sách

```js
const { clickEl } = require('common/xlv1_actions');
for (const item of await page.locator('SELECTOR').all()) await clickEl(item.locator('SELECTOR_TRONG_ITEM'));
```

### whileHandle -- whileHandle -- xử lý popup tới khi xong
phần tử nào hiện thì làm việc của nó, tới khi gặp done

```js
const { whileHandle } = require('common/xlv1_actions');
const res = await whileHandle([
  { el: page.locator('SELECTOR'), click: true },
  { el: page.locator('SELECTOR_DONE'), done: true },
], { timeout: 60000 });
if (!res.ok) throw new Error('whileHandle: ' + res.reason);
```

### clickNewTab -- clickNewTab -- Click mở tab mới
click rồi xem có tab mới không (null = không), xong đóng tab phụ

```js
const { clickNewTab, closeOtherTabs } = require('common/xlv1_actions');
const newTab = await clickNewTab(page.locator('SELECTOR'));
if (newTab) {
  
}
await closeOtherTabs(page);
```

### closeOtherTabs -- closeOtherTabs -- Đóng tab phụ
đóng hết tab, chỉ giữ tab đầu tiên

```js
const { closeOtherTabs } = require('common/xlv1_actions');
await closeOtherTabs(page);
```

### goto -- page.goto -- Mở trang
mở 1 URL

```js
await page.goto('https://');
```

### reload -- page.reload -- Tải lại
tải lại trang

```js
await page.reload();
```

### goBack -- page.goBack -- Quay lại
về trang trước

```js
await page.goBack();
```

### loadState -- waitForLoadState -- Chờ tải xong
chờ trang tải xong DOM

```js
await page.waitForLoadState('domcontentloaded');
```

### screenshot -- xlv2_getScreenShot -- Chụp màn hình
chụp các phần tử, lưu theo dòng Excel

```js
const { xlv2_getScreenShot } = require('common/xlv2_getScreenShot');
await xlv2_getScreenShot(page, log, [page.locator('SELECTOR')], row.__excelRow);
```

### moveMouseVisibly -- moveMouseVisibly -- Đi chuột tới điểm
đi chuột kiểu người (Fitts) tới toạ độ x, y

```js
const { moveMouseVisibly } = require('common/helpers');
await moveMouseVisibly(page, X, Y);
```

### ambientMouseMove -- ambientMouseMove -- Lượn chuột vu vơ
lượn chuột nhẹ như người đang đọc (trong lúc chờ)

```js
const { ambientMouseMove } = require('xlv/xlv3_interactXHome');
const { moveMouseVisibly } = require('common/helpers');
await ambientMouseMove(page, moveMouseVisibly);
```

### pause -- pause -- Nghỉ ngẫu nhiên
nghỉ min..max ms, rung chuột nhẹ trong lúc chờ

```js
const { pause } = require('common/xlv1_actions');
await pause(page, 800, 2000);
```

### humanType -- humanType -- Gõ phím kiểu người
gõ vào chỗ đang focus, nhịp gõ của profile

```js
const { humanType } = require('common/xlv1_humanInput');
await humanType(page, 'TEXT');
```

### humanWheel -- humanWheel -- Lăn chuột
lăn chuột thật (dương = xuống)

```js
const { humanWheel } = require('common/xlv1_humanInput');
await humanWheel(page, 600);
```

### keyPress -- keyboard.press -- Nhấn phím
nhấn 1 phím (Enter, Escape, Tab, Control+A...)

```js
await page.keyboard.press('Enter');
```

### row -- row -- Dòng Excel của profile
dòng Excel / input của profile đang chạy (row.D, row.__excelRow...)

```js
const row = input ? JSON.parse(input) : {};
```

### readGoogleSheetCell -- readGoogleSheetCell -- Đọc ô Google Sheet
ô ở dòng hiện tại, cột (chữ / tên cột), tab

```js
const { readGoogleSheetCell } = require('./readGoogleSheetCell');
const v = readGoogleSheetCell(row, 'D', 'TAB');
```

### readExcelCell -- readExcelCell -- Đọc ô Excel
đọc 1 ô của snapshot Excel (dòng, cột)

```js
const { readExcelCell } = require('common/xlv1_readExcelCell');
const v = readExcelCell(row.__excelRow, 'D');
```

### writeExcelCell -- writeExcelCell -- Ghi ô Excel
ghi kết quả vào 1 ô (dòng, cột, giá trị)

```js
const { writeExcelCell } = require('./writeExcelCell');
await writeExcelCell(row.__excelRow, 'J', 'Done');
```

### log -- log -- Ghi log
hiện 1 dòng ở màn hình Run

```js
log('TEXT');
```

### tryCatch -- try / catch
bắt lỗi, chạy tiếp

```js
try {
  
} catch (e) {
  log('Lỗi: ' + e.message);
}
```

### throw -- throw -- Báo lỗi dừng script
dừng script với 1 lỗi

```js
throw new Error('TEXT');
```

## Hàm module

### common/helpers  (tiện ích)

```js
const { waitAndScreenshot } = require('common/helpers');
```

- `await waitAndScreenshot(page, path = 'data/screenshot.png')` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:5)_
- `await getPageInfo(page)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:18)_
- `totp(secretBase32, digits = 6, stepSeconds = 30)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:25)_
- `await showVisibleCursor(page)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:105)_
- `await moveMouseVisibly(page, x, y, steps, targetSize = 40)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:145)_
- `await clickVisibly(page, locatorOrBox, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:214)_
- `await typeVisibly(page, locator, text, delay = 70, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:309)_
- `await focusFieldVaried(page, locator, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:369)_
- `await confirmStepVaried(page, buttonLocator, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:394)_
- `await typeWithJitter(page, locator, text, minDelay = 40, maxDelay = 160, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:436)_
- `await humanPause(page, minMs = 500, maxMs = 1600)` -- (chưa có chú thích trong code)  _(scripts/common/helpers.js:444)_
### common/xlv1_actions  (cấp 1 -- thao tác cơ bản)

```js
const { useLog } = require('common/xlv1_actions');
```

- `useLog(fn)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_actions.js:40)_
- `await isShown(el)` -- Phần tử đang hiện trên trang chưa (kiểm tra ngay, không chờ)  _(scripts/common/xlv1_actions.js:58)_
- `await waitEl(el, timeout = 15000)` -- Chờ phần tử hiện ra -- true/false, không throw  _(scripts/common/xlv1_actions.js:61)_
- `await waitGone(el, timeout = 15000)` -- Chờ phần tử biến mất (popup đóng, loading xong...)  _(scripts/common/xlv1_actions.js:68)_
- `await waitAny(els, timeout = 15000)` -- Chờ 1 trong nhiều phần tử hiện ra trước -- trả index cái hiện ra (-1 nếu hết giờ). VD: đăng nhập xong thì ra Home hay ra ô 2FA?  _(scripts/common/xlv1_actions.js:75)_
- `await scrollEl(el)` -- Lăn chuột thật tới phần tử (không nhảy tức thời như scrollIntoViewIfNeeded)  _(scripts/common/xlv1_actions.js:86)_
- `await hoverEl(el)` -- Di chuột tới phần tử (hover -- mở menu, hiện tooltip...)  _(scripts/common/xlv1_actions.js:94)_
- `await clickEl(el, timeout = 15000)` -- Click tự nhiên: chờ hiện -> lăn tới -> đi chuột -> nhấn  _(scripts/common/xlv1_actions.js:105)_
- `await typeEl(el, text, opts = {})` -- Click vào ô rồi gõ như người. Ô đang có chữ thì Ctrl+A xoá trước (opts.clear=false để giữ lại). opts.enter=true: gõ xong nhấn Enter.  _(scripts/common/xlv1_actions.js:113)_
- `await getText(el)` -- Lấy chữ của phần tử ('' nếu không có)  _(scripts/common/xlv1_actions.js:155)_
- `await pause(pageOrEl, minMs = 500, maxMs = 1600)` -- Nghỉ như người (chuột rung nhẹ) -- truyền page hoặc 1 element bất kỳ  _(scripts/common/xlv1_actions.js:158)_
- `await whileHandle(rules, opts = {})` -- Vòng lặp xử lý: phần tử nào HIỆN RA thì làm việc của nó, lặp tới khi gặp rule done hoặc hết giờ. { el, click: true } -> hiện thì click { el, type: 'chữ', enter: true } -> hiện thì gõ (enter: gõ xong nhấn Enter) { el, do: async (el) => {...} } -> hiện thì chạy hàm tuỳ ý { el, done: true } -> hiện thì KẾT THÚC vòng lặp (thành công). Có thể kèm click/type -- làm xong rồi mới kết thúc. { el, fail: 'lý do' } -> hiện thì KẾT THÚC vòng lặp (thất bại), VD hiện chữ "suspended" max: số lần tối đa xử lý 1 rule (mặc định: click 3, type 1, do 3) -- tránh click mãi 1 nút không ăn opts: { timeout = 60000, id  _(scripts/common/xlv1_actions.js:174)_
- `await clickNewTab(el, opts = {})` -- Click rồi xem có tab mới mở ra không: có -> trả về tab mới (đã tải xong DOM), không -> null. Chờ tối đa `wait` ms tính từ SAU cú click (clickEl lăn + đi chuột mất vài giây -- tính từ trước cú click thì dễ hết giờ oan). Click không được cũng trả null. opts: số (= wait) hoặc { wait = 5000, tries = 1 }. tries > 1: chưa thấy tab thì tự click lại -- DÙNG CÁI NÀY thay vì tự bọc while: trong suốt mọi lần thử vẫn nghe tab mới, nên tab mở CHẬM của lần click trước vẫn bắt được (không click thêm ra tab nữa); lỡ 2 lần click đều ra tab thì giữ tab đầu, đóng tab sau. (Bọc while bên ngoài: mỗi lần gọi thôi n  _(scripts/common/xlv1_actions.js:244)_
- `await closeOtherTabs(pageOrEl)` -- Đóng hết tab, chỉ giữ tab đầu tiên (index 0) rồi đưa nó lên trước -- dùng sau khi click mở tab mới. Nhận page hoặc locator; trả về tab đầu tiên. Dùng lại ensureSingleTab (mỗi tab có timeout riêng -- tab extension "cứng đầu" không làm treo script).  _(scripts/common/xlv1_actions.js:269)_
- `await dblClickEl(el, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_actions.js:131)_
- `await rightClickEl(el, timeout = 15000)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_actions.js:139)_
- `await checkEl(el, on = true, timeout = 15000)` -- Tick / bỏ tick checkbox, radio, switch: đang đúng trạng thái rồi thì thôi, không thì clickEl (đi chuột thật). on=false: bỏ tick.  _(scripts/common/xlv1_actions.js:147)_
- `whileGuard(page, opts = {})` -- Gác 1 vòng While ghi theo trường hợp (recorder sinh ra): const w = whileGuard(page, opts); while (await w.next()) { if (...) { ...; continue; } ...; await w.idle(500); } next(): đầu mỗi vòng -- hết `timeout` giây: chụp màn hình + log "màn hình lạ" rồi trả false (thoát While); quá `maxN` vòng: chụp + log + throw idle(ms): cuối vòng = không khớp trường hợp nào -> nghỉ ms. `miss` vòng LIỀN như vậy = màn hình lạ, chưa có trường hợp cho nó: chụp + log + throw (vòng nào khớp 1 trường hợp -- continue, không tới idle -- thì đếm lại từ 0). opts: { name, miss = 20 (0 = tắt), maxN = 0, timeout = 0 giây }  _(scripts/common/xlv1_actions.js:218)_
- `await shotScreen(page, name = 'man-hinh')` -- Chụp khung nhìn của tab -> DATA_DIR/screenshot/man-hinh-la/<tên>-<profile>-<giờ>.png; trả đường dẫn (null nếu không chụp được, không throw)  _(scripts/common/xlv1_actions.js:201)_
### common/xlv1_changeProxy  (cấp 1 -- thao tác cơ bản)

```js
const { changeProxy } = require('common/xlv1_changeProxy');
```

- `await changeProxy(context, proxyInfo, log, opts = {})` -- context: BrowserContext của profile đang chạy. proxyInfo: do server.js truyền vào script (proxyServer, proxyUsername, proxyPassword, resetUrl, profileId, profileName). opts: { force, checkTimeoutMs = 20000, retryDelayMs = 40000, maxRotations } -> { ip, reused } khi xong; ném lỗi khi hết số lần xoay mà vẫn chưa có IP tốt.  _(scripts/common/xlv1_changeProxy.js:398)_
- `getProxyResetUrl(proxyServer, proxyUsername, proxyPassword)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_changeProxy.js:36)_
- `await ensureNetwork(context, proxyInfo, log, opts = {})` -- Kiểm tra mạng ngay lúc này; chết -> xoay (bắt buộc) tới khi có IP tốt. -> true khi mạng tốt (ném lỗi nếu hết số lần xoay)  _(scripts/common/xlv1_changeProxy.js:521)_
- `installNetGuard(context, proxyInfo, log)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_changeProxy.js:536)_
- `endProxyUse(proxyInfo)` -- Báo profile đã chạy xong -- lần chạy sau của profile này phải xoay lại (server.js gọi khi script kết thúc)  _(scripts/common/xlv1_changeProxy.js:514)_
- `await checkNetworkOnce(context, log, timeoutMs = 20000, opts = {})` -- Xác nhận mạng đã sống qua context (đúng proxy vừa đổi) -- và QUAN TRỌNG HƠN, xác nhận nó THỰC SỰ TỐT chứ không chỉ "có phản hồi". Bản đầu tiên chỉ vào https://example.org/ (vài trăm byte) -- quá nhẹ, mạng yếu vẫn tải xong dễ dàng, không phản ánh đúng "có tốt hay không". Bản thứ hai đổi sang tải 300KB từ endpoint đo tốc độ của Cloudflare rồi tính KB/s -- gặp đúng vấn đề NGƯỢC LẠI: nhiều proxy/ ISP xử lý traffic tới domain "speedtest" khác hẳn traffic bình thường (route riêng, giới hạn riêng), nên endpoint đó có thể báo "kém" dù duyệt web bình thường (đã tự tay thử tinhte.vn) vẫn mượt. Bản này:   _(scripts/common/xlv1_changeProxy.js:150)_
### common/xlv1_clickElementOnScreen  (cấp 1 -- thao tác cơ bản)

```js
const { clickElementOnScreen } = require('common/xlv1_clickElementOnScreen');
```

- `await clickElementOnScreen(page, log, deps, element)` -- js  _(scripts/common/xlv1_clickElementOnScreen.js:2)_
### common/xlv1_ensureSingleTab  (cấp 1 -- thao tác cơ bản)

```js
const { ensureSingleTab } = require('common/xlv1_ensureSingleTab');
```

- `await ensureSingleTab(context, log, keep)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_ensureSingleTab.js:70)_
### common/xlv1_exportSnapshotToExcel  (cấp 1 -- thao tác cơ bản)

```js
const { exportSnapshotToExcel } = require('common/xlv1_exportSnapshotToExcel');
```

- `await exportSnapshotToExcel()` -- [đầu file] Chuyển TOÀN BỘ snapshot JSON hiện tại (data/excel-snapshot.json) thành 1 file .xlsx THẬT (data/excel-results.xlsx) -- mở trực tiếp bằng Excel được. KHÁC với đoạn tự sinh .xlsx bên trong writeExcelCell.js (chỉ chạy "tiện thể" mỗi lần ghi 1 ô) -- hàm này gọi ĐỘC LẬP, bất cứ lúc  _(scripts/common/xlv1_exportSnapshotToExcel.js:43)_
- `writeResultsXlsx(rows)` -- Ghi `rows` (snapshot: mỗi dòng là { A: ..., B: ..., M: ... }) ra excel-results.xlsx -- KHÔNG tự lấy khoá, nơi gọi phải đang giữ khoá. Đặt từng giá trị ĐÚNG cột theo chữ cái (cột M nằm ở cột M thật), dòng 1 là tiêu đề gốc của file import (thiếu thì dùng chữ cái cột). Trước đây dùng json_to_sheet: cột xếp theo THỨ TỰ GHI chứ không theo chữ cái -- ghi cột P (ngoài phạm vi file gốc) trước cột M thì giá trị P nằm ở cột M thật, M bị đẩy sang N; và dòng tiêu đề chỉ còn A, B, C...  _(scripts/common/xlv1_exportSnapshotToExcel.js:25)_
### common/xlv1_getDeviceInfo  (cấp 1 -- thao tác cơ bản)

```js
const { getDeviceInfo } = require('common/xlv1_getDeviceInfo');
```

- `await getDeviceInfo(page, log)` -- [đầu file] Lấy IP public + User-Agent ĐANG THỰC SỰ ĐI RA của profile đang chạy -- dùng page.request (giống hệt xlv1_getXStatus.js), nên đi ĐÚNG qua proxy/context của profile đó. KHÔNG dùng module https trần của Node -- làm vậy sẽ đi thẳng từ máy host, bỏ qua proxy của profile, cho ra  _(scripts/common/xlv1_getDeviceInfo.js:17)_
### common/xlv1_humanInput  (cấp 1 -- thao tác cơ bản)

```js
const { persona } = require('common/xlv1_humanInput');
```

- `persona(page)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_humanInput.js:33)_
- `await humanWheel(page, delta)` -- con lăn Lăn khoảng `delta` px (âm = lên) bằng các nấc 100 thật. Nhiều nấc thì chia thành vài lượt, nghỉ giữa các lượt như người thật.  _(scripts/common/xlv1_humanInput.js:68)_
- `await humanMove(page, from, x, y, targetSize = 40, onPoint = null)` -- di chuột Đi từ vị trí hiện tại tới (x, y). targetSize = cỡ đích (px) cho Fitts -- đích nhỏ / xa thì đi lâu hơn.  _(scripts/common/xlv1_humanInput.js:87)_
- `clickPoint(box)` -- Điểm nhấn lệch tâm theo cỡ nút (trung vị ~9px với nút 18-60px), luôn nằm trong HÌNH ELIP nội tiếp nút (trong 80% bán kính) -- nút like / retweet / reply của X là hình tròn, góc khung chữ nhật bao quanh nằm ngoài nút.  _(scripts/common/xlv1_humanInput.js:129)_
- `await humanPressMouse(page)` -- (chưa có chú thích trong code)  _(scripts/common/xlv1_humanInput.js:139)_
- `await humanType(page, text, opts = {})` -- Gõ `text` vào phần tử đang focus. opts.typos: cho phép gõ sai rồi xoá (mặc định CHỈ với văn bản tự nhiên -- có chữ + dấu cách, dài > 15 ký tự; KHÔNG với mật khẩu / username / mã 2FA, vì ô OTP có thể tự submit khi đủ 6 số).  _(scripts/common/xlv1_humanInput.js:168)_
### common/xlv1_markProfileForRecreate  (cấp 1 -- thao tác cơ bản)

```js
const { markProfileForRecreate } = require('common/xlv1_markProfileForRecreate');
```

- `await markProfileForRecreate(profileId, profileName, excelRow, log)` -- [đầu file] Đánh dấu 1 profile "cần xoá và tạo lại (cùng tên)" NGAY SAU KHI nó đóng -- KHÔNG xoá ngay tại đây, vì script đang chạy CHÍNH BÊN TRONG profile đó (xoá thư mục dữ liệu trong khi Chrome của chính nó đang mở sẽ hỏng/crash ngay lập tức). Việc xoá+tạo lại thật sự do  _(scripts/common/xlv1_markProfileForRecreate.js:22)_
### common/xlv1_readExcelCell  (cấp 1 -- thao tác cơ bản)

```js
const { readExcelCell } = require('common/xlv1_readExcelCell');
```

- `readExcelCell(excelRowNumber, columnLetter)` -- [đầu file] Đọc giá trị tại ĐÚNG 1 ô (dòng + cột) từ snapshot Excel đã import (data/excel-snapshot.json -- xem dataPaths.js, POST /api/excel-snapshot trong server.js). Dùng chung cho mọi script cần đọc dữ liệu ở 1 dòng KHÁC với dòng đang chạy -- VD xlv3_follow_friends.js đọc username ở  _(scripts/common/xlv1_readExcelCell.js:23)_
### common/xlv1_scrollToElement  (cấp 1 -- thao tác cơ bản)

```js
const { scrollToElement } = require('common/xlv1_scrollToElement');
```

- `await scrollToElement(page, log, deps, locator, label = 'phần tử', maxSteps = 40)` -- [đầu file] Lướt TỚI 1 phần tử ĐÃ CÓ trong DOM bằng con lăn chuột (nhiều lượt cuộn có quán tính, dừng nghỉ giữa các lượt) cho tới khi nó nằm quanh giữa màn hình -- thay cho scrollIntoViewIfNeeded() (nhảy tức thời tới đích, không có sự kiện wheel nào, không giống người). Mỗi lượt đo lại vị trí phần tử (timeline X ảo hoá + bài mới chèn vào có thể làm phần tử dịch chuyển trong lúc lướt). Trả về true nếu phần tử   _(scripts/common/xlv1_scrollToElement.js:23)_
### common/xlv2_attachFile  (cấp 2 -- ghép vài thao tác)

```js
const { xlv2_attachFile } = require('common/xlv2_attachFile');
```

- `await xlv2_attachFile(page, log, input_image_element, filePath, opts = {})` -- [đầu file] Đính 1 file (VD ảnh chụp từ xlv2_getScreenShot) vào ô comment/reply/đăng bài của X MÀ KHÔNG dùng clipboard của hệ điều hành và KHÔNG mở cửa sổ chọn file thật -- nên 4 profile chạy cùng lúc không thể dán nhầm ảnh của nhau. `input_image_element` (BẠN ĐIỀN SAU -- Locator hoặc chuỗi selector/xpath)  _(scripts/common/xlv2_attachFile.js:36)_
### common/xlv2_getScreenShot  (cấp 2 -- ghép vài thao tác)

```js
const { xlv2_getScreenShot } = require('common/xlv2_getScreenShot');
```

- `await xlv2_getScreenShot(page, log, elements, excelRow, opts = {})` -- [đầu file] Chụp ảnh đúng VÙNG BAO QUANH 2-3 element (hộp nhỏ nhất ôm trọn tất cả + lề) trên `page` CỦA PROFILE ĐANG CHẠY -- dùng chính page đó, không mở trình duyệt nào khác -- rồi lưu thành .png vào thư mục cấu hình ở trang editor (ô "Chụp màn hình", lưu ở DATA_DIR/screenshot-settings.json, đọc  _(scripts/common/xlv2_getScreenShot.js:39)_
### xlv/xlv1_findTweetInTimeline  (cấp 1 -- thao tác cơ bản)

```js
const { findTweetInTimeline } = require('xlv/xlv1_findTweetInTimeline');
```

- `await findTweetInTimeline(page, log, deps, targetLocator,username, label, maxScrollAttempts = 25)` -- Thứ tự giống người thật: 1) Bài ĐÃ CÓ trên trang đang xem (VD đang lướt Home thấy bài) -> lướt tới bằng con lăn luôn, không vào profile tìm làm gì. 2) Không có -> vào profile @username (gotoProfile tự chọn: 88% click link @username có sẵn trên trang, 12% search), rồi cuộn dần xuống tìm; thấy bài trong DOM thì lướt tới cho nằm giữa màn hình. 3) Bài quá cũ / đã cuộn qua mà không thấy (VD bài là reply, không hiện ở tab Posts) -> mở thẳng link bài (như người có sẵn link bấm vào), không cuộn mù hết 25 lần -- trước đây bài cũ vài ngày trên profile đăng nhiều là cuộn tới hết giờ script. Ước lượng xa/  _(scripts/xlv/xlv1_findTweetInTimeline.js:30)_
- `targetTweetLocator(page, username, statusId)` -- Locator ĐÚNG bài viết @username/status/statusId -- dùng chung cho like/retweet/reply/seeTweet. Trước đây dùng contains(@href,"/user/status/id")/ancestor::tweet -> bắt nhầm cả bài QUOTE bài đích (thẻ quote bên trong có link tới bài đích) và link /photo/1, /analytics... -- tìm trên Home trước thì rất dễ like/RT nhầm bài của người quote. Giờ chỉ nhận bài có LINK THỜI GIAN của chính nó (<a> chứa <time>) trỏ ĐÚNG /username/status/id, link đó KHÔNG nằm trong thẻ quote (div[role=link] bên trong bài), so username không phân biệt hoa/thường (postUrl có thể gõ khác kiểu chữ với X).  _(scripts/xlv/xlv1_findTweetInTimeline.js:93)_
### xlv/xlv1_getXStatus  (cấp 1 -- thao tác cơ bản)

```js
const { getXStatus } = require('xlv/xlv1_getXStatus');
```

- `await getXStatus(username, proxyInfo, log)` -- [đầu file] Check 1 username X (Twitter) có bị suspend hay không. ĐỔI LẦN 3: "gọi API ngầm" (dù bằng page.request hay bằng request context riêng) bị đánh giá là không khả thi. Giờ mở hẳn 1 CỬA SỔ ẨN DANH THẬT -- browser MỚI HOÀN TOÀN (chromium.launch(), KHÔNG phải  _(scripts/xlv/xlv1_getXStatus.js:92)_
- `await detectXStatusOnPage(page, timeoutMs = 20000, httpStatus = null)` -- Chờ trang hồ sơ hiện ra 1 dấu hiệu CHẮC CHẮN rồi mới kết luận (X là app React -- nội dung render SAU sự kiện 'load'). Dò theo CHỮ hiển thị: khi chưa đăng nhập, X trả trang KHÔNG có data-testid nào (đã kiểm tra trên X thật 10/2026): suspend -> "Account suspended" bình thường -> dòng "Joined <Tháng> <Năm>" (VD "Joined April 2009"), hoặc phần tử data-testid="UserProfileHeader_Items" khi X trả trang có data-testid (tuỳ trình duyệt / proxy) -- trang suspend / không tồn tại không có 2 thứ này không tồn tại -> HTTP 404, chữ "Hmm...this page doesn’t exist." (bản cũ: "This account doesn’t exist") Thấy   _(scripts/xlv/xlv1_getXStatus.js:73)_
### xlv/xlv1_homeBrowseCounter  (cấp 1 -- thao tác cơ bản)

```js
const { getTasksDone } = require('xlv/xlv1_homeBrowseCounter');
```

- `getTasksDone(username)` -- (chưa có chú thích trong code)  _(scripts/xlv/xlv1_homeBrowseCounter.js:46)_
- `markTaskDone(username, taskName)` -- (chưa có chú thích trong code)  _(scripts/xlv/xlv1_homeBrowseCounter.js:48)_
- `summarizeAllTasks()` -- Thống kê cho nút "Reset Done Task": số tài khoản đang có đánh dấu + tổng số task đã xong.  _(scripts/xlv/xlv1_homeBrowseCounter.js:54)_
- `resetAllTasks()` -- Xoá đánh dấu của TẤT CẢ tài khoản -- lần chạy sau mọi task đều được coi là chưa làm.  _(scripts/xlv/xlv1_homeBrowseCounter.js:65)_
- `taskStateAll(taskNames, usernames = [])` -- Nút "Update Task State": gộp danh sách task HIỆN TẠI trong code (taskNames) với đánh dấu đã lưu của từng tài khoản -> mỗi tài khoản đã xong gì / còn thiếu gì. Task mới thêm vào code tự hiện ở "còn thiếu"; task đã xong nhưng không còn trong code thì nằm ở "removed". usernames: danh sách tài khoản (VD cột D của Excel) -- tài khoản chưa chạy lần nào (chưa có file) thì thiếu cả bộ.  _(scripts/xlv/xlv1_homeBrowseCounter.js:74)_
- `HOME_BROWSE_DIR(DATA_DIR, 'home-browse')` -- (chưa có chú thích trong code)  _(scripts/xlv/xlv1_homeBrowseCounter.js:24)_
### xlv/xlv1_safeClickPoint  (cấp 1 -- thao tác cơ bản)

```js
const { pickSafeClickPoint } = require('xlv/xlv1_safeClickPoint');
```

- `await pickSafeClickPoint(tweetTextLocator)` -- Chọn 1 điểm click NGẪU NHIÊN bên trong tweetText nhưng KHÔNG rơi vào vùng của bất kỳ phần tử nào có href lồng bên trong (mention/hashtag/ link). Trả về null nếu thử nhiều lần vẫn không tìm được điểm an toàn (hiếm -- gần như toàn bộ text đều là link).  _(scripts/xlv/xlv1_safeClickPoint.js:33)_
### xlv/xlv2_checkFollowers  (cấp 2 -- ghép vài thao tác)

```js
const { xlv2_checkFollowers } = require('xlv/xlv2_checkFollowers');
```

- `await xlv2_checkFollowers(page, log, deps, excelRow)` -- [đầu file] Đọc số Followers của profile đang đăng nhập. Luồng: 1) Click AppTabBar_Profile_Link (human click = clickVisibly có sẵn trong deps) -> đợi 1-3 giây. 2) Đợi link Followers hiện ra. NEO vào CHỮ "Followers" (hoặc "Follower" khi chỉ có 1 người), KHÔNG dựa vào  _(scripts/xlv/xlv2_checkFollowers.js:38)_
- `parseFollowerCount(text)` -- "103 Followers" | "1 Follower" | "1,234 Followers" | "1.2K Followers" | "2M Followers" -> số nguyên (hoặc null nếu không khớp).  _(scripts/xlv/xlv2_checkFollowers.js:23)_
### xlv/xlv2_gotoProfile  (cấp 2 -- ghép vài thao tác)

```js
const { gotoProfile } = require('xlv/xlv2_gotoProfile');
```

- `await gotoProfile(page, log, deps, username)` -- (chưa có chú thích trong code)  _(scripts/xlv/xlv2_gotoProfile.js:29)_
### xlv/xlv2_openTweetAndCheck  (cấp 2 -- ghép vài thao tác)

```js
const { openTweetDetail } = require('xlv/xlv2_openTweetAndCheck');
```

- `await openTweetDetail(page, log, deps, tweetTextLocator, expectedStatusHref)` -- [đầu file] Dùng khi ĐÃ BIẾT TRƯỚC bài đích cụ thể (VD: newFile_02.js) -- expectedStatusHref BẮT BUỘC (VD: "/Toobit_official/status/2091867062373360109"). KHÔNG dùng được cho interactXHome.js vì nó mở bài NGẪU NHIÊN, không có href cụ thể nào để so khớp -- interactXHome.js dùng thẳng  _(scripts/xlv/xlv2_openTweetAndCheck.js:29)_
### xlv/xlv2_openTweetDetail  (cấp 2 -- ghép vài thao tác)

```js
const { openTweetDetail } = require('xlv/xlv2_openTweetDetail');
```

- `await openTweetDetail(page, log, deps, tweetTextLocator,username, expectedStatusHref)` -- [đầu file] Dùng khi ĐÃ BIẾT TRƯỚC bài đích cụ thể (VD: newFile_02.js) -- expectedStatusHref BẮT BUỘC (VD: "/Toobit_official/status/2091867062373360109"). KHÔNG dùng được cho interactXHome.js vì nó mở bài NGẪU NHIÊN, không có href cụ thể nào để so khớp -- interactXHome.js dùng thẳng  _(scripts/xlv/xlv2_openTweetDetail.js:30)_
### xlv/xlv2_seeTweetInTimeline  (cấp 2 -- ghép vài thao tác)

```js
const { xlv2_seeTweetInTimeline } = require('xlv/xlv2_seeTweetInTimeline');
```

- `await xlv2_seeTweetInTimeline(page, log, deps, postUrl, maxInlineAttempts, maxIterations, randomInteractTweetMethod)` -- (chưa có chú thích trong code)  _(scripts/xlv/xlv2_seeTweetInTimeline.js:1)_
### xlv/xlv3_follow_friends  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { xlv3_follow_friends } = require('xlv/xlv3_follow_friends');
```

- `await xlv3_follow_friends(page, log, deps, targetUsername)` -- [đầu file] ⭐ ĐÂY LÀ BẢN XỊN NHẤT cho việc "follow 1 tài khoản" -- xlv3_follow_someone.js là bản cũ đã ngưng dùng (còn username hard-code, không xử lý suspended), không cần đụng tới nữa. ⭐ Follow 1 username CỤ THỂ (nhận thẳng qua tham số) -- KHÔNG còn tự  _(scripts/xlv/xlv3_follow_friends.js:38)_
### xlv/xlv3_Interactx  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { interactX } = require('xlv/xlv3_Interactx');
```

- `await interactX(page, context, log, require, input,soFollower)` -- [đầu file] Bước "interact" chạy SAU khi loginX.js xác nhận tài khoản ở trạng thái Done_X (main.js là nơi quyết định có gọi file này hay không, dựa vào status loginX.js trả về). Hiện tại chỉ gọi browseHomeVaried() (lướt Home với hành vi đa dạng) --  _(scripts/xlv/xlv3_Interactx.js:24)_
### xlv/xlv3_interactXHome  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { browseHomeVaried } = require('xlv/xlv3_interactXHome');
```

- `await browseHomeVaried(page, log, deps = {}, options = {})` -- Hàm chính. Tổng thời lượng phiên random 20s-60s MỖI LẦN GỌI. Roll 1 "tâm trạng phiên" duy nhất, chọn ngẫu nhiên 1 tập con các "chuyến đi" (phân phối lệch cho SỐ LƯỢNG, trọng số cho LOẠI, thứ tự xáo ngẫu nhiên riêng), rải chúng vào các mốc thời gian ngẫu nhiên trong suốt phiên, xen giữa hành vi nền (đọc + cuộn / ghé Following) diễn ra liên tục. Có watchdog tự hồi phục nếu lỗi liên tiếp quá nhiều lần. options.tasks: mảng HÀM BẤT KỲ dạng async (page) => {...} (follow/post/reply/retweet... -- file này không cần biết hàm làm gì). Mỗi hàm được CHÈN VÀO GIỮA phiên lướt ở 1 thời điểm ngẫu nhiên, thứ t  _(scripts/xlv/xlv3_interactXHome.js:1134)_
- `await ambientMouseMove(page, moveMouseVisibly)` -- Gộp ambientPoint() + gọi moveMouseVisibly() thành 1 bước cho gọn ở các nơi gọi.  _(scripts/xlv/xlv3_interactXHome.js:440)_
- `await momentumScroll(page, totalDelta)` -- Cuộn có "quán tính" -- chia 1 lượt cuộn thành 3-5 tick nhỏ giảm dần (tick đầu mạnh nhất, nhẹ dần) thay vì 1 cú wheel( ) delta lớn duy nhất, giống cảm giác cuộn chuột/trackpad thật có đà, chậm dần chứ không dừng đột ngột.  _(scripts/xlv/xlv3_interactXHome.js:507)_
### xlv/xlv3_interactXHome_Update  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { browseHomeVaried } = require('xlv/xlv3_interactXHome_Update');
```

- `await browseHomeVaried(page, log, deps = {}, options = {})` -- Hàm chính. Tổng thời lượng phiên random 20s-60s MỖI LẦN GỌI. Roll 1 "tâm trạng phiên" duy nhất, chọn ngẫu nhiên 1 tập con các "chuyến đi" (phân phối lệch cho SỐ LƯỢNG, trọng số cho LOẠI, thứ tự xáo ngẫu nhiên riêng), rải chúng vào các mốc thời gian ngẫu nhiên trong suốt phiên, xen giữa hành vi nền (đọc + cuộn / ghé Following) diễn ra liên tục. Có watchdog tự hồi phục nếu lỗi liên tiếp quá nhiều lần. options.tasks: mảng HÀM BẤT KỲ dạng async (page) => {...} (follow/post/reply/retweet... -- file này không cần biết hàm làm gì). Mỗi hàm được CHÈN VÀO GIỮA phiên lướt ở 1 thời điểm ngẫu nhiên, thứ t  _(scripts/xlv/xlv3_interactXHome_Update.js:1648)_
- `await ambientMouseMove(page, moveMouseVisibly)` -- "Tay rảnh" giữa các lượt cuộn (sửa 27/11/2026). Người thật lướt X: phần lớn thời gian tay để YÊN trên chuột chỉ lăn; thỉnh thoảng xê dịch nhẹ; thỉnh thoảng dời con trỏ ra khe trống cạnh cột bài cho khỏi che chữ rồi để yên ở đó vài nhịp; vừa bấm menu / nút ở xa thì đưa tay về giữa nội dung. Trước đây mỗi lần gọi là bay tới 1 điểm ngẫu nhiên bất kỳ trên màn hình (3-5s, có khi sang tận cột trend), rồi chỉ lăn ~80ms. Ngẫu nhiên nhiều lớp: tỉ lệ để yên / dời ra mép + phía hay dời theo thói quen của profile, lệch theo từng lần chạy (persona() trong xlv1_humanInput); từng lần xê dịch rút thăm riêng;   _(scripts/xlv/xlv3_interactXHome_Update.js:504)_
- `await momentumScroll(page, totalDelta)` -- Cuộn có "quán tính" -- chia 1 lượt cuộn thành 3-5 tick nhỏ giảm dần (tick đầu mạnh nhất, nhẹ dần) thay vì 1 cú wheel( ) delta lớn duy nhất, giống cảm giác cuộn chuột/trackpad thật có đà, chậm dần chứ không dừng đột ngột.  _(scripts/xlv/xlv3_interactXHome_Update.js:605)_
### xlv/xlv3_like_tweet  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { xlv3_like_tweet } = require('xlv/xlv3_like_tweet');
```

- `await xlv3_like_tweet(page, log, deps, postUrl, maxInlineAttempts, maxIterations)` -- [đầu file] TODO: mô tả hành vi thật ở đây. KHÔNG được main.js gọi trực tiếp -- cùng quy ước với newFile_01.js: được 1 file khác (VD: interactX.js) require() và gọi, nhận `deps` (helpers, đã require sẵn) và `row` (đã JSON.parse(input) sẵn) từ  _(scripts/xlv/xlv3_like_tweet.js:29)_
### xlv/xlv3_loginByCookie  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { loginByCookie } = require('xlv/xlv3_loginByCookie');
```

- `await loginByCookie(page, context, log, require, input)` -- Tự đọc input/cột J -- KHÔNG cần nơi gọi (main.js) tự parse row hay tự try/catch gì cả, y hệt cách loginToX() tự lo phần đó cho chính nó.  _(scripts/xlv/xlv3_loginByCookie.js:142)_
- `parseCookies(raw)` -- [đầu file] Thay thế extension "Radius X Cookie Login" -- cùng logic parse chuỗi cookie/MMO y hệt file popup.js gốc, nhưng set cookie thẳng qua API NATIVE của Playwright (context.addCookies()) thay vì qua chrome.cookies.set() bên trong 1 extension. Không cần cài extension  _(scripts/xlv/xlv3_loginByCookie.js:51)_
### xlv/xlv3_loginX  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { loginToX } = require('xlv/xlv3_loginX');
```

- `await loginToX(page, context, log, require, input)` -- [đầu file] Login vào X (Twitter) bằng username/password/2FA lấy từ Excel (cột D/E/F). KHÔNG tự check suspended nữa -- main.js lo việc đó TRƯỚC khi gọi vào file này (qua getXStatus() bằng page.request), nên ở đây chỉ còn mỗi việc login.  _(scripts/xlv/xlv3_loginX.js:22)_
### xlv/xlv3_postTweet  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { xlv3_postTweet } = require('xlv/xlv3_postTweet');
```

- `await xlv3_postTweet(page, log, deps, tweetContent)` -- [đầu file] Đăng 1 tweet mới với nội dung tweetContent (nơi gọi tự lấy rồi truyền vào). Luồng: 1) Click nút SideNav_NewTweet_Button (human click = clickVisibly có sẵn trong deps). 2) Đợi ô soạn tweet (tweetTextarea_0 nằm cùng khối với tweetButton) hiện ra.  _(scripts/xlv/xlv3_postTweet.js:19)_
### xlv/xlv3_reply_tweet  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { xlv3_reply_tweet } = require('xlv/xlv3_reply_tweet');
```

- `await xlv3_reply_tweet(page, log, deps, postUrl, maxInlineAttempts, maxIterations,content,input)` -- [đầu file] TODO: mô tả hành vi thật ở đây. KHÔNG được main.js gọi trực tiếp -- cùng quy ước với newFile_01.js: được 1 file khác (VD: interactX.js) require() và gọi, nhận `deps` (helpers, đã require sẵn) và `row` (đã JSON.parse(input) sẵn) từ  _(scripts/xlv/xlv3_reply_tweet.js:29)_
### xlv/xlv3_retweet_targettw  (cấp 3 -- nghiệp vụ trọn gói)

```js
const { xlv3_retweet_targettw } = require('xlv/xlv3_retweet_targettw');
```

- `await xlv3_retweet_targettw(page, log, deps, postUrl, maxInlineAttempts, maxIterations)` -- [đầu file] TODO: mô tả hành vi thật ở đây. KHÔNG được main.js gọi trực tiếp -- cùng quy ước với newFile_01.js: được 1 file khác (VD: interactX.js) require() và gọi, nhận `deps` (helpers, đã require sẵn) và `row` (đã JSON.parse(input) sẵn) từ  _(scripts/xlv/xlv3_retweet_targettw.js:29)_
### telv/telv1_loginWeb  (cấp 1 -- thao tác cơ bản)

```js
const { loginTelegramWeb } = require('telv/telv1_loginWeb');
```

- `await loginTelegramWeb(page, context, log, require, portableProfile, opts = {})` -- Web  _(scripts/telv/telv1_loginWeb.js:82)_
- `runPortable(action, portableProfile, portableRoot)` -- [đầu file] Đăng nhập Telegram Web (web.telegram.org/a -- Telegram Web A) trong profile Brave đang chạy, LẤY TỪ account đang đăng nhập ở Telegram Portable: 0. Portable + web đều chuyển giao diện tối (Night Mode). 1. Mở web -- đã đăng nhập ĐÚNG account (số ở Settings của web = số Portable) thì thôi; đăng nhập account KHÁC thì Log Out rồi làm tiếp. 2. Đọc SỐ ĐIỆN THOẠI của account ngay trong app Portable (menu   _(scripts/telv/telv1_loginWeb.js:61)_
### telv/telv_bridge  (tiện ích)

```js
const { startBridge } = require('telv/telv_bridge');
```

- `startBridge(port, getUpstream, log, auth = null)` -- (chưa có chú thích trong code)  _(scripts/telv/telv_bridge.js:129)_
- `stopBridge(port)` -- (chưa có chú thích trong code)  _(scripts/telv/telv_bridge.js:149)_
- `bridgePortFor(folderName, basePort = 47100)` -- Cổng cố định theo tên folder: folder số N -> basePort + N ; tên khác -> basePort + 1000 + (băm tên % 1000)  _(scripts/telv/telv_bridge.js:29)_
- `httpConnect(up, host, port, timeoutMs = 20000)` -- Mở đường hầm CONNECT host:port qua proxy HTTP -> socket đã thông (cùng phần dữ liệu thừa đọc lố sau header)  _(scripts/telv/telv_bridge.js:38)_
- `bridgeHealth(port)` -- Tình trạng proxy phía sau của cầu nối ở cổng port -> { streak, lastErr, warned, okAt } | null (chưa mở cầu)  _(scripts/telv/telv_bridge.js:155)_
### telv/telv_checkIp  (tiện ích)

```js
const { checkIp } = require('telv/telv_checkIp');
```

- `await checkIp(px, { timeoutMs = 20000 } = {})` -- [đầu file] Đo IP ra ngoài THẬT của Telegram Portable: mở 1 kết nối đi đúng đường Telegram đang đi - qua cầu nối: SOCKS5 127.0.0.1:<cổng cầu nối> (đăng nhập đúng user/pass Telegram dùng) -> cầu nối -> proxy HTTP thật - không cầu nối: thẳng tới proxy SOCKS5 / HTTP ghi trong Telegram rồi hỏi trang tra IP (ipinfo.io, hỏng thì api.ipify.org) qua kết nối đó -> IP mà mọi máy chủ ngoài (kể cả Telegram) nhìn thấy.  _(scripts/telv/telv_checkIp.js:88)_
### telv/telv_proxy  (tiện ích)

```js
const { readTgProxy } = require('telv/telv_proxy');
```

- `readTgProxy(dir)` -- (chưa có chú thích trong code)  _(scripts/telv/telv_proxy.js:234)_
- `writeTgProxy(dir, px)` -- (chưa có chú thích trong code)  _(scripts/telv/telv_proxy.js:267)_
- `matches(blk, px)` -- (chưa có chú thích trong code)  _(scripts/telv/telv_proxy.js:249)_
- `describe(blk)` -- (chưa có chú thích trong code)  _(scripts/telv/telv_proxy.js:254)_
- `isTgRunning(dir)` -- Telegram.exe đang chạy ĐÚNG folder này? (so -workdir, \1\Telegram không khớp nhầm \10\Telegram)  _(scripts/telv/telv_proxy.js:219)_
### ./writeExcelCell  (tiện ích)

```js
const { writeExcelCell } = require('./writeExcelCell');
```

- `await writeExcelCell(excelRowNumber, columnLetter, value)` -- [đầu file] Ghi 1 giá trị vào ĐÚNG 1 ô (dòng + cột) trong snapshot Excel đã import (data/excel-snapshot.json -- xem dataPaths.js, POST /api/excel-snapshot trong server.js). Dùng chung cho mọi script cần ghi kết quả ngược lại Excel (VD: kết quả check suspend của 1 tài khoản khác).  _(scripts/writeExcelCell.js:36)_
### ./readGoogleSheetCell  (tiện ích)

```js
const { readGoogleSheetCell } = require('./readGoogleSheetCell');
```

- `readGoogleSheetCell(rowOrInput, column, tabName)` -- [đầu file] Đọc giá trị tại 1 ô từ snapshot Google Sheet đã sync (data/google-sheet-snapshot.json -- xem datapaths.js, syncGoogleSheet.js, POST /api/google-sheet-sync trong server.js). - CỘT: bạn tự nhập TÊN CỘT (đúng chữ ở dòng 1 của Google Sheet, không  _(scripts/readGoogleSheetCell.js:35)_
### ./loginTask  (tiện ích)

```js
const { runLoginTask } = require('./loginTask');
```

- `await runLoginTask(page, context, log, require, input)` -- Điểm vào (export) -- main.js require('./loginTask') rồi gọi hàm này. KHÔNG còn đoạn "await waitForRewardMode(page); ..." chạy trần ở top- level nữa (đó chính là nguyên nhân lỗi "require() cannot be used on an ESM graph with top-level await" -- Node cấm require() 1 file có await nằm NGOÀI mọi hàm). Toàn bộ 3 bước giờ nằm gọn trong hàm này.  _(scripts/loginTask.js:392)_
### ./datapaths  (tiện ích)

```js
const { DATA_DIR } = require('./datapaths');
```

- `DATA_DIR` -- (chưa có chú thích trong code)  _(scripts/datapaths.js:43)_
- `SCREENSHOT_SETTINGS_FILE` -- Cài đặt chụp màn hình (thư mục / tiền tố / hậu tố) -- nhập ở ô "Chụp màn hình" trên trang editor, server.js ghi (POST /api/screenshot-settings), xlv2_getScreenShot.js đọc lại MỖI LẦN gọi.  _(scripts/datapaths.js:63)_
- `EXCEL_SNAPSHOT_FILE` -- (chưa có chú thích trong code)  _(scripts/datapaths.js:44)_
- `EXCEL_RESULTS_FILE` -- (chưa có chú thích trong code)  _(scripts/datapaths.js:45)_
- `EXCEL_HEADER_FILE` -- Dòng tiêu đề (dòng 1) của file Excel import gần nhất: { A: 'STT', B: 'Name', ... } -- snapshot ở trên chỉ chứa dữ liệu từ dòng 2, file này để excel-results.xlsx giữ đúng tên cột gốc thay vì A, B, C... (xem writeResultsXlsx trong xlv1_exportSnapshotToExcel.js).  _(scripts/datapaths.js:48)_
- `GOOGLE_SHEET_SNAPSHOT_FILE` -- Nguồn dữ liệu THỨ HAI, song song với Excel ở trên -- KHÔNG liên quan, không đọc/ghi đè lẫn nhau. GOOGLE_SHEET_SNAPSHOT_FILE là bản snapshot JSON của Google Sheet (viết bởi syncGoogleSheet.js, đọc bởi readGoogleSheetCell.js), cùng định dạng mảng-object-theo-cột-chữ như excel-snapshot.json. GOOGLE_SERVICE_ACCOUNT_FILE là file key .json của Google Service Account dùng để xác thực với Google Sheets API -- đặt cùng thư mục DATA_DIR, KHÔNG commit lên git.  _(scripts/datapaths.js:57)_
- `GOOGLE_SERVICE_ACCOUNT_FILE` -- (chưa có chú thích trong code)  _(scripts/datapaths.js:58)_
### ./mailtm  (tiện ích)

```js
const { getMailTmToken } = require('./mailtm');
```

- `await getMailTmToken(page, address, password)` -- Authenticates with a mail.tm account (its OWN password -- separate from whatever site you're using it to receive codes for) and returns the bearer token to use for every subsequent call.  _(scripts/mailtm.js:32)_
- `await waitForVerificationCode(page, token, { timeoutMs = 90000, pollMs = 4000, sinceMs = null } = {})` -- Polls the inbox (newest message first) until it finds one whose FULL body contains a 6-digit code, or gives up after timeoutMs. Checks the full message (GET /messages/{id}), not just the list endpoint's "intro" preview -- the intro is truncated and can cut off before reaching the code. `sinceMs`, if given, ignores any message created before that time -- pass Date.now() (captured right before triggering the "send code" on the site you're logging into) so a stale code left over from an earlier attempt in the same inbox never gets picked up by mistake. CAVEAT: the code-matching regex (/\b\d{6}\b/  _(scripts/mailtm.js:61)_

## Cảnh báo (code / chú thích đang lệch)

- **common/xlv1_exportSnapshotToExcel**: Usage require('./exportSnapshotToExcel') -- đúng ra là require('common/xlv1_exportSnapshotToExcel')
- **common/xlv1_readExcelCell**: Usage require('./readExcelCell') -- đúng ra là require('common/xlv1_readExcelCell')
- **xlv/xlv1_findTweetInTimeline**: Usage require('./findTweetInTimeline') -- đúng ra là require('xlv/xlv1_findTweetInTimeline')
- **xlv/xlv1_safeClickPoint**: Usage require('./safeClickPoint') -- đúng ra là require('xlv/xlv1_safeClickPoint')
- **xlv/xlv2_openTweetAndCheck**: Usage require('./openTweetDetail') -- đúng ra là require('xlv/xlv2_openTweetAndCheck')
- **xlv/xlv2_openTweetDetail**: Usage require('./openTweetDetail') -- đúng ra là require('xlv/xlv2_openTweetDetail')
- **xlv/xlv3_follow_friends**: Usage gọi runFollowFriends -- không có trong export
- **xlv/xlv3_get_friends**: file không export gì (trống / chưa xong)
- **xlv/xlv3_Interactx**: Usage require('./interactX') -- đúng ra là require('xlv/xlv3_Interactx')
- **xlv/xlv3_interactXHome**: Usage require('./interactXHome') -- đúng ra là require('xlv/xlv3_interactXHome')
- **xlv/xlv3_like_tweet**: Usage gọi runNewFile02 -- không có trong export
- **xlv/xlv3_loginX**: Usage require('./loginX') -- đúng ra là require('xlv/xlv3_loginX')
- **xlv/xlv3_reply_tweet**: Usage gọi runNewFile02 -- không có trong export
- **xlv/xlv3_retweet_targettw**: Usage gọi runNewFile02 -- không có trong export
- **./loginTask**: đầu file ghi: bản cũ / không dùng

## Selector đang dùng

| Loại | Selector | Số lần |
|---|---|---|
| data-testid | `[data-testid="app-bar-close"]` | 15 |
| data-testid | `[data-testid="tweet"]` | 12 |
| data-testid | `[data-testid="confirmationSheetCancel"]` | 9 |
| data-testid | `[data-testid="tweetText"]` | 8 |
| data-testid | `[data-testid="tweetTextarea_0"]` | 7 |
| data-testid | `[data-testid="AppTabBar_Home_Link"]` | 6 |
| data-testid | `[data-testid="unretweet"]` | 6 |
| data-testid | `[data-testid="like"]` | 5 |
| data-testid | `[data-testid="retweet"]` | 4 |
| data-testid | `[data-testid="tweetButton"]` | 4 |
| data-testid | `[data-testid="AppTabBar_Explore_Link"]` | 3 |
| data-testid | `[data-testid="AppTabBar_Notifications_Link"]` | 3 |
| data-testid | `[data-testid="AppTabBar_Profile_Link"]` | 3 |
| data-testid | `[data-testid="cellInnerDiv"]` | 3 |
| data-testid | `[data-testid="pivot"]` | 3 |
| data-testid | `[data-testid="retweetConfirm"]` | 3 |
| data-testid | `[data-testid="ScrollSnap-List"]` | 3 |
| data-testid | `[data-testid="SideNav_NewTweet_Button"]` | 3 |
| data-testid | `[data-testid="toast"]` | 3 |
| data-testid | `[data-testid="tweetPhoto"]` | 3 |
| data-testid | `[data-testid="unlike"]` | 3 |
| thuộc tính | `[aria-label="History"]` | 2 |
| data-testid | `[data-testid="app-bar-back"]` | 2 |
| data-testid | `[data-testid="AppTabBar_DirectMessage_Link"]` | 2 |
| data-testid | `[data-testid="notification"]` | 2 |
| data-testid | `[data-testid="ocfEnterTextTextInput"]` | 2 |
| data-testid | `[data-testid="reply"]` | 2 |
| data-testid | `[data-testid="tweetButtonInline"]` | 2 |
| data-testid | `[data-testid="typeaheadResult"]` | 2 |
| data-testid | `[data-testid="UserProfileHeader_Items"]` | 2 |
| data-testid | `[data-testid="videoPlayer"]` | 2 |
| getByRole | `getByRole('button', { name: 'Next' })` | 2 |
| getByRole | `getByRole('button', { name: /^(Next|Continue)$/i })` | 2 |
| data-testid | `[data-testid="AppTabBar_More_Menu"]` | 1 |
| data-testid | `[data-testid="OAuth_Consent_Button"]` | 1 |
| data-testid | `[data-testid="primaryColumn"]` | 1 |
| data-testid | `[data-testid="SearchBox_Search_Input"]` | 1 |
| data-testid | `[data-testid="settings"]` | 1 |
| data-testid | `[data-testid="SideNav_AccountSwitcher_Button"]` | 1 |
| data-testid | `[data-testid="socialContext"]` | 1 |
| data-testid | `[data-testid="trend"]` | 1 |
| data-testid | `[data-testid="tweet-text-show-more-link"]` | 1 |
| data-testid | `[data-testid="tweetTextarea_0_label"]` | 1 |
| data-testid | `[data-testid="TypeaheadUser"]` | 1 |
| data-testid | `[data-testid="UserJoinDate"]` | 1 |
| data-testid | `[data-testid="x"]` | 1 |
| thuộc tính | `a[role="tab"][aria-selected="false"]` | 1 |
| getByRole | `getByRole('button', { name: 'Accept all cookies' })` | 1 |
| getByRole | `getByRole('button', { name: 'OK' })` | 1 |
| getByRole | `getByRole('button', { name: /^(Go back|Return to chat list)$/ })` | 1 |
| getByRole | `getByRole('button', { name: /^(Log in|Login|Continue)$/i })` | 1 |
| getByRole | `getByRole('button', { name: /^(Mute|Unmute)$/i })` | 1 |
| getByRole | `getByRole('button', { name: /^(Next|Continue|Log in|Login)$/i })` | 1 |
| getByRole | `getByRole('button', { name: /^Log Out$/ })` | 1 |
| getByRole | `getByRole('button', { name: /^More options$/ })` | 1 |
| getByRole | `getByRole('button', { name: /^next$/i })` | 1 |
| getByRole | `getByRole('button', { name: /^Open menu$/ })` | 1 |
| getByRole | `getByRole('button', { name: /phone number/i })` | 1 |
| getByRole | `getByRole('button', { name: /Phone$/ })` | 1 |
| getByRole | `getByRole('menuitem', { name: /^Log Out$/ })` | 1 |
| getByRole | `getByRole('menuitem', { name: /^More$/ })` | 1 |
| getByRole | `getByRole('menuitem', { name: /^Night Mode$/ })` | 1 |
| getByRole | `getByRole('menuitem', { name: /^Settings$/ })` | 1 |
| thuộc tính | `input[autocomplete="one-time-code"]` | 1 |
| thuộc tính | `input[autocomplete="username webauthn"], input[autocomplete="username"]` | 1 |
| thuộc tính | `input[name="password"]` | 1 |
| thuộc tính | `input[name="text"]` | 1 |
| thuộc tính | `input[type="password"]` | 1 |
