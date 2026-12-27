<#
.SYNOPSIS
  Installs (or removes) FH_ExplorePlus.js in the offline single-player Fear & Hunger install.
.EXAMPLE
  .\Install-FHExplore.ps1              # install; looks for the game in your Steam libraries
  .\Install-FHExplore.ps1 -Uninstall   # remove the plugin and its line in plugins.js
  .\Install-FHExplore.ps1 -GameDir "E:\Games\Fear & Hunger"   # the game is somewhere else
#>
param(
    [string]$GameDir,
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'

# Steam keeps a list of its library folders. Look for the game in each one.
function Find-GameDir {
    $libraries = @()
    $steam = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
    if ($steam) {
        $libraries += $steam
        $list = Join-Path $steam 'steamapps\libraryfolders.vdf'
        if (Test-Path -LiteralPath $list) {
            foreach ($m in [regex]::Matches([IO.File]::ReadAllText($list), '"path"\s+"([^"]+)"')) {
                $libraries += $m.Groups[1].Value.Replace('\\', '\')
            }
        }
    }
    $libraries += 'C:\Program Files (x86)\Steam'
    foreach ($library in $libraries) {
        $dir = Join-Path $library 'steamapps\common\Fear & Hunger'
        if (Test-Path -LiteralPath (Join-Path $dir 'www\js\plugins.js')) { return $dir }
    }
}

# Takes our one entry out of the text of plugins.js and leaves every other
# entry as it was. Returns $null when our entry is not in the text.
function Remove-PluginEntry([string]$text) {
    $found = [regex]::Match($text, '\{"name":"FH_ExplorePlus".*?\}\}', 'Singleline')
    if (-not $found.Success) { return $null }
    $before = $text.Substring(0, $found.Index)
    $after  = $text.Substring($found.Index + $found.Length)
    if ($after -match '^\s*,') {
        # Other entries follow ours: take our comma and the line break after it.
        $after = $after -replace '^\s*,[ \t]*\r?\n?', ''
    } else {
        # Ours is the last entry: take the comma that came before it.
        $before = $before -replace ',\s*$', ''
    }
    return $before + $after
}

if (-not $GameDir) { $GameDir = Find-GameDir }
if (-not $GameDir) { throw 'Could not find Fear & Hunger. Run again with -GameDir "<the folder that holds Game.exe>".' }
$here      = Split-Path -Parent $MyInvocation.MyCommand.Path
$src       = Join-Path $here 'FH_ExplorePlus.js'
$pluginDir = Join-Path $GameDir 'www\js\plugins'
$dest      = Join-Path $pluginDir 'FH_ExplorePlus.js'
$pluginsJs = Join-Path $GameDir 'www\js\plugins.js'
$backup    = Join-Path $here 'backup\js\plugins.js'
$utf8      = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path -LiteralPath $pluginsJs)) { throw "plugins.js not found under $GameDir" }
$text = [IO.File]::ReadAllText($pluginsJs)

if ($Uninstall) {
    # Only our own entry is taken out. If it is not there, plugins.js is not
    # written at all: the backup is never copied over a list that may have
    # changed since it was made.
    $clean = Remove-PluginEntry $text
    $listed = $null -ne $clean
    while ($null -ne $clean) {          # an entry added twice goes twice
        $text  = $clean
        $clean = Remove-PluginEntry $text
    }
    # The list first and the file second: the game stops at start-up if its
    # list names a file that is gone.
    if ($listed) { [IO.File]::WriteAllText($pluginsJs, $text, $utf8) }
    $hadFile = Test-Path -LiteralPath $dest
    if ($hadFile) { Remove-Item -LiteralPath $dest -Force }
    if ($listed -or $hadFile) { Write-Host "Removed FH_ExplorePlus." }
    else { Write-Host "FH_ExplorePlus is not installed. Nothing was changed." }
    return
}

if (-not (Test-Path -LiteralPath $backup)) {
    New-Item -ItemType Directory -Force -Path (Split-Path $backup) | Out-Null
    Copy-Item -LiteralPath $pluginsJs -Destination $backup
}

Copy-Item -LiteralPath $src -Destination $dest -Force

if ($text -match '"name":"FH_ExplorePlus"') {
    Write-Host "plugins.js already lists FH_ExplorePlus; plugin file refreshed."
    return
}

$entry = '{"name":"FH_ExplorePlus","status":true,"description":"v1.0 explore/god-mode aid","parameters":{"Start God Mode":"false","Start Injury Guard":"false","Start Hunger Lock":"false","Start Fear Lock":"false","Protected States":"1,3,4,5,14,17,19,31,55,56,75,81,88,90"}}'
$idx = $text.LastIndexOf("];")
if ($idx -lt 0) { throw "Could not find the end of the plugin list in plugins.js" }
$raw  = $text.Substring(0, $idx)
$head = $raw.TrimEnd()
$ws   = $raw.Substring($head.Length)   # keep the file's own newline style
if ($ws -eq '') { $ws = "`n" }
$new  = $head + "," + $ws + $entry + $ws + $text.Substring($idx)
[IO.File]::WriteAllText($pluginsJs, $new, $utf8)
Write-Host "Installed. Start the game and press End to show the inspector, F6 for god mode."
