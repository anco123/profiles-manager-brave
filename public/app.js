/**
 * app.js
 * -----------------------------------------------------------------------
 * All frontend logic. No framework/build step on purpose -- this is meant
 * to be readable top to bottom. It talks to the API defined in server.js:
 *
 *   GET    /api/profiles          -> list
 *   POST   /api/profiles          -> create
 *   POST   /api/profiles/bulk     (body: { startNumber, count, prefix, ... }) -> bulk create
 *   DELETE /api/profiles/:id      -> delete
 *   POST   /api/profiles/bulk-delete   (body: { ids })
 *   POST   /api/profiles/bulk-proxy    (body: { ids, proxies })
 *   POST   /api/profiles/import        (body: { items: [...] }) -> bulk import, each item may carry its own `fingerprint`
 *   POST   /api/profiles/:id/fingerprint    -> (re)generate a random canvas/WebGL/audio/font identity
 *   DELETE /api/profiles/:id/fingerprint    -> turn the fingerprint layer back off for this profile
 *   POST   /api/profiles/:id/launch
 *   POST   /api/profiles/:id/close
 *   POST   /api/profiles/:id/run   (body: { code }) -- used by /editor (editor.js), not this file
 *   POST   /api/queue/start        (body: { profileIds, maxConcurrent, script })
 *   POST   /api/queue/stop
 *   GET    /api/queue
 *   GET    /api/config             -> { chromePathConfigured }
 * -----------------------------------------------------------------------
 */

const grid = document.getElementById('profileGrid');
const emptyState = document.getElementById('emptyState');
const countLabel = document.getElementById('countLabel');
const cardTemplate = document.getElementById('cardTemplate');
const sortAlphaBtn = document.getElementById('sortAlphaBtn');
const searchInput = document.getElementById('searchInput');

const overlay = document.getElementById('overlay');
const createPanel = document.getElementById('createPanel');
const createForm = document.getElementById('createForm');
const toastEl = document.getElementById('toast');

let toastTimer = null;

// -------------------------------------------------------------------
// Small toast helper for success/error feedback
// -------------------------------------------------------------------
function showToast(message, isError = false, ms = 2600) { // ms: thời gian hiện (mặc định 2.6s)
  toastEl.textContent = message;
  toastEl.hidden = false;
  toastEl.classList.toggle('is-error', isError);
  requestAnimationFrame(() => toastEl.classList.add('is-visible'));

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
    setTimeout(() => (toastEl.hidden = true), 200);
  }, ms);
}

// -------------------------------------------------------------------
// Identicon: a small deterministic pattern per profile id, purely
// cosmetic (so cards are easy to tell apart at a glance). We hash the
// id into a 5x5 grid, mirror it left-right for symmetry, and tint it
// with a hue derived from the same hash.
// -------------------------------------------------------------------
function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function identiconSVG(id) {
  const hash = hashString(id);
  const hue = hash % 360;
  const cell = 8;
  const cols = 5;
  let rects = '';

  for (let y = 0; y < cols; y++) {
    for (let x = 0; x < Math.ceil(cols / 2); x++) {
      const bit = (hash >> (y * 3 + x)) & 1;
      if (!bit) continue;
      const mirroredX = cols - 1 - x;
      rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" />`;
      if (mirroredX !== x) {
        rects += `<rect x="${mirroredX * cell}" y="${y * cell}" width="${cell}" height="${cell}" />`;
      }
    }
  }

  return `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
    <rect width="40" height="40" fill="hsl(${hue}, 30%, 14%)" />
    <g fill="hsl(${hue}, 65%, 60%)">${rects}</g>
  </svg>`;
}

const ENGINE_LABELS = {
  chromium: 'Chromium',
  chrome: 'Chrome (system)',
  custom: 'Custom exe',
  'chrome-portable-global': 'Trình duyệt chung (Brave / CHROME_PATH)',
};

// -------------------------------------------------------------------
// Multi-select state, shared by the checkbox on each card and the
// drag-select marquee further down. A plain Set of profile ids -- cards
// get rebuilt from scratch on every poll (see renderProfiles), so this
// lives independently of any single card's DOM node.
// -------------------------------------------------------------------
const selectedIds = new Set();
const bulkDeselectBtn = document.getElementById('bulkDeselectBtn');
const bulkProxyBtn = document.getElementById('bulkProxyBtn');
const bulkTgProxyBtn = document.getElementById('bulkTgProxyBtn');
const bulkRenameBtn = document.getElementById('bulkRenameBtn');
const bulkClearCacheBtn = document.getElementById('bulkClearCacheBtn');
const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');
const bulkCountLabel = document.getElementById('bulkCountLabel');

function updateCardSelectionVisual(card, id) {
  const isSelected = selectedIds.has(id);
  card.classList.toggle('is-selected', isSelected);
  const checkbox = card.querySelector('.card-select');
  if (checkbox) checkbox.checked = isSelected;
}

// Buttons live permanently in the topbar now (see index.html) instead
// of a bar that only existed in the DOM while something was selected --
// toggling a whole bar's hidden attribute pushed the grid below it up
// and down on every single selection change, which was disorienting
// mid-drag-select or mid-click on a second checkbox (the thing you were
// about to click had already moved by the time your click landed).
// Disabling/enabling the same three buttons in place has no such effect.
function updateBulkToolbar() {
  const count = selectedIds.size;
  const hasSelection = count > 0;
  bulkDeselectBtn.disabled = !hasSelection;
  bulkProxyBtn.disabled = !hasSelection;
  bulkTgProxyBtn.disabled = !hasSelection;
  bulkRenameBtn.disabled = !hasSelection;
  bulkClearCacheBtn.disabled = !hasSelection;
  bulkDeleteBtn.disabled = !hasSelection;
  bulkCountLabel.hidden = !hasSelection;
  bulkCountLabel.textContent = `${count} selected`;
}

function toggleSelection(id) {
  if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);
  const card = grid.querySelector(`[data-profile-id="${CSS.escape(id)}"]`);
  if (card) updateCardSelectionVisual(card, id);
  updateBulkToolbar();
}

// Mốc cho Shift + bấm (xem applyPickClick trong shared.js) + thứ tự thẻ ĐANG HIỆN trên Home (kể cả khi bật sắp xếp A-Z)
let pickAnchorId = null;
const homeOrderedIds = () => [...grid.querySelectorAll('.card')].map((c) => c.dataset.profileId);
function refreshSelectionVisuals() {
  grid.querySelectorAll('.card').forEach((card) => updateCardSelectionVisual(card, card.dataset.profileId));
  updateBulkToolbar();
}

function clearSelection() {
  selectedIds.clear();
  grid.querySelectorAll('.card').forEach((card) => updateCardSelectionVisual(card, card.dataset.profileId));
  updateBulkToolbar();
}

function selectAllProfiles() {
  lastProfiles.forEach((p) => selectedIds.add(p.id));
  grid.querySelectorAll('.card').forEach((card) => updateCardSelectionVisual(card, card.dataset.profileId));
  updateBulkToolbar();
}

// -------------------------------------------------------------------
// Rendering
// -------------------------------------------------------------------
async function loadProfiles() {
  if (grid.querySelector('.tg-input:not([hidden])')) return; // đang sửa đường dẫn Telegram Portable (✎) -- đừng vẽ lại thẻ (mất ô đang gõ)
  const res = await fetch('/api/profiles');
  const profiles = await res.json();
  renderProfiles(profiles);
}

let lastProfiles = [];
// true = sắp xếp theo tên A-Z ngay trên trình duyệt (BẬT SẴN khi khởi
// động project theo yêu cầu), false = giữ nguyên thứ tự server trả về
// (theo thời gian tạo -- thứ tự chèn vào profiles.json). Không đổi gì
// phía server/file profiles.json cả, chỉ là thứ tự hiển thị.
let sortAlphabetically = true;
// '' = không lọc gì cả. Khi có giá trị, chỉ hiện profile có TÊN chứa
// chuỗi này (không phân biệt hoa/thường) -- gõ vào searchInput rồi
// nhấn Enter mới áp dụng, xem listener bên dưới.
let searchQuery = '';

// Đồng bộ trạng thái nút Sort A-Z với giá trị mặc định BẬT ở trên, để
// nút hiện đúng "Sorted A-Z" ngay từ lúc trang vừa load (không cần bấm
// mới thấy đúng trạng thái).
sortAlphaBtn.classList.add('is-active');
sortAlphaBtn.textContent = 'Sorted A-Z';

function renderProfiles(profiles) {
  lastProfiles = profiles;
  grid.innerHTML = '';
  // "No profiles yet" empty-state luôn bám theo danh sách GỐC (chưa lọc
  // search) -- tìm không ra kết quả không có nghĩa là chưa tạo profile.
  emptyState.hidden = profiles.length > 0;

  // Cards are rebuilt from scratch every poll, so drop any selected id
  // that no longer exists (deleted through some other path) before we
  // re-render -- otherwise the toolbar count could drift from reality.
  const liveIds = new Set(profiles.map((p) => p.id));
  for (const id of [...selectedIds]) {
    if (!liveIds.has(id)) selectedIds.delete(id);
  }

  // Sort a COPY, never the array itself -- lastProfiles keeps the
  // server's original (creation-time) order so toggling the button
  // back off doesn't need a fresh fetch to "undo" the sort.
  // { numeric: true } makes "P-2" sort before "P-10" instead of after
  // it (plain string compare would put "1" before "2" character-by-
  // character, putting "P-10" before "P-2") -- most profile names here
  // end in a number, so this matters for a sane-looking A-Z order.
  const sorted = sortAlphabetically
    ? [...profiles].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
    : profiles;

  // Lọc theo tên sau khi đã sắp xếp, để kết quả tìm được vẫn giữ đúng
  // thứ tự A-Z/thời gian tạo đang chọn.
  const ordered = searchQuery
    ? sorted.filter((p) => p.name.toLowerCase().includes(searchQuery))
    : sorted;

  countLabel.textContent = `${ordered.length} profile${ordered.length === 1 ? '' : 's'}`;

  for (const profile of ordered) {
    grid.appendChild(buildCard(profile));
  }
  updateBulkToolbar();
  refreshProfileTip(ordered); // lưới vẽ lại mỗi 4s -- bảng thông tin đang mở thì bám sang thẻ mới, không tắt ngang
}

// -------------------------------------------------------------------
// Trỏ chuột vào ô Fingerprint của thẻ -> bảng nổi hiện ĐỦ thông tin profile đó (proxy đầy đủ, fingerprint chi tiết, Telegram, folder...).
// Chỉ đọc dữ liệu đã có từ /api/profiles, không gọi thêm gì.
// -------------------------------------------------------------------
const profileTip = document.createElement('div');
profileTip.className = 'profile-tip';
profileTip.hidden = true;
document.body.appendChild(profileTip);
let tipProfileId = null;

