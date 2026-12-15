# Recorta y amplía el botón del recap de una captura de Orca, para comparar cómo se ve.
param([string]$In, [string]$Out, [int]$FromRight = 400, [int]$Width = 140)
Add-Type -AssemblyName System.Drawing
$image = [Drawing.Image]::FromFile($In)
$zoom = New-Object Drawing.Bitmap ($Width * 4), 120
$g = [Drawing.Graphics]::FromImage($zoom)
$g.InterpolationMode = 'NearestNeighbor'
$g.DrawImage($image, (New-Object Drawing.Rectangle 0, 0, ($Width * 4), 120), (New-Object Drawing.Rectangle ($image.Width - $FromRight), ($image.Height - 38), $Width, 30), [Drawing.GraphicsUnit]::Pixel)
$zoom.Save($Out)
$image.Dispose()
