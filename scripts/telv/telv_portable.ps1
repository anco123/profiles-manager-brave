# scripts/telv/telv_portable.ps1
# -----------------------------------------------------------------------------
# Thao tac voi Telegram Portable bang HANH VI NGUOI DUNG THAT:
#   - chuot / phim that (SendInput), di chuot tu tu toi diem bam
#   - doc man hinh: chup cua so (PrintWindow) + OCR offline cua Windows
#   - bam theo CHU doc duoc tren man hinh (OCR tra ca toa do chu), khong phu thuoc kich thuoc cua so
# KHONG chen code vao Telegram, KHONG goi API Telegram, KHONG doc bo nho an.
#
# Khoa dung cua so Portable theo -workdir cua tien trinh (khong dung ban Telegram Desktop da cai).
#
# Action:
#   shot   : chuan hoa cua so + chup (de can chinh / xem)
#   phone  : mo menu / Settings, doc so dien thoai cua account
#   code   : mo chat dich vu "Telegram" (777000), doc ma dang nhap trong tin moi nhat
#   dark   : nhin man hinh, giao dien dang sang -> mo menu, bat "Night Mode" (da toi thi thoi)
#   state  : CHI NHIN man hinh (khong bam): da dang nhap / chua dang nhap / khong ro
#
# Dong cuoi stdout luon la:  RESULT {json}
#   phone -> {"ok":true,"phone":"+84..."}      code -> {"ok":true,"code":"12345"}
#   state -> {"ok":true,"state":"loggedIn"|"loggedOut"|"unknown","seen":"..."}
#   loi   -> {"ok":false,"error":"..."}
# Dung:
#   powershell -NoProfile -ExecutionPolicy Bypass -File telv_portable.ps1 -Action phone -Profile 2
# -----------------------------------------------------------------------------
param(
  [Parameter(Mandatory = $true)][ValidateSet('shot', 'phone', 'code', 'dark', 'state', 'close')][string]$Action,
  [Parameter(Mandatory = $true)][string]$Profile,
  [string]$Root = '',             # bo trong -> TG_PORTABLE_ROOT trong file .env cua project (server luon truyen -Root)
  [string]$ShotDir = '',          # co gia tri -> luu anh tung buoc vao day (debug)
  [string]$ChatName = 'Telegram'  # ten chat dich vu 777000
)

$ErrorActionPreference = 'Stop'

if (-not $Root) { # chay tay khong truyen -Root -> doc TG_PORTABLE_ROOT tu file .env cua project (cung 1 cho voi server)
  $Root = '..\tele_portable_data_2PF'
  $envFile = Join-Path $PSScriptRoot '..\..\.env'
  if (Test-Path $envFile) {
    foreach ($l in Get-Content $envFile -Encoding UTF8) { if ($l -match '^\s*TG_PORTABLE_ROOT\s*=\s*(.+?)\s*$') { $Root = $Matches[1].Trim('"', "'") } }
  }
  if (-not [IO.Path]::IsPathRooted($Root)) { $Root = [IO.Path]::GetFullPath((Join-Path (Join-Path $PSScriptRoot '..\..') $Root)) }
}

function Result($obj) { Write-Output ('RESULT ' + ($obj | ConvertTo-Json -Compress)) }
function Fail($msg) { Result @{ ok = $false; error = $msg }; exit 1 }

# ---------------------------------------------------------------- Win32
Add-Type -ReferencedAssemblies System.Drawing @"
using System;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Drawing.Drawing2D;