function profileTipHtml(p) {
  const fp = p.fingerprint || null;
  const fpOn = Boolean(fp) && !p.fingerprintOff;
  const proxyFull = p.proxyServer
    ? `${p.proxyServer}${p.proxyUsername ? ` -- user ${p.proxyUsername}` : ''}${p.proxyPassword ? ` / pass ${p.proxyPassword}` : ''}`
    : 'Không có (đi IP thật của máy)';
  const tg = p.tgPortableEff;
  const tgSrc = !tg ? '' : tg.source === 'excel' ? ` (link theo Excel, cột ${tg.excelCol})` : tg.source === 'manual' ? ' (sửa tay)' : ' (tự nhận theo tên)';
  const tgProxy = p.tgProxy
    ? (p.tgProxy.off ? 'TẮT' : `${p.tgProxy.type === 'socks5' ? 'socks5://' : ''}${p.tgProxy.host}:${p.tgProxy.port}${p.tgProxy.user ? ` -- user ${p.tgProxy.user}` : ''} (đặt tay)`)
    : (p.proxyServer ? 'Theo proxy Brave' : '—');
  const rows = [
    ['Tên', p.name], ['ID', p.id], ['Trạng thái', p.running ? 'đang chạy' : 'đã tắt'],
    ['Viewport', `${p.viewportWidth}×${p.viewportHeight}`], ['Locale', p.locale], ['Timezone', p.timezoneId],
    ['Proxy', proxyFull],
    ['Engine', ENGINE_LABELS[p.effectiveEngineMode] || p.effectiveEngineMode || 'Chromium'],
    null,
    ['Fingerprint', fp ? `${fp.label}${fpOn ? '' : ' (ĐANG TẮT)'}` : 'Không có (bấm ↻ để tạo)'],
  ];
  if (fp) rows.push(
    ['Hệ điều hành', `${fp.platform || '-'}${fp.hostPlatform ? ` (máy chạy: ${fp.hostPlatform})` : ''}`],
    ['CPU / RAM', `${fp.hardwareConcurrency ?? '-'} nhân / ${fp.deviceMemory ?? '-'} GB${fp.deviceMemory > 8 ? ' (web thấy 8 -- trình duyệt chỉ báo tối đa 8)' : ''}`],
    ...(fp.display ? [
      ['Loại máy', fp.display.device === 'laptop' ? 'Laptop' : fp.display.device === 'mac' ? 'Mac' : 'PC để bàn'],
      ['Màn hình', `${fp.display.physWidth}×${fp.display.physHeight} vật lý · Scale ${Math.round(fp.display.dpr * 100)}% → ${fp.display.width}×${fp.display.height} (DPR ${fp.display.dpr})`],
      ['Taskbar', fp.display.taskbar ? `${fp.display.taskbar}px → vùng dùng được ${fp.display.availWidth}×${fp.display.availHeight}` : 'tự ẩn'],
      ['Cửa sổ', `trong ${fp.display.viewportWidth}×${fp.display.viewportHeight}, ngoài ${fp.display.viewportWidth + 16}×${fp.display.viewportHeight + 134}, tại (${fp.display.winX}, ${fp.display.winY})`],
    ] : [['Màn hình', `${fp.screenWidth && fp.screenHeight ? `${fp.screenWidth}×${fp.screenHeight}` : 'đoán theo viewport (profile cũ)'} · DPR ${fp.deviceScaleFactor ?? '-'}`]]),
    ['WebGL vendor', fp.webglVendor || '-'], ['WebGL renderer', fp.webglRenderer || '-'],
    ['Font', fp.fonts && fp.fonts.length ? `${fp.fonts.length} font: ${fp.fonts.join(', ')}` : '-'],
    ['Seed nhiễu', `canvas ${fp.canvasNoiseSeed ?? '-'} · audio ${fp.audioNoiseSeed ?? '-'} · media ${fp.mediaDeviceSeed ?? '-'}`],
    ['Vị trí', fp.geolocation ? `${fp.geolocation.latitude}, ${fp.geolocation.longitude}` : 'theo IP / không giả'],
    ['Tầng tắt', (p.fpOffLayers || []).length ? p.fpOffLayers.join(', ') : '—'],
    ['Tầng bật thêm', (p.fpOnLayers || []).length ? p.fpOnLayers.join(', ') : '—'],
  );
  rows.push(
    ['User-Agent', p.userAgent || 'theo trình duyệt'],
    null,
    ['Telegram', tg ? `${tg.dir}${tgSrc}${tg.exists ? '' : ' ⚠ không thấy folder'}` : 'Chưa gắn'],
    ['Tele proxy', tgProxy],
    ['Ext ngẫu nhiên', p.randomExtensions == null ? 'chưa bốc (bốc ở lần mở tới)' : p.randomExtensions.length ? p.randomExtensions.join(', ') : 'không có cái nào'],
    ['Folder profile', p.dataPath || '-'],
    ['Tạo lúc', p.createdAt ? new Date(p.createdAt).toLocaleString('vi-VN') : '-'],
  );
  return `<table>${rows.map((r) => (r ? `<tr><th>${escHtml(r[0])}</th><td>${escHtml(r[1] ?? '-')}</td></tr>` : '<tr class="sep"><td colspan="2"></td></tr>')).join('')}</table>`;
}

function positionProfileTip(anchor) {
  const r = anchor.getBoundingClientRect(), tw = profileTip.offsetWidth, th = profileTip.offsetHeight, pad = 8;
  let left = Math.min(Math.max(pad, r.left), window.innerWidth - tw - pad);
  let top = r.bottom + 6;
  if (top + th > window.innerHeight - pad) top = Math.max(pad, r.top - th - 6); // hết chỗ phía dưới -> hiện lên trên
  profileTip.style.left = `${left}px`;
  profileTip.style.top = `${top}px`;
}

function showProfileTip(anchor, profile) {
  tipProfileId = profile.id;
  profileTip.innerHTML = profileTipHtml(profile);
  profileTip.hidden = false;
  positionProfileTip(anchor);
}

function hideProfileTip() {
  tipProfileId = null;
  profileTip.hidden = true;
}

function refreshProfileTip(list) {
  if (!tipProfileId) return;
  const p = list.find((x) => x.id === tipProfileId);
  const card = grid.querySelector(`[data-profile-id="${CSS.escape(tipProfileId)}"]`);
  const anchor = card && card.querySelector('.fp-info');
  if (!p || !anchor || !anchor.matches(':hover')) { hideProfileTip(); return; }
  showProfileTip(anchor, p);
}

function buildCard(profile) {
  const node = cardTemplate.content.cloneNode(true);
  const card = node.querySelector('.card');
  card.dataset.profileId = profile.id;

  card.querySelector('.identicon').innerHTML = identiconSVG(profile.id);
  card.querySelector('.card-name').textContent = profile.name;

  // Sets both textContent AND title to the same full value -- .meta dd
  // truncates long values with an ellipsis (needed so a long fingerprint
  // label can't push the card wider than its grid column, see the CSS
  // min-width:0 fix), so this is what makes the FULL value still
  // readable: hovering shows it as a native browser tooltip.
  const setMetaValue = (el, text) => { el.textContent = text; el.title = text; };

  setMetaValue(card.querySelector('.meta-viewport'), `${profile.viewportWidth}\u00d7${profile.viewportHeight}`);
  setMetaValue(card.querySelector('.meta-locale'), profile.locale);
  setMetaValue(card.querySelector('.meta-timezone'), profile.timezoneId);
  // Proxy: hi\u1ec7n th\u1eb3ng host:port (b\u1ecf http:// cho g\u1ecdn; socks5:// gi\u1eef l\u1ea1i \u0111\u1ec3 bi\u1ebft lo\u1ea1i) + user, thay cho ch\u1eef "configured" c\u0169.
  const proxyShort = profile.proxyServer
    ? `${profile.proxyServer.replace(/^http:\/\//i, '').replace(/\/+$/, '')}${profile.proxyUsername ? ` \u00b7 ${profile.proxyUsername}` : ''}`
    : '\u2014';
  setMetaValue(card.querySelector('.meta-proxy'), proxyShort);
  setMetaValue(card.querySelector('.meta-engine'), ENGINE_LABELS[profile.effectiveEngineMode] || 'Chromium');

  const fingerprintEl = card.querySelector('.meta-fingerprint'), fpOn = Boolean(profile.fingerprint) && !profile.fingerprintOff;
  setMetaValue(fingerprintEl, profile.fingerprint ? `${profile.fingerprint.label}${fpOn ? '' : ' (đang tắt)'}` : 'off');
  fingerprintEl.classList.toggle('is-spoofed', fpOn);
  fingerprintEl.removeAttribute('title'); // đã có bảng thông tin đầy đủ khi trỏ chuột (bên dưới) -- bỏ tooltip mặc định để không hiện chồng 2 cái
  // Dòng tóm tắt ngắn dưới tên GPU: hệ điều hành · số nhân · RAM · tỉ lệ màn hình
  const fp = profile.fingerprint;
  card.querySelector('.meta-fp-sub').textContent = fp
    ? [fp.platform, fp.hardwareConcurrency && `${fp.hardwareConcurrency} nhân`, fp.deviceMemory && `${fp.deviceMemory} GB`,
      fp.display ? `${fp.display.width}×${fp.display.height} @${fp.display.dpr}` : fp.deviceScaleFactor && `DPR ${fp.deviceScaleFactor}`].filter(Boolean).join(' · ')
    : '';
  // Chỉ trỏ vào biểu tượng (i) cuối dòng Fingerprint mới hiện bảng thông tin -- trỏ cả ô thì bảng che mất nút ON/OFF và 🧬
  const fpInfo = card.querySelector('.fp-info');
  fpInfo.addEventListener('mouseenter', () => showProfileTip(fpInfo, profile));
  fpInfo.addEventListener('mouseleave', hideProfileTip);
  // Nút bật / tắt fingerprint: chỉ đổi cờ, dữ liệu fingerprint giữ nguyên (bật lại là đúng bộ cũ). Chưa có fingerprint thì ẩn (bấm ↻ để tạo)
  const fpBtn = card.querySelector('.fp-toggle');
  fpBtn.hidden = !profile.fingerprint;
  fpBtn.textContent = fpOn ? 'ON' : 'OFF';
  fpBtn.classList.toggle('is-on', fpOn);
  fpBtn.title = fpOn ? 'Fingerprint đang BẬT -- bấm để tắt (giữ nguyên dữ liệu fingerprint, áp dụng lần Launch sau)' : 'Fingerprint đang TẮT -- bấm để bật lại đúng bộ fingerprint cũ (áp dụng lần Launch sau)';
  fpBtn.addEventListener('click', () => toggleFingerprint(profile.id, profile.name, !fpOn));
  const layBtn = card.querySelector('.fp-layers'), offN = (profile.fpOffLayers || []).length; // chỉ đếm tầng mặc định bật đang bị tắt
  layBtn.hidden = false; // luôn hiện -- profile chưa có fingerprint thì bảng ghi rõ lý do + cách tạo
  layBtn.classList.toggle('has-off', offN > 0);
  layBtn.title = `Các tầng fingerprint${offN ? ` -- đang tắt ${offN} tầng` : ''}: bật / tắt từng tầng, 🔍 kiểm tra`;
  layBtn.addEventListener('click', () => openFpPanel(profile));

  const statusText = card.querySelector('.status-text');
  const launchBtn = card.querySelector('.btn-launch');
  const scriptBtn = card.querySelector('.btn-script');
  const fingerprintBtn = card.querySelector('.btn-fingerprint');

  applyRunningState(card, statusText, launchBtn, scriptBtn, profile.running);
  updateCardSelectionVisual(card, profile.id);

  // Backend now closes a running profile itself before wiping its data
  // (see server.js) instead of refusing the request -- no need to
  // disable this while running anymore, just make the tooltip honest
  // about what clicking it will do in that case.
  fingerprintBtn.title = profile.running
    ? 'Closes this profile, then resets it: new fingerprint + clears all cookies/browsing data'
    : 'Reset this profile: new fingerprint + clears all cookies/browsing data (keeps name, proxy, and other settings)';

  launchBtn.addEventListener('click', () => toggleLaunch(profile.id, profile.running));
  scriptBtn.addEventListener('click', () => window.open(`/editor?profile=${profile.id}`, '_blank'));
  fingerprintBtn.addEventListener('click', () => regenerateFingerprint(profile.id, profile.name, profile.running));
  const folderBtn = card.querySelector('.btn-folder');
  folderBtn.title = `Mở folder của profile: ${profile.dataPath || ''}`;
  folderBtn.addEventListener('click', () => openProfileFolder(profile.id));
  setupTgRow(card, profile);
  card.querySelector('.btn-icon-danger').addEventListener('click', () => deleteProfile(profile.id, profile.name));
  // click (không phải change) để đọc được phím Shift: bấm ô tick = bật/tắt đúng thẻ này, Shift = cả dải từ mốc
  card.querySelector('.card-select').addEventListener('click', (e) => {
    pickAnchorId = applyPickCheckbox(selectedIds, homeOrderedIds(), profile.id, pickAnchorId, e);
    refreshSelectionVisuals();
  });

  return node;
}

function applyRunningState(card, statusText, launchBtn, scriptBtn, running) {
  card.classList.toggle('is-running', running);
  launchBtn.classList.toggle('is-running', running);
  statusText.textContent = running ? 'running' : 'stopped';
  launchBtn.textContent = running ? 'Close' : 'Launch';
  scriptBtn.hidden = !running; // scripting needs a live page, so hide it until one exists
}

// -------------------------------------------------------------------
// Actions
// -------------------------------------------------------------------
// 📁 Path: server mở folder profile bằng Explorer / Finder của máy (server chạy trên chính máy đó); kèm chép đường dẫn vào clipboard
async function openProfileFolder(id) {
  try {
    const res = await fetch(`/api/profiles/${id}/open-folder`, { method: 'POST' });
    const data = await res.json();
    if (data.path && navigator.clipboard) navigator.clipboard.writeText(data.path).catch(() => {});
    if (!res.ok) throw new Error(data.error || 'Không mở được folder');
    showToast(`Đã mở folder (đường dẫn đã chép): ${data.path}`);
  } catch (err) {
    showToast(err.message, true);
  }
}

