# Captura de pantalla de la parte baja de la ventana de Orca, para revisar la franja.
param([string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type -Namespace W -Name U -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
public struct RECT { public int Left, Top, Right, Bottom; }
'@
[W.U]::SetProcessDPIAware() | Out-Null
$orca = Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
$r = New-Object W.U+RECT
[W.U]::GetWindowRect($orca.MainWindowHandle, [ref]$r) | Out-Null
$top = [Math]::Max($r.Top, $r.Bottom - 520)
$w = $r.Right - $r.Left; $h = $r.Bottom - $top
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($r.Left, $top, 0, 0, $bmp.Size)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
