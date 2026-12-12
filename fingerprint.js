const os = require('os');

// Tiny public-domain seeded PRNG (mulberry32). Deterministic: same seed
// in -> same sequence out, every time. No dependency worth adding for 8 lines.
function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStringToInt(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  }
  return h;
}

function extractMajorVersionFromUA(ua) {
  const match = String(ua || '').match(/Chrome\/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

const GENERIC_WEBGL_EXTENSIONS = [
  'ANGLE_instanced_arrays', 'EXT_blend_minmax', 'EXT_color_buffer_half_float',
  'EXT_disjoint_timer_query', 'EXT_float_blend', 'EXT_frag_depth',
  'EXT_shader_texture_lod', 'EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc',
  'EXT_texture_filter_anisotropic', 'EXT_sRGB', 'KHR_parallel_shader_compile',
  'OES_element_index_uint', 'OES_fbo_render_mipmap', 'OES_standard_derivatives',
  'OES_texture_float', 'OES_texture_float_linear', 'OES_texture_half_float',
  'OES_texture_half_float_linear', 'OES_vertex_array_object', 'WEBGL_color_buffer_float',
  'WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb',
  'WEBGL_debug_renderer_info', 'WEBGL_debug_shaders', 'WEBGL_depth_texture',
  'WEBGL_draw_buffers', 'WEBGL_lose_context', 'WEBGL_multi_draw',
];

const STANDARD_SCREEN_RESOLUTIONS = [
  { width: 1366, height: 768, platforms: ['win32', 'linux'] },
  { width: 1440, height: 900, platforms: ['darwin'] },
  { width: 1536, height: 864, platforms: ['win32'] },
  { width: 1600, height: 900, platforms: ['win32', 'linux'] },
  { width: 1920, height: 1080, platforms: ['win32', 'linux'] },
  { width: 1920, height: 1200, platforms: ['win32', 'linux'] },
  { width: 2560, height: 1080, platforms: ['win32', 'linux'] },
  { width: 2560, height: 1440, platforms: ['win32', 'linux'] },
  { width: 2560, height: 1600, platforms: ['darwin'] },
  { width: 3440, height: 1440, platforms: ['win32', 'linux'] },
  { width: 3840, height: 2160, platforms: ['win32', 'linux', 'darwin'] },
];

// ===================================================================
// MÔ HÌNH MÀN HÌNH (display) -- chọn 1 lần lúc tạo fingerprint, lưu trong fp.display, Launch dùng y nguyên.
// Trước đây DPR chọn độc lập, màn hình chọn SAU theo viewport gõ tay (chỉ cần to hơn viewport) và lấy độ phân giải VẬT LÝ làm luôn kích thước
// CSS -> ra những tổ hợp không tồn tại (VD 3440x1440 CSS @ DPR 2 = màn 6880x2880), cửa sổ cao hơn màn hình, không chừa taskbar.
// Giờ đi đúng thứ tự như 1 máy thật:
//   loại máy (PC / laptop, theo GPU mà trang web THẤY) -> màn vật lý (tỉ lệ theo thống kê thực tế) -> mức Scale Windows hợp với màn đó (DPR)
//   -> kích thước CSS = vật lý / DPR -> taskbar -> vùng còn lại (avail) -> cửa sổ trình duyệt (kích thước + vị trí) nằm GỌN trong avail.
// Giới hạn cứng: kích thước CSS KHÔNG vượt màn hình THẬT của máy chạy (mặc định 1920x1080, đổi bằng .env FP_MAX_SCREEN=2560x1440). Đã đo
// 06/12/2026 trên Brave thật: khai màn to hơn màn thật thì Windows co cửa sổ thật lại -> outerWidth/outerHeight NHỎ HƠN innerWidth/innerHeight
// (VD inner 2544x1301 nhưng outer 1940x1100) -- lộ ngay. Tổ hợp nào không vừa thì bị loại trước khi chọn, không co kéo cho vừa.
// ===================================================================

// Khung cửa sổ Brave do Playwright mở (Windows): outer = inner + 16 (viền trái/phải) x + 134 (thanh tab + thanh địa chỉ + viền). Đo 06/12/2026
// trên Brave 1.102 (cả DPR 1 lẫn 1.25 đều đúng 16 / 134). Là khung THẬT của máy chạy, không phụ thuộc fingerprint.
const WINDOW_FRAME = { w: 16, h: 134 };

function maxHostScreen() {
  const m = /^(\d{3,5})\s*[x×]\s*(\d{3,5})$/i.exec(String(process.env.FP_MAX_SCREEN || '').trim());
  return m ? { width: +m[1], height: +m[2] } : { width: 1920, height: 1080 };
}

// Màn hình VẬT LÝ hay gặp + mức Scale Windows người dùng thật để (DPR). Trọng số theo Steam Hardware Survey / StatCounter 2024-2025: PC đa số
// 1920x1080 @100%, 2560x1440 tăng dần; laptop 1920x1080 đa số để 125% (Windows tự đề xuất) -- vì vậy 1536x864 là kích thước CSS phổ biến
// thứ 2 trên StatCounter; laptop rẻ / đời cũ 1366x768 @100%. Màn 4K hầu như không ai để 100% (chữ quá nhỏ) nên không có DPR 1.
const DISPLAY_CATALOG = {
  desktop: [
    { w: 1920, h: 1080, weight: 55, dpr: [[1, 93], [1.25, 7]] },
    { w: 2560, h: 1440, weight: 18, dpr: [[1, 80], [1.25, 12], [1.5, 8]], hi: true },
    { w: 1366, h: 768, weight: 5, dpr: [[1, 100]], lo: true },
    { w: 1600, h: 900, weight: 5, dpr: [[1, 100]], lo: true },
    { w: 1440, h: 900, weight: 3, dpr: [[1, 100]], lo: true },
    { w: 1680, h: 1050, weight: 3, dpr: [[1, 100]], lo: true },
    { w: 1920, h: 1200, weight: 3, dpr: [[1, 90], [1.25, 10]] },
    { w: 3840, h: 2160, weight: 5, dpr: [[1.5, 50], [2, 35], [1.25, 15]], hi: true },
    { w: 2560, h: 1080, weight: 2, dpr: [[1, 100]], hi: true },
    { w: 3440, h: 1440, weight: 2, dpr: [[1, 100]], hi: true },
  ],
  laptop: [
    { w: 1920, h: 1080, weight: 52, dpr: [[1.25, 50], [1, 28], [1.5, 22]] },
    { w: 1366, h: 768, weight: 16, dpr: [[1, 100]], lo: true },
    { w: 1920, h: 1200, weight: 10, dpr: [[1.25, 45], [1.5, 40], [1, 15]] },
    { w: 1600, h: 900, weight: 4, dpr: [[1, 100]], lo: true },
    { w: 2560, h: 1600, weight: 6, dpr: [[2, 55], [1.5, 45]], hi: true },
    { w: 2880, h: 1800, weight: 4, dpr: [[2, 75], [1.5, 25]], hi: true },
    { w: 2560, h: 1440, weight: 4, dpr: [[1.5, 60], [1.25, 40]], hi: true },
  ],
  // Mac: màn Retina tích hợp (DPR 2, kích thước CSS = "looks like") hoặc màn rời
  mac: [
    { w: 2560, h: 1664, weight: 22, dpr: [[2, 100]] }, // MacBook Air 13" M2/M3 -> 1280x832... phổ biến nhất khi để mặc định
    { w: 2880, h: 1864, weight: 14, dpr: [[2, 100]] }, // MacBook Air 15" -> 1440x932
    { w: 3024, h: 1964, weight: 16, dpr: [[2, 100]] }, // MacBook Pro 14" -> 1512x982
    { w: 3456, h: 2234, weight: 8, dpr: [[2, 100]] }, // MacBook Pro 16" -> 1728x1117
    { w: 2560, h: 1600, weight: 14, dpr: [[2, 100]] }, // MacBook Air/Pro 13" đời trước -> 1280x800
    { w: 1920, h: 1080, weight: 14, dpr: [[1, 100]] }, // màn rời 1080p
    { w: 2560, h: 1440, weight: 12, dpr: [[1, 100]] }, // màn rời 1440p
  ],
};

// Taskbar / thanh hệ thống: số px CSS bị trừ khỏi chiều cao (screen.availHeight). Windows 11 = 48, Windows 10 = 40 (thanh ở đáy -- kiểu mặc
// định, ~95% người dùng); 1 số ít để tự ẩn = 0. Mac: thanh menu 25 + Dock (đa số để hiện ~70) . Linux GNOME: thanh trên 32.
const TASKBAR_OPTIONS = {
  win32: [[48, 55], [40, 42], [0, 3]],
  darwin: [[95, 70], [25, 30]],
  linux: [[32, 60], [27, 20], [0, 20]],
};

// Loại máy theo GPU mà trang web THẤY: GPU laptop (MX..., ghi "laptop") -> laptop; GPU tích hợp -> đa số laptop (70%) / còn lại PC văn phòng;
// GPU rời bản desktop -> PC. Mac -> 'mac'.
function deviceClassFor(gpu, hostPlatform, rand) {
  if (hostPlatform === 'darwin') return 'mac';
  const label = String(gpu && gpu.label || '');
  if (/laptop|\bMX\d{3}\b/i.test(label) || /Laptop GPU/i.test(String(gpu && gpu.webglRenderer || ''))) return 'laptop';
  const g = parseGpu(gpu && gpu.webglRenderer, label);
  if (g.integrated) return rand() < 0.7 ? 'laptop' : 'desktop';
  return 'desktop';
}

// Tạo bộ màn hình hoàn chỉnh. Trả về:
//   { device, physWidth, physHeight, dpr, width, height, taskbar, availWidth, availHeight, windowMode, winX, winY, viewportWidth, viewportHeight }
// width/height/avail*/winX/winY/viewport* đều là px CSS (đúng đơn vị JS trong trang thấy).
function buildDisplay(rand, gpu, hostPlatform, maxScreen) {
  const platform = hostPlatform || os.platform();
  const cap = maxScreen || maxHostScreen();
  const device = deviceClassFor(gpu, platform, rand);
  const tier = gpu ? parseGpu(gpu.webglRenderer, gpu.label).tier : 2;
  // GPU mạnh hay đi với màn to (1440p / 4K / ultrawide), GPU yếu / đời cũ hay đi với màn nhỏ -- chỉnh trọng số theo tầm GPU
  const tierBoost = (m) => (m.hi ? (tier >= 3 ? 2 : tier <= 1 ? 0.3 : 1) : m.lo ? (tier <= 1 ? 2.5 : tier >= 3 ? 0.4 : 1) : 1);

  // Mỗi cặp (màn vật lý, DPR) là 1 lựa chọn; bỏ cặp nào kích thước CSS vượt màn thật (xem đầu phần này)
  const combos = [];
  for (const m of DISPLAY_CATALOG[device] || DISPLAY_CATALOG.desktop) {
    for (const [dpr, w] of m.dpr) {
      const width = Math.round(m.w / dpr), height = Math.round(m.h / dpr);
      if (width > cap.width || height > cap.height) continue;
      combos.push({ m, dpr, width, height, weight: m.weight * tierBoost(m) * w });
    }
  }
  const pick = combos.length ? pickWeighted(rand, combos) : { m: { w: cap.width, h: cap.height }, dpr: 1, width: cap.width, height: cap.height };

  const taskbar = pickWeighted(rand, (TASKBAR_OPTIONS[platform] || TASKBAR_OPTIONS.win32).map(([value, weight]) => ({ value, weight }))).value;
  const availWidth = pick.width, availHeight = pick.height - taskbar;

  // Cửa sổ: đa số kéo gần kín vùng làm việc (60%), còn lại để cửa sổ vừa vừa. Luôn nằm GỌN trong avail (x + outer <= avail) -> không bao giờ
  // tràn khỏi màn hình như trước. Kích thước lẻ tuỳ ý (người thật kéo chuột), không làm tròn.
  const F = WINDOW_FRAME;
  let outerW, outerH, windowMode;
  if (rand() < 0.6) {
    windowMode = 'fill';
    outerW = availWidth - pickWeighted(rand, [{ value: 0, weight: 45 }, { value: 8, weight: 15 }, { value: 16, weight: 15 }, { value: 32, weight: 15 }, { value: 60, weight: 10 }]).value;
    outerH = availHeight - pickWeighted(rand, [{ value: 0, weight: 50 }, { value: 10, weight: 20 }, { value: 24, weight: 20 }, { value: 48, weight: 10 }]).value;
  } else {
    windowMode = 'windowed';
    outerW = Math.round(availWidth * (0.72 + rand() * 0.2));
    outerH = Math.round(availHeight * (0.8 + rand() * 0.17));
  }
  // Viewport tối thiểu vẫn dùng được (web X/Telegram không vỡ giao diện): 960 x 480
  outerW = Math.min(availWidth, Math.max(outerW, Math.min(availWidth, 960 + F.w)));
  outerH = Math.min(availHeight, Math.max(outerH, Math.min(availHeight, 480 + F.h)));
  const winX = Math.floor(rand() * (availWidth - outerW + 1));
  const winY = Math.floor(rand() * (availHeight - outerH + 1));

  return {
    device, physWidth: pick.m.w, physHeight: pick.m.h, dpr: pick.dpr,
    width: pick.width, height: pick.height, taskbar, availWidth, availHeight,
    windowMode, winX, winY, viewportWidth: outerW - F.w, viewportHeight: outerH - F.h,
  };
}

// Kiểm tra 1 display (VD nhập từ JSON) có tự mâu thuẫn không -- dùng khi normalize; sai thì sinh lại thay vì tin
function validDisplay(d) {
  const n = (v) => Number.isFinite(+v) && +v >= 0;
  if (!d || typeof d !== 'object' || !['width', 'height', 'dpr', 'availWidth', 'availHeight', 'winX', 'winY', 'viewportWidth', 'viewportHeight'].every((k) => n(d[k]))) return false;
  return d.availWidth <= d.width && d.availHeight <= d.height
    && d.winX + d.viewportWidth + WINDOW_FRAME.w <= d.availWidth && d.winY + d.viewportHeight + WINDOW_FRAME.h <= d.availHeight;
}

function screenForViewport(viewportWidth, viewportHeight, seed, hostPlatform) {
  const platform = hostPlatform || os.platform();
  const rand = mulberry32(hashStringToInt(String(seed)));
  const candidates = STANDARD_SCREEN_RESOLUTIONS.filter(
    (r) => r.width >= viewportWidth && r.height > viewportHeight && r.platforms.includes(platform)
  );
  if (!candidates.length) {
    return { width: viewportWidth, height: viewportHeight + 120 + Math.floor(rand() * 100) };
  }
  candidates.sort((a, b) => a.width * a.height - b.width * b.height);
  const weights = candidates.map((_, i) => candidates.length - i); // smaller = heavier weight
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

// -------------------------------------------------------------------
// KHO LINH KIỆN -- thay vì mỗi "preset" là 1 khối GPU+CPU+RAM+font dính
// chặt cứng nhắc (bản cũ chỉ có 10 khối, dễ trùng lặp ở quy mô lớn),
// tách thành các kho ĐỘC LẬP rồi ghép ngẫu nhiên lại. Vẫn giữ tính hợp
// lý (không ghép GPU tầm thấp với RAM 32GB) bằng cách mỗi GPU tự khai
// coreOptions/memoryOptions PHÙ HỢP với tầm của nó -- không có 1 kho
// CPU/RAM chung áp dụng mù cho mọi GPU.
//
// Với ~36 GPU (mỗi cái ~2 lựa chọn core, ~2 lựa chọn RAM) x ~3 mức độ
// nét màn hình x ~2-3 biến thể font -- ra được hàng NGHÌN tổ hợp khác
// nhau, thay vì chỉ 10 khối cố định như trước.
// -------------------------------------------------------------------
const GPU_POOL = [
  // ---------------- win32 -- tích hợp, đời cũ/tầm thấp ----------------
  // Mức shader 4_1 (Direct3D 10.1 -- máy rất cũ): GPU thật mức này mà khai GPU vs_5_0 là lệch, nên cần vài lựa chọn cùng mức (xem adaptGpuToHost)
  { hostPlatform: 'win32', label: 'Intel HD 3000 (tich hop, doi rat cu, laptop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 3000 (0x00000116) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 3 },
  { hostPlatform: 'win32', label: 'Intel HD 3000 (tich hop, doi rat cu, PC)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 3000 (0x00000112) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [4], memoryOptions: [4, 8], weight: 2 },
  { hostPlatform: 'win32', label: 'Intel HD 3000 (tich hop, doi rat cu, laptop GT2)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 3000 (0x00000126) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 3 },
  { hostPlatform: 'win32', label: 'Intel HD 2000 (tich hop, doi rat cu, PC)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics (0x00000102) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 2 },
  { hostPlatform: 'win32', label: 'NVIDIA GeForce 210 (roi, doi rat cu)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce 210 (0x00000A65) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [2, 4], memoryOptions: [4], weight: 2 },
  { hostPlatform: 'win32', label: 'NVIDIA GeForce GT 220 (roi, doi rat cu)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GT 220 (0x00000A20) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 2 },
  { hostPlatform: 'win32', label: 'NVIDIA GeForce GT 240 (roi, doi rat cu)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GT 240 (0x00000CA3) Direct3D11 vs_4_1 ps_4_1, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 2 },
  { hostPlatform: 'win32', label: 'Intel UHD 620 (tich hop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 10 },
  { hostPlatform: 'win32', label: 'Intel UHD 630 (tich hop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E92) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 9 },
  { hostPlatform: 'win32', label: 'Intel HD 520 (tich hop, doi cu)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 5 },
  { hostPlatform: 'win32', label: 'Intel HD 4600 (tich hop, doi rat cu)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 4600 (0x00000412) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 4 },
  { hostPlatform: 'win32', label: 'Intel HD 5500 (tich hop, doi cu)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 5500 (0x00001616) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 5 },
  { hostPlatform: 'win32', label: 'Intel UHD 610 (tich hop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 610 (0x00003185) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 5 },
  { hostPlatform: 'win32', label: 'Intel UHD 605 (tich hop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 605 (0x00004617) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 4 },
  { hostPlatform: 'win32', label: 'AMD Radeon Vega 8 (tich hop)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 6 },
  { hostPlatform: 'win32', label: 'AMD Radeon R5 Graphics (tich hop, doi cu)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) R5 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 4 },
  { hostPlatform: 'win32', label: 'AMD Radeon RX Vega 11 (tich hop)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) RX Vega 11 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 5 },
  // ---------------- win32 -- tích hợp, đời mới ----------------
  { hostPlatform: 'win32', label: 'Intel Iris Xe Graphics (tich hop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 8], memoryOptions: [8, 16], weight: 11 },
  { hostPlatform: 'win32', label: 'Intel UHD 730 (tich hop)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 730 (0x00004692) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 6 },
  { hostPlatform: 'win32', label: 'Intel Arc Graphics (tich hop, Core Ultra)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 4 },
  { hostPlatform: 'win32', label: 'AMD Radeon 780M (tich hop, doi moi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [16], weight: 5 },
  { hostPlatform: 'win32', label: 'AMD Radeon 660M (tich hop, doi moi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) 660M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 4 },
  { hostPlatform: 'win32', label: 'AMD Radeon 610M (tich hop, doi moi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) 610M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 4 },
  // ---------------- win32 -- rời NVIDIA, tầm thấp/phổ thông ----------------
  { hostPlatform: 'win32', label: 'NVIDIA GTX 950 (roi, doi cu)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 950 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8], weight: 3 },
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1050 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8], weight: 6 },
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1050 Ti (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 7 },
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1060 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 8], memoryOptions: [8, 16], weight: 8 },
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1650 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 8 },
  { hostPlatform: 'win32', label: 'NVIDIA MX150 (laptop, entry-level)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4], memoryOptions: [8], weight: 4 },
  { hostPlatform: 'win32', label: 'NVIDIA MX450 (laptop, entry-level)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 4 },
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1660 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 9 },
  // ---------------- win32 -- rời AMD, tầm thấp/phổ thông ----------------
  { hostPlatform: 'win32', label: 'AMD RX 470 (roi, doi cu)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) RX 470 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8], weight: 3 },
  { hostPlatform: 'win32', label: 'AMD RX 570 (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) RX 570 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 5 },
  { hostPlatform: 'win32', label: 'AMD RX 580 (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 6 },
  { hostPlatform: 'win32', label: 'AMD RX 5500 XT (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 5500 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 5 },
  { hostPlatform: 'win32', label: 'AMD RX 6500 XT (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 6500 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [16], weight: 5 },
  // ---------------- win32 -- rời, tầm trung ----------------
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1070 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1070 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [16], weight: 5 },
  { hostPlatform: 'win32', label: 'NVIDIA GTX 1080 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1080 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16], weight: 4 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 2060 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [16], weight: 8 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 2070 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 2070 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16], weight: 6 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 3050 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [16], weight: 7 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 3060 (roi)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16], weight: 11 },
  { hostPlatform: 'win32', label: 'AMD RX 5600 XT (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 5600 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [6, 8], memoryOptions: [16], weight: 5 },
  { hostPlatform: 'win32', label: 'AMD RX 5700 XT (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 5700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16], weight: 5 },
  { hostPlatform: 'win32', label: 'AMD RX 6600 (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16], weight: 6 },
  { hostPlatform: 'win32', label: 'AMD RX 6700 XT (roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 5 },
  // ---------------- win32 -- rời, tầm cao ----------------
  { hostPlatform: 'win32', label: 'NVIDIA RTX 2080 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 2080 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 3 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 3070 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 6 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 3080 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [12, 16], memoryOptions: [16, 32], weight: 4 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 3090 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3090 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [12, 16], memoryOptions: [32], weight: 2 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 4060 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 6 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 4060 Ti (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 5 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 4070 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 16], memoryOptions: [16, 32], weight: 5 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 4080 (roi, cao cap)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [12, 16], memoryOptions: [32], weight: 3 },
  { hostPlatform: 'win32', label: 'NVIDIA RTX 4090 (roi, cao cap nhat)', webglVendor: 'Google Inc. (NVIDIA)', webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [16, 24], memoryOptions: [32, 64], weight: 2 },
  { hostPlatform: 'win32', label: 'AMD RX 6800 XT (roi, cao cap)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [12, 16], memoryOptions: [32], weight: 3 },
  { hostPlatform: 'win32', label: 'AMD RX 6900 XT (roi, cao cap)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 6900 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [12, 16], memoryOptions: [32], weight: 2 },
  { hostPlatform: 'win32', label: 'AMD RX 7600 (roi, cao cap)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 7600 Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 5 },
  { hostPlatform: 'win32', label: 'AMD RX 7800 XT (roi, cao cap)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', coreOptions: [12, 16], memoryOptions: [32], weight: 3 },

  // ---------------- darwin -- Apple Silicon ----------------
  { hostPlatform: 'darwin', label: 'Apple M1', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M1, OpenGL 4.1)', coreOptions: [8], memoryOptions: [8, 16], weight: 20 },
  { hostPlatform: 'darwin', label: 'Apple M1 Pro', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M1 Pro, OpenGL 4.1)', coreOptions: [10], memoryOptions: [16, 32], weight: 10 },
  { hostPlatform: 'darwin', label: 'Apple M1 Max', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M1 Max, OpenGL 4.1)', coreOptions: [10], memoryOptions: [32, 64], weight: 5 },
  { hostPlatform: 'darwin', label: 'Apple M2', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M2, OpenGL 4.1)', coreOptions: [8], memoryOptions: [8, 16, 24], weight: 18 },
  { hostPlatform: 'darwin', label: 'Apple M2 Pro', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M2 Pro, OpenGL 4.1)', coreOptions: [12], memoryOptions: [16, 32], weight: 8 },
  { hostPlatform: 'darwin', label: 'Apple M2 Max', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M2 Max, OpenGL 4.1)', coreOptions: [12], memoryOptions: [32, 64], weight: 4 },
  { hostPlatform: 'darwin', label: 'Apple M3', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M3, OpenGL 4.1)', coreOptions: [8], memoryOptions: [8, 16, 24], weight: 15 },
  { hostPlatform: 'darwin', label: 'Apple M3 Pro', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M3 Pro, OpenGL 4.1)', coreOptions: [12], memoryOptions: [18, 36], weight: 6 },
  { hostPlatform: 'darwin', label: 'Apple M4', webglVendor: 'Google Inc. (Apple)', webglRenderer: 'ANGLE (Apple, Apple M4, OpenGL 4.1)', coreOptions: [10], memoryOptions: [16, 24], weight: 10 },
  // ---------------- darwin -- Mac Intel (doi cu hon) ----------------
  { hostPlatform: 'darwin', label: 'Intel HD 4000 (Mac Intel, doi rat cu)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) HD Graphics 4000, OpenGL 4.1)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 3 },
  { hostPlatform: 'darwin', label: 'Intel Iris Pro 5200 (Mac Intel)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) Iris(TM) Pro Graphics 5200, OpenGL 4.1)', coreOptions: [4], memoryOptions: [8, 16], weight: 4 },
  { hostPlatform: 'darwin', label: 'Intel UHD 630 (Mac Intel)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630, OpenGL 4.1)', coreOptions: [4, 8], memoryOptions: [8, 16], weight: 8 },
  { hostPlatform: 'darwin', label: 'Intel Iris Plus 655 (Mac Intel)', webglVendor: 'Google Inc. (Intel)', webglRenderer: 'ANGLE (Intel, Intel(R) Iris(R) Plus Graphics 655, OpenGL 4.1)', coreOptions: [4, 8], memoryOptions: [8, 16], weight: 6 },
  { hostPlatform: 'darwin', label: 'AMD Radeon Pro 560X (Mac Intel, roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon Pro 560X OpenGL Engine, OpenGL 4.1)', coreOptions: [4, 8], memoryOptions: [16], weight: 3 },
  { hostPlatform: 'darwin', label: 'AMD Radeon Pro 5300M (Mac Intel, roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon Pro 5300M OpenGL Engine, OpenGL 4.1)', coreOptions: [4, 8], memoryOptions: [16], weight: 3 },
  { hostPlatform: 'darwin', label: 'AMD Radeon Pro 5500M (Mac Intel, roi)', webglVendor: 'Google Inc. (AMD)', webglRenderer: 'ANGLE (AMD, AMD Radeon Pro 5500M OpenGL Engine, OpenGL 4.1)', coreOptions: [6, 8], memoryOptions: [16, 32], weight: 4 },

  // ---------------- linux -- Mesa (Intel/AMD dung driver mo) ----------------
  { hostPlatform: 'linux', label: 'Mesa Intel HD 4600', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa Intel(R) HD Graphics 4600 (HSW GT2), OpenGL 4.6)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 4 },
  { hostPlatform: 'linux', label: 'Mesa Intel UHD 620', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)', coreOptions: [2, 4], memoryOptions: [4, 8], weight: 12 },
  { hostPlatform: 'linux', label: 'Mesa Intel UHD 630', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa Intel(R) UHD Graphics 630 (CFL GT2), OpenGL 4.6)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 8 },
  { hostPlatform: 'linux', label: 'Mesa Intel Iris Xe', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa Intel(R) Xe Graphics (TGL GT2), OpenGL 4.6)', coreOptions: [4, 8], memoryOptions: [8, 16], weight: 8 },
  { hostPlatform: 'linux', label: 'Mesa Intel Arc Graphics', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa Intel(R) Arc(TM) Graphics (MTL), OpenGL 4.6)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 3 },
  { hostPlatform: 'linux', label: 'Mesa AMD RX 580', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa AMD Radeon RX 580 (radeonsi, polaris10, LLVM 15.0.7, DRM 3.49), OpenGL 4.6)', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 6 },
  { hostPlatform: 'linux', label: 'Mesa AMD RX 6600', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa AMD Radeon RX 6600 (radeonsi, navi23, LLVM 15.0.7, DRM 3.49), OpenGL 4.6)', coreOptions: [8, 12], memoryOptions: [16], weight: 5 },
  { hostPlatform: 'linux', label: 'Mesa AMD Vega 8', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa AMD Radeon(TM) Vega 8 Graphics (raven, LLVM 15.0.7, DRM 3.49), OpenGL 4.6)', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 5 },
  // ---------------- linux -- NVIDIA driver rieng (khong qua Mesa) ----------------
  { hostPlatform: 'linux', label: 'NVIDIA GTX 1660 (driver rieng)', webglVendor: 'NVIDIA Corporation', webglRenderer: 'NVIDIA GeForce GTX 1660/PCIe/SSE2', coreOptions: [6, 8], memoryOptions: [8, 16], weight: 6 },
  { hostPlatform: 'linux', label: 'NVIDIA RTX 3060 (driver rieng)', webglVendor: 'NVIDIA Corporation', webglRenderer: 'NVIDIA GeForce RTX 3060/PCIe/SSE2', coreOptions: [8, 12], memoryOptions: [16], weight: 6 },
  { hostPlatform: 'linux', label: 'NVIDIA GTX 1050 Ti (driver rieng)', webglVendor: 'NVIDIA Corporation', webglRenderer: 'NVIDIA GeForce GTX 1050 Ti/PCIe/SSE2', coreOptions: [4, 6], memoryOptions: [8, 16], weight: 4 },
  { hostPlatform: 'linux', label: 'NVIDIA RTX 4070 (driver rieng)', webglVendor: 'NVIDIA Corporation', webglRenderer: 'NVIDIA GeForce RTX 4070/PCIe/SSE2', coreOptions: [8, 16], memoryOptions: [16, 32], weight: 4 },
  { hostPlatform: 'linux', label: 'Mesa AMD RX 6700 XT', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa AMD Radeon RX 6700 XT (radeonsi, navi22, LLVM 15.0.7, DRM 3.49), OpenGL 4.6)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 4 },
  { hostPlatform: 'linux', label: 'Mesa AMD RX 7600', webglVendor: 'Google Inc. (Mesa)', webglRenderer: 'ANGLE (Mesa, Mesa AMD Radeon RX 7600 (radeonsi, navi33, LLVM 15.0.7, DRM 3.54), OpenGL 4.6)', coreOptions: [8, 12], memoryOptions: [16, 32], weight: 3 },
];


// navigator.platform theo OS -- Chrome trên Apple Silicon vẫn báo
// 'MacIntel' để tương thích ngược với các trang pattern-match theo đó.
const PLATFORM_STRING = { win32: 'Win32', darwin: 'MacIntel', linux: 'Linux x86_64' };

// Vài biến thể bộ font theo OS -- máy cài thêm phần mềm khác nhau
// (Office, Adobe, gói ngôn ngữ...) thì bộ font cài sẵn hơi khác nhau,
// không phải MỌI máy cùng OS đều có bộ font giống hệt nhau tuyệt đối.
const FONT_VARIANTS = {
  win32: [
    { weight: 50, fonts: ['Arial', 'Calibri', 'Cambria', 'Comic Sans MS', 'Consolas', 'Courier New', 'Georgia', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'] },
    { weight: 30, fonts: ['Arial', 'Calibri', 'Cambria', 'Comic Sans MS', 'Consolas', 'Courier New', 'Georgia', 'Segoe UI', 'Segoe UI Semibold', 'Segoe UI Symbol', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Franklin Gothic Medium'] },
    { weight: 20, fonts: ['Arial', 'Calibri', 'Cambria', 'Consolas', 'Courier New', 'Georgia', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Myriad Pro', 'Minion Pro', 'Bahnschrift'] },
  ],
  darwin: [
    { weight: 50, fonts: ['Helvetica Neue', 'Helvetica', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Verdana', 'Menlo', 'Monaco', 'Avenir', 'Futura', 'Optima'] },
    { weight: 50, fonts: ['Helvetica Neue', 'Helvetica', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Verdana', 'Menlo', 'Monaco', 'Avenir', 'Futura', 'Optima', 'Palatino', 'Baskerville', 'Papyrus'] },
  ],
  linux: [
    { weight: 60, fonts: ['DejaVu Sans', 'DejaVu Serif', 'Liberation Sans', 'Liberation Serif', 'Liberation Mono', 'Ubuntu', 'Noto Sans', 'Droid Sans'] },
    { weight: 40, fonts: ['DejaVu Sans', 'DejaVu Serif', 'Liberation Sans', 'Liberation Serif', 'Liberation Mono', 'Ubuntu', 'Noto Sans', 'Droid Sans', 'Noto Sans CJK SC', 'Cantarell', 'Roboto'] },
  ],
};

function presetsForHost(hostPlatform) {
  const platform = hostPlatform || os.platform(); // 'win32' | 'darwin' | 'linux' | ...
  const matching = GPU_POOL.filter((p) => p.hostPlatform === platform);
  return matching.length ? matching : GPU_POOL;
}

function pickWeighted(rand, items) {
  const total = items.reduce((sum, p) => sum + p.weight, 0);
  let r = rand() * total;
  for (const p of items) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return items[items.length - 1]; // floating-point rounding fallback
}

// ---- GPU giả THÍCH NGHI theo máy đang chạy ----
// GPU giả chỉ "qua mặt" được khi nó cùng loại với GPU thật: thông số WebGL (giới hạn texture, độ chính xác shader, tốc độ vẽ, mức shader
// vs_4_1 / vs_5_0...) vẫn là của GPU THẬT, web soi kỹ so được với tên. Nên lúc Launch chọn tên GPU giả CÙNG HÃNG, CÙNG MỨC SHADER, cùng kiểu
// tích hợp / rời và (nếu có) cùng đời với GPU thật của máy đang chạy. Đổi sang máy khác -> tự chọn lại cho hợp máy mới.
function gpuTier(s, vendor) {
  if (vendor === 'Intel') return /Iris\(R\) Xe|UHD Graphics 7\d\d|Arc/i.test(s) ? 3 : /UHD Graphics 6\d\d|Iris/i.test(s) ? 2 : 1;
  if (vendor === 'NVIDIA') return /RTX [345]\d{2,3}/i.test(s) ? 3 : /RTX 20|GTX 16|MX[3-5]\d0/i.test(s) ? 2 : 1;
  if (vendor === 'AMD') return /RX [7-9]\d{3}|[78]\d0M/i.test(s) ? 3 : /RX [56]\d{3}|6\d0M|Radeon\(TM\) Graphics/i.test(s) ? 2 : 1;
  return 0;
}
function parseGpu(renderer, label) {
  const s = String(renderer || '');
  const vendor = /NVIDIA/i.test(s) ? 'NVIDIA' : /\bAMD\b|\bATI\b|Radeon/i.test(s) ? 'AMD' : /Intel/i.test(s) ? 'Intel' : /Apple/i.test(s) ? 'Apple' : null;
  const shader = (s.match(/vs_(\d_\d)/) || [])[1] || (s.match(/OpenGL (ES )?[\d.]+/) || [])[0] || null; // Windows: vs_5_0; Mac / Linux: OpenGL 4.1
  const integrated = label ? /tich hop|Apple M/i.test(label)
    : vendor === 'Intel' ? !/Arc\(TM\) A\d/i.test(s) : vendor === 'AMD' ? /Vega \d|\d{3}M\b|R\d Graphics|Radeon\(TM\) Graphics/i.test(s) : vendor === 'Apple';
  return { vendor, shader, integrated, tier: gpuTier(s, vendor) };
}
// realGpu = { vendor, renderer } đọc từ chính trình duyệt trên máy này (UNMASKED_VENDOR / RENDERER). Trả về bản fp với webglVendor / webglRenderer
// / label đã chọn lại + gpuMode: 'kept' (GPU giả cũ vẫn hợp máy này -> giữ nguyên), 'remapped' (chọn GPU khác hợp máy), 'real' (không có GPU giả
// nào hợp -> báo GPU THẬT: an toàn hơn giả sai). Cố định theo profile (salt) + GPU thật: cùng máy luôn ra cùng 1 GPU, không nhảy mỗi lần mở.
function adaptGpuToHost(fp, realGpu, salt) {
  if (!fp || !realGpu || !realGpu.renderer) return fp;
  const real = parseGpu(realGpu.renderer);
  const truthful = { ...fp, webglVendor: realGpu.vendor || fp.webglVendor, webglRenderer: realGpu.renderer, label: `GPU thật: ${realGpu.renderer}`, gpuMode: 'real' };
  if (!real.vendor || !real.shader) return truthful; // GPU lạ (SwiftShader, Microsoft Basic Render...) -> không giả
  let cands = presetsForHost(fp.hostPlatform).filter((p) => { const g = parseGpu(p.webglRenderer, p.label); return g.vendor === real.vendor && g.shader === real.shader && g.integrated === real.integrated; });
  const sameTier = cands.filter((p) => gpuTier(p.webglRenderer, real.vendor) === real.tier);
  if (sameTier.length) cands = sameTier;
  if (!cands.length) return truthful;
  const kept = cands.find((p) => p.webglRenderer === fp.webglRenderer);
  const pick = kept || pickWeighted(mulberry32(hashStringToInt(`${salt}|${realGpu.renderer}`)), cands);
  return { ...fp, webglVendor: pick.webglVendor, webglRenderer: pick.webglRenderer, label: pick.label, gpuMode: kept ? 'kept' : 'remapped' };
}

// Chọn ĐỀU (không trọng số) 1 phần tử trong mảng nhỏ -- dùng cho
// coreOptions/memoryOptions của từng GPU (đã tự thân GPU giới hạn sẵn
// lựa chọn hợp lý rồi, không cần thêm trọng số ở đây nữa).
function pickUniform(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}

// GPU trong kho CÙNG LOẠI với GPU thật của máy (cùng hãng, mức shader, tích hợp / rời, cùng đời nếu có) -- đúng tiêu chí adaptGpuToHost dùng
// lúc Launch. Không có cái nào hợp -> trả mảng rỗng (nơi gọi tự quay về cả kho).
function presetsMatchingRealGpu(hostPlatform, realGpu) {
  if (!realGpu || !realGpu.renderer) return [];
  const real = parseGpu(realGpu.renderer);
  if (!real.vendor || !real.shader) return [];
  const cands = presetsForHost(hostPlatform).filter((p) => { const g = parseGpu(p.webglRenderer, p.label); return g.vendor === real.vendor && g.shader === real.shader && g.integrated === real.integrated; });
  const sameTier = cands.filter((p) => gpuTier(p.webglRenderer, real.vendor) === real.tier);
  return sameTier.length ? sameTier : cands;
}

// opts.realGpu: GPU thật của máy chạy ({ vendor, renderer }, server dò sẵn) -- có thì chỉ chọn GPU cùng loại với nó. Lý do: trang web luôn thấy
// được GPU THẬT (tầng WebGL tắt -- mặc định với Brave -- thì thấy nguyên GPU thật; tầng bật thì thông số đo được vẫn là của GPU thật, và WebGPU
// / Worker lộ hãng + đời). Nên số nhân CPU, RAM và loại máy (PC / laptop -> màn hình) phải hợp với GPU thật, không phải 1 GPU giả khác loại.
// opts.maxScreen: { width, height } màn thật lớn nhất (mặc định .env FP_MAX_SCREEN hoặc 1920x1080).
// navigator.deviceMemory KHÔNG phải số GB thật: Chrome / Brave làm tròn XUỐNG luỹ thừa của 2 rồi kẹp trong [0.25, 8] -- máy 16 / 32 GB
// vẫn chỉ báo 8 (đo 08/12/2026: Brave sạch trên máy này báo 8). fp.deviceMemory giữ số GB của "máy" (hiện ở bảng i), web chỉ thấy số này.
function webDeviceMemory(gb) {
  const n = Number(gb);
  if (!Number.isFinite(n) || n <= 0) return 8;
  return Math.min(8, Math.max(0.25, Math.pow(2, Math.floor(Math.log2(n)))));
}

function generateFingerprint(seed, hostPlatform, opts = {}) {
  const seedInt = seed !== undefined
    ? hashStringToInt(String(seed))
    : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) | 0;

  const rand = mulberry32(seedInt);
  const resolvedHostPlatform = hostPlatform || os.platform();

  // Chọn GPU trước (trọng số) -- rồi CPU/RAM chỉ chọn trong đúng
  // phạm vi coreOptions/memoryOptions mà chính GPU đó cho phép, tránh
  // ghép vô lý kiểu "GPU tich hop doi cu + RAM 32GB".
  const hostMatched = presetsMatchingRealGpu(resolvedHostPlatform, opts.realGpu);
  const gpu = pickWeighted(rand, hostMatched.length ? hostMatched : presetsForHost(resolvedHostPlatform));
  const hardwareConcurrency = pickUniform(rand, gpu.coreOptions);
  const deviceMemory = pickUniform(rand, gpu.memoryOptions);

  // Màn hình + DPR + taskbar + cửa sổ: 1 bộ liền mạch (xem buildDisplay) -- DPR không còn chọn độc lập
  const display = buildDisplay(rand, gpu, resolvedHostPlatform, opts.maxScreen);
  const deviceScaleFactor = display.dpr;

  const fontPool = FONT_VARIANTS[resolvedHostPlatform] || FONT_VARIANTS.win32;
  const fonts = pickWeighted(rand, fontPool).fonts.slice(); // .slice() -- KHONG chia se mang goc giua nhieu fingerprint

  const platformString = PLATFORM_STRING[resolvedHostPlatform] || PLATFORM_STRING.win32;

  return {
    label: gpu.label,
    // hostPlatform ('win32'/'darwin'/'linux', Node's os.platform() naming)
    // -- KHÁC với `platform` bên dưới ('Win32'/'MacIntel'/..., kiểu
    // navigator.platform của trình duyệt). Lưu lại để bất kỳ nơi nào
    // sau này cần lọc theo OS (VD: chọn độ phân giải màn hình hợp lý)
    // dùng ĐÚNG platform đã chọn cho fingerprint này -- không phải lấy
    // lại os.platform() của máy đang chạy SERVER (dễ lệch nếu server
    // Windows nhưng fingerprint lại là macOS/Linux).
    hostPlatform: resolvedHostPlatform,
    platform: platformString,
    hardwareConcurrency: hardwareConcurrency,
    deviceMemory: deviceMemory,
    deviceScaleFactor: deviceScaleFactor,
    webglVendor: gpu.webglVendor,
    webglRenderer: gpu.webglRenderer,
    fonts: fonts,
    canvasNoiseSeed: Math.floor(rand() * 0xffffffff),
    audioNoiseSeed: Math.floor(rand() * 0xffffffff),
    mediaDeviceSeed: Math.floor(rand() * 0xffffffff),
    // Kích thước màn hình CSS lấy thẳng từ display (trước đây null -> Launch tự đoán theo viewport, ra tổ hợp vô lý)
    screenWidth: display.width,
    screenHeight: display.height,
    display,
    geolocation: null,
  };
}

// Giữ tên PRESETS xuất ra ngoài để tương thích ngược (không có nơi nào
// trong project đang dùng trực tiếp tính tới lúc sửa, nhưng phòng hờ
// code ngoài/tuong lai có tham chiếu tên này) -- trỏ thẳng vào
// GPU_POOL, cùng 1 dữ liệu, không phải bản sao.
const PRESETS = GPU_POOL;

function normalizeFingerprint(input, seed) {
  const base = generateFingerprint(seed);
  if (!input || typeof input !== 'object') return base;

  const str = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
  const num = (v, fallback) => (v !== null && v !== undefined && Number.isFinite(+v) ? +v : fallback);

  let geolocation = base.geolocation;
  if (input.geolocation && typeof input.geolocation === 'object') {
    const lat = +input.geolocation.latitude, lon = +input.geolocation.longitude;
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      geolocation = { latitude: lat, longitude: lon, accuracy: Number.isFinite(+input.geolocation.accuracy) ? +input.geolocation.accuracy : 100 };
    }
  }

  // Màn hình: display trong input hợp lệ -> dùng nó (DPR + kích thước màn lấy THEO display, không cho lệch). Input không nói gì về màn hình ->
  // dùng nguyên bộ display của base (liền mạch). Input cũ chỉ có screenWidth / deviceScaleFactor mà không có display -> giữ đúng số đó,
  // display = null (Launch đi đường cũ cho profile này).
  let display = null, deviceScaleFactor, screenWidth, screenHeight;
  if (validDisplay(input.display)) {
    display = { ...input.display };
    deviceScaleFactor = +display.dpr; screenWidth = +display.width; screenHeight = +display.height;
  } else if (input.deviceScaleFactor == null && input.screenWidth == null && input.screenHeight == null) {
    display = base.display;
    deviceScaleFactor = base.deviceScaleFactor; screenWidth = base.screenWidth; screenHeight = base.screenHeight;
  } else {
    deviceScaleFactor = num(input.deviceScaleFactor, 1);
    screenWidth = num(input.screenWidth, null);
    screenHeight = num(input.screenHeight, null);
  }

  return {
    label: str(input.label, base.label),
    hostPlatform: str(input.hostPlatform, base.hostPlatform),
    platform: str(input.platform, base.platform),
    hardwareConcurrency: num(input.hardwareConcurrency, base.hardwareConcurrency),
    deviceMemory: num(input.deviceMemory, base.deviceMemory),
    deviceScaleFactor,
    screenWidth,
    screenHeight,
    display,
    webglVendor: str(input.webglVendor, base.webglVendor),
    webglRenderer: str(input.webglRenderer, base.webglRenderer),
    fonts: Array.isArray(input.fonts) && input.fonts.length
      ? input.fonts.filter((f) => typeof f === 'string' && f.trim()).map((f) => f.trim())
      : base.fonts,
    canvasNoiseSeed: num(input.canvasNoiseSeed, base.canvasNoiseSeed),
    audioNoiseSeed: num(input.audioNoiseSeed, base.audioNoiseSeed),
    mediaDeviceSeed: num(input.mediaDeviceSeed, base.mediaDeviceSeed),
    geolocation,
  };
}

// User-Agent riêng -> bộ Client Hints khớp với nó (Emulation.setUserAgentOverride userAgentMetadata): header Sec-CH-UA* + navigator.userAgentData
// cùng báo đúng version / hệ điều hành ghi trong UA (không có thì Chrome gửi version THẬT -> lệch, web phía server thấy)
// Danh sách brand ĐÚNG như Chromium tự sinh (thuật toán GREASE của Chromium, seed = major version): tên brand giả ("Not/A)Brand"...),
// version của nó và THỨ TỰ 3 brand đều đổi theo major -- ghi cứng 'Not_A Brand' v8 như trước là lệch với trình duyệt thật ở hầu hết version.
// Đã đối chiếu với Brave 159 thật: "Brave";v="159", "Not/A)Brand";v="8", "Chromium";v="159".
function greasedBrands(major, productBrand) {
  const seed = parseInt(major, 10) || 0;
  const chars = [' ', '(', ':', '-', '.', '/', ')', ';', '=', '?', '_'];
  const grease = { brand: `Not${chars[seed % 11]}A${chars[(seed + 1) % 11]}Brand`, version: ['8', '99', '24'][seed % 3] };
  const order = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]][seed % 6];
  const list = [grease, { brand: 'Chromium', version: String(major) }, { brand: productBrand, version: String(major) }];
  const out = []; list.forEach((b, i) => { out[order[i]] = b; });
  return out;
}

// opts.brave = đang chạy Brave (brave.exe): brand "Brave" thay cho "Google Chrome" -- Brave tự báo brand Brave trong Sec-CH-UA, giả "Google Chrome"
// là lệch ngay. Brave cũng luôn báo version đầy đủ dạng rút gọn <major>.0.0.0 (Chrome thì báo đủ số).
function uaMetadataFor(ua, opts = {}) {
  const s = String(ua || ''), uaFull = (s.match(/Chrome\/([\d.]+)/) || [])[1] || '130.0.0.0', major = uaFull.split('.')[0];
  const full = opts.brave ? `${major}.0.0.0` : uaFull;
  const platform = /Windows/.test(s) ? 'Windows' : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Android/.test(s) ? 'Android' : /CrOS/.test(s) ? 'Chrome OS' : 'Linux';
  const brands = greasedBrands(major, opts.brave ? 'Brave' : 'Google Chrome');
  return {
    navPlatform: platform === 'Windows' ? 'Win32' : platform === 'macOS' ? 'MacIntel' : platform === 'Android' ? 'Linux armv8l' : 'Linux x86_64',
    metadata: { brands, fullVersionList: brands.map((b) => ({ brand: b.brand, version: /^Not/.test(b.brand) ? `${b.version}.0.0.0` : full })), fullVersion: full, platform,
      platformVersion: platform === 'Windows' ? '10.0.0' : platform === 'macOS' ? '14.0.0' : platform === 'Android' ? '14.0.0' : '6.5.0',
      architecture: platform === 'Android' ? 'arm' : 'x86', model: '', mobile: platform === 'Android', bitness: '64', wow64: false },
  };
}

// Các TẦNG của fingerprint -- bật / tắt riêng từng tầng cho từng profile (profile.fpOffLayers = ['fonts', ...]) để tìm tầng làm hỏng web.
// kind 'script': đoạn giả lập trong init script; 'launch': tuỳ chọn lúc mở Chrome; 'base': áp cho MỌI profile, kể cả không có / đang OFF fingerprint
const FP_LAYERS = [
  { key: 'pwflags', kind: 'base', name: 'Cờ khởi động của Playwright (~35 cờ)', desc: 'Playwright tự thêm ~35 cờ Chrome thường không có (--enable-automation, --disable-field-trial-config, --disable-component-update, --force-color-profile, --disable-popup-blocking...). TẮT = mở Chrome gần như Chrome thường (webdriver tự là false) -- thử khi web chặn đăng nhập mà trình duyệt thường vẫn vào được' },
  { key: 'notif', kind: 'base', name: 'Hỏi thông báo kiểu "nhẹ"', desc: 'trang xin quyền thông báo thì KHÔNG hiện popup (chỉ biểu tượng chuông nhỏ trên thanh địa chỉ, như người dùng lờ đi) -> quyền vẫn "default" như Brave mới cài; TẮT = popup "Cho phép thông báo?" hiện như thường' },
  { key: 'stealth', kind: 'base', name: 'Ẩn dấu vết tự động hoá', desc: 'navigator.webdriver = false (áp cho mọi profile, kể cả không có fingerprint)' },
  { key: 'badge', kind: 'base', def: false, name: 'Nhãn tên profile trên trang', desc: 'thẻ <div id="__profile_badge__"> ghi tên profile ở góc trên phải MỌI trang -- web tìm được trong DOM (áp cả khi fingerprint OFF)' },
  { key: 'title', kind: 'base', def: false, name: 'Tên profile ở tiêu đề tab', desc: 'document.title của trang bị thêm "[tên profile] " + thuộc tính lạ trên document (áp cả khi fingerprint OFF)' },
  { key: 'ua', kind: 'base', name: 'User-Agent riêng của profile', desc: 'dùng UA đặt riêng cho profile + Client Hints khớp UA đó (header Sec-CH-UA và navigator.userAgentData cùng version / hệ điều hành); tắt = UA thật của Chrome -- áp cả khi fingerprint OFF'},
  { key: 'tostring', kind: 'script', name: 'Che toString', desc: 'các hàm bị sửa vẫn trả "[native code]" khi trang soi Function.toString' },
  { key: 'nav', kind: 'script', name: 'Navigator', desc: 'navigator.platform / hardwareConcurrency (số nhân CPU) / deviceMemory (RAM)' },
  { key: 'canvas', kind: 'script', braveDef: false, name: 'Canvas', desc: 'nhiễu nhẹ ảnh canvas 2D (getImageData / toDataURL / toBlob) -- đổi canvas hash' },
  // webgl braveDef: false -- đã bisect 03/12/2026 trên Brave_P_2: CHỈ bật tầng này là X chặn đăng nhập ngay sau bước username ("We've
  // temporarily limited your login"); tắt là vào thẳng bước mật khẩu. Tên GPU giả (VD MX450 laptop, không có mã thiết bị "(0x....)" như
  // Chrome thật) lệch với GPU thật mà Worker / WebGPU (navigator.gpu: vendor + kiến trúc) vẫn báo -> X soi ra. Brave tự làm nhiễu WebGL rồi.
  { key: 'webgl', kind: 'script', braveDef: false, name: 'WebGL', desc: 'GPU vendor / renderer giả (chọn cho hợp GPU thật của máy); nhiễu readPixels chỉ chạy khi tầng Canvas bật. BẬT lên là X chặn đăng nhập ("temporarily limited your login") -- GPU giả lệch với GPU thật mà Worker / WebGPU báo' },
  { key: 'audio', kind: 'script', braveDef: false, name: 'Audio', desc: 'nhiễu nhẹ AudioBuffer -- đổi audio hash' },
  { key: 'fonts', kind: 'script', braveDef: false, name: 'Font', desc: 'document.fonts giả: chỉ báo có các font trong danh sách của fingerprint' },
  { key: 'uadata', kind: 'script', name: 'User-Agent Client Hints (JS, cũ)', desc: 'không còn dùng: profile có UA riêng thì Chrome tự báo Client Hints khớp UA (header + navigator.userAgentData) theo tầng "User-Agent riêng"' },
  // media def: false -- 08/12/2026: máy chạy không có mic / camera; giả danh sách có mic + camera mà web xin dùng thì không mở được (mâu thuẫn).
  // TẮT = báo đúng thiết bị thật (máy này: chỉ loa -- giống PC bàn không webcam, rất phổ biến). Bật lại ở bảng 🧬 nếu máy có mic / camera thật.
  { key: 'media', kind: 'script', def: false, name: 'Thiết bị media', desc: 'mediaDevices.enumerateDevices: mic / loa / camera giả, id cố định theo profile -- mặc định TẮT (báo thiết bị thật; giả mà máy không có thì web xin dùng sẽ lỗi)' },
  // avail braveDef: false -- đo 06/12/2026 trên Brave 1.102 (Shields mặc định): trên trang web Brave TỰ thay screen.width/height bằng độ phân
  // giải phổ biến nhỏ nhất chứa vừa cửa sổ và luôn để availHeight = height (mọi người dùng Brave thật đều vậy). Trừ thêm taskbar lên số đó
  // = availHeight < height, thứ không người dùng Brave nào có -> tự lộ. Chrome thường (không farbling) thì vẫn bật như cũ.
  { key: 'avail', kind: 'script', braveDef: false, name: 'Thanh taskbar', desc: 'screen.availHeight nhỏ hơn screen.height (giống có taskbar)' },
  { key: 'conn', kind: 'script', name: 'Mạng', desc: 'navigator.connection: 4g / wifi / rtt 50 / downlink 10' },
  { key: 'workers', kind: 'script', name: 'Worker', desc: 'áp các tầng trên vào trong Worker / module worker / Service Worker (chèn qua CDP trước code của worker -- CSP của web không chặn)' },
  { key: 'screen', kind: 'launch', name: 'Kích thước màn hình', desc: 'màn hình giả theo bộ màn hình của fingerprint (profile cũ: suy từ viewport). Brave: JS trên trang thấy số Brave tự tính theo cửa sổ, giả lập này vẫn quyết định media query device-width / height' },
  { key: 'dpr', kind: 'launch', name: 'Tỉ lệ điểm ảnh', desc: 'devicePixelRatio (deviceScaleFactor) theo fingerprint' },
  { key: 'geo', kind: 'launch', name: 'Vị trí', desc: 'geolocation theo fingerprint (chỉ khi fingerprint có vị trí)' },
];
// braveDef: false = khi chạy BRAVE thì mặc định TẮT (Brave Shields tự làm nhiễu canvas / WebGL readPixels / audio / font -- làm thêm là thừa,
// 2 lớp nhiễu chồng nhau còn dễ lộ hơn). Vẫn bật lại được ở bảng 🧬 (lưu vào fpOnLayers như các tầng mặc định tắt khác).
function fpLayerDef(l, opts = {}) { return opts.brave && l.braveDef === false ? false : l.def !== false; }
// Danh sách tầng kèm mặc định THỰC TẾ theo trình duyệt (cho bảng 🧬): def false = mặc định tắt
function fpLayersFor(opts = {}) {
  return FP_LAYERS.map((l) => (opts.brave && l.braveDef === false ? { ...l, def: false, desc: `${l.desc} -- đang chạy Brave: mặc định TẮT vì Brave tự làm nhiễu` } : l));
}
// Tầng đang bật của 1 profile: tầng mặc định bật (def !== false) bật trừ khi có trong profile.fpOffLayers; tầng mặc định TẮT (def: false --
// nhãn tên, tiêu đề tab: dấu vết web nhìn thấy) chỉ bật khi có trong profile.fpOnLayers
function fpLayersOf(profile, opts = {}) {
  const off = new Set((profile && profile.fpOffLayers) || []), on = new Set((profile && profile.fpOnLayers) || []);
  return Object.fromEntries(FP_LAYERS.map((l) => [l.key, !fpLayerDef(l, opts) ? on.has(l.key) : !off.has(l.key)]));
}

function buildFingerprintInitScript(fp, customUserAgent, layers) {
  const L = layers || fpLayersOf(null);
  const uaMajor = customUserAgent ? extractMajorVersionFromUA(customUserAgent) : null;

  return `
(() => {
  // Chỉ chạy trên trang web thật -- không đụng vào chrome://, chrome-extension://,
  // devtools://, v.v. Không có lý do gì để giả mạo fingerprint trên
  // chính các trang nội bộ của Chrome, và việc ghi đè hàng loạt
  // prototype (Navigator, Canvas, WebGL, Audio...) trên đó có nguy cơ
  // làm hỏng ngầm JS nội bộ của những trang này (VD chrome://extensions).
  if (!/^https?:$/.test(location.protocol) && !(location.protocol === 'about:' && /^https?:/.test(self.origin))) return; // iframe about:blank / srcdoc CÙNG origin với trang (web hay tạo để soi: lấy hàm gốc / toString chưa bị vá từ trong iframe) -> phải vá luôn
  const PLATFORM = ${JSON.stringify(fp.platform)};
  const HARDWARE_CONCURRENCY = ${JSON.stringify(fp.hardwareConcurrency)};
  const DEVICE_MEMORY = ${JSON.stringify(webDeviceMemory(fp.deviceMemory))}; // web thấy tối đa 8 -- xem webDeviceMemory
  const WEBGL_VENDOR = ${JSON.stringify(fp.webglVendor)};
  const WEBGL_RENDERER = ${JSON.stringify(fp.webglRenderer)};
  const WEBGL_EXTENSIONS = ${JSON.stringify(GENERIC_WEBGL_EXTENSIONS)};
  const FONTS = ${JSON.stringify(fp.fonts)};
  const CANVAS_SEED = ${JSON.stringify(fp.canvasNoiseSeed)};
  const AUDIO_SEED = ${JSON.stringify(fp.audioNoiseSeed)};
  const MEDIA_SEED = ${JSON.stringify(fp.mediaDeviceSeed || 1)};
  const DISPLAY_TASKBAR = ${JSON.stringify(fp.display ? fp.display.taskbar : null)};
  const DISPLAY_HEIGHT = ${JSON.stringify(fp.display ? fp.display.height : null)};
  const CUSTOM_UA = ${JSON.stringify(customUserAgent || null)};
  const UA_MAJOR = ${JSON.stringify(uaMajor)};
  const L = ${JSON.stringify(L)}; // tầng đang bật (xem FP_LAYERS)

  function mulberry32(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function isProbeCanvas(canvas) {
    try {
      if (!canvas) return true;
      if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) return true;
      return canvas.isConnected === false;
    } catch (e) { return true; }
  }

  // Danh sách "hàm đã che -> chuỗi [native code]" DÙNG CHUNG cho trang + mọi iframe cùng origin: web hay lấy toString của 1 iframe soi hàm
  // của trang (và ngược lại) -- mỗi nơi 1 danh sách riêng thì toString của iframe trả nguyên mã nguồn hàm bọc. Iframe hỏi toString đã vá của
  // trang cha bằng 1 khoá riêng của profile (toString thật bỏ qua tham số -> web không thấy khác biệt) để lấy danh sách của cha.
  const REG_KEY = '__pm' + CANVAS_SEED;
  let nativeStrings = null;
  try {
    let w = self;
    while (w.parent && w.parent !== w) {
      const p = w.parent;
      let m = null;
      try { m = p.Function.prototype.toString.call(p.Function, REG_KEY); } catch (e) { break; } // khác origin -> dừng
      if (m && typeof m === 'object' && typeof m.has === 'function') { nativeStrings = m; break; }
      w = p;
    }
  } catch (e) {}
  if (!nativeStrings) nativeStrings = new WeakMap();
  // Hàm thay thế phải giống hàm native ở mọi chỗ web hay soi: toString ra "[native code]", KHÔNG có thuộc tính prototype, KHÔNG gọi được
  // bằng new, length đúng như bản gốc, và getter gọi sai receiver (getter.call({})) phải ném "Illegal invocation" -- nên bọc fn trong 1
  // method (method không có prototype / không construct được) và cho getter gọi getter GỐC trước để trình duyệt tự kiểm tra receiver.
  function markNative(fn, name, orig) {
    let w = fn;
    try {
      const isGet = /^get /.test(name);
      w = ({ [name](...args) { try { if (isGet && orig) Reflect.apply(orig, this, args); return Reflect.apply(fn, this, args); } catch (e) { try { if (e && typeof e === "object" && typeof e.stack === "string") e.stack = e.stack.split("\\n").filter((l) => /eval at/.test(l) || !(/^\\s*at [^(]*\\(<anonymous>:\\d+:\\d+\\)$/.test(l) || /^\\s*at <anonymous>:\\d+:\\d+$/.test(l) || /^\\s*at Reflect\\.apply \\(<anonymous>\\)$/.test(l))).join("\\n"); } catch (_) {} throw e; } } })[name]; // lỗi ném ra: chỉ bỏ các dòng stack của script chèn vào (<anonymous>:dòng:cột) + Reflect.apply, GIỮ dòng của hàm native (at Function.toString (<anonymous>)) -- CreepJS soi đúng dòng đó
      Object.defineProperty(w, 'length', { value: orig ? orig.length : fn.length, configurable: true });
    } catch (e) { w = fn; }
    try { nativeStrings.set(w, 'function ' + name + '() { [native code] }'); } catch (e) {}
    return w;
  }
  function origGet(obj, key) { try { const d = Object.getOwnPropertyDescriptor(obj, key); return d && d.get; } catch (e) { return undefined; } }
  if (L.tostring) try {
    const origFunctionToString = Function.prototype.toString;
    function patchedToString(key) {
      if (key === REG_KEY && this === Function) return nativeStrings; // iframe con cùng origin xin danh sách dùng chung (xem REG_KEY)
      if (nativeStrings.has(this)) return nativeStrings.get(this);
      return Reflect.apply(origFunctionToString, this, arguments);
    }
    const nativeToString = markNative(patchedToString, 'toString', origFunctionToString);
    Object.defineProperty(Function.prototype, 'toString', { value: nativeToString, writable: true, configurable: true, enumerable: false });
  } catch (e) { /* everything below still works, just without toString cover */ }

  if (L.nav) try {
    Object.defineProperty(Navigator.prototype, 'platform', { get: markNative(() => PLATFORM, 'get platform', origGet(Navigator.prototype, 'platform')), configurable: true, enumerable: true });
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: markNative(() => HARDWARE_CONCURRENCY, 'get hardwareConcurrency', origGet(Navigator.prototype, 'hardwareConcurrency')), configurable: true, enumerable: true });
    if ('deviceMemory' in Navigator.prototype) {
      Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: markNative(() => DEVICE_MEMORY, 'get deviceMemory', origGet(Navigator.prototype, 'deviceMemory')), configurable: true, enumerable: true });
    }
  } catch (e) {}

  // Bisect vong 2: BAT LAI canvas, GIU WebGL tat -- xac dinh xem canvas
  // co vo toi hay khong. Da xac nhan Nhom A (canvas+webgl gop lai) la
  // thu pham, Worker-wrapping va prototype fix deu vo toi.
  if (L.canvas) try {
    function noiseUint8ClampedArray(data, seedMix) {
      let hash = (CANVAS_SEED ^ seedMix) | 0;
      const step = Math.max(1, Math.floor(data.length / 256));
      for (let i = 0; i < data.length; i += step) hash = (Math.imul(hash, 31) + data[i]) | 0;
      const rng = mulberry32(hash >>> 0);
      for (let i = 0; i < data.length; i += 4) {
        const delta = ((rng() * 3) | 0) - 1;
        data[i] += delta; data[i + 1] += delta; data[i + 2] += delta;
      }
    }

    const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = markNative(function (...args) {
      const result = origGetImageData.apply(this, args);
      if (isProbeCanvas(this.canvas)) {
        noiseUint8ClampedArray(result.data, (result.width * 374761393) ^ result.height);
      }
      return result;
    }, 'getImageData', CanvasRenderingContext2D.prototype.getImageData);

    if (typeof OffscreenCanvasRenderingContext2D !== 'undefined') {
      const origOffscreenGetImageData = OffscreenCanvasRenderingContext2D.prototype.getImageData;
      OffscreenCanvasRenderingContext2D.prototype.getImageData = markNative(function (...args) {
        const result = origOffscreenGetImageData.apply(this, args);
        if (isProbeCanvas(this.canvas)) {
          noiseUint8ClampedArray(result.data, (result.width * 374761393) ^ result.height);
        }
        return result;
      }, 'getImageData', OffscreenCanvasRenderingContext2D.prototype.getImageData);
    }

    // SỬA LẦN 2: đã thử ca 2 ky thuat nhieu (tao canvas gia / nhieu-
    // tam-roi-khoi-phuc) deu van bi chan dang nhap -- chung to van de
    // KHONG nam o cach lam nhieu, ma o CHINH VIEC gia tri toDataURL/
    // toBlob tra ve bi khac voi that. Rat co the X so hash ket qua nay
    // voi danh sach GPU/driver that da biet -- nhieu vao se thanh
    // "khong khop cai nao ca", tro thanh tin hieu dang ngo hon ca viec
    // KHONG nhieu. Vi day la Chrome that co GPU that (khong phai
    // headless/SwiftShader), gia tri that von da hop le -- nen o day
    // CHU DONG KHONG nhieu toDataURL/toBlob nua, chi giu nhieu o
    // getImageData (da xac nhan an toan qua bisect thuc te).
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = markNative(function (...args) {
      return origToDataURL.apply(this, args);
    }, 'toDataURL', HTMLCanvasElement.prototype.toDataURL);

    const origToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = markNative(function (callback, ...rest) {
      return origToBlob.call(this, callback, ...rest);
    }, 'toBlob', HTMLCanvasElement.prototype.toBlob);
  } catch (e) {}
  if (L.webgl) try {
    // Bisect 03/12/2026 (X login "temporarily limited"): tầng này LÀ thủ phạm -- xem ghi chú ở FP_LAYERS, mặc định tắt khi chạy Brave.
    function patchWebGL(proto) {
      const origGetParameter = proto.getParameter;
      proto.getParameter = markNative(function (param) {
        if (param === 7936 || param === 37445 || param === 7937 || param === 37446) origGetParameter.call(this, 7938); // VERSION: chỉ để trình duyệt kiểm tra receiver (sai -> Illegal invocation), không sinh lỗi GL
        // 7936/7937 = VENDOR/RENDERER; 37445/37446 = UNMASKED_VENDOR_WEBGL/
        // UNMASKED_RENDERER_WEBGL -- different Chromium versions surface
        // the real GPU string through one or the other, both covered.
        if (param === 7936 || param === 37445) return WEBGL_VENDOR;
        if (param === 7937 || param === 37446) return WEBGL_RENDERER;
        return origGetParameter.call(this, param);
      }, 'getParameter', proto.getParameter);

      const origReadPixels = proto.readPixels;
      proto.readPixels = markNative(function (x, y, width, height, format, type, pixels, ...rest) {
        const result = origReadPixels.call(this, x, y, width, height, format, type, pixels, ...rest);
        try {
          if (L.canvas && pixels && pixels.length && format === 6408 && type === 5121 && isProbeCanvas(this.canvas)) { // nhiễu readPixels đi theo tầng Canvas (tắt Canvas = WebGL chỉ giả tên GPU, để Brave tự làm nhiễu)
            let hash = (CANVAS_SEED ^ (width * 374761393) ^ height) | 0;
            const step = Math.max(1, Math.floor(pixels.length / 256));
            for (let i = 0; i < pixels.length; i += step) hash = (Math.imul(hash, 31) + pixels[i]) | 0;
            const rng = mulberry32(hash >>> 0);
            for (let i = 0; i < pixels.length; i += 4) {
              const delta = ((rng() * 3) | 0) - 1;
              pixels[i] = Math.max(0, Math.min(255, pixels[i] + delta));
              pixels[i + 1] = Math.max(0, Math.min(255, pixels[i + 1] + delta));
              pixels[i + 2] = Math.max(0, Math.min(255, pixels[i + 2] + delta));
            }
          }
        } catch (e) {}
        return result;
      }, 'readPixels', proto.readPixels);
    }
    if (window.WebGLRenderingContext) patchWebGL(WebGLRenderingContext.prototype);
    if (window.WebGL2RenderingContext) patchWebGL(WebGL2RenderingContext.prototype);
  } catch (e) {}

  if (L.audio) try {
    const noisedChannels = new WeakMap(); // AudioBuffer -> Set<channel index>
    function noiseChannelInPlace(buffer, channel, data) {
      let seen = noisedChannels.get(buffer);
      if (!seen) { seen = new Set(); noisedChannels.set(buffer, seen); }
      if (seen.has(channel)) return; // already noised this exact buffer+channel -- idempotent
      seen.add(channel);

      let hash = (AUDIO_SEED ^ (channel * 2654435761) ^ data.length) | 0;
      const step = Math.max(1, Math.floor(data.length / 64));
      for (let i = 0; i < data.length; i += step) hash = (Math.imul(hash, 31) + Math.floor(data[i] * 1e6)) | 0;
      const rng = mulberry32(hash >>> 0);
      for (let i = 0; i < data.length; i += 100) {
        data[i] = data[i] + (rng() - 0.5) * 0.0001;
      }
    }

    const origGetChannelData = AudioBuffer.prototype.getChannelData;
    AudioBuffer.prototype.getChannelData = markNative(function (channel) {
      const data = origGetChannelData.call(this, channel);
      noiseChannelInPlace(this, channel, data);
      return data;
    }, 'getChannelData', AudioBuffer.prototype.getChannelData);

    // copyFromChannel is a second, separate way to read the same samples --
    // fingerprint scripts that use it instead of getChannelData previously
    // bypassed the noise entirely.
    if (typeof AudioBuffer.prototype.copyFromChannel === 'function') {
      const origCopyFromChannel = AudioBuffer.prototype.copyFromChannel;
      AudioBuffer.prototype.copyFromChannel = markNative(function (destination, channel, ...rest) {
        // Force the noise for this (buffer, channel) to exist first, using
        // the real backing data, then let the real copy run so it copies
        // the now-noised samples.
        const full = origGetChannelData.call(this, channel);
        noiseChannelInPlace(this, channel, full);
        return origCopyFromChannel.call(this, destination, channel, ...rest);
      }, 'copyFromChannel', AudioBuffer.prototype.copyFromChannel);
    }
  } catch (e) {}

  if (L.fonts) try {
    const fakeFontFaces = FONTS.map((name) => new FontFace(name, 'local("' + name + '")'));
    const fontNamesLower = new Set(FONTS.map((f) => f.toLowerCase()));
    const GENERIC_FONT_FAMILIES = new Set([
      'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
      'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded',
      'emoji', 'math', 'fangsong',
    ]);

    function parseFontFamilies(fontStr) {
      const str = String(fontStr || '');
      const withoutStyle = str.replace(/^\\s*((italic|oblique|normal|small-caps|bold|bolder|lighter|[1-9]00)\\s+)+/i, '');
      const withoutSize = withoutStyle.replace(/^[^\\s,]+\\s+/, '');
      return withoutSize.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '').toLowerCase()).filter(Boolean);
    }

    function makeFakeFontFaceSet() {
      const target = new EventTarget();
      // FontFaceSet thật kế thừa từ EventTarget, nhưng new EventTarget()
      // KHÔNG tự động cho target instanceof FontFaceSet -- prototype
      // chain vẫn chỉ là EventTarget.prototype, không phải
      // FontFaceSet.prototype. document.fonts instanceof FontFaceSet
      // trên trình duyệt thật luôn là true -- thiếu dòng này là 1 phép
      // kiểm tra instanceof đơn giản cũng đủ lộ ra object bị giả.
      try {
        if (typeof FontFaceSet !== 'undefined') Object.setPrototypeOf(target, FontFaceSet.prototype);
      } catch (e) {}
      const faces = fakeFontFaces.slice();

      Object.defineProperties(target, {
        size: { get: markNative(() => faces.length, 'get size'), configurable: true },
        status: { value: 'loaded', enumerable: true, configurable: true },
        ready: { value: Promise.resolve(target), enumerable: true, configurable: true },
        onloading: { value: null, writable: true, configurable: true },
        onloadingdone: { value: null, writable: true, configurable: true },
        onloadingerror: { value: null, writable: true, configurable: true },
      });

      target.forEach = markNative(function (cb, thisArg) { faces.forEach((f) => cb.call(thisArg, f, f, target)); }, 'forEach');
      target[Symbol.iterator] = markNative(function () { return faces[Symbol.iterator](); }, '[Symbol.iterator]');
      target.entries = markNative(function () { return faces.map((f) => [f, f])[Symbol.iterator](); }, 'entries');
      target.keys = markNative(function () { return faces[Symbol.iterator](); }, 'keys');
      target.values = markNative(function () { return faces[Symbol.iterator](); }, 'values');
      target.has = markNative(function (face) { return faces.indexOf(face) !== -1; }, 'has');
      target.add = markNative(function (face) { if (faces.indexOf(face) === -1) faces.push(face); return target; }, 'add');
      target.delete = markNative(function (face) { const i = faces.indexOf(face); if (i !== -1) faces.splice(i, 1); return i !== -1; }, 'delete');
      target.clear = markNative(function () { faces.length = 0; }, 'clear');
      target.load = markNative(function () { return Promise.resolve(faces.slice()); }, 'load');
      // Real semantics: true only if every comma-separated family in the
      // shorthand would actually resolve to something available. A
      // generic family (serif, sans-serif, ...) always resolves; anything
      // else has to be in this profile's own FONTS list.
      target.check = markNative(function (font) {
        try {
          const families = parseFontFamilies(font);
          if (!families.length) return false;
          return families.every((f) => GENERIC_FONT_FAMILIES.has(f) || fontNamesLower.has(f));
        } catch (e) { return false; }
      }, 'check');

      return target;
    }

    const fakeFontFaceSet = makeFakeFontFaceSet();
    // Patch the prototype, not the 'document' instance -- real document.fonts
    // is an inherited accessor (FontFaceSource mixin on Document.prototype),
    // so patching the instance would make document.hasOwnProperty('fonts')
    // true when it should be false.
    Object.defineProperty(Document.prototype, 'fonts', {
      get: markNative(() => fakeFontFaceSet, 'get fonts', origGet(Document.prototype, 'fonts')),
      configurable: true,
      enumerable: true,
    });
  } catch (e) {}

  if (CUSTOM_UA && L.uadata) {
    try {
      const version = String(UA_MAJOR || 130);
      const brands = [
        { brand: 'Not_A Brand', version: '8' },
        { brand: 'Chromium', version: version },
        { brand: 'Google Chrome', version: version },
      ];
      const uaPlatform = PLATFORM === 'MacIntel' ? 'macOS' : PLATFORM.indexOf('Linux') === 0 ? 'Linux' : 'Windows';
      const platformVersion = uaPlatform === 'Windows' ? '10.0.0' : uaPlatform === 'macOS' ? '14.0.0' : '6.5.0';
      // Cùng lỗi với FontFaceSet/NetworkInformation phía trên -- object
      // literal {} trần trụi có prototype là Object.prototype, trong
      // khi navigator.userAgentData instanceof NavigatorUAData phải là
      // true trên trình duyệt thật. Object.create(NavigatorUAData.prototype)
      // gắn đúng prototype trước, rồi mới gán thuộc tính vào -- không
      // dùng "mượn prototype từ object thật" như NetworkInformation vì
      // ở đây đang THAY THẾ hẳn dữ liệu (customUserAgent), không có bản
      // gốc nào đáng tin để mượn.
      const uaProto = (typeof NavigatorUAData !== 'undefined') ? NavigatorUAData.prototype : Object.prototype;
      const fakeUAData = ((o, props) => { for (const k of Object.keys(props)) Object.defineProperty(o, k, { value: props[k], enumerable: true, configurable: true, writable: true }); return o; })(Object.create(uaProto), { // defineProperty, KHÔNG Object.assign: brands / platform / mobile ở NavigatorUAData.prototype là getter chỉ đọc -> assign ném lỗi, cả tầng này bị bỏ qua
        brands: brands, mobile: false, platform: uaPlatform,
        getHighEntropyValues: markNative(function () {
          return Promise.resolve({
            brands: brands, mobile: false, platform: uaPlatform, platformVersion: platformVersion,
            architecture: 'x86', bitness: '64', wow64: false, model: '',
            uaFullVersion: version + '.0.0.0', fullVersionList: brands,
          });
        }, 'getHighEntropyValues'),
        toJSON: markNative(function () { return { brands: brands, mobile: false, platform: uaPlatform }; }, 'toJSON'),
      });
      Object.defineProperty(Navigator.prototype, 'userAgentData', { get: markNative(() => fakeUAData, 'get userAgentData', origGet(Navigator.prototype, 'userAgentData')), configurable: true, enumerable: true });
    } catch (e) {}
  }

  if (L.media) try {
    function hashHex(salt) {
      // Real Chrome deviceIds are 64 hex chars (a salted SHA-256 digest);
      // matching the length (not just the shape) avoids an easy tell.
      const rng = mulberry32((MEDIA_SEED ^ salt) >>> 0);
      let out = '';
      for (let i = 0; i < 64; i++) out += (rng() * 16 | 0).toString(16);
      return out;
    }
    function makeFakeDevice(fields) {
      const obj = Object.create(MediaDeviceInfo.prototype);
      Object.defineProperties(obj, {
        deviceId: { value: fields.deviceId, enumerable: true, configurable: true },
        kind: { value: fields.kind, enumerable: true, configurable: true },
        label: { value: fields.label, enumerable: true, configurable: true },
        groupId: { value: fields.groupId, enumerable: true, configurable: true },
        toJSON: {
          value: markNative(function () {
            return { deviceId: fields.deviceId, kind: fields.kind, label: fields.label, groupId: fields.groupId };
          }, 'toJSON'),
          enumerable: false, configurable: true,
        },
      });
      return obj;
    }
    const fakeDeviceFields = [
      { deviceId: hashHex(1), kind: 'audioinput', label: '', groupId: hashHex(10) },
      { deviceId: hashHex(2), kind: 'audiooutput', label: '', groupId: hashHex(10) },
      { deviceId: hashHex(3), kind: 'videoinput', label: '', groupId: hashHex(11) },
    ];
    // Ghi đè trên MediaDevices.prototype (như hàm thật), KHÔNG gắn thẳng vào navigator.mediaDevices -- gắn vào object thì
    // Object.getOwnPropertyNames(navigator.mediaDevices) lộ ra 'enumerateDevices'. Gọi sai receiver -> để hàm gốc tự báo lỗi như thật.
    if (window.MediaDeviceInfo && window.MediaDevices && MediaDevices.prototype.enumerateDevices) {
      const origEnumerateDevices = MediaDevices.prototype.enumerateDevices;
      MediaDevices.prototype.enumerateDevices = markNative(function () {
        if (!(this instanceof MediaDevices)) return Reflect.apply(origEnumerateDevices, this, arguments);
        return Promise.resolve(fakeDeviceFields.map(makeFakeDevice));
      }, 'enumerateDevices', origEnumerateDevices);
    }
  } catch (e) {}

  if (L.avail) try {
    if (screen.availHeight === screen.height) {
      let deduction;
      if (DISPLAY_TASKBAR !== null && screen.height === DISPLAY_HEIGHT) {
        // Có bộ màn hình (fp.display): dùng ĐÚNG taskbar đã chọn lúc tạo -- cửa sổ trình duyệt đã được đặt gọn trong vùng còn lại này
        deduction = DISPLAY_TASKBAR;
      } else {
        // Profile cũ chưa có fp.display: giữ NGUYÊN cách tính cũ (không đổi thông số của profile đang dùng)
        const rng = mulberry32(((CANVAS_SEED ^ (screen.width * 2654435761) ^ screen.height) | 0) >>> 0);
        const TASKBAR_DEDUCTIONS = PLATFORM === 'MacIntel' ? [72, 76, 96] : [40, 48, 62];
        deduction = TASKBAR_DEDUCTIONS[Math.floor(rng() * TASKBAR_DEDUCTIONS.length)];
      }
      const fakeAvailHeight = Math.max(1, screen.height - deduction);
      Object.defineProperty(Screen.prototype, 'availHeight', { get: markNative(() => fakeAvailHeight, 'get availHeight', origGet(Screen.prototype, 'availHeight')), configurable: true, enumerable: true });
    }
  } catch (e) {}

  if (L.conn) try {
    if (navigator.connection) {
      const fakeConnection = new EventTarget();
      // Cùng lỗi với FontFaceSet phía trên -- navigator.connection
      // instanceof NetworkInformation phải là true trên trình duyệt
      // thật. Lấy prototype thật từ chính navigator.connection GỐC
      // (Object.getPrototypeOf) thay vì gọi tên "NetworkInformation"
      // trực tiếp -- interface này không phải lúc nào cũng lộ ra thành
      // biến toàn cục window.NetworkInformation ở mọi bản Chrome.
      try {
        Object.setPrototypeOf(fakeConnection, Object.getPrototypeOf(navigator.connection));
      } catch (e) {}
      Object.defineProperties(fakeConnection, {
        effectiveType: { value: '4g', enumerable: true, configurable: true },
        downlink: { value: 10, enumerable: true, configurable: true },
        downlinkMax: { value: Infinity, enumerable: true, configurable: true },
        rtt: { value: 50, enumerable: true, configurable: true },
        saveData: { value: false, enumerable: true, configurable: true },
        type: { value: 'wifi', enumerable: true, configurable: true },
        onchange: { value: null, writable: true, configurable: true },
      });
      Object.defineProperty(Navigator.prototype, 'connection', { get: markNative(() => fakeConnection, 'get connection', origGet(Navigator.prototype, 'connection')), configurable: true, enumerable: true });
    }
  } catch (e) {}

  // Worker / SharedWorker / ServiceWorker: KHÔNG bọc new Worker() bằng blob: nữa (CSP worker-src của web chặn blob: -> worker của web
  // không chạy -> trang hỏng / không đăng nhập được). Server chèn buildWorkerPatchSource() thẳng vào worker qua CDP trước khi code của
  // worker chạy (attachWorkerPatch trong server.js) -- không đụng gì tới trang, CSP không chặn được, áp cả module worker.
})();
`;
}

function buildWorkerPatchSource(fp, customUserAgent, layers) {
  const L = layers || fpLayersOf(null); // cùng các tầng đang bật như ở trang
  const uaMajor = customUserAgent ? extractMajorVersionFromUA(customUserAgent) : null;
  return `(() => {
/* server chỉ chèn 1 lần / worker -- không đặt cờ toàn cục (web đọc được) */
const nativeStrings = new WeakMap();
// Hàm thay thế phải giống hàm native ở mọi chỗ web hay soi: toString ra "[native code]", KHÔNG có thuộc tính prototype, KHÔNG gọi được
// bằng new, length đúng như bản gốc, và getter gọi sai receiver (getter.call({})) phải ném "Illegal invocation" -- nên bọc fn trong 1
// method (method không có prototype / không construct được) và cho getter gọi getter GỐC trước để trình duyệt tự kiểm tra receiver.
function markNative(fn, name, orig) {
  let w = fn;
  try {
    const isGet = /^get /.test(name);
    w = ({ [name](...args) { try { if (isGet && orig) Reflect.apply(orig, this, args); return Reflect.apply(fn, this, args); } catch (e) { try { if (e && typeof e === "object" && typeof e.stack === "string") e.stack = e.stack.split("\\n").filter((l) => /eval at/.test(l) || !(/^\\s*at [^(]*\\(<anonymous>:\\d+:\\d+\\)$/.test(l) || /^\\s*at <anonymous>:\\d+:\\d+$/.test(l) || /^\\s*at Reflect\\.apply \\(<anonymous>\\)$/.test(l))).join("\\n"); } catch (_) {} throw e; } } })[name]; // lỗi ném ra: chỉ bỏ các dòng stack của script chèn vào (<anonymous>:dòng:cột) + Reflect.apply, GIỮ dòng của hàm native (at Function.toString (<anonymous>)) -- CreepJS soi đúng dòng đó
    Object.defineProperty(w, 'length', { value: orig ? orig.length : fn.length, configurable: true });
  } catch (e) { w = fn; }
  try { nativeStrings.set(w, 'function ' + name + '() { [native code] }'); } catch (e) {}
  return w;
}
function origGet(obj, key) { try { const d = Object.getOwnPropertyDescriptor(obj, key); return d && d.get; } catch (e) { return undefined; } }
if (${!!L.tostring}) try {
  const origFunctionToString = Function.prototype.toString;
  function patchedToString() {
    if (nativeStrings.has(this)) return nativeStrings.get(this);
    return origFunctionToString.call(this);
  }
  const nativeToString = markNative(patchedToString, 'toString', origFunctionToString);
  Object.defineProperty(Function.prototype, 'toString', { value: nativeToString, writable: true, configurable: true, enumerable: false });
} catch (e) {}

function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CANVAS_SEED = ${JSON.stringify(fp.canvasNoiseSeed)};

if (${!!L.nav}) try {
  const proto = (typeof WorkerNavigator !== 'undefined') ? WorkerNavigator.prototype : Object.getPrototypeOf(navigator);
  Object.defineProperty(proto, 'hardwareConcurrency', { get: markNative(() => ${JSON.stringify(fp.hardwareConcurrency)}, 'get hardwareConcurrency', origGet(proto, 'hardwareConcurrency')), configurable: true, enumerable: true });
  if ('deviceMemory' in proto) {
    Object.defineProperty(proto, 'deviceMemory', { get: markNative(() => ${JSON.stringify(webDeviceMemory(fp.deviceMemory))}, 'get deviceMemory', origGet(proto, 'deviceMemory')), configurable: true, enumerable: true });
  }
  if ('platform' in proto) {
    Object.defineProperty(proto, 'platform', { get: markNative(() => ${JSON.stringify(fp.platform)}, 'get platform', origGet(proto, 'platform')), configurable: true, enumerable: true });
  }
} catch (e) {}

${customUserAgent ? `
if (${!!L.uadata}) try {
  const version = String(${JSON.stringify(uaMajor || 130)});
  const brands = [{ brand: 'Not_A Brand', version: '8' }, { brand: 'Chromium', version: version }, { brand: 'Google Chrome', version: version }];
  const uaPlatform = ${JSON.stringify(fp.platform)} === 'MacIntel' ? 'macOS' : String(${JSON.stringify(fp.platform)}).indexOf('Linux') === 0 ? 'Linux' : 'Windows';
  const uaProto = (typeof NavigatorUAData !== 'undefined') ? NavigatorUAData.prototype : Object.prototype;
  const fakeUAData = ((o, props) => { for (const k of Object.keys(props)) Object.defineProperty(o, k, { value: props[k], enumerable: true, configurable: true, writable: true }); return o; })(Object.create(uaProto), { // defineProperty, KHÔNG Object.assign: brands / platform / mobile ở NavigatorUAData.prototype là getter chỉ đọc -> assign ném lỗi, cả tầng này bị bỏ qua
    brands: brands, mobile: false, platform: uaPlatform,
    getHighEntropyValues: markNative(function () { return Promise.resolve({ brands: brands, mobile: false, platform: uaPlatform, architecture: 'x86', bitness: '64', wow64: false, model: '', uaFullVersion: version + '.0.0.0', fullVersionList: brands }); }, 'getHighEntropyValues'),
    toJSON: markNative(function () { return { brands: brands, mobile: false, platform: uaPlatform }; }, 'toJSON'),
  });
  const navProto = (typeof WorkerNavigator !== 'undefined') ? WorkerNavigator.prototype : Object.getPrototypeOf(navigator);
  Object.defineProperty(navProto, 'userAgentData', { get: markNative(() => fakeUAData, 'get userAgentData', origGet(navProto, 'userAgentData')), configurable: true, enumerable: true });
} catch (e) {}
` : ''}

if (${!!L.webgl}) try {
  const WEBGL_VENDOR = ${JSON.stringify(fp.webglVendor)};
  const WEBGL_RENDERER = ${JSON.stringify(fp.webglRenderer)};
  const WEBGL_EXTENSIONS = ${JSON.stringify(GENERIC_WEBGL_EXTENSIONS)};
  function patchWebGL(proto) {
    const origGetParameter = proto.getParameter;
    proto.getParameter = markNative(function (param) {
      if (param === 7936 || param === 37445 || param === 7937 || param === 37446) origGetParameter.call(this, 7938); // kiểm tra receiver như thật
      if (param === 7936 || param === 37445) return WEBGL_VENDOR;
      if (param === 7937 || param === 37446) return WEBGL_RENDERER;
      return origGetParameter.call(this, param);
    }, 'getParameter', proto.getParameter);
    const origReadPixels = proto.readPixels;
    proto.readPixels = markNative(function (x, y, width, height, format, type, pixels, ...rest) {
      const result = origReadPixels.call(this, x, y, width, height, format, type, pixels, ...rest);
      try {
        // Every canvas reachable from inside a worker is an OffscreenCanvas,
        // which is never "on screen" the way a captcha widget's canvas is --
        // always safe to noise, no isProbeCanvas gate needed here.
        if (${!!L.canvas} && pixels && pixels.length && format === 6408 && type === 5121) {
          let hash = (CANVAS_SEED ^ (width * 374761393) ^ height) | 0;
          const step = Math.max(1, Math.floor(pixels.length / 256));
          for (let i = 0; i < pixels.length; i += step) hash = (Math.imul(hash, 31) + pixels[i]) | 0;
          const rng = mulberry32(hash >>> 0);
          for (let i = 0; i < pixels.length; i += 4) {
            const delta = ((rng() * 3) | 0) - 1;
            pixels[i] = Math.max(0, Math.min(255, pixels[i] + delta));
            pixels[i + 1] = Math.max(0, Math.min(255, pixels[i + 1] + delta));
            pixels[i + 2] = Math.max(0, Math.min(255, pixels[i + 2] + delta));
          }
        }
      } catch (e) {}
      return result;
    }, 'readPixels', proto.readPixels);
  }
  if (typeof WebGLRenderingContext !== 'undefined') patchWebGL(WebGLRenderingContext.prototype);
  if (typeof WebGL2RenderingContext !== 'undefined') patchWebGL(WebGL2RenderingContext.prototype);
} catch (e) {}

if (${!!L.canvas}) try {
  // OffscreenCanvas 2D fingerprinting inside a worker was previously
  // untouched -- getImageData/convertToBlob noise only existed on the
  // main thread. This mirrors that defense for the worker context.
  if (typeof OffscreenCanvasRenderingContext2D !== 'undefined') {
    function noiseUint8ClampedArray(data, seedMix) {
      let hash = (CANVAS_SEED ^ seedMix) | 0;
      const step = Math.max(1, Math.floor(data.length / 256));
      for (let i = 0; i < data.length; i += step) hash = (Math.imul(hash, 31) + data[i]) | 0;
      const rng = mulberry32(hash >>> 0);
      for (let i = 0; i < data.length; i += 4) {
        const delta = ((rng() * 3) | 0) - 1;
        data[i] += delta; data[i + 1] += delta; data[i + 2] += delta;
      }
    }

    const origGetImageData = OffscreenCanvasRenderingContext2D.prototype.getImageData;
    OffscreenCanvasRenderingContext2D.prototype.getImageData = markNative(function (...args) {
      const result = origGetImageData.apply(this, args);
      noiseUint8ClampedArray(result.data, (result.width * 374761393) ^ result.height);
      return result;
    }, 'getImageData', OffscreenCanvasRenderingContext2D.prototype.getImageData);

    if (typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.convertToBlob) {
      const origConvertToBlob = OffscreenCanvas.prototype.convertToBlob;
      OffscreenCanvas.prototype.convertToBlob = markNative(function (...args) {
        const ctx2d = this.getContext && this.getContext('2d');
        if (!ctx2d) return origConvertToBlob.apply(this, args); // WebGL canvases are covered by the patched readPixels above
        const w = this.width || 1, h = this.height || 1;
        const clone = new OffscreenCanvas(w, h);
        const cctx = clone.getContext('2d');
        cctx.drawImage(this, 0, 0);
        try {
          const imageData = origGetImageData.call(cctx, 0, 0, w, h);
          noiseUint8ClampedArray(imageData.data, (w * 374761393) ^ h);
          cctx.putImageData(imageData, 0, 0);
        } catch (e) { /* tainted -- ship the clean clone */ }
        return origConvertToBlob.apply(clone, args);
      }, 'convertToBlob', OffscreenCanvas.prototype.convertToBlob);
    }
  }
} catch (e) {}
})();
`;
}

function buildBaseStealthInitScript() {
  return `
(() => {
  try {
    // Chỉ chạy trên trang web thật -- xem comment y hệt trong
    // buildFingerprintInitScript(). Không có lý do gì để patch
    // navigator.webdriver/Function.prototype.toString trên các trang
    // nội bộ của Chrome.
    if (!/^https?:$/.test(location.protocol) && !(location.protocol === 'about:' && /^https?:/.test(self.origin))) return; // iframe about:blank / srcdoc CÙNG origin với trang (web hay tạo để soi: lấy hàm gốc / toString chưa bị vá từ trong iframe) -> phải vá luôn
    if (navigator.webdriver !== true) return; // flag already did its job -- nothing to patch

    const nativeStrings = new WeakMap();
    // Hàm thay thế phải giống hàm native ở mọi chỗ web hay soi: toString ra "[native code]", KHÔNG có thuộc tính prototype, KHÔNG gọi được
    // bằng new, length đúng như bản gốc, và getter gọi sai receiver (getter.call({})) phải ném "Illegal invocation" -- nên bọc fn trong 1
    // method (method không có prototype / không construct được) và cho getter gọi getter GỐC trước để trình duyệt tự kiểm tra receiver.
    function markNative(fn, name, orig) {
      let w = fn;
      try {
        const isGet = /^get /.test(name);
        w = ({ [name](...args) { try { if (isGet && orig) Reflect.apply(orig, this, args); return Reflect.apply(fn, this, args); } catch (e) { try { if (e && typeof e === "object" && typeof e.stack === "string") e.stack = e.stack.split("\\n").filter((l) => /eval at/.test(l) || !(/^\\s*at [^(]*\\(<anonymous>:\\d+:\\d+\\)$/.test(l) || /^\\s*at <anonymous>:\\d+:\\d+$/.test(l) || /^\\s*at Reflect\\.apply \\(<anonymous>\\)$/.test(l))).join("\\n"); } catch (_) {} throw e; } } })[name]; // lỗi ném ra: chỉ bỏ các dòng stack của script chèn vào (<anonymous>:dòng:cột) + Reflect.apply, GIỮ dòng của hàm native (at Function.toString (<anonymous>)) -- CreepJS soi đúng dòng đó
        Object.defineProperty(w, 'length', { value: orig ? orig.length : fn.length, configurable: true });
      } catch (e) { w = fn; }
      try { nativeStrings.set(w, 'function ' + name + '() { [native code] }'); } catch (e) {}
      return w;
    }
    function origGet(obj, key) { try { const d = Object.getOwnPropertyDescriptor(obj, key); return d && d.get; } catch (e) { return undefined; } }
    try {
      const origFunctionToString = Function.prototype.toString;
      function patchedToString() {
        if (nativeStrings.has(this)) return nativeStrings.get(this);
        return Reflect.apply(origFunctionToString, this, arguments);
      }
      const nativeToString = markNative(patchedToString, 'toString', origFunctionToString);
      Object.defineProperty(Function.prototype, 'toString', { value: nativeToString, writable: true, configurable: true, enumerable: false });
    } catch (e) { /* fallback patch below still applies either way */ }

    Object.defineProperty(Navigator.prototype, 'webdriver', {
      get: markNative(() => false, 'get webdriver', origGet(Navigator.prototype, 'webdriver')), // false, matching real Chrome -- never undefined
      configurable: true,
      enumerable: true,
    });
  } catch (e) {}
})();
`;
}

module.exports = {
  FP_LAYERS, uaMetadataFor, webDeviceMemory,
  fpLayersOf, fpLayerDef, fpLayersFor, adaptGpuToHost, parseGpu, buildWorkerPatchSource, generateFingerprint, normalizeFingerprint, buildFingerprintInitScript, buildBaseStealthInitScript, PRESETS, presetsForHost, pickWeighted, extractMajorVersionFromUA, screenForViewport, STANDARD_SCREEN_RESOLUTIONS, buildDisplay, validDisplay, maxHostScreen, WINDOW_FRAME };