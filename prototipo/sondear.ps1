# Sondeo: lista los cuadros editables de la ventana de Orca con su posición en pantalla.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[W.U]::SetProcessDPIAware() | Out-Null
$A = [System.Windows.Automation.AutomationElement]
$C = [System.Windows.Automation.Condition]
$orca = Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
$win = $A::FromHandle($orca.MainWindowHandle)
"ventana: $($win.Current.BoundingRectangle)"
$edits = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants,
  (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)))
foreach ($e in $edits) { "edit | $($e.Current.Name) | $($e.Current.AutomationId) | $($e.Current.ClassName) | $($e.Current.BoundingRectangle) | foco=$($e.Current.HasKeyboardFocus)" }
