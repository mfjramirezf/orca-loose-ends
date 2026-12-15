# Sondeo: qué ventana está a la vista en un punto de la pantalla (para saber qué tapa la franja).
param([int]$X = 1287, [int]$Y = 1100)
Add-Type -Namespace W -Name U -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(System.Drawing.Point p);
[DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
[DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
'@ -ReferencedAssemblies System.Drawing
[W.U]::SetProcessDPIAware() | Out-Null
$h = [W.U]::GetAncestor([W.U]::WindowFromPoint((New-Object System.Drawing.Point $X, $Y)), 2)
$procId = 0; [W.U]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
$t = New-Object System.Text.StringBuilder 256; [W.U]::GetWindowText($h, $t, 256) | Out-Null
$c = New-Object System.Text.StringBuilder 256; [W.U]::GetClassName($h, $c, 256) | Out-Null
"en ($X,$Y): ventana '$t' clase '$c' proceso $((Get-Process -Id $procId).ProcessName) ($procId)"
