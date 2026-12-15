# Sondeo: cómo se lee, desde la pantalla de Orca, el recap de la conversación a la vista y qué
# nombre tiene esa conversación, con lo que tarda cada lectura.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[W.U]::SetProcessDPIAware() | Out-Null
$A = [System.Windows.Automation.AutomationElement]
$T = [System.Windows.Automation.TreeScope]
$walker = [System.Windows.Automation.TreeWalker]::RawViewWalker
$orca = Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
$win = $A::FromHandle($orca.MainWindowHandle)

$sw = [Diagnostics.Stopwatch]::StartNew()
$regions = $win.FindAll($T::Descendants, (New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, 'Conversation')))
foreach ($r in $regions) {
  "region $($r.Current.BoundingRectangle) en $($sw.ElapsedMilliseconds) ms"
  $all = $r.FindAll($T::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  $hit = @($all | Where-Object { $_.Current.Name -eq 'Recap:' }) | Select-Object -Last 1
  if (-not $hit) { '  sin recap a la vista'; continue }
  # Subir hasta el párrafo y mostrar sus hijos.
  $p = $walker.GetParent($hit)
  "  padre [$($p.Current.ControlType.ProgrammaticName)] '$($p.Current.Name)'"
  $c = $walker.GetFirstChild($p)
  while ($c) { "    hijo [$($c.Current.ControlType.ProgrammaticName)] '$($c.Current.Name)'"; $c = $walker.GetNextSibling($c) }
  "  total $($sw.ElapsedMilliseconds) ms"
}

# Qué identifica a la conversación a la vista: títulos de panel y elementos seleccionados.
$sw.Restart()
$buttons = $win.FindAll($T::Descendants, (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)))
foreach ($b in $buttons) { if ($b.Current.Name -like 'Edit pane title*' -or $b.Current.Name -like 'Close tab*') { "boton '$($b.Current.Name)' oculto=$($b.Current.IsOffscreen) $($b.Current.BoundingRectangle)" } }
"botones en $($sw.ElapsedMilliseconds) ms"