// Dòng ✈ ở thẻ profile: ✈ mở Telegram Portable gắn với profile, bên cạnh là đường dẫn folder Portable. ✎ -> ô sửa đường dẫn, nút đổi thành ✓
// (bấm ✓ / Enter = lưu, Esc = huỷ). Để trống rồi ✓ = bỏ gắn, quay về tự nhận theo số cuối tên (Brave_P_X -> Portable X).
function setupTgRow(card, profile) {
  const tg = profile.tgPortableEff;
  const pathEl = card.querySelector('.tg-path'), input = card.querySelector('.tg-input'), editBtn = card.querySelector('.btn-tg-edit');
  pathEl.textContent = tg ? `‎${tg.dir}‎` : 'Chưa gắn Telegram Portable'; // LRM: giữ đúng thứ tự dấu \ khi CSS rtl cắt bớt phần đầu (thấy được đuôi ...\2)
  const srcNote = !tg ? '' : tg.source === 'excel' ? `\n(link theo Excel, cột ${tg.excelCol})` : tg.source === 'manual' ? '\n(sửa tay bằng ✎)' : '\n(tự nhận theo số cuối tên profile)';
  pathEl.title = tg ? `${tg.dir}${srcNote}${tg.exists ? '' : '\n⚠ KHÔNG thấy Telegram Portable ở đường dẫn này'}${tg.dup ? '\n⚠ Có profile KHÁC cũng trỏ vào folder này (dùng chung 1 account Telegram)' : ''}` : 'Bấm ✎ để nhập đường dẫn folder Portable';
  pathEl.classList.toggle('is-missing', !tg || !tg.exists || !!tg.dup);
  if (tg && tg.source === 'excel') { // Excel thắng ✎ -- sửa ở đây cũng không có tác dụng, nên khoá nút
    editBtn.disabled = true;
    editBtn.title = `Đang link theo Excel (cột ${tg.excelCol}) -- sửa trong file Excel rồi import lại ở trang editor`;
  }
  card.querySelector('.btn-tg').addEventListener('click', () => openTelegramPortable(profile));
  card.querySelector('.btn-tg-ip').addEventListener('click', (e) => checkTelegramIp(profile, e.currentTarget));
  const setEditing = (on) => {
    pathEl.hidden = on; input.hidden = !on;
    editBtn.innerHTML = on ? '&#10003;' : '&#9998;';
    editBtn.title = on ? 'Lưu đường dẫn' : 'Sửa đường dẫn Telegram Portable';
    editBtn.classList.toggle('is-save', on);
    if (on) { input.value = tg ? tg.dir : ''; input.focus(); input.select(); }
  };
  const save = async () => {
    try {
      const res = await fetch(`/api/profiles/${profile.id}/telegram-dir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dir: input.value.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không lưu được');
      showToast(`"${profile.name}" -> ${data.tg ? data.tg.dir : 'bỏ gắn Telegram Portable'}`);
      setEditing(false);
      loadProfiles();
    } catch (err) { showToast(err.message, true); input.focus(); }
  };
  editBtn.addEventListener('click', () => (input.hidden ? setEditing(true) : save()));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') { setEditing(false); loadProfiles(); } });
}
async function openTelegramPortable(profile) {
  try {
    const res = await fetch(`/api/profiles/${profile.id}/telegram`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không mở được Telegram Portable');
    showToast(data.alreadyRunning ? `Telegram Portable đang mở -- đã đưa cửa sổ lên trước (${data.dir})` : `Đang mở Telegram Portable: ${data.dir}`);
  } catch (err) { showToast(err.message, true); }
}

// 🌐: đo IP mà Telegram Portable của profile đang ra ngoài (server đi đúng đường cầu nối / proxy của Telegram, hỏi ipinfo.io)
async function checkTelegramIp(profile, btn) {
  btn.disabled = true;
  showToast(`Đang đo IP Telegram Portable của "${profile.name}"...`, false, 40000);
  const ipText = (m) => (m.error ? `KHÔNG đo được (${m.error})` : `IP ${m.ip}${[m.city, m.country].filter(Boolean).length ? ` (${[m.city, m.country].filter(Boolean).join(', ')})` : ''}${m.org ? ` · ${m.org}` : ''}`);
  try {
    const res = await fetch(`/api/profiles/${profile.id}/tg-ip`, { method: 'POST' });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Không đo được IP');
    let msg = `Telegram Portable ${d.folder} ĐANG ra ngoài bằng ${ipText(d.actual)} · qua ${d.actual.route}`;
    let bad = !!d.actual.error;
    if (!d.running) msg += ' · Telegram đang TẮT (đây là IP nó sẽ dùng khi mở)';
    else if (d.conns && d.conns.direct.length) { bad = true; msg += ` · ⚠ LỘ IP: Telegram có kết nối thẳng ra ngoài ${d.conns.direct.join(', ')}`; }
    else if (d.conns) msg += ` · Telegram đang mở: ${d.conns.local.length ? `${d.conns.local.length} kết nối tới ${[...new Set(d.conns.local)].join(', ')}` : 'chưa có kết nối nào'}, không có kết nối thẳng ra ngoài`;
    if (d.bridgeHealth && d.bridgeHealth.streak >= 3) { bad = true; msg += ` · ⚠ Cầu nối: proxy phía sau lỗi ${d.bridgeHealth.streak} lần liên tiếp (${d.bridgeHealth.lastErr}) -- Telegram có thể đang mất mạng`; }
    if (d.mismatch) {
      bad = true;
      msg += ` ⚠ LỆCH: proxy trong Telegram khác proxy đã lưu cho profile (${d.saved.route} -> ${ipText(d.saved)}). Bấm ✈ / chạy script sẽ ĐÓNG Telegram và ghi lại theo proxy đã lưu -- muốn đổi thì dùng "Change Tele proxy…".`;
    }
    showToast(msg, bad, 20000);
  } catch (err) { showToast(err.message, true, 8000); }
  finally { btn.disabled = false; }
}

// ---- Bảng 🧬: bật / tắt từng tầng fingerprint của 1 profile + 🔍 mở trang kiểm tra (fp-check.html) trong profile đang chạy
const fpPanel = document.getElementById('fpPanel');
let fpLayerDefs = null, fpPanelProfile = null;
async function openFpPanel(profile) {
  fpPanelProfile = profile;
  if (!fpLayerDefs) fpLayerDefs = await fetch('/api/fp-layers').then((r) => r.json()).catch(() => []);
  const off = new Set(profile.fpOffLayers || []), onL = new Set(profile.fpOnLayers || []), f = profile.fingerprint || {}, kindLabel = { base: 'chung -- chạy cả khi OFF / không có fingerprint', script: 'trong trang', launch: 'lúc mở Chrome' };
  document.getElementById('fpPanelTitle').textContent = `🧬 Fingerprint: ${profile.name}`;
  const eg = profile.effectiveGpu; // GPU chọn lại cho hợp máy này (server: adaptGpuToHost)
  const gpuNote = eg ? ` · GPU trên máy này: ${eg.mode === 'real' ? `GPU THẬT (không có GPU giả nào hợp) -- ${eg.real}` : `${eg.label}${eg.mode === 'remapped' ? ` (đổi cho hợp GPU thật: ${eg.real})` : ''}`}` : '';
  document.getElementById('fpPanelInfo').textContent = !profile.fingerprint ? '⚠ Profile này CHƯA có fingerprint -- chỉ 4 tầng chung (stealth, nhãn tên, tiêu đề tab, User-Agent riêng) có tác dụng. Muốn có fingerprint: bấm ↻ ở thẻ profile (LƯU Ý: ↻ xoá cả cookie / đăng nhập của profile).' : `${f.label || ''} · ${f.platform || ''} · ${f.hardwareConcurrency || '?'} nhân · ${f.deviceMemory || '?'} GB · DPR ${f.deviceScaleFactor || '?'} · ${(f.fonts || []).length} font${gpuNote}${profile.fingerprintOff ? ' · ⚠ fingerprint đang TẮT (nút OFF) -- chỉ 4 tầng chung (stealth, nhãn tên, tiêu đề tab, User-Agent riêng) còn áp' : ''}`;
  const list = document.getElementById('fpLayerList');
  list.innerHTML = '';
  for (const l of fpLayerDefs) {
    const row = document.createElement('label');
    row.className = 'field field-checkbox fp-layer';
    row.innerHTML = '<input type="checkbox"><span><strong></strong> <em class="fp-kind"></em><br><small></small></span>';
    row.querySelector('input').dataset.key = l.key;
    row.querySelector('input').checked = l.def === false ? onL.has(l.key) : !off.has(l.key); // def false: mặc định tắt (nhãn tên, tiêu đề tab)
    row.querySelector('strong').textContent = l.name;
    row.querySelector('.fp-kind').textContent = `(${l.key} · ${kindLabel[l.kind] || l.kind}${l.def === false ? ' · mặc định TẮT' : ''})`;
    row.querySelector('small').textContent = l.desc;
    list.appendChild(row);
  }
  closeAllPanelsInstantly(fpPanel);
  overlay.hidden = false; fpPanel.hidden = false;
  requestAnimationFrame(() => fpPanel.classList.add('is-open'));
}
function closeFpPanel() { fpPanel.classList.remove('is-open'); setTimeout(() => { overlay.hidden = true; fpPanel.hidden = true; }, 220); }
document.getElementById('closeFpPanelBtn').addEventListener('click', closeFpPanel);
overlay.addEventListener('click', () => { if (!fpPanel.hidden) closeFpPanel(); });
document.getElementById('fpAllOnBtn').addEventListener('click', () => document.querySelectorAll('#fpLayerList input').forEach((i) => { const l = (fpLayerDefs || []).find((x) => x.key === i.dataset.key); i.checked = !l || l.def !== false; })); // về mặc định: bật hết trừ nhãn tên / tiêu đề tab
document.getElementById('fpSaveBtn').addEventListener('click', async () => {
  const p = fpPanelProfile, inputs = [...document.querySelectorAll('#fpLayerList input')], off = inputs.filter((i) => !i.checked).map((i) => i.dataset.key), on = inputs.filter((i) => i.checked).map((i) => i.dataset.key);
  try {
    const res = await fetch(`/api/profiles/${p.id}/fp-layers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không lưu được');
    showToast(`"${p.name}": ${off.length ? `tắt ${off.length} tầng (${off.join(', ')})` : 'bật hết các tầng'}${data.running ? ' -- Close rồi Launch lại để áp dụng' : ' -- áp dụng lần Launch sau'}`);
    closeFpPanel(); loadProfiles();
  } catch (err) { showToast(err.message, true); }
});
document.getElementById('fpCheckBtn').addEventListener('click', async () => {
  const p = fpPanelProfile;
  try {
    const res = await fetch(`/api/profiles/${p.id}/fp-check`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không mở được trang kiểm tra');
    showToast(`Đã mở trang kiểm tra trong cửa sổ "${p.name}"`);
  } catch (err) { showToast(err.message, true); }
});

async function toggleFingerprint(id, name, on) {
  try {
    const res = await fetch(`/api/profiles/${id}/fingerprint-toggle`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không đổi được fingerprint');
    showToast(`"${name}": fingerprint ${data.on ? 'BẬT' : 'TẮT'} (giữ nguyên dữ liệu)${data.running ? ' -- đang mở: Close rồi Launch lại để áp dụng' : ' -- áp dụng lần Launch sau'}`);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    loadProfiles();
  }
}

async function toggleLaunch(id, isRunning) {
  const endpoint = isRunning ? 'close' : 'launch';
  try {
    const res = await fetch(`/api/profiles/${id}/${endpoint}`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    showToast(isRunning ? 'Profile closed' : 'Profile launched');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    loadProfiles();
  }
}

// Force-closes every window the server currently has open -- the manual
// escape hatch for windows that piled up (a queue script that hung and
// never freed its slot, or profiles launched by hand via the card
// "Launch" button and simply forgotten -- those never counted against
// the queue's "max concurrent" in the first place, since that limit only
// governs windows the QUEUE itself opened). See POST
// /api/profiles/close-all in server.js.
document.getElementById('closeAllRunningBtn').addEventListener('click', async () => {
  if (!confirm('Close every running profile window?')) return;
  try {
    const res = await fetch('/api/profiles/close-all', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    showToast(data.closed.length ? `Closed ${data.closed.length} window(s)` : 'Nothing was running');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    loadProfiles();
  }
});

async function deleteProfile(id, name) {
  if (!confirm(`Delete "${name}"? This removes its saved cookies/storage too.`)) return;
  try {
    const res = await fetch(`/api/profiles/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Delete failed');
    showToast('Profile deleted');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    loadProfiles();
  }
}

// Generates (or regenerates) this profile's canvas/WebGL/audio/font
// identity -- see fingerprint.js. Takes effect on the profile's NEXT
// launch; the server rejects this while the profile is currently
// running (the card also disables the button in that state, see
// buildCard, so this mostly guards against a stale/cached render).
async function regenerateFingerprint(id, name, isRunning) {
  const warning = isRunning
    ? `Reset "${name}"? This closes the open window and permanently deletes its cookies/login sessions/browsing data, then gives it a new fingerprint.`
    : `Reset "${name}"? This permanently deletes its cookies/login sessions/browsing data, then gives it a new fingerprint.`;
  if (!confirm(warning)) return;

  try {
    const res = await fetch(`/api/profiles/${id}/fingerprint`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not reset this profile');
    showToast(`Reset "${name}" \u2014 new fingerprint: ${data.fingerprint.label}`);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    loadProfiles();
  }
}

// -------------------------------------------------------------------
// Drag-select (marquee) -- click-drag across the grid to select every
// card the rectangle touches, instead of checking boxes one at a time.
// A plain drag REPLACES the current selection; holding Shift ADDS to it.
// A click that barely moves (dragDistance < 4px) is treated as a normal
// click instead of a drag, toggling just the card under the cursor.
//
// The drag start/end points are tracked in DOCUMENT coordinates (e.pageX/
// pageY), not viewport coordinates -- the grid can be taller than one
// screen, and the page (not some inner container) is what scrolls. The
// box itself is `position: fixed` (viewport-relative), so its on-screen
// rect gets recomputed from the document-coordinate anchor minus the
// CURRENT scroll offset every time either the mouse moves or the page
// auto-scrolls (see autoScrollTick below) -- that's what keeps the box
// glued to the right spot on the page as it scrolls out from under it.
// -------------------------------------------------------------------
const selectionBox = document.getElementById('selectionBox');
let isDragging = false;
let dragStartX = 0; // document-relative (page) coordinates
let dragStartY = 0;
let dragStartedOnCard = null;
let dragMods = null;      // phím Ctrl / Shift lúc nhấn chuột
let dragCleared = false;  // kéo khung KHÔNG giữ phím -> bỏ lựa chọn cũ đúng 1 lần khi chuột bắt đầu di
let lastClientX = 0; // last known viewport-relative mouse position
let lastClientY = 0;
let autoScrollRAF = null;

const AUTO_SCROLL_EDGE = 56; // px from the top/bottom viewport edge that starts auto-scrolling
const AUTO_SCROLL_MAX_SPEED = 20; // px scrolled per animation frame right at the very edge

function updateSelectionBoxRect() {
  const startViewportX = dragStartX - window.scrollX;
  const startViewportY = dragStartY - window.scrollY;
  const left = Math.min(startViewportX, lastClientX);
  const top = Math.min(startViewportY, lastClientY);
  selectionBox.style.left = `${left}px`;
  selectionBox.style.top = `${top}px`;
  selectionBox.style.width = `${Math.abs(lastClientX - startViewportX)}px`;
  selectionBox.style.height = `${Math.abs(lastClientY - startViewportY)}px`;
}

function updateDragHoverCards() {
  const boxRect = selectionBox.getBoundingClientRect();
  grid.querySelectorAll('.card').forEach((card) => {
    card.classList.toggle('is-drag-hover', rectsIntersect(boxRect, card.getBoundingClientRect()));
  });
}

function rectsIntersect(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

// While dragging, if the mouse is sitting near the top or bottom edge of
// the viewport, keep scrolling the page that direction every frame (and
// re-run the box/hover update each frame too, since the cards move under
// a stationary mouse as the page scrolls) -- this is what lets a drag
// that starts on-screen reach profiles further down (or up) the grid
// instead of stopping dead at whatever was visible when the drag began.
function autoScrollTick() {
  if (!isDragging) {
    autoScrollRAF = null;
    return;
  }

  const vh = window.innerHeight;
  let dy = 0;
  if (lastClientY < AUTO_SCROLL_EDGE) {
    dy = -AUTO_SCROLL_MAX_SPEED * (1 - lastClientY / AUTO_SCROLL_EDGE);
  } else if (lastClientY > vh - AUTO_SCROLL_EDGE) {
    dy = AUTO_SCROLL_MAX_SPEED * (1 - (vh - lastClientY) / AUTO_SCROLL_EDGE);
  }

  if (dy !== 0) {
    const before = window.scrollY;
    window.scrollBy(0, dy);
    if (window.scrollY !== before) {
      updateSelectionBoxRect();
      updateDragHoverCards();
    }
  }

  autoScrollRAF = requestAnimationFrame(autoScrollTick);
}

grid.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return; // left button only
  if (e.target.closest('.card-actions, .btn-folder, .fp-toggle, .fp-layers, .tg-row') || e.target.classList.contains('card-select')) return; // let buttons/checkbox handle their own clicks

  // Chưa bỏ chọn ở đây: bấm thường / Ctrl / Shift xử lý lúc nhả chuột; kéo khung không giữ phím mới bỏ lựa chọn cũ (lúc bắt đầu kéo)
  dragMods = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey };
  dragCleared = false;

  isDragging = true;
  dragStartX = e.pageX;
  dragStartY = e.pageY;
  lastClientX = e.clientX;
  lastClientY = e.clientY;
  dragStartedOnCard = e.target.closest('.card');

  selectionBox.hidden = false;
  updateSelectionBoxRect();
  e.preventDefault(); // stop the browser's native text/image drag-ghost from appearing

  if (!autoScrollRAF) autoScrollRAF = requestAnimationFrame(autoScrollTick);
});

document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  lastClientX = e.clientX;
  lastClientY = e.clientY;
  if (!dragCleared && !pickAdds(dragMods) && Math.hypot(e.pageX - dragStartX, e.pageY - dragStartY) >= 4) { dragCleared = true; clearSelection(); }
  updateSelectionBoxRect();
  updateDragHoverCards();
});

document.addEventListener('mouseup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  selectionBox.hidden = true;

  const dragDistance = Math.hypot(e.pageX - dragStartX, e.pageY - dragStartY);

  if (dragDistance < 4) {
    // barely moved -- a click, not a drag. Bấm thẻ: kiểu Explorer (thường / Ctrl / Shift); bấm chỗ trống không giữ phím = bỏ chọn hết
    if (dragStartedOnCard) {
      pickAnchorId = applyPickClick(selectedIds, homeOrderedIds(), dragStartedOnCard.dataset.profileId, pickAnchorId, dragMods);
      refreshSelectionVisuals();
    } else if (!pickAdds(dragMods)) clearSelection();
  } else {
    grid.querySelectorAll('.card.is-drag-hover').forEach((card) => {
      selectedIds.add(card.dataset.profileId);
      card.classList.remove('is-drag-hover');
      updateCardSelectionVisual(card, card.dataset.profileId);
    });
    updateBulkToolbar();
  }

  dragStartedOnCard = null;
});

// -------------------------------------------------------------------
// Ctrl/Cmd+A -- select every profile currently in the grid, same idea
// as the drag-select box above but for "just grab everything" instead
// of drawing a rectangle. Skipped whenever focus is on a real text
// field (any of the create/edit-profile forms, settings inputs, etc.)
// so the browser's native "select all text in this field" still works
// there -- only hijacked when focus is on the page itself (or a
// non-text element like a button), which is where a plain Ctrl+A would
// otherwise do nothing useful anyway.
// -------------------------------------------------------------------
function isTypingTarget(el) {
  if (!el) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
  return false;
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !isTypingTarget(document.activeElement) && overlay.hidden) {
    e.preventDefault();
    selectAllProfiles();
  }
  // Esc = bỏ chọn hết (chỉ khi không gõ chữ và không có bảng nào đang mở)
  if (e.key === 'Escape' && selectedIds.size && !isTypingTarget(document.activeElement) && overlay.hidden) clearSelection();
});

// -------------------------------------------------------------------
// Create-profile panel
// -------------------------------------------------------------------
function closeAllPanelsInstantly(except) {
  for (const p of [createPanel, bulkCreatePanel, bulkProxyPanel, document.getElementById('bulkTgProxyPanel'), bulkRenamePanel, suspendedPanel, importPanel, settingsPanel, extensionsPanel, document.getElementById('fpPanel')]) {
    if (p !== except) {
      p.classList.remove('is-open', 'is-fullscreen');
      p.hidden = true;
    }
  }
}

// Fingerprint bật -> server lấy viewport theo bộ màn hình tự sinh (syncViewportToDisplay), ô Viewport bị bỏ qua nên ẩn đi
// cho khỏi hiểu nhầm; bỏ tick thì ô đó mới có tác dụng nên hiện lại. Dùng cho cả form Create và Bulk create.
function wireFingerprintToggle(form) {
  const box = form.querySelector('input[name="autoFingerprint"]');
  const sync = () => {
    form.querySelectorAll('[data-fp-off-only]').forEach((el) => { el.hidden = box.checked; });
    form.querySelectorAll('[data-fp-on-only]').forEach((el) => { el.hidden = !box.checked; });
  };
  box.addEventListener('change', sync);
  // sự kiện reset chạy TRƯỚC khi form trả giá trị mặc định -> đồng bộ ở lượt sau; gập luôn mục "Nâng cao"
  form.addEventListener('reset', () => setTimeout(() => {
    sync();
    form.querySelectorAll('details.advanced-box').forEach((d) => { d.open = false; });
  }, 0));
  sync();
}
wireFingerprintToggle(createForm);
wireFingerprintToggle(document.getElementById('bulkCreateForm'));

function openCreatePanel() {
  closeAllPanelsInstantly(createPanel);
  overlay.hidden = false;
  createPanel.hidden = false;
  requestAnimationFrame(() => createPanel.classList.add('is-open'));
}

function closeCreatePanel() {
  createPanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    createPanel.hidden = true;
    createForm.reset();
    // form.reset() puts engineModeSelect back to its HTML default ("custom"),
    // but doesn't touch our JS-driven `hidden` attribute -- resync it here.
    executablePathField.hidden = engineModeSelect.value !== 'custom';
  }, 220);
}

document.getElementById('openCreateBtn').addEventListener('click', openCreatePanel);
document.getElementById('emptyCreateBtn').addEventListener('click', openCreatePanel);
document.getElementById('closePanelBtn').addEventListener('click', closeCreatePanel);
document.getElementById('cancelCreateBtn').addEventListener('click', closeCreatePanel);
overlay.addEventListener('click', () => {
  closeCreatePanel();
  closeBulkCreatePanel();
  closeBulkProxyPanel();
  closeBulkRenamePanel();
  closeSuspendedPanel();
  closeImportPanel();
  closeSettingsPanel();
});

// "Custom executable" is the only engine choice that needs a path, so
// that field only appears when it's relevant.
const engineModeSelect = document.getElementById('engineModeSelect');
const executablePathField = document.getElementById('executablePathField');
engineModeSelect.addEventListener('change', () => {
  executablePathField.hidden = engineModeSelect.value !== 'custom';
});

// If CHROME_PATH is set in .env, the whole per-profile engine picker is
// moot -- every launch uses that path regardless of what's selected here.
// Hide the picker and show a one-line note instead of a choice that would
// be silently overridden.
let chromePathConfigured = false;
async function loadConfig() {
  const res = await fetch('/api/config');
  const data = await res.json();
  chromePathConfigured = data.chromePathConfigured;
  document.getElementById('engineConfigSection').hidden = chromePathConfigured;
  document.getElementById('engineConfiguredNote').hidden = !chromePathConfigured;
  document.getElementById('bulkEngineConfigSection').hidden = chromePathConfigured;
  document.getElementById('bulkEngineConfiguredNote').hidden = !chromePathConfigured;
}
loadConfig();

// -------------------------------------------------------------------
// "Detect location from proxy" -- one reusable wiring, two spots that
// use it: the New Profile form's own proxy fields, and Bulk Create's
// separate "test proxy" (detection-only -- bulk-created profiles still
// get their real proxy later via "Change proxy…", same as always; this
// never assigns the tested proxy to anything). Shows what it found and
// offers to fill Locale/Timezone with it -- never applies automatically,
// since a wrong guess here would silently create exactly the kind of
// proxy/timezone mismatch the whole fingerprint layer is trying to avoid.
// -------------------------------------------------------------------
function wireDetectLocation({ button, result, getProxy, targetForm }) {
  button.addEventListener('click', async () => {
    const { proxyServer, proxyUsername, proxyPassword } = getProxy();
    if (!proxyServer) {
      result.hidden = false;
      result.textContent = 'Enter a proxy server first.';
      return;
    }

    button.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = 'Checking\u2026';
    result.hidden = true;

    try {
      const res = await fetch('/api/detect-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proxyServer, proxyUsername, proxyPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not check this proxy');

      result.hidden = false;
      result.textContent = '';
      const summary = document.createElement('span');
      summary.textContent = `Found: ${data.country}${data.city ? ', ' + data.city : ''} (IP ${data.ip}) \u2014 timezone ${data.timezone}` +
        (data.suggestedLocale ? `, suggested locale ${data.suggestedLocale}` : '');
      result.appendChild(summary);

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'chip';
      applyBtn.textContent = 'Apply to Locale/Timezone';
      applyBtn.addEventListener('click', () => {
        targetForm.timezoneId.value = data.timezone;
        if (data.suggestedLocale) targetForm.locale.value = data.suggestedLocale;
        showToast('Locale/timezone updated from detected location');
      });
      result.appendChild(document.createElement('br'));
      result.appendChild(applyBtn);
    } catch (err) {
      result.hidden = false;
      result.textContent = err.message;
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  });
}

wireDetectLocation({
  button: document.getElementById('detectLocationBtn'),
  result: document.getElementById('detectLocationResult'),
  getProxy: () => ({
    proxyServer: createForm.proxyServer.value.trim(),
    proxyUsername: createForm.proxyUsername.value.trim(),
    proxyPassword: createForm.proxyPassword.value,
  }),
  targetForm: createForm,
});

createForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(createForm);
  const body = Object.fromEntries(formData.entries());

  try {
    const res = await fetch('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not create profile');
    if (data.localeDetectionError) showToast(`Profile "${data.name}" created -- nhưng không lấy được locale/timezone theo proxy (${data.localeDetectionError}), dùng giá trị đã gõ`, true);
    else showToast(`Profile "${data.name}" created${data.localeFromProxy ? ` -- locale ${data.locale}, ${data.timezoneId} theo IP proxy` : ''}`);
    closeCreatePanel();
    loadProfiles();
  } catch (err) {
    showToast(err.message, true);
  }
});

// -------------------------------------------------------------------
// Bulk create -- profiles named sequentially from a starting number,
// e.g. start=2 count=200 -> "2".."201". See POST /api/profiles/bulk.
// -------------------------------------------------------------------
const bulkCreatePanel = document.getElementById('bulkCreatePanel');
const bulkCreateForm = document.getElementById('bulkCreateForm');
const bulkEngineModeSelect = document.getElementById('bulkEngineModeSelect');
const bulkExecutablePathField = document.getElementById('bulkExecutablePathField');

const bulkUseIpTimezoneCheckbox = document.getElementById('bulkUseIpTimezoneCheckbox');
const bulkIpTimezoneFields = document.getElementById('bulkIpTimezoneFields');
bulkUseIpTimezoneCheckbox.addEventListener('change', () => {
  bulkIpTimezoneFields.hidden = !bulkUseIpTimezoneCheckbox.checked;
});

// Bulk create's own "fill locale/timezone from a proxy's IP" no longer
// has its own manual Detect/Apply button -- the detection call it used to
// make (detectLocationForProxy(), the same one behind /api/detect-location)
// launches a real headless browser through the given proxy, which is slow
// and fails often enough on flaky proxy lists that a manual "click to
// test, then click again to apply" dance wasn't worth it here. Ticking
// "Fill locale/timezone from a proxy's IP" and filling in the one-line
// proxy field is enough now -- the actual check runs server-side inside
// POST /api/profiles/bulk when the form submits (see that route), and
// degrades to whatever Locale/Timezone are typed above if it fails,
// rather than blocking the batch.

// Ô "Số đầu" / "Số cuối" (thay cho Starting number + Count cũ): server vẫn nhận startNumber + count, count = cuối - đầu + 1.
const bulkPrefixInput = document.getElementById('bulkPrefixInput');
const bulkStartInput = document.getElementById('bulkStartInput');
const bulkEndInput = document.getElementById('bulkEndInput');
const bulkRangePreview = document.getElementById('bulkRangePreview');
function bulkRange() {
  const start = parseInt(bulkStartInput.value, 10), end = parseInt(bulkEndInput.value, 10);
  if (!Number.isInteger(start) || !Number.isInteger(end)) return { error: 'Nhập đủ số đầu và số cuối' };
  if (end < start) return { error: `Số cuối (${end}) phải lớn hơn hoặc bằng số đầu (${start})` };
  return { start, end, count: end - start + 1 };
}
function renderBulkRangePreview() {
  const r = bulkRange(), prefix = bulkPrefixInput.value;
  bulkRangePreview.classList.toggle('is-error', Boolean(r.error));
  bulkRangePreview.textContent = r.error || `Sẽ tạo ${r.count} profile: "${prefix}${r.start}"${r.count > 1 ? ` → "${prefix}${r.end}"` : ''}`;
}
[bulkPrefixInput, bulkStartInput, bulkEndInput].forEach((el) => el.addEventListener('input', renderBulkRangePreview));

function openBulkCreatePanel() {
  closeAllPanelsInstantly(bulkCreatePanel);
  renderBulkRangePreview();
  overlay.hidden = false;
  bulkCreatePanel.hidden = false;
  requestAnimationFrame(() => bulkCreatePanel.classList.add('is-open'));
}

function closeBulkCreatePanel() {
  bulkCreatePanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    bulkCreatePanel.hidden = true;
    bulkCreateForm.reset();
    bulkIpTimezoneFields.hidden = !bulkUseIpTimezoneCheckbox.checked; // reset() trả ô tick về mặc định (bật) -- đồng bộ lại phần ô proxy thử
    bulkExecutablePathField.hidden = bulkEngineModeSelect.value !== 'custom';
  }, 220);
}

document.getElementById('openBulkCreateBtn').addEventListener('click', openBulkCreatePanel);
document.getElementById('closeBulkCreateBtn').addEventListener('click', closeBulkCreatePanel);
document.getElementById('cancelBulkCreateBtn').addEventListener('click', closeBulkCreatePanel);

bulkEngineModeSelect.addEventListener('change', () => {
  bulkExecutablePathField.hidden = bulkEngineModeSelect.value !== 'custom';
});

bulkCreateForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(bulkCreateForm).entries());
  const range = bulkRange();
  if (range.error) { showToast(range.error, true); return; }
  body.startNumber = range.start;
  body.count = range.count;
  delete body.endNumber;
  const submitBtn = document.getElementById('bulkCreateSubmitBtn');

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating\u2026';
  try {
    const res = await fetch('/api/profiles/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not create profiles');
    if (data.localeDetectionError) {
      showToast(
        `Created ${data.created} profiles: "${data.firstName}" \u2192 "${data.lastName}" \u2014 ` +
        `but couldn't detect locale/timezone from that proxy (${data.localeDetectionError}), used the typed-in values instead`,
        true
      );
    } else {
      showToast(`Created ${data.created} profiles: "${data.firstName}" \u2192 "${data.lastName}"`);
    }
    closeBulkCreatePanel();
    loadProfiles();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Create profiles';
  }
});

// -------------------------------------------------------------------
// Bulk toolbar actions: deselect, delete selected, change proxy
// -------------------------------------------------------------------
document.getElementById('bulkDeselectBtn').addEventListener('click', clearSelection);

document.getElementById('bulkDeleteBtn').addEventListener('click', async () => {
  const ids = [...selectedIds];
  if (ids.length === 0) return;
  if (!confirm(`Delete ${ids.length} selected profile(s)? This also deletes their saved cookies/storage folders on disk. This can't be undone.`)) return;

  try {
    const res = await fetch('/api/profiles/bulk-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Bulk delete failed');
    showToast(`Deleted ${data.deleted} profile(s)`);
    selectedIds.clear();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    updateBulkToolbar();
    loadProfiles();
  }
});

// Clear cache -- only removes Chromium's own Cache/Code Cache/GPUCache/
// shader-cache folders for each selected profile (see clearProfileCache()
// in server.js for the exact list); cookies, localStorage, saved logins
// and history are never touched. Any of the selected profiles that's
// currently open gets force-closed first (same reason bulk-delete does --
// Chrome can hold its own cache files open), so the confirm dialog says
// so up front instead of that being a surprise.
document.getElementById('bulkClearCacheBtn').addEventListener('click', async () => {
  const ids = [...selectedIds];
  if (ids.length === 0) return;
  if (!confirm(`Clear cache for ${ids.length} selected profile(s)? Any of them currently open will be closed first. Cookies/logins are not touched.`)) return;

  const btn = document.getElementById('bulkClearCacheBtn');
  btn.disabled = true;
  btn.textContent = 'Clearing\u2026';
  try {
    const res = await fetch('/api/profiles/clear-cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Clear cache failed');
    const mb = (data.totalFreedBytes / (1024 * 1024)).toFixed(1);
    showToast(`Cleared cache for ${data.results.length} profile(s), freed ${mb} MB`);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.textContent = 'Clear cache';
    updateBulkToolbar();
    loadProfiles();
  }
});

// -------------------------------------------------------------------
// Bulk proxy change -- one proxy per line, matched in order to the
// currently-selected profiles as they appear on the grid (not the order
// they were clicked in, since that's harder to eyeball while pasting a
// prepared list). See POST /api/profiles/bulk-proxy.
// -------------------------------------------------------------------
const bulkProxyPanel = document.getElementById('bulkProxyPanel');
const proxyTargetList = document.getElementById('proxyTargetList');
const bulkProxyTextarea = document.getElementById('bulkProxyTextarea');
let proxyTargetIds = [];
let proxyOrigLines = []; // proxy đang dùng lúc mở bảng, theo đúng thứ tự proxyTargetIds -- để Apply chỉ gửi dòng bị sửa
const bulkProxyGutter = document.getElementById('bulkProxyGutter');

// Profile -> 1 dòng proxy đúng dạng ô nhập nhận (ngược lại parseProxyLine phía server): http://host:port + user/pass -> host:port:user:pass.
// Dạng khác (socks5://..., URL có sẵn user:pass) giữ nguyên chuỗi gốc -- server cũng nhận nguyên chuỗi đó.
function proxyLineOf(p) {
  if (!p.proxyServer) return '';
  const m = /^http:\/\/([^/:@]+):(\d+)\/?$/i.exec(p.proxyServer);
  if (!m) return p.proxyServer;
  return p.proxyUsername || p.proxyPassword ? `${m[1]}:${m[2]}:${p.proxyUsername || ''}:${p.proxyPassword || ''}` : `${m[1]}:${m[2]}`;
}

// Cột số dòng kiểu Notepad bên trái ô nhập: số dòng = số thứ tự profile ở danh sách trên. Dòng vượt quá số profile tô đỏ (sẽ bị bỏ).
function renderProxyGutter() {
  const n = Math.max(bulkProxyTextarea.value.split('\n').length, proxyTargetIds.length, 1);
  let html = '';
  for (let i = 1; i <= n; i++) html += `<div class="${i > proxyTargetIds.length ? 'is-extra' : ''}">${i}</div>`;
  bulkProxyGutter.innerHTML = html;
  bulkProxyGutter.scrollTop = bulkProxyTextarea.scrollTop;
}
bulkProxyTextarea.addEventListener('input', renderProxyGutter);
bulkProxyTextarea.addEventListener('scroll', () => { bulkProxyGutter.scrollTop = bulkProxyTextarea.scrollTop; });

function openBulkProxyPanel() {
  if (selectedIds.size === 0) return;
  closeAllPanelsInstantly(bulkProxyPanel);

  const targets = lastProfiles.filter((p) => selectedIds.has(p.id)); // grid order, filtered to selected
  proxyTargetIds = targets.map((p) => p.id);
  proxyTargetList.innerHTML = targets
    .map((p, i) => {
      // Hiện proxy HIỆN TẠI của profile đó -- trước khi bạn gõ đè giá
      // trị mới vào textarea bên dưới, để biết đang đổi TỪ đâu, không
      // phải đoán/nhớ lại.
      const current = p.proxyServer
        ? `${p.proxyServer.replace(/^https?:\/\//, '')}${p.proxyUsername ? `:${p.proxyUsername}` : ''}`
        : '(chưa có proxy)';
      return `<div class="proxy-target-row"><span class="proxy-target-index">${i + 1}.</span><span class="proxy-target-name">${p.name}</span><span class="proxy-target-current" title="Proxy hiện tại">${current}</span></div>`;
    })
    .join('');
  // Điền sẵn proxy ĐANG DÙNG (đủ host:port:user:pass, đúng dạng ô này nhận) -- mỗi dòng ứng với profile cùng số thứ tự ở danh sách trên.
  proxyOrigLines = targets.map(proxyLineOf);
  bulkProxyTextarea.value = proxyOrigLines.join('\n');
  renderProxyGutter();

  overlay.hidden = false;
  bulkProxyPanel.hidden = false;
  requestAnimationFrame(() => bulkProxyPanel.classList.add('is-open'));
}

function closeBulkProxyPanel() {
  bulkProxyPanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    bulkProxyPanel.hidden = true;
  }, 220);
}

document.getElementById('bulkProxyBtn').addEventListener('click', openBulkProxyPanel);
document.getElementById('closeBulkProxyBtn').addEventListener('click', closeBulkProxyPanel);

document.getElementById('applyBulkProxyBtn').addEventListener('click', async () => {
  const lines = bulkProxyTextarea.value.split('\n');
  // A pasted list often has a trailing blank line -- drop extras from the
  // end rather than force an exact-length paste for one stray newline.
  while (lines.length > proxyTargetIds.length && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length !== proxyTargetIds.length) {
    showToast(`Đang chọn ${proxyTargetIds.length} profile nhưng ô có ${lines.length} dòng -- số dòng phải khớp (xem cột số dòng bên trái)`, true);
    return;
  }
  // Chỉ gửi dòng bị SỬA so với proxy đang dùng lúc mở bảng -- dòng để nguyên không ghi lại, không dò lại locale/timezone
  // (dò lại từng đổi nhầm múi giờ sang Asia/Bangkok dù proxy không đổi).
  const changedIdx = lines.map((l, i) => i).filter((i) => lines[i].trim() !== (proxyOrigLines[i] || '').trim());
  if (!changedIdx.length) { showToast('Chưa sửa dòng nào -- proxy vẫn như cũ', true); return; }
  const sendIds = changedIdx.map((i) => proxyTargetIds[i]);
  const sendLines = changedIdx.map((i) => lines[i]);

  // This now also resyncs locale/timezone per profile by default (server-
  // side, see /api/profiles/bulk-proxy) -- each check launches a real
  // headless browser through that profile's new proxy, so a big batch
  // takes noticeably longer than the old "just write some JSON" version.
  // Disable + relabel the button for the duration so it doesn't read as hung.
  const applyBtn = document.getElementById('applyBulkProxyBtn');
  const originalLabel = applyBtn.textContent;
  applyBtn.disabled = true;
  applyBtn.textContent = `Applying & resyncing locale… (${sendIds.length} profile${sendIds.length === 1 ? '' : 's'})`;

  try {
    const res = await fetch('/api/profiles/bulk-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: sendIds, proxies: sendLines }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not update proxies');

    // localeSynced/localeFailures only exist on servers that have the
    // auto-resync fix -- guard with typeof so this still degrades cleanly
    // against an older backend that only ever returns { updated }.
    let message = `Updated proxy on ${data.updated} profile(s)`;
    if (typeof data.localeSynced === 'number') {
      message += ` — locale/timezone resynced on ${data.localeSynced}`;
      if (data.localeFailures && data.localeFailures.length) {
        message += `, ${data.localeFailures.length} kept their previous locale/timezone (location check failed)`;
        console.warn('Locale resync failures:', data.localeFailures);
      }
    }
    showToast(message);
    closeBulkProxyPanel();
    loadProfiles();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    applyBtn.disabled = false;
    applyBtn.textContent = originalLabel;
  }
});

// -------------------------------------------------------------------
// Proxy cho Telegram Portable -- các profile đang chọn (đúng thứ tự trên Home), mỗi hàng = Portable gắn với profile đó.
// Dán nhiều dòng vào 1 ô -> rải xuống các hàng dưới (như dán cột trong Excel). Save -> POST /api/profiles/bulk-tg-proxy:
// server lưu proxy vào profile (làm "proxy đúng" cho lần kiểm tra trước mọi thao tác với Portable) rồi ghi vào config Telegram.
// -------------------------------------------------------------------
const bulkTgProxyPanel = document.getElementById('bulkTgProxyPanel');
const tgpRows = document.getElementById('tgpRows');
const tgpSummary = document.getElementById('tgpSummary');
const saveBulkTgProxyBtn = document.getElementById('saveBulkTgProxyBtn');
let tgpData = null;

function tgpInputs() { return [...tgpRows.querySelectorAll('.tgp-input')]; }
function tgpRenderRows() {
  const srcLabel = { manual: 'đã dán', brave: 'theo proxy Brave', off: 'tắt', none: 'chưa có', bad: 'lỗi' };
  tgpRows.innerHTML = tgpData.rows.map((r, i) => {
    const bad = r.error || !r.exists || r.dup;
    const why = r.error || (!r.dir ? 'chưa gắn Portable' : !r.exists ? 'không thấy Portable' : r.dup ? 'trùng Portable với profile khác' : '');
    const state = r.match === true ? '<span class="tgp-ok" title="Đúng config">✓</span>' : r.match === false ? '<span class="tgp-bad" title="Lệch với config">≠</span>' : '';
    return `<tr class="${bad ? 'is-bad' : ''}" data-i="${i}">
      <td class="tgp-idx">${i + 1}</td>
      <td class="tgp-name" title="${escHtml(r.name)}">${escHtml(r.name || r.id)}</td>
      <td class="tgp-folder" title="${escHtml(r.dir)}">${escHtml(r.folder || '-')}${why ? `<div class="tgp-why">⚠ ${escHtml(why)}</div>` : ''}</td>
      <td class="tgp-current">${state} ${escHtml(r.current || '-')}<div class="tgp-src">config: ${escHtml(srcLabel[r.source] || '-')}${r.expected && r.source !== 'none' ? ` -- ${escHtml(r.expected)}` : ''}</div></td>
      <td><input type="text" class="tgp-input" spellcheck="false" placeholder="host:port:user:pass" value="${escHtml(r.line || '')}" data-orig="${escHtml(r.line || '')}" ${bad ? 'disabled' : ''}></td>
      <td class="tgp-result"></td>
    </tr>`;
  }).join('');
  tgpInputs().forEach((inp, i) => {
    inp.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      const lines = text.replace(/\r/g, '').split('\n');
      while (lines.length > 1 && lines[lines.length - 1].trim() === '') lines.pop();
      if (lines.length < 2) return; // 1 dòng -> dán bình thường
      e.preventDefault();
      const all = tgpInputs();
      let row = i, extra = 0;
      for (const line of lines) {
        while (row < all.length && all[row].disabled) row++; // hàng lỗi bị khoá -> bỏ qua, dán tiếp xuống hàng sau
        if (row >= all.length) { extra++; continue; }
        all[row].value = line.trim(); row++;
      }
      if (extra) showToast(`Dán thừa ${extra} dòng so với số hàng còn lại -- các dòng đó KHÔNG được dùng`, true);
    });
  });
}
async function openBulkTgProxyPanel() {
  if (selectedIds.size === 0) return;
  closeAllPanelsInstantly(bulkTgProxyPanel);
  const ids = lastProfiles.filter((p) => selectedIds.has(p.id)).map((p) => p.id); // thứ tự trên Home
  tgpRows.innerHTML = '<tr><td colspan="6" class="muted">Đang đọc proxy của các Portable…</td></tr>';
  tgpSummary.textContent = '';
  overlay.hidden = false;
  bulkTgProxyPanel.hidden = false;
  requestAnimationFrame(() => bulkTgProxyPanel.classList.add('is-open'));
  try {
    const res = await fetch('/api/tg-proxy/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
    tgpData = await res.json();
    if (!res.ok) throw new Error(tgpData.error || 'Không đọc được');
    const usable = tgpData.rows.filter((r) => !r.error && r.exists && !r.dup).length;
    tgpSummary.textContent = `Thư mục ${tgpData.root} có ${tgpData.portableCount} Telegram Portable (${tgpData.portableFolders.join(', ') || '-'}). Đang chọn ${tgpData.rows.length} profile -- ${usable} hàng đổi được.`;
    tgpRenderRows();
    const first = tgpInputs().find((x) => !x.disabled);
    if (first) first.focus();
  } catch (err) { tgpRows.innerHTML = `<tr><td colspan="6" class="tgp-bad">${escHtml(err.message)}</td></tr>`; }
}
function closeBulkTgProxyPanel() {
  bulkTgProxyPanel.classList.remove('is-open');
  setTimeout(() => { overlay.hidden = true; bulkTgProxyPanel.hidden = true; }, 220);
}
bulkTgProxyBtn.addEventListener('click', openBulkTgProxyPanel);
document.getElementById('closeBulkTgProxyBtn').addEventListener('click', closeBulkTgProxyPanel);
saveBulkTgProxyBtn.addEventListener('click', async () => {
  if (!tgpData) return;
  const inputs = tgpInputs();
  // Ô đã điền sẵn proxy đang dùng -- chỉ gửi ô bị SỬA (khác giá trị điền sẵn). Ô để nguyên không gửi -> giữ đúng chế độ cũ
  // (VD đang "theo proxy Brave" thì vẫn theo Brave, không bị chốt cứng thành proxy tay).
  const items = tgpData.rows.map((r, i) => {
    const inp = inputs[i];
    const v = inp && !inp.disabled ? inp.value.trim() : '';
    return { id: r.id, line: v && v !== (inp.dataset.orig || '').trim() ? v : '' };
  }).filter((x) => x.line);
  if (!items.length) { showToast('Chưa sửa ô proxy nào -- tất cả vẫn như cũ', true); return; }
  saveBulkTgProxyBtn.disabled = true;
  const label = saveBulkTgProxyBtn.textContent;
  saveBulkTgProxyBtn.textContent = `Đang đổi proxy ${items.length} Portable…`;
  try {
    const res = await fetch('/api/profiles/bulk-tg-proxy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không lưu được');
    let ok = 0, bad = 0;
    for (const r of data.results) {
      const i = tgpData.rows.findIndex((x) => x.id === r.id);
      const cell = tgpRows.querySelector(`tr[data-i="${i}"] .tgp-result`);
      if (!cell || r.skipped) continue;
      if (r.ok) { ok++; if (inputs[i]) inputs[i].dataset.orig = inputs[i].value.trim(); cell.innerHTML = `<span class="tgp-ok">✓</span> ${r.changed ? (r.reopened ? 'đã đổi, đã mở lại' : 'đã đổi') : 'đã đúng sẵn'}`; }
      else { bad++; cell.innerHTML = `<span class="tgp-bad">✗ ${escHtml(r.error)}</span>`; }
    }
    showToast(`Tele proxy: ${ok} Portable xong${bad ? `, ${bad} lỗi (xem cột Kết quả)` : ''}`, bad > 0);
  } catch (err) { showToast(err.message, true); }
  finally { saveBulkTgProxyBtn.disabled = false; saveBulkTgProxyBtn.textContent = label; }
});

// -------------------------------------------------------------------
// Đổi tên hàng loạt -- các profile đang chọn (kéo chuột / tick) xếp A-Z theo tên hiện tại (so số tự nhiên: P-2 trước P-10), dòng thứ i
// trong ô nhập là tên mới của profile thứ i. Dòng trống = giữ tên cũ. Xem trước tên mới ngay khi gõ. Xem POST /api/profiles/bulk-rename.
// -------------------------------------------------------------------
const bulkRenamePanel = document.getElementById('bulkRenamePanel');
const renameTargetList = document.getElementById('renameTargetList');
const renameSummary = document.getElementById('renameSummary');
const bulkRenameTextarea = document.getElementById('bulkRenameTextarea');
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let renameTargets = [];

function renderRenamePreview() {
  const lines = bulkRenameTextarea.value.split('\n').map((l) => l.trim());
  while (lines.length && lines[lines.length - 1] === '' && lines.length > renameTargets.length) lines.pop();
  renameTargetList.innerHTML = renameTargets.map((p, i) => {
    const next = lines[i] || '';
    const label = next && next !== p.name ? `→ ${escHtml(next)}` : '(giữ tên)';
    return `<div class="proxy-target-row"><span class="proxy-target-index">${i + 1}.</span><span class="proxy-target-name">${escHtml(p.name)}</span><span class="rename-new${next && next !== p.name ? '' : ' is-same'}">${label}</span></div>`;
  }).join('');
  const filled = lines.filter(Boolean).length, extra = Math.max(0, lines.length - renameTargets.length);
  const names = renameTargets.map((p, i) => (lines[i] || p.name).toLowerCase()), dup = names.find((n, i) => names.indexOf(n) !== i);
  renameSummary.textContent = `${renameTargets.length} profile, đã nhập ${filled} tên` + (extra ? ` -- thừa ${extra} dòng (bỏ qua)` : '') + (dup ? ` -- trùng tên "${dup}"` : '');
  renameSummary.classList.toggle('is-warning', Boolean(extra || dup));
}

function openBulkRenamePanel() {
  if (selectedIds.size === 0) return;
  closeAllPanelsInstantly(bulkRenamePanel);
  renameTargets = lastProfiles.filter((p) => selectedIds.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  bulkRenameTextarea.value = '';
  renderRenamePreview();
  overlay.hidden = false;
  bulkRenamePanel.hidden = false;
  requestAnimationFrame(() => bulkRenamePanel.classList.add('is-open'));
  setTimeout(() => bulkRenameTextarea.focus(), 230);
}

function closeBulkRenamePanel() {
  if (bulkRenamePanel.hidden) return;
  bulkRenamePanel.classList.remove('is-open');
  setTimeout(() => { overlay.hidden = true; bulkRenamePanel.hidden = true; }, 220);
}

bulkRenameBtn.addEventListener('click', openBulkRenamePanel);
document.getElementById('closeBulkRenameBtn').addEventListener('click', closeBulkRenamePanel);
bulkRenameTextarea.addEventListener('input', renderRenamePreview);

document.getElementById('applyBulkRenameBtn').addEventListener('click', async () => {
  const lines = bulkRenameTextarea.value.split('\n').map((l) => l.trim());
  try {
    const res = await fetch('/api/profiles/bulk-rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: renameTargets.map((p) => p.id), names: renameTargets.map((p, i) => lines[i] || '') }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Đổi tên không thành công');
    showToast(`Đã đổi tên ${data.renamed} profile`);
    closeBulkRenamePanel();
    loadProfiles();
  } catch (err) {
    showToast(err.message, true);
  }
});

// -------------------------------------------------------------------
// Xoá acc Suspended -- đọc snapshot Excel (import ở trang editor), dòng có cột M = "Suspended" -> profile cùng tên theo cột khớp đã chọn.
// Hiện danh sách để bạn xem trước, bấm Xoá còn hỏi xác nhận lần nữa rồi mới gọi /api/profiles/bulk-delete (giống "Delete selected").
// Cột khớp mặc định = cột bạn chọn gần nhất ở editor (lưu localStorage 'excelMatchColumn'), không có thì đoán theo tiêu đề "name".
// -------------------------------------------------------------------
const suspendedPanel = document.getElementById('suspendedPanel');
const suspendedMatchColumn = document.getElementById('suspendedMatchColumn');
const suspendedSummary = document.getElementById('suspendedSummary');
const suspendedList = document.getElementById('suspendedList');
const deleteSuspendedBtn = document.getElementById('deleteSuspendedBtn');
let suspendedMatches = [];

async function loadSuspended() {
  suspendedMatches = [];
  deleteSuspendedBtn.disabled = true;
  try { localStorage.setItem('excelMatchColumn', suspendedMatchColumn.value); } catch (e) {}
  const res = await fetch(`/api/profiles/suspended?column=${encodeURIComponent(suspendedMatchColumn.value)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không đọc được danh sách Suspended');
  suspendedMatches = data.matches;
  const running = data.matches.filter((m) => m.running).length;
  suspendedSummary.textContent = `${data.matches.length + data.unmatched.length} dòng Suspended trong Excel -- khớp ${data.matches.length} profile` +
    (data.unmatched.length ? `, ${data.unmatched.length} dòng không có profile nào cùng tên` : '') + (running ? ` (${running} profile đang mở, sẽ bị đóng)` : '');
  suspendedSummary.classList.toggle('is-warning', data.unmatched.length > 0);
  suspendedList.innerHTML = data.matches.map((m, i) => `<div class="proxy-target-row is-unmatched"><span class="proxy-target-index">${i + 1}.</span><span class="proxy-target-name">${escHtml(m.name)}</span><span class="proxy-target-current">dòng ${m.excelRow}${m.running ? ' · đang mở' : ''}</span></div>`).join('') +
    data.unmatched.map((u) => `<div class="proxy-target-row"><span class="proxy-target-index">–</span><span class="proxy-target-name">${escHtml(u.value || '(trống)')}</span><span class="proxy-target-current">dòng ${u.excelRow} · không có profile</span></div>`).join('');
  deleteSuspendedBtn.disabled = data.matches.length === 0;
  deleteSuspendedBtn.textContent = data.matches.length ? `Xoá ${data.matches.length} profile` : 'Xoá';
}

async function openSuspendedPanel() {
  closeAllPanelsInstantly(suspendedPanel);
  overlay.hidden = false;
  suspendedPanel.hidden = false;
  requestAnimationFrame(() => suspendedPanel.classList.add('is-open'));
  suspendedSummary.textContent = 'Đang đọc file Excel...';
  suspendedList.innerHTML = '';
  try {
    const info = await fetch('/api/excel-snapshot/info').then((r) => r.json());
    if (!info.rowCount) { suspendedSummary.textContent = 'Chưa có file Excel nào được import -- import ở trang editor (nút Queue) trước.'; suspendedMatchColumn.innerHTML = ''; deleteSuspendedBtn.disabled = true; return; }
    const labels = info.headerLabels || {};
    suspendedMatchColumn.innerHTML = info.columns.map((l) => `<option value="${l}">${l}${labels[l] ? ` — ${escHtml(labels[l])}` : ''}</option>`).join('');
    let saved = null;
    try { saved = localStorage.getItem('excelMatchColumn'); } catch (e) {}
    const guess = info.columns.find((l) => /^profile ?name$|^name$|^profile$/i.test(labels[l] || ''));
    suspendedMatchColumn.value = (saved && info.columns.includes(saved)) ? saved : (guess || info.columns[0]);
    await loadSuspended();
  } catch (err) {
    suspendedSummary.textContent = err.message;
  }
}

function closeSuspendedPanel() {
  if (suspendedPanel.hidden) return;
  suspendedPanel.classList.remove('is-open');
  setTimeout(() => { overlay.hidden = true; suspendedPanel.hidden = true; }, 220);
}

document.getElementById('openSuspendedBtn').addEventListener('click', openSuspendedPanel);
document.getElementById('closeSuspendedBtn').addEventListener('click', closeSuspendedPanel);
suspendedMatchColumn.addEventListener('change', () => loadSuspended().catch((err) => { suspendedSummary.textContent = err.message; }));

deleteSuspendedBtn.addEventListener('click', async () => {
  const ids = suspendedMatches.map((m) => m.id);
  if (!ids.length) return;
  if (!confirm(`Xoá ${ids.length} profile có cột M = Suspended?\n\n${suspendedMatches.map((m) => m.name).join(', ')}\n\nXoá luôn thư mục dữ liệu (cookie, phiên đăng nhập) trên ổ đĩa, không hoàn tác được.`)) return;
  deleteSuspendedBtn.disabled = true;
  try {
    const res = await fetch('/api/profiles/bulk-delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Xoá không thành công');
    showToast(`Đã xoá ${data.deleted} profile Suspended`);
    ids.forEach((id) => selectedIds.delete(id));
    updateBulkToolbar();
    closeSuspendedPanel();
    loadProfiles();
  } catch (err) {
    showToast(err.message, true);
    deleteSuspendedBtn.disabled = false;
  }
});

// -------------------------------------------------------------------
// Import -- a JSON array of profile-ish objects, pasted or uploaded as
// a .json file. See POST /api/profiles/import (server.js) for exactly
// what each item accepts; this panel is deliberately just a thin
// textarea + file reader, no client-side validation beyond "is it
// JSON" -- the server is the one place that already knows the real
// field rules (buildProfileObject / normalizeFingerprint), and
// duplicating that here would just be two places that could drift.
// -------------------------------------------------------------------
const importPanel = document.getElementById('importPanel');
const importTextarea = document.getElementById('importTextarea');
const importFileInput = document.getElementById('importFileInput');

function openImportPanel() {
  closeAllPanelsInstantly(importPanel);
  importTextarea.value = '';
  importFileInput.value = '';
  overlay.hidden = false;
  importPanel.hidden = false;
  requestAnimationFrame(() => importPanel.classList.add('is-open'));
}

function closeImportPanel() {
  importPanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    importPanel.hidden = true;
  }, 220);
}

document.getElementById('openImportBtn').addEventListener('click', openImportPanel);
document.getElementById('closeImportBtn').addEventListener('click', closeImportPanel);

// A chosen file is the source of truth over whatever's in the textarea
// (matches the panel's own top-to-bottom order: file field, then "or
// paste JSON") -- read it into the textarea so there's one code path
// that actually submits, and so the user can see/edit what got loaded.
importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files[0];
  if (!file) return;
  importTextarea.value = await file.text();
});

document.getElementById('applyImportBtn').addEventListener('click', async () => {
  let items;
  try {
    items = JSON.parse(importTextarea.value);
  } catch (err) {
    showToast('Not valid JSON: ' + err.message, true);
    return;
  }
  if (!Array.isArray(items)) {
    showToast('Top level must be a JSON array of profile objects', true);
    return;
  }

  const submitBtn = document.getElementById('applyImportBtn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Importing\u2026';
  try {
    const res = await fetch('/api/profiles/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Import failed');

    const errorNote = data.errors.length ? `, ${data.errors.length} skipped` : '';
    showToast(`Imported ${data.created} profile(s)${errorNote}`, data.errors.length > 0 && data.created === 0);
    if (data.errors.length) console.warn('Import errors:', data.errors);
    closeImportPanel();
    loadProfiles();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Import';
  }
});

// -------------------------------------------------------------------
// Settings (gear icon, topbar) -- GET/POST /api/settings, backed by
// .env on the server (see writeEnvValues() there). Loads current
// values fresh every time the panel opens rather than caching them, so
// it can't show something stale after a manual .env edit outside the UI.
// -------------------------------------------------------------------
const settingsPanel = document.getElementById('settingsPanel');
const settingsDataDirInput = document.getElementById('settingsDataDir');
const settingsChromePathInput = document.getElementById('settingsChromePath');
const settingsAutoClearCacheInput = document.getElementById('settingsAutoClearCache');

async function openSettingsPanel() {
  closeAllPanelsInstantly(settingsPanel);
  overlay.hidden = false;
  settingsPanel.hidden = false;
  requestAnimationFrame(() => settingsPanel.classList.add('is-open'));

  try {
    const res = await fetch('/api/settings');
    const data = await res.json();
    settingsDataDirInput.value = data.dataDir || '';
    const mc = data.machineConfig || {}; // mục máy này ghi trong machines.json -> ô tương ứng khoá lại (sửa ở machines.json)
    settingsDataDirInput.disabled = !!mc.DATA_DIR; settingsDataDirInput.title = mc.DATA_DIR ? `Theo machines.json (${mc.DATA_DIR}) -- sửa trong machines.json` : '';
    settingsChromePathInput.disabled = !!mc.CHROME_PATH; settingsChromePathInput.title = mc.CHROME_PATH ? `Theo machines.json (${mc.CHROME_PATH}) -- sửa trong machines.json` : '';
    document.getElementById('settingsMachine').innerHTML = `Máy này: <strong>${String(data.machine || '?').replace(/[&<>"]/g, '')}</strong> &mdash; ${data.machineConfig ? (data.machineConfig.key === '*' ? 'không có mục riêng, đang dùng mục mặc định <code>"*"</code> trong <code>machines.json</code>' : 'đang dùng cấu hình của máy này trong <code>machines.json</code>') + ' (ưu tiên hơn <code>.env</code>; ô bị khoá = sửa trong machines.json)' : 'chưa có trong <code>machines.json</code> (thêm 1 mục tên này để pull về là tự đúng folder, không cần .env)'}`;
    settingsChromePathInput.value = data.chromePath || '';
    settingsAutoClearCacheInput.checked = Boolean(data.autoClearCacheAfterRun);
  } catch (err) {
    showToast('Could not load current settings: ' + err.message, true);
  }
}

function closeSettingsPanel() {
  settingsPanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    settingsPanel.hidden = true;
  }, 220);
}

document.getElementById('openSettingsBtn').addEventListener('click', openSettingsPanel);
document.getElementById('closeSettingsBtn').addEventListener('click', closeSettingsPanel);
document.getElementById('cancelSettingsBtn').addEventListener('click', closeSettingsPanel);

document.getElementById('saveSettingsBtn').addEventListener('click', async () => {
  const btn = document.getElementById('saveSettingsBtn');
  btn.disabled = true;
  btn.textContent = 'Saving\u2026';
  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ // ô đang do machines.json quyết định (khoá lại) thì không ghi vào .env
        ...(settingsDataDirInput.disabled ? {} : { dataDir: settingsDataDirInput.value.trim() }),
        ...(settingsChromePathInput.disabled ? {} : { chromePath: settingsChromePathInput.value.trim() }),
        autoClearCacheAfterRun: settingsAutoClearCacheInput.checked,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save settings');
    showToast('Saved to .env \u2014 restart the server (Ctrl+C, then npm start) to apply it');
    closeSettingsPanel();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save to .env';
  }
});

// -------------------------------------------------------------------
// Extensions (puzzle-piece icon, topbar) -- GET/POST /api/global-extensions.
// Unlike Settings above, this is stored in data/ (not .env) and is read
// FRESH by the server on every profile launch -- so saving here needs
// only that profile's NEXT launch, not a full server restart.
// -------------------------------------------------------------------
const extensionsPanel = document.getElementById('extensionsPanel');
const globalExtensionsInput = document.getElementById('globalExtensionsInput');
const randomExtensionsInput = document.getElementById('randomExtensionsInput');
const globalExtensionsReport = document.getElementById('globalExtensionsReport');
const randomExtensionsReport = document.getElementById('randomExtensionsReport');
const onDemandExtensionsInput = document.getElementById('onDemandExtensionsInput');
const onDemandExtensionsReport = document.getElementById('onDemandExtensionsReport');

// Nhãn lộ / vô hình / lỗi sau từng dòng extension (kết quả kiểm tra manifest từ server -- extensions.js)
const EXT_BADGE = { probe: ['🔴', 'dò được theo ID', 'is-probe'], inject: ['🟠', 'chèn script / sửa trang', 'is-inject'], hidden: ['🟢', 'vô hình', 'is-hidden'] };
function renderExtReport(el, paths, info, isRandom) {
  el.innerHTML = paths.map((p) => {
    const i = info[p];
    if (!i) return '';
    const [icon, label, cls] = i.ok ? EXT_BADGE[i.exposure] : ['⛔', 'lỗi -- không nạp', 'is-error'];
    const title = i.ok ? `${escHtml(i.name)} <span class="ext-ver">${escHtml(i.version)}</span>` : escHtml(p);
    const meta = i.ok ? [i.id ? `ID ${i.id}` : 'không có ID store', ...(isRandom && i.profiles != null ? [`đang chia cho ${i.profiles} profile`] : [])] : [];
    const notes = [...(i.traces || []).map((t) => `<li>${escHtml(t)}</li>`), ...(i.warnings || []).map((t) => `<li class="is-warn">⚠ ${escHtml(t)}</li>`), ...(i.errors || []).map((t) => `<li class="is-err">${escHtml(t)}</li>`)];
    return `<div class="ext-item ${cls}"><div class="ext-head"><span class="ext-badge">${icon} ${label}</span><span class="ext-name">${title}</span></div>${meta.length ? `<div class="ext-meta">${escHtml(meta.join(' · '))}</div>` : ''}${notes.length ? `<ul>${notes.join('')}</ul>` : ''}</div>`;
  }).join('');
}
const splitPaths = (v) => v.split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean);
let extInspectTimer = null;
function scheduleExtInspect() {
  clearTimeout(extInspectTimer);
  extInspectTimer = setTimeout(async () => {
    const g = splitPaths(globalExtensionsInput.value);
    const r = splitPaths(randomExtensionsInput.value);
    const o = splitPaths(onDemandExtensionsInput.value);
    try {
      const res = await fetch('/api/extensions/inspect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths: [...g, ...r, ...o] }) });
      const { info } = await res.json();
      renderExtReport(onDemandExtensionsReport, o, onDemandInfo(info), false);
      renderExtReport(globalExtensionsReport, g, info, false);
      renderExtReport(randomExtensionsReport, r, Object.fromEntries(Object.entries(info).map(([k, v]) => [k, { ...v, profiles: lastExtState && lastExtState.info[k] ? lastExtState.info[k].profiles : null }])), true);
    } catch { /* bỏ qua, lần gõ sau thử lại */ }
  }, 500);
}
let lastExtState = null;
// Mục "bật khi cần": ngày thường TẮT nên web không thấy -> đổi nhãn cho đúng, giữ lý do lộ khi BẬT để biết
function onDemandInfo(info) {
  return Object.fromEntries(Object.entries(info).map(([k, v]) => [k, v.ok ? { ...v, exposure: 'hidden', traces: ['ngày thường TẮT -- web không thấy', ...v.traces.map((t) => 'khi BẬT: ' + t)], warnings: v.warnings.filter((w) => !/captcha/.test(w)).concat(v.id ? [] : ['không có "key" -- không biết ID để tắt, sẽ bị bỏ qua']) } : v]));
}
function applyExtState(data) {
  lastExtState = data;
  globalExtensionsInput.value = (data.extensionPaths || []).join('\n');
  randomExtensionsInput.value = (data.randomExtensionPaths || []).join('\n');
  onDemandExtensionsInput.value = (data.onDemandExtensionPaths || []).join('\n');
  renderExtReport(onDemandExtensionsReport, data.onDemandExtensionPaths || [], onDemandInfo(data.info || {}), false);
  renderExtReport(globalExtensionsReport, data.extensionPaths || [], data.info || {}, false);
  renderExtReport(randomExtensionsReport, data.randomExtensionPaths || [], data.info || {}, true);
}
globalExtensionsInput.addEventListener('input', scheduleExtInspect);
randomExtensionsInput.addEventListener('input', scheduleExtInspect);
onDemandExtensionsInput.addEventListener('input', scheduleExtInspect);

async function openExtensionsPanel() {
  closeAllPanelsInstantly(extensionsPanel);
  overlay.hidden = false;
  extensionsPanel.hidden = false;
  requestAnimationFrame(() => extensionsPanel.classList.add('is-open'));

  try {
    const res = await fetch('/api/global-extensions');
    applyExtState(await res.json());
  } catch (err) {
    showToast('Could not load current extensions: ' + err.message, true);
  }
}

function closeExtensionsPanel() {
  extensionsPanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    extensionsPanel.hidden = true;
  }, 220);
}

