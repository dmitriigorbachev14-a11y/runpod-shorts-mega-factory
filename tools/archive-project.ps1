# Архивация завершённого проекта в projects/<дата>-<имя>/ и немедленная уборка мусора.
# Пример:
#   pwsh -NoProfile -File tools\archive-project.ps1 -Name arena `
#        -Finals shorts-arena-v1.mp4,cover-arena.jpg,youtube-pack-arena.md `
#        -PlanFiles reel_plan.json,build_plan_arena.mjs,arena
param(
  [Parameter(Mandatory = $true)][string]$Name,
  [string[]]$Finals = @(),
  [string[]]$PlanFiles = @(),
  [string[]]$SourceFiles = @('*'),
  [switch]$WhatIf
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

# Новый режим: рабочие папки — ссылки на projects/<slug>, архивировать нечего.
$inp = Get-Item -LiteralPath (Join-Path $root '01_input') -Force -ErrorAction SilentlyContinue
if ($inp -and ($inp.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
  Write-Host "Работает режим проектов: файлы уже лежат в projects\<slug>."
  Write-Host "Отметить завершение: powershell -NoProfile -File tools\project.ps1 done -Slug <slug>"
  exit 0
}
$proj = Join-Path $root ("projects\" + (Get-Date -Format 'yyyy-MM-dd') + "-" + $Name)
foreach ($d in @('final', 'plan', 'source')) {
  $p = Join-Path $proj $d
  if (-not (Test-Path $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }
}
$log = Join-Path $PSScriptRoot 'cleanup.log'
function Note($m) { Add-Content -Path $log -Value ("{0:yyyy-MM-dd HH:mm} {1}" -f (Get-Date), $m) }
function Move-To($src, $dstDir) {
  if (-not (Test-Path $src)) { return }
  $dst = Join-Path $dstDir (Split-Path $src -Leaf)
  if ($WhatIf) { Write-Host "WHATIF move $src -> $dst"; return }
  Move-Item -LiteralPath $src -Destination $dst -Force
}
function Trash($src) {
  if (-not (Test-Path $src)) { return }
  if ($WhatIf) { Write-Host "WHATIF trash $src"; return }
  Remove-Item -LiteralPath $src -Recurse -Force
}

# 1. Финалы проекта
foreach ($f in $Finals) { Move-To (Join-Path $root "05_output\$f") (Join-Path $proj 'final') }
# 2. Планы, слова, скрипты сборки
foreach ($p in $PlanFiles) { Move-To (Join-Path $root "02_work\$p") (Join-Path $proj 'plan') }
# 2b. пословные таймкоды из arena/ — в plan/words, стиллы потом уйдут в мусор
$arenaWords = Join-Path $root '02_work\arena'
if (Test-Path $arenaWords) {
  $wd = Join-Path $proj 'plan\words'
  if (-not (Test-Path $wd)) { New-Item -ItemType Directory -Path $wd -Force | Out-Null }
  Get-ChildItem $arenaWords -Filter '*.json' | ForEach-Object { Move-To $_.FullName $wd }
}
# 3. Исходники проекта (копии из 01_input, только подходящие под маски SourceFiles)
Get-ChildItem (Join-Path $root '01_input') -File | Where-Object {
  $n = $_.Name
  $n -ne '.gitkeep' -and @($SourceFiles | Where-Object { $n -like $_ }).Count -gt 0
} | ForEach-Object {
  Move-To $_.FullName (Join-Path $proj 'source')
}
# 4. Мусор — сразу
$w = Join-Path $root '02_work'
Get-ChildItem $w -File | Where-Object { $_.Name -match '\.(tgz|wav|log|err)$' -or $_.Name -like 'filter-*.txt' -or $_.Name -eq 'jumpcut.mp4' -or $_.Name -like 'cc-*' } | ForEach-Object { Trash $_.FullName }
foreach ($d in @('render', 'preview', 'sheets', 'audio', 'reframed', 'arena')) { Trash (Join-Path $w $d) }
# черновые рендеры в 05_output (кроме DEMO и финалов naming-конвенции shorts-*)
Get-ChildItem (Join-Path $root '05_output') -File | Where-Object { $_.Extension -eq '.mp4' -and $_.Name -notlike 'DEMO-*' -and $_.Name -notlike 'shorts-*' } | ForEach-Object { Trash $_.FullName }
# устаревший кэш копий медиа для Studio
Trash (Join-Path $root '03_remotion\public\assets')
Note "archive $Name -> $proj (finals=$($Finals.Count), plan=$($PlanFiles.Count))"
Write-Host "Проект архивирован: $proj"