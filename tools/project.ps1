# Проекты фабрики шортсов: один ролик = одна папка в projects/.
#
#   projects/<ГГГГ-ММ-ДД>-<slug>/
#     project.json      название, статус, даты
#     01_input/         исходники этого ролика
#     02_work/          планы, слова, превью, рендеры
#     05_output/        финалы shorts-*.mp4, обложки, YouTube-комплект
#
# Корневые 01_input, 02_work, 05_output — junction-ссылки на папки активного
# проекта. Скрипты 03_remotion (DIRS в lib.mjs), render_runpod.sh и уборка
# работают как раньше и всегда видят только текущий ролик.
#
#   pwsh -NoProfile -File tools\project.ps1 list
#   pwsh -NoProfile -File tools\project.ps1 current
#   pwsh -NoProfile -File tools\project.ps1 status
#   pwsh -NoProfile -File tools\project.ps1 new -Name "fri-2"
#   pwsh -NoProfile -File tools\project.ps1 use 2026-11-25-fri
#   pwsh -NoProfile -File tools\project.ps1 done -Slug 2026-11-25-fri
#   pwsh -NoProfile -File tools\project.ps1 adopt -Name "fri"   # текущие папки -> проект
param(
  [Parameter(Position = 0)][string]$Action = 'list',
  [Parameter(Position = 1)][string]$Name,
  [string]$Slug,
  [switch]$NoActivate
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$projectsDir = Join-Path $root 'projects'
$indexPath = Join-Path $projectsDir 'index.json'
$sessionDirs = @('01_input', '02_work', '05_output')

function Fail($m) { Write-Host "Ошибка: $m" -ForegroundColor Red; exit 1 }
function Ok($m) { Write-Host "OK   $m" -ForegroundColor Green }
function Warn($m) { Write-Host "!    $m" -ForegroundColor Yellow }

$translit = @{
  'а'='a';'б'='b';'в'='v';'г'='g';'д'='d';'е'='e';'ё'='e';'ж'='zh';'з'='z';
  'и'='i';'й'='y';'к'='k';'л'='l';'м'='m';'н'='n';'о'='o';'п'='p';'р'='r';
  'с'='s';'т'='t';'у'='u';'ф'='f';'х'='h';'ц'='c';'ч'='ch';'ш'='sh';'щ'='sch';
  'ъ'='';'ы'='y';'ь'='';'э'='e';'ю'='yu';'я'='ya'
}
function Get-Slug([string]$text) {
  $s = $text.ToLowerInvariant()
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) {
    $k = [string]$ch
    if ($translit.ContainsKey($k)) { [void]$sb.Append($translit[$k]) } else { [void]$sb.Append($k) }
  }
  $out = ($sb.ToString() -replace '[^a-z0-9]+', '-').Trim('-')
  if (-not $out) { $out = 'project' }
  return $out
}