public class TgUi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int ht, bool repaint);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);

  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public InputUnion U; }

  static Random rnd = new Random();
  static void Send(INPUT[] a) { SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))); }

  // ---- phim
  static INPUT Vk(ushort vk, bool up) { INPUT i = new INPUT(); i.type = 1; i.U.ki.wVk = vk; i.U.ki.dwFlags = up ? 2u : 0u; return i; }
  static INPUT Ch(char c, bool up) { INPUT i = new INPUT(); i.type = 1; i.U.ki.wScan = (ushort)c; i.U.ki.dwFlags = 4u | (up ? 2u : 0u); return i; }
  public static void Press(ushort vk) { Send(new INPUT[] { Vk(vk, false) }); System.Threading.Thread.Sleep(40 + rnd.Next(60)); Send(new INPUT[] { Vk(vk, true) }); }
  public static void Combo(ushort mod, ushort vk) {
    Send(new INPUT[] { Vk(mod, false) }); System.Threading.Thread.Sleep(60 + rnd.Next(60));
    Press(vk); System.Threading.Thread.Sleep(40 + rnd.Next(40));
    Send(new INPUT[] { Vk(mod, true) });
  }
  public static void TypeText(string s) {
    foreach (char c in s) {
      Send(new INPUT[] { Ch(c, false) }); System.Threading.Thread.Sleep(30 + rnd.Next(50));
      Send(new INPUT[] { Ch(c, true) }); System.Threading.Thread.Sleep(60 + rnd.Next(120));
    }
  }

  // ---- chuot: di tu tu (ease in-out + rung nhe) toi diem roi moi bam
  static INPUT MouseAbs(int x, int y, uint extra) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
    INPUT i = new INPUT(); i.type = 0;
    i.U.mi.dx = (int)Math.Round((x - vx) * 65535.0 / (vw - 1));
    i.U.mi.dy = (int)Math.Round((y - vy) * 65535.0 / (vh - 1));
    i.U.mi.dwFlags = 0x0001u | 0x8000u | 0x4000u | extra; // MOVE | ABSOLUTE | VIRTUALDESK
    return i;
  }
  public static void MoveTo(int x, int y) {
    POINT p; GetCursorPos(out p);
    double dist = Math.Sqrt((x - p.X) * (x - p.X) + (y - p.Y) * (y - p.Y));
    int steps = Math.Max(8, Math.Min(45, (int)(dist / 18)));
    double bend = (rnd.NextDouble() - 0.5) * Math.Min(60, dist * 0.15);
    for (int s = 1; s <= steps; s++) {
      double t = (double)s / steps, e = t < 0.5 ? 2 * t * t : 1 - Math.Pow(-2 * t + 2, 2) / 2;
      double off = Math.Sin(Math.PI * t) * bend;
      double dx = x - p.X, dy = y - p.Y, len = Math.Max(1, dist);
      int cx = (int)Math.Round(p.X + dx * e - dy / len * off), cy = (int)Math.Round(p.Y + dy * e + dx / len * off);
      Send(new INPUT[] { MouseAbs(cx, cy, 0) });
      System.Threading.Thread.Sleep(6 + rnd.Next(10));
    }
    Send(new INPUT[] { MouseAbs(x, y, 0) });
  }
  public static void Click(int x, int y) {
    MoveTo(x, y);
    System.Threading.Thread.Sleep(120 + rnd.Next(220));
    Send(new INPUT[] { MouseAbs(x, y, 0x0002u) });           // LEFTDOWN
    System.Threading.Thread.Sleep(50 + rnd.Next(70));
    Send(new INPUT[] { MouseAbs(x, y, 0x0004u) });           // LEFTUP
  }

  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);

  // ---- cua so
  public static void ForceForeground(IntPtr h) {
    uint fg = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
    uint tg = GetWindowThreadProcessId(h, IntPtr.Zero);
    AttachThreadInput(fg, tg, true);
    if (IsIconic(h)) ShowWindow(h, 9);
    BringWindowToTop(h); SetForegroundWindow(h);
    AttachThreadInput(fg, tg, false);
  }
  public static bool IsFront(IntPtr h) { return GetForegroundWindow() == h; }
  // Diem (x,y) tren man hinh co dung la cua so h khong (khong bi cua so khac -- VD Portable khac -- de len)
  public static bool TopAt(IntPtr h, int x, int y) { POINT p; p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2) == h; }
  // Keo cua so len tren cung (nhu bam vao thanh tieu de) roi xin focus lai
  public static void Raise(IntPtr h) {
    SetWindowPos(h, (IntPtr)(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);   // TOPMOST
    SetWindowPos(h, (IntPtr)(-2), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040);   // NOTOPMOST -- van o tren, khong ghim
    ForceForeground(h);
  }
  // Luon PHONG TO cua so (nhu bam nut phong to) -- bo cuc on dinh, chu de doc. Khong ep kich thuoc cu the (Telegram tu bat ve).
  // Tra ve true neu vua doi trang thai cua so (can cho app ve lai giao dien).
  public static bool Normalize(IntPtr h) {
    bool changed = false;
    if (IsIconic(h)) { ShowWindow(h, 9); changed = true; }
    ForceForeground(h);
    if (!IsZoomed(h)) { ShowWindow(h, 3); changed = true; }   // SW_MAXIMIZE
    return changed;
  }
  public static int[] Rect(IntPtr h) { RECT r; GetWindowRect(h, out r); return new int[] { r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top }; }

  // Do sang trung binh (0..255) cua cua so -- nhin man hinh xem giao dien dang sang hay toi (lay mau thua, bo vien 5%)
  public static int Brightness(IntPtr h) {
    RECT r; GetWindowRect(h, out r);
    int w = r.Right - r.Left, ht = r.Bottom - r.Top; long sum = 0; int n = 0;
    using (Bitmap bmp = new Bitmap(w, ht)) {
      using (Graphics g = Graphics.FromImage(bmp)) { IntPtr hdc = g.GetHdc(); PrintWindow(h, hdc, 2); g.ReleaseHdc(hdc); }
      for (int y = ht / 20; y < ht - ht / 20; y += 12)
        for (int x = w / 20; x < w - w / 20; x += 12) { Color c = bmp.GetPixel(x, y); sum += (c.R * 299 + c.G * 587 + c.B * 114) / 1000; n++; }
    }
    return n == 0 ? 0 : (int)(sum / n);
  }

  // Chup cua so, phong to 'scale' lan cho OCR doc chu nho chuan hon
  public static void Cap(IntPtr h, string path, int scale) {
    RECT r; GetWindowRect(h, out r);
    int w = r.Right - r.Left, ht = r.Bottom - r.Top;
    using (Bitmap bmp = new Bitmap(w, ht)) {
      using (Graphics g = Graphics.FromImage(bmp)) { IntPtr hdc = g.GetHdc(); PrintWindow(h, hdc, 2); g.ReleaseHdc(hdc); }
      using (Bitmap big = new Bitmap(w * scale, ht * scale)) {
        using (Graphics g2 = Graphics.FromImage(big)) {
          g2.InterpolationMode = InterpolationMode.HighQualityBicubic;
          g2.DrawImage(bmp, 0, 0, w * scale, ht * scale);
        }
        big.Save(path, System.Drawing.Imaging.ImageFormat.Png);
      }
    }
  }
}
"@
[void][TgUi]::SetProcessDPIAware()

