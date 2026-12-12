# scripts/telv/telv_firewall.ps1
# -----------------------------------------------------------------------
# Khoá mạng cho Telegram Portable bằng Windows Firewall: Telegram.exe dùng chung của các Portable (_Base_Telegram_File)
# CHỈ được kết nối tới 127.0.0.1 / ::1 (cầu nối proxy cục bộ trong server profile manager). Mọi kết nối ra Internet trực tiếp bị CHẶN
# -> dù Telegram tự xoá / bỏ qua proxy thì cũng KHÔNG đi được bằng IP thật (chỉ mất mạng).
# Chỉ áp cho ĐÚNG file exe này -- Telegram Desktop cài trên máy (nếu có) không bị ảnh hưởng.
# Đường dẫn exe lấy theo TG_PORTABLE_ROOT trong file .env của project (hoặc truyền -Exe).
#
# Cần chạy bằng quyền Administrator (Windows hiện hộp UAC).
#   Tạo / cập nhật : powershell -ExecutionPolicy Bypass -File telv_firewall.ps1 -Action on
#   Gỡ bỏ          : powershell -ExecutionPolicy Bypass -File telv_firewall.ps1 -Action off
#   Xem            : powershell -ExecutionPolicy Bypass -File telv_firewall.ps1 -Action status   (không cần admin)
# -----------------------------------------------------------------------
param(
  [ValidateSet('on', 'off', 'status')][string]$Action = 'status',
  [string]$Exe = '',              # bo trong -> <TG_PORTABLE_ROOT trong .env>\_Base_Telegram_File\Telegram.exe
  [string]$LogFile = ''
)
$ErrorActionPreference = 'Stop'
if (-not $Exe) {
  # Doc TG_PORTABLE_ROOT tu file .env cua project (cung 1 cho voi server)
  $root = 'C:\PROJECT_MAIN\tele_portable_data_2PF'
  $envFile = Join-Path $PSScriptRoot '..\..\.env'
  if (Test-Path $envFile) {
    foreach ($l in Get-Content $envFile -Encoding UTF8) { if ($l -match '^\s*TG_PORTABLE_ROOT\s*=\s*(.+?)\s*$') { $root = $Matches[1].Trim('"', "'") } }
  }
  if (-not [IO.Path]::IsPathRooted($root)) { $root = Join-Path (Join-Path $PSScriptRoot '..\..') $root }
  $Exe = [IO.Path]::GetFullPath((Join-Path $root '_Base_Telegram_File\Telegram.exe'))
}
$Group = 'TelegramPortableLock'
function Out-Log($m) { Write-Host $m; if ($LogFile) { Add-Content -Path $LogFile -Value $m -Encoding UTF8 } }

try {
  if ($Action -ne 'status') {
    $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $admin) { throw 'Can quyen Administrator' }
    Get-NetFirewallRule -Group $Group -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    Out-Log 'Da xoa luat cu (neu co).'
  }
  if ($Action -eq 'on') {
    if (-not (Test-Path $Exe)) { throw "Khong thay $Exe" }
    # IPv4: tất cả TRỪ 127.0.0.0/8 ; IPv6: tất cả TRỪ ::1
    New-NetFirewallRule -Group $Group -DisplayName 'Telegram Portable - chan Internet IPv4 (chi cho 127.0.0.1)' -Direction Outbound -Action Block -Program $Exe -Protocol Any `
      -RemoteAddress '0.0.0.0-126.255.255.255', '128.0.0.0-255.255.255.255' -Profile Any | Out-Null
    New-NetFirewallRule -Group $Group -DisplayName 'Telegram Portable - chan Internet IPv6 (chi cho ::1)' -Direction Outbound -Action Block -Program $Exe -Protocol Any `
      -RemoteAddress '::-::0', '::2-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff' -Profile Any | Out-Null
    Out-Log "Da tao 2 luat chan cho $Exe"
  }
  $rules = @(Get-NetFirewallRule -Group $Group -ErrorAction SilentlyContinue)
  Out-Log "So luat nhom ${Group}: $($rules.Count)"
  foreach ($r in $rules) {
    $app = ($r | Get-NetFirewallApplicationFilter).Program
    $addr = (($r | Get-NetFirewallAddressFilter).RemoteAddress) -join ', '
    Out-Log ("  [{0}] {1} {2} enabled={3} | {4} | {5}" -f $r.Direction, $r.Action, $r.DisplayName, $r.Enabled, $app, $addr)
  }
  Out-Log 'OK'
} catch {
  Out-Log ('LOI: ' + $_.Exception.Message)
  exit 1
}