function Test-Link($p) {
  $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
  if (-not $i) { return $false }
  return [bool]($i.Attributes -band [System.IO.FileAttributes]::ReparsePoint)
}
function Test-Dir($p) {
  $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
  return ($i -and $i.PSIsContainer)
}
function Remove-Link($p) {
  if (-not (Test-Link $p)) { Fail "$p не является ссылкой — не удаляю, чтобы не потерять данные." }
  (Get-Item -LiteralPath $p -Force).Delete()
}
function New-Link($target, $link) {
  New-Item -ItemType Junction -Path $link -Target $target -Force | Out-Null
}
function Ensure-Dir($p) {
  if (-not (Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }
  $keep = Join-Path $p '.gitkeep'
  if (-not (Test-Path -LiteralPath $keep)) {
    if (@(Get-ChildItem -LiteralPath $p -Force).Count -eq 0) { Set-Content -LiteralPath $keep -Value '' }
  }
}

function Read-Index {
  if (Test-Path -LiteralPath $indexPath) {
    $j = Get-Content -LiteralPath $indexPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $list = @()
    if ($j.PSObject.Properties.Name -contains 'projects' -and $j.projects) { $list = @($j.projects) }
    return [pscustomobject]@{ active = [string]$j.active; projects = $list }
  }
  return [pscustomobject]@{ active = ''; projects = @() }
}
function Save-Index($idx) {
  Ensure-Dir $projectsDir
  $obj = [ordered]@{ active = $idx.active; projects = @($idx.projects) }
  ($obj | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $indexPath -Encoding UTF8
}
function Get-ProjectPath([string]$s) { Join-Path $projectsDir $s }
function Get-ProjectJson([string]$s) {
  $f = Join-Path (Get-ProjectPath $s) 'project.json'
  if (-not (Test-Path -LiteralPath $f)) { return $null }
  return (Get-Content -LiteralPath $f -Raw -Encoding UTF8 | ConvertFrom-Json)
}
function Save-ProjectJson([string]$s, $meta) {
  Ensure-Dir (Get-ProjectPath $s)
  ($meta | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath (Join-Path (Get-ProjectPath $s) 'project.json') -Encoding UTF8
}
function Require-Project([string]$s) {
  if (-not $s) { Fail 'не указан slug проекта.' }
  if (-not (Test-Dir (Get-ProjectPath $s))) { Fail "нет проекта $s ($projectsDir\$s)." }
  $meta = Get-ProjectJson $s
  if (-not $meta) { $meta = [pscustomobject]@{ slug = $s; title = $s; status = 'draft' } }
  return $meta
}
function Assert-RootIsLinkOrMissing {
  $real = @()
  foreach ($d in $sessionDirs) {
    $p = Join-Path $root $d
    if (-not (Test-Path -LiteralPath $p)) { continue }
    if (Test-Link $p) { continue }
    $items = @(Get-ChildItem -LiteralPath $p -Force | Where-Object { $_.Name -ne '.gitkeep' })
    if ($items.Count -gt 0) { $real += $d }
  }
  if ($real.Count -gt 0) {
    Fail ("в корне лежат папки с файлами: " + ($real -join ', ') + ". Сначала превратите их в проект: powershell -NoProfile -File tools\project.ps1 adopt -Name <slug>")
  }
}
function Activate([string]$s) {
  $meta = Require-Project $s
  Assert-RootIsLinkOrMissing
  foreach ($d in $sessionDirs) { Ensure-Dir (Join-Path (Get-ProjectPath $s) $d) }
  $idx = Read-Index
  $prev = $idx.active
  if ($prev -and $prev -ne $s) {
    $pm = Get-ProjectJson $prev
    if ($pm) {
      $finals = Join-Path (Get-ProjectPath $prev) '05_output'
      $hasFinal = @(Get-ChildItem -LiteralPath $finals -Filter '*.mp4' -File -ErrorAction SilentlyContinue).Count -gt 0
      if ($hasFinal) { $pm.status = 'done' } else { $pm.status = 'paused' }
      $pm.updatedAt = (Get-Date).ToString('s')
      Save-ProjectJson $prev $pm
    }
  }
  foreach ($d in $sessionDirs) {
    $target = Join-Path (Get-ProjectPath $s) $d
    $link = Join-Path $root $d
    if (Test-Path -LiteralPath $link) {
      if (Test-Link $link) {
        Remove-Link $link
      } else {
        $items = @(Get-ChildItem -LiteralPath $link -Force | Where-Object { $_.Name -ne '.gitkeep' })
        if ($items.Count -gt 0) { Fail "$link не пустая — не удаляю." }
        Remove-Item -LiteralPath $link -Recurse -Force
      }
    }
    New-Link $target $link
    Ok "$d -> projects\$s\$d"
  }
  $meta.status = 'active'
  $meta.updatedAt = (Get-Date).ToString('s')
  Save-ProjectJson $s $meta
  $idx.active = $s
  if (-not (@($idx.projects | Where-Object { $_.slug -eq $s }).Count)) {
    $idx.projects = @($idx.projects) + [pscustomobject]@{ slug = $s; title = $meta.title; createdAt = $meta.createdAt }
  }
  Save-Index $idx
  Ok "активный проект: $s$(if ($meta.title -and $meta.title -ne $s) { ' — ' + $meta.title })"
}

function Cmd-New {
  if (-not $Name -and -not $Slug) { Fail 'укажите -Name "Название" (или -Slug).' }
  $base = if ($Slug) { $Slug } else { Get-Slug $Name }
  if ($base -notmatch '^[a-z0-9][a-z0-9-]*$') { Fail 'slug: только латиница в нижнем регистре, цифры и дефис.' }
  if ($base -match '^\d{4}-\d{2}-\d{2}-') { $s = $base } else { $s = (Get-Date -Format 'yyyy-MM-dd') + '-' + $base }
  if (Test-Dir (Get-ProjectPath $s)) { Fail "проект $s уже существует." }
  foreach ($d in $sessionDirs) { Ensure-Dir (Join-Path (Get-ProjectPath $s) $d) }
  $now = (Get-Date).ToString('s')
  $title = if ($Name) { $Name } else { $s }
  $meta = [pscustomobject]@{
    slug = $s
    title = $title
    status = 'draft'
    createdAt = $now
    updatedAt = $now
    notes = ''
  }
  Save-ProjectJson $s $meta
  $idx = Read-Index
  $idx.projects = @($idx.projects) + [pscustomobject]@{ slug = $s; title = $meta.title; createdAt = $now }
  Save-Index $idx
  Ok "создан проект projects\$s"
  if ($NoActivate) {
    Write-Host "`nАктивировать: powershell -NoProfile -File tools\project.ps1 use $s"
    return
  }
  Activate $s
  Write-Host "`nДальше: положите исходники в 01_input и работайте как обычно."
}

function Cmd-Use {
  $s = if ($Slug) { $Slug } elseif ($Name) { $Name } else { '' }
  Require-Project $s | Out-Null
  Activate $s
}

function Cmd-Adopt {
  if (-not $Name -and -not $Slug) { Fail 'укажите -Name "Название" (или -Slug).' }
  $base = if ($Slug) { $Slug } else { Get-Slug $Name }
  if ($base -match '^\d{4}-\d{2}-\d{2}-') { $s = $base } else { $s = (Get-Date -Format 'yyyy-MM-dd') + '-' + $base }
  if (Test-Dir (Get-ProjectPath $s)) { Fail "проект $s уже существует." }
  $real = @()
  foreach ($d in $sessionDirs) {
    $p = Join-Path $root $d
    if ((Test-Path -LiteralPath $p) -and -not (Test-Link $p)) { $real += $d }
  }
  if ($real.Count -eq 0) { Fail 'в корне нет обычных папок 01_input/02_work/05_output — нечего переносить.' }
  foreach ($d in $sessionDirs) { Ensure-Dir (Join-Path (Get-ProjectPath $s) $d) }
  foreach ($d in $real) {
    $from = Join-Path $root $d
    $to = Join-Path (Get-ProjectPath $s) $d
    $keep = Join-Path $to '.gitkeep'
    if (Test-Path -LiteralPath $keep) { Remove-Item -LiteralPath $keep -Force }
    if (@(Get-ChildItem -LiteralPath $to -Force).Count -gt 0) { Fail "$to уже не пустая — прерываю." }
    Remove-Item -LiteralPath $to -Force
    Move-Item -LiteralPath $from -Destination $to
    Ok "перенесено $d -> projects\$s\$d"
  }
  $now = (Get-Date).ToString('s')
  $title = if ($Name) { $Name } else { $s }
  $meta = [pscustomobject]@{
    slug = $s
    title = $title
    status = 'active'
    createdAt = $now
    updatedAt = $now
    notes = ''
  }
  Save-ProjectJson $s $meta
  Activate $s
}

function Cmd-List {
  $idx = Read-Index
  $slugs = @()
  if (Test-Dir $projectsDir) {
    $slugs = @(Get-ChildItem -LiteralPath $projectsDir -Directory -Force | Select-Object -ExpandProperty Name)
  }
  $stale = @($idx.projects | Where-Object { $slugs -notcontains $_.slug })
  if ($stale.Count -gt 0) {
    $idx.projects = @($idx.projects | Where-Object { $slugs -contains $_.slug })
    Save-Index $idx
    foreach ($p in $stale) { Warn "в индексе был проект $($p.slug), папки нет — запись убрана." }
  }
  if ($slugs.Count -eq 0) { Write-Host 'проектов нет. Создать: powershell -NoProfile -File tools\project.ps1 new -Name "fri-2"'; return }
  Write-Host ('    ' + 'slug'.PadRight(26) + 'название'.PadRight(26) + 'финал'.PadRight(11) + 'обновлён'.PadRight(12) + 'статус')
  foreach ($s in ($slugs | Sort-Object)) {
    $meta = Get-ProjectJson $s
    $mark = if ($idx.active -eq $s) { '*' } else { ' ' }
    $title = if ($meta -and $meta.title) { [string]$meta.title } else { $s -replace '^\d{4}-\d{2}-\d{2}-', '' }
    if ($title.Length -gt 24) { $title = $title.Substring(0, 23) + '…' }
    $status = if ($meta -and $meta.status) { [string]$meta.status } elseif (Test-Dir (Join-Path (Get-ProjectPath $s) 'final')) { 'archived' } else { '' }
    $finalsDir = Join-Path (Get-ProjectPath $s) '05_output'
    if (-not (Test-Dir $finalsDir)) { $finalsDir = Join-Path (Get-ProjectPath $s) 'final' }
    $mp4 = @(Get-ChildItem -LiteralPath $finalsDir -Filter '*.mp4' -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending)
    $fin = if ($mp4.Count -gt 0) { '' + [math]::Round($mp4[0].Length / 1MB) + ' MB' } else { '—' }
    $upd = if ($meta -and $meta.updatedAt) { ([string]$meta.updatedAt).Substring(0, 10) } else { '' }
    Write-Host ('  ' + $mark + ' ' + $s.PadRight(26) + $title.PadRight(26) + $fin.PadRight(11) + $upd.PadRight(12) + $status)
  }
  if ($idx.active) { Write-Host "`nАктивный: $($idx.active)" }
}

function Cmd-Current {
  $idx = Read-Index
  if (-not $idx.active) { Write-Host 'активного проекта нет.'; return }
  $meta = Get-ProjectJson $idx.active
  $t = if ($meta -and $meta.title) { ' — ' + $meta.title } else { '' }
  Write-Host "projects\$($idx.active)$t"
}

function Cmd-Status {
  $idx = Read-Index
  if (-not $idx.active) { Warn 'активный проект не выбран.'; return }
  Write-Host "Активный проект: $($idx.active)"
  $bad = 0
  foreach ($d in $sessionDirs) {
    $link = Join-Path $root $d
    $expected = (Join-Path (Get-ProjectPath $idx.active) $d).TrimEnd('\')
    if (-not (Test-Link $link)) { Warn "$d — не ссылка"; $bad++; continue }
    $real = [string](Get-Item -LiteralPath $link -Force).Target
    if ($real.TrimEnd('\') -ne $expected) { Warn "$d ведёт не туда: $real"; $bad++ }
    else { Ok $d }
  }
  $plans = Join-Path $root '02_work'
  $count = @(Get-ChildItem -LiteralPath $plans -File -Force -ErrorAction SilentlyContinue).Count
  Ok "02_work: файлов в корне — $count"
  $out = Join-Path $root '05_output'
  $mp4 = @(Get-ChildItem -LiteralPath $out -Filter '*.mp4' -File -ErrorAction SilentlyContinue)
  if ($mp4.Count -gt 0) { Ok ("05_output: " + $mp4.Count + " mp4, крупнейший " + [math]::Round(($mp4 | Sort-Object Length -Descending)[0].Length / 1MB) + " MB") }
  else { Warn '05_output: mp4 нет' }
  if ($bad -gt 0) { exit 1 }
}

switch ($Action.ToLowerInvariant()) {
  'list'    { Cmd-List }
  'ls'      { Cmd-List }
  'current' { Cmd-Current }
  'status'  { Cmd-Status }
  'new'     { Cmd-New }
  'use'     { Cmd-Use }
  'switch'  { Cmd-Use }
  'adopt'   { Cmd-Adopt }
  { $_ -in @('done', 'archive') } {
    $s = if ($Slug) { $Slug } else { $Name }
    Require-Project $s | Out-Null
    $meta = Get-ProjectJson $s
    $meta.status = 'done'
    $meta.updatedAt = (Get-Date).ToString('s')
    Save-ProjectJson $s $meta
    Ok "проект $s помечен как завершённый (файлы уже в projects\$s)"
  }
  default   { Fail "неизвестная команда «$Action». Доступно: list, current, status, new, use, done, adopt." }
}