$VK = @{ ESC = 0x1B; ENTER = 0x0D; DOWN = 0x28; END = 0x23; CTRL = 0x11; A = 0x41; BACK = 0x08 }

# ---------------------------------------------------------------- OCR (Windows.Media.Ocr, offline)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
$script:AsTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $script:AsTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }

$script:Ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US'))
if ($null -eq $script:Ocr) { $script:Ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if ($null -eq $script:Ocr) { Fail 'Khong tao duoc OCR engine (Windows.Media.Ocr)' }

$SCALE = 2
$script:shotN = 0
$tmpDir = if ($ShotDir) { $ShotDir } else { $env:TEMP }
if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Force $tmpDir | Out-Null }

# Chup + OCR -> danh sach dong { text, x, y, w, h } (toa do man hinh that, tam dong = x+w/2, y+h/2)
function Read-Screen($tag) {
  $script:shotN++
  $png = Join-Path $tmpDir ('telv-{0}-{1:00}-{2}.png' -f $Profile, $script:shotN, $tag)
  [TgUi]::Cap($script:H_PTR, $png, $SCALE)
  $f = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($png)) ([Windows.Storage.StorageFile])
  $s = Await ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $d = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $b = Await ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Await ($script:Ocr.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult])
  $s.Dispose()
  if (-not $ShotDir) { Remove-Item $png -ErrorAction SilentlyContinue }   # khong debug -> khong giu anh (co the chua ma)
  $r = [TgUi]::Rect($script:H_PTR)
  $lines = @()
  foreach ($ln in $res.Lines) {
    $xs = $ln.Words | ForEach-Object { $_.BoundingRect.X }; $ys = $ln.Words | ForEach-Object { $_.BoundingRect.Y }
    $xe = $ln.Words | ForEach-Object { $_.BoundingRect.X + $_.BoundingRect.Width }; $ye = $ln.Words | ForEach-Object { $_.BoundingRect.Y + $_.BoundingRect.Height }
    $x0 = ($xs | Measure-Object -Minimum).Minimum; $y0 = ($ys | Measure-Object -Minimum).Minimum
    $x1 = ($xe | Measure-Object -Maximum).Maximum; $y1 = ($ye | Measure-Object -Maximum).Maximum
    $lines += [pscustomobject]@{
      text = $ln.Text
      x = [int]($r[0] + $x0 / $SCALE); y = [int]($r[1] + $y0 / $SCALE)
      w = [int](($x1 - $x0) / $SCALE); h = [int](($y1 - $y0) / $SCALE)
    }
  }
  Write-Host ('    [ocr:{0}] {1} dong' -f $tag, $lines.Count)
  return , $lines
}