document.getElementById('openExtensionsBtn').addEventListener('click', openExtensionsPanel);
document.getElementById('closeExtensionsBtn').addEventListener('click', closeExtensionsPanel);
document.getElementById('cancelExtensionsBtn').addEventListener('click', closeExtensionsPanel);

document.getElementById('saveExtensionsBtn').addEventListener('click', async () => {
  const btn = document.getElementById('saveExtensionsBtn');
  btn.disabled = true;
  btn.textContent = 'Saving\u2026';
  try {
    const res = await fetch('/api/global-extensions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extensionPaths: globalExtensionsInput.value, randomExtensionPaths: randomExtensionsInput.value, onDemandExtensionPaths: onDemandExtensionsInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save extensions');
    applyExtState(data);
    const bad = [...data.extensionPaths, ...data.randomExtensionPaths, ...data.onDemandExtensionPaths].filter((p) => data.info[p] && !data.info[p].ok).length;
    showToast(`Đã lưu -- ${data.extensionPaths.length} chung, ${data.randomExtensionPaths.length} ngẫu nhiên, ${data.onDemandExtensionPaths.length} bật khi cần${bad ? `, ${bad} dòng LỖI sẽ bị bỏ qua` : ''}. Có hiệu lực ở lần mở profile tiếp theo.`, bad > 0);
    if (!bad) closeExtensionsPanel();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save';
  }
});

