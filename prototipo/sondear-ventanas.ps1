# Sondeo: ventanas de primer nivel de Orca y de la franja, con su dueño y su orden en pantalla.
Add-Type -Namespace W -Name U -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
public delegate bool EnumProc(IntPtr h, IntPtr p);
[DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr p);
[DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
public struct RECT { public int L, T, R, B; }
'@
[W.U]::SetProcessDPIAware() | Out-Null
$orcaIds = @(Get-Process Orca | ForEach-Object Id)
$stripIds = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*ventana-flotante*' } | ForEach-Object ProcessId)
$z = 0; $rows = New-Object System.Collections.ArrayList
[W.U]::EnumWindows({ param($h, $p)
  $script:z++
  $procId = 0; [W.U]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
  if ($h -eq [IntPtr]6096780 -or (($orcaIds -contains $procId -or $stripIds -contains $procId) -and [W.U]::IsWindowVisible($h))) {
    $t = New-Object System.Text.StringBuilder 200; [W.U]::GetWindowText($h, $t, 200) | Out-Null
    $r = New-Object W.U+RECT; [W.U]::GetWindowRect($h, [ref]$r) | Out-Null
    $who = if ($stripIds -contains $procId) { 'FRANJA' } else { "proceso $procId vis=$([W.U]::IsWindowVisible($h))" }
    [void]$rows.Add("z=$script:z $who hwnd=$h dueño=$([W.U]::GetWindow($h, 4)) '$t' $($r.L),$($r.T),$($r.R),$($r.B)")
  }
  $true
}, [IntPtr]::Zero) | Out-Null
$rows
"principal según Get-Process: " + ((Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 }) | ForEach-Object { "$($_.Id)=$($_.MainWindowHandle)" })
