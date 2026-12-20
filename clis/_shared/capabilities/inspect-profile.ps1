param([Parameter(Mandatory=$true)][string]$ProfilePath, [Parameter(Mandatory=$true)][int]$Port)
$ErrorActionPreference = 'Stop'
$target = [IO.Path]::GetFullPath($ProfilePath).TrimEnd('\')
$processes = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'")
function Test-Profile($process) {
  if (!$process.CommandLine -or $process.CommandLine -match '(?:^|\s)--type=') { return $false }
  $m = [regex]::Match($process.CommandLine, '(?:^|\s)(?:"--user-data-dir=([^"]+)"|--user-data-dir(?:=|\s+)(?:"([^"]+)"|([^"\s]+)))')
  if (!$m.Success) { return $false }
  $path = if ($m.Groups[1].Success) { $m.Groups[1].Value } elseif ($m.Groups[2].Success) { $m.Groups[2].Value } else { $m.Groups[3].Value }
  try { return [IO.Path]::GetFullPath($path).TrimEnd('\') -ieq $target } catch { return $false }
}
$owners = @($processes | Where-Object { Test-Profile $_ })
$listeners = @(Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -eq $Port })
$listener = $listeners | Where-Object { $_.LocalAddress -in @('127.0.0.1','0.0.0.0','::','::1') } | Select-Object -First 1
if ($listener) {
  if ($listener.OwningProcess -notin @($owners.ProcessId)) { @{status='wrong-profile';port=$Port} | ConvertTo-Json -Compress; exit 0 }
  try {
    $version = Invoke-RestMethod "http://127.0.0.1:$Port/json/version" -TimeoutSec 3
    if ($version.Browser -and $version.webSocketDebuggerUrl) { @{status='ready';port=$Port;browser=$version.Browser} | ConvertTo-Json -Compress; exit 0 }
  } catch {}
  @{status='cdp-unconfirmed';port=$Port} | ConvertTo-Json -Compress; exit 0
}
if ($owners.Count -gt 0) { @{status='profile-busy-no-debug';port=$Port} | ConvertTo-Json -Compress; exit 0 }
@{status='stopped';port=$Port} | ConvertTo-Json -Compress