// -------------------------------------------------------------------
// Proxy list (nút "Proxy list" trên topbar) -- GET/POST /api/proxy-pool,
// cùng kiểu với panel Extensions ở trên. Mở panel là tải nội dung đang lưu
// (DATA_DIR/proxy-pool.json); Save mới ghi. Có dòng sai thì panel KHÔNG
// đóng, hiện rõ dòng nào bị bỏ qua để sửa tiếp.
// -------------------------------------------------------------------
const proxyPoolPanel = document.getElementById('proxyPoolPanel');
const proxyPoolPanelInput = document.getElementById('proxyPoolPanelInput');
const proxyPoolPanelStatus = document.getElementById('proxyPoolPanelStatus');

function showProxyPoolPanelStatus(data, saved) {
  const head = data.count > 0
    ? `${saved ? 'Đã lưu. ' : 'Hiện có '}${data.count} proxy -- profile chạy bằng Run được gán proxy ít người dùng nhất.`
    : `${saved ? 'Đã lưu. ' : ''}Danh sách trống -- mỗi profile dùng proxy riêng như cũ (set tay).`;
  proxyPoolPanelStatus.textContent = [head, ...(data.warnings || [])].join('\n');
  proxyPoolPanelStatus.style.whiteSpace = 'pre-line';
  proxyPoolPanelStatus.classList.toggle('is-warning', (data.warnings || []).length > 0);
}