# Bam vao dong chu khop regex (dong dau tien, hoac dong co y lon nhat neu -Last)
function Click-Text($lines, $pattern, [switch]$Last) {
  $hits = @($lines | Where-Object { $_.text -match $pattern })
  if ($hits.Count -eq 0) { return $false }
  $t = if ($Last) { $hits | Sort-Object y | Select-Object -Last 1 } else { $hits[0] }
  $cx = $t.x + [int]([Math]::Min($t.w, 120) / 2); $cy = $t.y + [int]($t.h / 2)
  Write-Host ("    bam vao chu '{0}' tai ({1},{2})" -f $t.text, $cx, $cy)
  Safe-Click $cx $cy
  return $true
}

function Ensure-Front {
  if (-not [TgUi]::IsFront($script:H_PTR)) { [TgUi]::ForceForeground($script:H_PTR); Start-Sleep -Milliseconds 300 }
  if (-not [TgUi]::IsFront($script:H_PTR)) { [TgUi]::Raise($script:H_PTR); Start-Sleep -Milliseconds 400 }
}
# AN TOAN: chi bam khi diem bam THAT SU la cua so Portable nay -- bi cua so khac che (Portable khac, AnyDesk...) thi DUNG, khong bam nham
function Safe-Click([int]$x, [int]$y) {
  Ensure-Front
  if (-not [TgUi]::TopAt($script:H_PTR, $x, $y)) { [TgUi]::Raise($script:H_PTR); Start-Sleep -Milliseconds 500 }
  if (-not [TgUi]::TopAt($script:H_PTR, $x, $y)) { Fail ("Cua so Portable dang bi cua so khac che tai ({0},{1}) -- dung lai, khong bam nham" -f $x, $y) }
  [TgUi]::Click($x, $y)
}
# Phim / go chu: di vao cua so dang focus -> chi gui khi Portable nay dang focus
function Need-Front {
  Ensure-Front
  if (-not [TgUi]::IsFront($script:H_PTR)) {
    # Windows khong cho tu lay focus (VD AnyDesk dang giu) -> bam 1 lan vao thanh tieu de, nhu nguoi bam vao cua so
    $r = [TgUi]::Rect($script:H_PTR)
    $tx = $r[0] + [int]($r[2] * 0.5); $ty = [Math]::Max($r[1], 0) + 12
    Write-Host ("    bam thanh tieu de ({0},{1}) de lay focus" -f $tx, $ty)
    Safe-Click $tx $ty; Start-Sleep -Milliseconds 400
  }
  if (-not [TgUi]::IsFront($script:H_PTR)) { Fail 'Khong dua duoc Portable len focus (cua so khac dang giu focus) -- dung lai, khong go nham' }
}
# Dua ve man hinh chinh (dong chat / menu dang mo), roi mo menu ba gach: nut khong co chu, nam BEN TRAI o "Search", cung hang.
# Vi tri tinh theo chu "Search" doc duoc, khong theo mep cua so (cua so phong to bi Windows day vien ra ngoai 8px).
# Khoang cach nut -> chu "Search" ti le voi co chu (thang giao dien 100/125/150%...): ~4.5 lan chieu cao chu.
# Tra ve cac dong OCR cua menu dang mo.
function Open-Menu {
  $menuRx = '(?i)^(Settings|Saved Messages|Contacts|My Profile|New Group|Calls|Night Mode)$'
  Key 'ESC' 3
  $lines = Read-Screen 'home'
  # Menu dang mo san (Esc khong dong duoc) -> nguoi dung dung luon menu dang mo
  if (@($lines | Where-Object { $_.text -match $menuRx }).Count -ge 2) { Write-Host '    menu dang mo san'; return , $lines }
  $search = $lines | Where-Object { $_.text -match '^Search' } | Select-Object -First 1
  if (-not $search) {
    # Lop phu nao do che cot trai -> bam vao vung trong ben phai cua so (nhu nguoi bam ra ngoai de dong) roi doc lai
    $r = [TgUi]::Rect($script:H_PTR)
    $cx = $r[0] + [int]($r[2] * 0.75); $cy = $r[1] + [int]($r[3] * 0.15)
    Write-Host ("    khong thay Search -- bam ra ngoai ({0},{1}) de dong lop phu" -f $cx, $cy)
    Safe-Click $cx $cy; Start-Sleep -Milliseconds 900
    $lines = Read-Screen 'home2'
    if (@($lines | Where-Object { $_.text -match $menuRx }).Count -ge 2) { return , $lines }
    $search = $lines | Where-Object { $_.text -match '^Search' } | Select-Object -First 1
  }
  if (-not $search) { Fail 'Khong thay o Search o cot trai -- khong dinh vi duoc nut menu' }
  $my = $search.y + [int]($search.h / 2)
  $u = [Math]::Max(8, $search.h)
  foreach ($k in 4.5, 3.8, 5.3) {   # menu khong mo -> lech chut thu lai; lan nao cung doc lai man hinh de kiem tra
    $mx = $search.x - [int]($k * $u)
    Write-Host ("    bam nut menu tai ({0},{1})" -f $mx, $my)
    Safe-Click $mx $my
    Start-Sleep -Milliseconds 900
    $lines = Read-Screen 'menu'
    if (@($lines | Where-Object { $_.text -match $menuRx }).Count -ge 2) { return , $lines }
    Key 'ESC' 2
  }
  Fail 'Bam nut menu khong mo duoc menu (khong thay Settings / Saved Messages...)'
}

