# Ежедневная уборка: файлы старше N дней в рабочих папках и кэше Studio.
# projects/ и 04_references/ не трогаются никогда. DEMO-* и .gitkeep/.keep защищены.
param([int]$AgeDays = 3, [switch]$WhatIf)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$cutoff = (Get-Date).AddDays(-$AgeDays)
$log = Join-Path $PSScriptRoot 'cleanup.log'
function Note($m) { Add-Content -Path $log -Value ("{0:yyyy-MM-dd HH:mm} {1}" -f (Get-Date), $m) }
$targets = @(
  (Join-Path $root '01_input'),
  (Join-Path $root '02_work'),
  (Join-Path $root '05_output'),
  (Join-Path $root '03_remotion\public\assets')
)
# активный проект (ссылки в корне указывают на projects/<slug>)
$active = ''
$idxFile = Join-Path $root 'projects\index.json'
if (Test-Path -LiteralPath $idxFile) {
  try { $active = [string](Get-Content -LiteralPath $idxFile -Raw -Encoding UTF8 | ConvertFrom-Json).active } catch { $active = '' }
}
if ($active) { Write-Host "Уборка активного проекта: $active" }
$removed = 0; $bytes = 0
foreach ($t in $targets) {
  if (-not (Test-Path $t)) { continue }
  Get-ChildItem $t -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object {
    if ($_.FullName -match '\\projects\\') { return $false }
    if ($_.LastWriteTime -ge $cutoff -or $_.Name -eq '.gitkeep' -or $_.Name -eq '.keep' -or $_.Name -eq 'project.json') { return $false }
    # финалы и комплекты не удаляем никогда
    if ($_.Name -like 'DEMO-*' -or $_.Name -like 'shorts-*' -or $_.Name -like 'youtube-pack-*') { return $false }
    # защита: любой родительский каталог с файлом .keep
    $p = $_.Directory
    while ($p -and $p.FullName.Length -ge $t.Length) {
      if (Test-Path (Join-Path $p.FullName '.keep')) { return $false }
      $p = $p.Parent
    }
    return $true
  } | ForEach-Object {
    if ($WhatIf) { Write-Host "WHATIF delete $($_.FullName)"; return }
    $bytes += $_.Length; $removed++
    Remove-Item -LiteralPath $_.FullName -Force
  }
  # пустые каталоги внутри рабочих папок
  Get-ChildItem $t -Recurse -Directory -Force -ErrorAction SilentlyContinue |
    Sort-Object { $_.FullName.Length } -Descending |
    Where-Object { @(Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue).Count -eq 0 } |
    ForEach-Object { if (-not $WhatIf) { Remove-Item -LiteralPath $_.FullName -Force } }
}
if (-not $WhatIf) { Note ("cleanup age={0}d removed={1} files {2:N1} MB" -f $AgeDays, $removed, ($bytes / 1MB)) }
Write-Host ("Уборка: удалено {0} файлов, {1:N1} MB (старше {2} дн.)" -f $removed, ($bytes / 1MB), $AgeDays)