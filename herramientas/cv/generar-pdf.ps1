# Genera assets/CV-Eric-Lopez-Parra.pdf a partir de herramientas/cv/cv.html usando Microsoft Edge.
# Uso (desde la carpeta del proyecto):  & .\herramientas\cv\generar-pdf.ps1
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$html = (Resolve-Path "$PSScriptRoot\cv.html").Path
$pdf  = Join-Path (Resolve-Path "$PSScriptRoot\..\..\assets").Path "CV-Eric-Lopez-Parra.pdf"
$url  = "file:///" + ($html -replace '\\', '/')
& $edge --headless=new --disable-gpu --no-pdf-header-footer --print-to-pdf="$pdf" $url | Out-Null
Start-Sleep -Milliseconds 500
if (Test-Path $pdf) { "listo: $pdf ($([math]::Round((Get-Item $pdf).Length / 1KB)) KB)" } else { "no se pudo generar el PDF" }