function Key($name, $n = 1) { for ($i = 0; $i -lt $n; $i++) { Need-Front; [TgUi]::Press($VK[$name]); Start-Sleep -Milliseconds (180 + (Get-Random -Max 200)) } }

# Ghep cac dong OCR thanh hang dung thu tu mat doc (tren -> duoi, trai -> phai). Chu dam "Login code:" va phan sau co the bi OCR tach
# thanh 2 dong lech nhau 1-2px -> sap theo y don thuan se dao nguoc thu tu, tim khong ra ma.
function Join-Rows($lines) {
  $rows = @(); $cur = @(); $cy = 0; $ch = 0
  foreach ($l in @($lines | Sort-Object { $_.y + $_.h / 2 })) {
    $mid = $l.y + $l.h / 2
    if ($cur.Count -and [Math]::Abs($mid - $cy) -gt ([Math]::Max($ch, $l.h) * 0.5)) { $rows += (($cur | Sort-Object x | ForEach-Object { $_.text }) -join ' '); $cur = @() }
    if (-not $cur.Count) { $cy = $mid; $ch = $l.h }
    $cur += $l
  }
  if ($cur.Count) { $rows += (($cur | Sort-Object x | ForEach-Object { $_.text }) -join ' ') }
  return ($rows -join "`n")
}
# Ma dang nhap trong khung chat, cu -> moi. Tin nhan theo NGON NGU cua account (Login code: / Ma dang nhap: / ...) -> khong dua vao chu "code":
# nhan ca day 5-6 so dung ngay sau dau hai cham. OCR co the chen dau cach giua cac so ("1 1129") -> bo dau cach.
function Find-Codes([string]$text) {
  $out = @()
  foreach ($m in [regex]::Matches($text, '(?i)(?:code\D{0,20}|[:;]\s*)(\d(?: ?\d){4,5})(?![\d:])')) { $out += $m.Groups[1].Value.Replace(' ', '') }
  return , $out
}