async function openProxyPoolPanel() {
  closeAllPanelsInstantly(proxyPoolPanel);
  overlay.hidden = false;
  proxyPoolPanel.hidden = false;
  requestAnimationFrame(() => proxyPoolPanel.classList.add('is-open'));
  proxyPoolPanelStatus.textContent = 'Đang tải…';
  try {
    const res = await fetch('/api/proxy-pool');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    proxyPoolPanelInput.value = data.text || '';
    showProxyPoolPanelStatus(data, false);
  } catch (err) {
    proxyPoolPanelStatus.textContent = 'Không tải được danh sách proxy: ' + err.message;
    showToast('Could not load proxy list: ' + err.message, true);
  }
}

function closeProxyPoolPanel() {
  proxyPoolPanel.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    proxyPoolPanel.hidden = true;
  }, 220);
}

document.getElementById('openProxyPoolBtn').addEventListener('click', openProxyPoolPanel);
document.getElementById('closeProxyPoolBtn').addEventListener('click', closeProxyPoolPanel);
document.getElementById('cancelProxyPoolBtn').addEventListener('click', closeProxyPoolPanel);
overlay.addEventListener('click', () => { if (!proxyPoolPanel.hidden) closeProxyPoolPanel(); });

document.getElementById('saveProxyPoolBtn').addEventListener('click', async () => {
  const btn = document.getElementById('saveProxyPoolBtn');
  btn.disabled = true;
  btn.textContent = 'Saving…';
  try {
    const res = await fetch('/api/proxy-pool', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: proxyPoolPanelInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save proxy list');
    showProxyPoolPanelStatus(data, true);
    const warnings = data.warnings || [];
    if (warnings.length) {
      showToast(`Đã lưu ${data.count} proxy -- có ${warnings.length} cảnh báo, xem trong panel`, true); // giữ panel mở để thấy dòng nào có vấn đề
    } else {
      showToast(data.count ? `Saved -- ${data.count} proxy` : 'Saved -- danh sách trống, mỗi profile dùng proxy riêng');
      closeProxyPoolPanel();
    }
  } catch (err) {
    proxyPoolPanelStatus.textContent = 'Lưu lỗi: ' + err.message;
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save';
  }
});

// -------------------------------------------------------------------
// Sort A-Z toggle -- purely a display-order preference (re-renders
// from the already-fetched lastProfiles, no request needed), so it
// takes effect instantly and survives the next poll too.
// -------------------------------------------------------------------
sortAlphaBtn.addEventListener('click', () => {
  sortAlphabetically = !sortAlphabetically;
  sortAlphaBtn.classList.toggle('is-active', sortAlphabetically);
  sortAlphaBtn.textContent = sortAlphabetically ? 'Sorted A-Z' : 'Sort A-Z';
  renderProfiles(lastProfiles);
});

// -------------------------------------------------------------------
// Search by name -- gõ (ví dụ "001") rồi nhấn Enter mới lọc, không lọc
// ngay khi đang gõ. Lọc theo substring, không phân biệt hoa/thường.
// Giống Sort A-Z, đây cũng chỉ là re-render từ lastProfiles, không gọi
// API lại.
// -------------------------------------------------------------------
searchInput.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  searchQuery = searchInput.value.trim().toLowerCase();
  renderProfiles(lastProfiles);
});

// -------------------------------------------------------------------
// Poll every few seconds so running/stopped status stays fresh even
// if a window was closed manually by the user instead of via the UI,
// and so the queue's progress is visible without re-opening the panel.
// -------------------------------------------------------------------
loadProfiles();
initChromeVersionBanner();
setInterval(loadProfiles, 4000);