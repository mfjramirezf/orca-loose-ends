# Sondeo: cuál pestaña o elemento de la barra lateral marca Orca como el seleccionado.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]
$T = [System.Windows.Automation.TreeScope]
$walker = [System.Windows.Automation.TreeWalker]::RawViewWalker
$orca = Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
$win = $A::FromHandle($orca.MainWindowHandle)
$sw = [Diagnostics.Stopwatch]::StartNew()
$all = $win.FindAll($T::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
"elementos $($all.Count) en $($sw.ElapsedMilliseconds) ms"
foreach ($e in $all) {
  $sel = $null
  try { $sel = $e.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected } catch {}
  $n = $e.Current.Name; if ($n.Length -gt 90) { $n = $n.Substring(0, 90) }
  if ($sel -eq $true) { "SELECCIONADO [$($e.Current.ControlType.ProgrammaticName)] '$n' $($e.Current.BoundingRectangle)" }
  if ($e.Current.Name -like 'Close tab*') {
    $p = $walker.GetParent($e)
    $ps = $null
    try { $ps = $p.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected } catch {}
    "pestaña '$n' padre=[$($p.Current.ControlType.ProgrammaticName)] '$($p.Current.Name)' sel=$ps status='$($p.Current.ItemStatus)' clase='$($p.Current.ClassName)'"
  }
}