# ---------------------------------------------------------------- 1) khoa cua so Portable
$workdir = Join-Path (Join-Path $Root $Profile) 'Telegram'
# So -workdir cua tien trinh voi folder nay (bo qua / hay \ va dau \ cuoi): Telegram tu mo lai sau khi doi cai dat
# dung dang `-workdir "C:/.../Telegram/" -noupdate -tosettings`
$wantDir = $workdir.Replace('/', '\').TrimEnd('\').ToLower()
$procs = @(Get-CimInstance Win32_Process -Filter "Name='Telegram.exe'" | Where-Object {
    $m = [regex]::Match([string]$_.CommandLine, '-workdir\s+(?:"([^"]+)"|(\S+))', 'IgnoreCase')
    if (-not $m.Success) { return $false }
    $d = if ($m.Groups[1].Success) { $m.Groups[1].Value } else { $m.Groups[2].Value }
    $d.Replace('/', '\').TrimEnd('\').ToLower() -eq $wantDir })
if ($procs.Count -eq 0) { Fail "Telegram Portable profile '$Profile' chua chay (workdir: $workdir)" }
if ($procs.Count -gt 1) { Fail "Co $($procs.Count) tien trinh khop workdir '$workdir' -- dung lai cho an toan" }
$tgProc = Get-Process -Id $procs[0].ProcessId
$script:H_PTR = $tgProc.MainWindowHandle
if ($script:H_PTR -eq [IntPtr]::Zero) { Fail 'Khong lay duoc cua so chinh cua Telegram Portable' }
Write-Host ("[telv] Portable profile {0}: PID={1}, HWND={2}" -f $Profile, $tgProc.Id, $script:H_PTR)

$changed = [TgUi]::Normalize($script:H_PTR)
Start-Sleep -Milliseconds $(if ($changed) { 1800 } else { 700 })
Write-Host ('[telv] Cua so: ' + ([TgUi]::Rect($script:H_PTR) -join ',') + $(if ([TgUi]::IsZoomed($script:H_PTR)) { ' (phong to)' } else { ' (CHUA phong to duoc)' }))

# ---------------------------------------------------------------- 2) action
switch ($Action) {

  'close' {
    # Bam dau X o goc tren ben phai, nhu nguoi dung. "Show tray icon" da tat -> Telegram thoat han; con bat -> chi thu xuong khay (closed = false).
    # Cua so phong to bi day vien ra ngoai man hinh -> tinh goc theo phan nhin thay duoc (giao voi vung lam viec cua man hinh).
    Add-Type -AssemblyName System.Windows.Forms
    $r = [TgUi]::Rect($script:H_PTR); $wa = [System.Windows.Forms.Screen]::FromHandle($script:H_PTR).WorkingArea
    $k = [Math]::Max(1.0, [TgUi]::GetDpiForWindow($script:H_PTR) / 96.0)
    $cx = [Math]::Min($r[0] + $r[2], $wa.Right) - [int](14 * $k); $cy = [Math]::Max($r[1], $wa.Top) + [int](11 * $k)
    Write-Host ("    bam dau X tai ({0},{1})" -f $cx, $cy)
    Safe-Click $cx $cy
    $closed = $tgProc.WaitForExit(10000)
    Write-Host $(if ($closed) { '    Telegram da thoat han' } else { '    Telegram CHUA thoat (con Show tray icon?)' })
    Result @{ ok = $true; closed = $closed }
  }

  'shot' {
    $lines = Read-Screen 'shot'
    $lines | ForEach-Object { Write-Host ('    ({0},{1}) {2}' -f $_.x, $_.y, $_.text) }
    Result @{ ok = $true }
  }

  'phone' {
    $lines = Open-Menu
    $rx = '\+\s?\d[\d \-]{6,16}\d'
    # Username: CHỈ tìm ở trang Settings, đúng dòng "@ten" NGAY DƯỚI số điện thoại (đầu trang: tên / số / @username). Menu & danh sách chat
    # phía sau có thể có "@..." của người khác (12/12/2026: Portable 2 đọc nhầm 1 mention trong chat) -> không lấy ở đó.
    # Đọc chính xác: BẤM vào dòng username -> Telegram tự copy "@ten" vào clipboard -> đọc clipboard (OCR dễ nhầm l / I / 0 / O);
    # clipboard của người dùng được giữ lại và trả về như cũ. Không copy được thì dùng chữ OCR.
    $urx = '^@([A-Za-z][A-Za-z0-9_]{3,31})$'
    $hit = $lines | Where-Object { $_.text -match $rx } | Select-Object -First 1
    $username = ''
    if (Click-Text $lines '^Settings$') {
      Start-Sleep -Milliseconds 1200
      $sl = Read-Screen 'settings'
      $sp = $sl | Where-Object { $_.text -match $rx } | Sort-Object y | Select-Object -First 1
      if ($sp) {
        if (-not $hit) { $hit = $sp }
        $uhit = $sl | Where-Object { $_.text.Trim() -match '^@' -and $_.y -gt $sp.y -and $_.y -lt ($sp.y + 70) -and [Math]::Abs($_.x - $sp.x) -lt 60 } | Sort-Object y | Select-Object -First 1
        if ($uhit) {
          $ocrName = ''
          if ($uhit.text.Trim() -match $urx) { $ocrName = $Matches[1] }
          $oldClip = $null; try { $oldClip = Get-Clipboard -Raw -ErrorAction Stop } catch {}
          try { Set-Clipboard -Value ' ' -ErrorAction Stop } catch {}
          Safe-Click ($uhit.x + [int]([Math]::Min($uhit.w, 120) / 2)) ($uhit.y + [int]($uhit.h / 2))
          Start-Sleep -Milliseconds 900
          $clip = ''; try { $clip = [string](Get-Clipboard -Raw -ErrorAction Stop) } catch {}
          $clip = $clip.Trim() -replace '^(https?://)?t\.me/', '@'
          if ($clip -match $urx) { $username = $Matches[1]; Write-Host '    username: doc tu clipboard (bam vao dong username)' }
          elseif ($ocrName) { $username = $ocrName; Write-Host '    username: clipboard khong co -- dung chu OCR' }
          try { if ($null -ne $oldClip -and $oldClip -ne '') { Set-Clipboard -Value $oldClip } else { Set-Clipboard -Value $null } } catch {}
        }
      }
    }
    Key 'ESC' 3
    if (-not $hit) { Fail 'Khong doc duoc so dien thoai (khong thay dong dang +84...)' }
    $phone = '+' + (([regex]::Match($hit.text, $rx).Value) -replace '[^\d]', '')
    Write-Host ('    so dien thoai: {0}***{1}' -f $phone.Substring(0, 4), $phone.Substring($phone.Length - 3))
    if ($username) { Write-Host ('    username: {0}***' -f $username.Substring(0, 3)) } else { Write-Host '    username: (khong thay dong @ duoi so dien thoai)' }
    Result @{ ok = $true; phone = $phone; username = $username }
  }

  'state' {
    # Chi doc man hinh, KHONG bam / go gi (Esc cung khong -- man chua dang nhap Esc co the lui buoc).
    # Chua dang nhap: man chao "Start Messaging" (da soi Portable 1, 12/2026) + cac man dang nhap tiep theo (QR / so dien thoai / ma / mat khau)
    # Da dang nhap: cot trai co o "Search" (giao dien chinh)
    $lines = Read-Screen 'state'
    $outRx = '(?i)^(Start Messaging|Welcome to the official Telegram|Log in to Telegram|Log in using phone number|Quick log in using QR|Scan from mobile|Your Phone Number|Please confirm your country code|Enter the code|We.ve sent|Cloud password check|Enter your password)'
    $out = $lines | Where-Object { $_.text -match $outRx } | Select-Object -First 1
    $in = $lines | Where-Object { $_.text -match '^Search' } | Select-Object -First 1
    # Vua mo Portable: o Search co the hien 'x' thay vi chu 'Search' (da gap Portable 2, 12/12/2026). Man dang nhap chi co vai dong chu;
    # giao dien chinh (danh sach chat) co hang chuc dong -> khong thay man dang nhap + >= 20 dong = da dang nhap
    if (-not $in -and -not $out -and $lines.Count -ge 20) { $in = [pscustomobject]@{ text = ('danh sach chat ({0} dong)' -f $lines.Count) } }
    if ($out -and -not $in) { Write-Host ("    chua dang nhap (thay '{0}')" -f $out.text); Result @{ ok = $true; state = 'loggedOut'; seen = $out.text } }
    elseif ($in -and -not $out) { Write-Host '    da dang nhap (thay o Search)'; Result @{ ok = $true; state = 'loggedIn'; seen = 'Search' } }
    else { Write-Host ("    khong ro trang thai ({0} dong chu)" -f $lines.Count); Result @{ ok = $true; state = 'unknown'; seen = (($lines | Select-Object -First 4 | ForEach-Object { $_.text }) -join ' | ') } }
  }

  'dark' {
    # Nhin man hinh: nen toi (do sang thap) = dang Night Mode. Sang -> mo menu, bam dong "Night Mode" (cong tac), nhin lai lan nua.
    Key 'ESC' 3
    $b = [TgUi]::Brightness($script:H_PTR)
    Write-Host "    do sang giao dien: $b / 255"
    if ($b -lt 90) { Result @{ ok = $true; dark = $true; changed = $false }; break }
    $lines = Open-Menu
    if (-not (Click-Text $lines '(?i)^Night Mode')) { Key 'ESC' 3; Fail 'Menu khong co dong "Night Mode"' }
    Start-Sleep -Milliseconds 1500
    Key 'ESC' 3
    Start-Sleep -Milliseconds 500
    $b2 = [TgUi]::Brightness($script:H_PTR)
    Write-Host "    sau khi bat Night Mode: $b2 / 255"
    if ($b2 -ge 90) { Fail "Da bam Night Mode nhung giao dien van sang ($b2)" }
    Result @{ ok = $true; dark = $true; changed = $true }
  }

  'code' {
    # Mo chat dich vu bang o tim kiem: bam o "Search" -> go ten -> bam ket qua co dung ten do
    Key 'ESC' 3
    $lines = Read-Screen 'home'
    # Nho vi tri o Search TRUOC khi go -- go xong chu goi y "Search" mat, o tim kiem lai chua dung chu ten chat
    $sb = $lines | Where-Object { $_.text -match '^Search' } | Select-Object -First 1
    if (-not $sb) { Fail 'Khong thay o Search o cot trai' }
    [void](Click-Text $lines '^Search')
    Start-Sleep -Milliseconds 500
    Need-Front; [TgUi]::TypeText($ChatName)
    Start-Sleep -Milliseconds 1500
    $lines = Read-Screen 'search'
    # ket qua: dong bat dau bang ten chat, nam HAN duoi o tim kiem (bo qua chinh chu dang go trong o)
    $cands = @($lines | Where-Object { $_.text -match ('^' + [regex]::Escape($ChatName) + '\b') -and $_.y -gt ($sb.y + $sb.h + 8) } | Sort-Object y)
    if ($cands.Count -eq 0) { Fail "Khong thay ket qua tim kiem '$ChatName'" }
    # Nhieu ket qua cung ten "Telegram" (kenh, nhom...) -> mo lan luot toi khi tieu de dung la chat dich vu ("service notifications")
    $svc = $null; $first = $null
    for ($i = 0; $i -lt [Math]::Min(3, $cands.Count); $i++) {
      if ($i -gt 0) {
        Key 'ESC' 3
        [void](Click-Text (Read-Screen 'home') '^Search')
        Start-Sleep -Milliseconds 500
        Need-Front; [TgUi]::TypeText($ChatName)
        Start-Sleep -Milliseconds 1500
      }
      $t = $cands[$i]
      Safe-Click ($t.x + [int]([Math]::Min($t.w, 120) / 2)) ($t.y + [int]($t.h / 2))
      Start-Sleep -Milliseconds 1500
      Key 'END' 1
      Start-Sleep -Milliseconds 800
      $lines = Read-Screen 'chat'
      if ($null -eq $first) { $first = $lines }
      $svc = $lines | Where-Object { $_.text -match '(?i)service notif' } | Select-Object -First 1
      if ($svc) { break }
      Write-Host ('    ket qua {0}: tieu de khong co "service notifications" -- khong phai chat 777000?' -f ($i + 1))
    }
    if (-not $svc) { $lines = $first }   # khong xac nhan duoc chat nao -> dung ket qua dau tien nhu truoc
    # Cua so rong: danh sach chat (cot trai) hien CANH khung chat -> chi doc khung chat (tu cot tieu de tro sang phai),
    # khong thi tin xem truoc cua nhom khac co chu "code 12345" bi doc nham.
    if ($svc -and $svc.x -gt ($sb.x + 150)) { $lines = @($lines | Where-Object { $_.x -ge ($svc.x - 40) }) }
    $text = Join-Rows $lines
    $codes = Find-Codes $text
    # seen: may dong cuoi khung chat, CHE HET chu so -- de ghi log khi khong doc duoc ma
    $seen = ((($text -split "`n") | Select-Object -Last 8) -join ' | ') -replace '\d', '#'
    if ($seen.Length -gt 300) { $seen = $seen.Substring($seen.Length - 300) }
    Key 'ESC' 2
    if ($codes.Count -eq 0) { Result @{ ok = $false; noCode = $true; chatOk = [bool]$svc; seen = $seen; error = 'Khong thay ma trong chat' }; exit 1 }
    $code = $codes[$codes.Count - 1]   # tin moi nhat nam duoi cung
    Write-Host ('    da doc ma ({0} so)' -f $code.Length)
    Result @{ ok = $true; code = $code; chatOk = [bool]$svc; seen = $seen }
  }
}
