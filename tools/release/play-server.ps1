# Play Ellie: tiny static file server for Windows (PowerShell 5.1 or newer, also pwsh 7).
# Serves the "game" folder next to this script on 127.0.0.1 only. Same rules as server.js, including the second copy
# of every save (package 81, D87): /api/home/save/1..3 keeps data\home\slotN.state.json (the current save) and
# data\home\history\. slotN.json is from an older version: it is read only until the first new write. A request
# for localhost is sent on to 127.0.0.1 (the browser keeps the two addresses' saves apart). WS_DATA moves the data folder.
# WS_PORT moves the listener for isolated tests; an explicit -Port takes precedence.
param(
  [ValidateRange(1, 65535)][int]$Port = 4173,
  [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
if (-not $PSBoundParameters.ContainsKey('Port') -and $env:WS_PORT) {
  $configuredPort = 0
  if ($env:WS_PORT -notmatch '^\d+$' -or -not [int]::TryParse($env:WS_PORT, [ref]$configuredPort) -or $configuredPort -lt 1 -or $configuredPort -gt 65535) {
    throw 'WS_PORT must be a port number from 1 to 65535'
  }
  $Port = $configuredPort
}
$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
$root = [System.IO.Path]::GetFullPath((Join-Path $here 'game'))
$sep = [string][System.IO.Path]::DirectorySeparatorChar
if (-not $root.EndsWith($sep)) { $rootDir = $root + $sep } else { $rootDir = $root }

# The data folder (the home copy's saves live in data\home): beside this script, or WS_DATA. Never inside game\.
if ($env:WS_DATA) { $dataDir = [System.IO.Path]::GetFullPath($env:WS_DATA) } else { $dataDir = [System.IO.Path]::GetFullPath((Join-Path $here 'data')) }
$dataCheck = $dataDir.TrimEnd([char[]]@('\', '/')) + $sep
if ($dataCheck.StartsWith($rootDir, [System.StringComparison]::OrdinalIgnoreCase)) {
  Write-Host 'WS_DATA must not be inside the game folder'
  exit 1
}
# One lock for every save operation: handlers run side by side, and a save is written by temp file and move.
$lock = New-Object System.Object

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
try {
  $listener.Start(64)
} catch {
  Write-Host 'Close the other Play Ellie window and try again'
  if (-not $NoBrowser) {
    Write-Host 'Press any key to close this window.'
    try { [void][System.Console]::ReadKey($true) } catch { Start-Sleep -Seconds 10 }
  }
  exit 1
}

# Half-written files that a crash or a full disk left behind are removed. The port is ours by now, so no other launcher
# is writing here.
foreach ($dir in @([System.IO.Path]::Combine($dataDir, 'home'), [System.IO.Path]::Combine($dataDir, 'home', 'history'))) {
  try {
    if ([System.IO.Directory]::Exists($dir)) {
      foreach ($f in [System.IO.Directory]::GetFiles($dir, 'slot*.tmp')) { try { [System.IO.File]::Delete($f) } catch {} }
    }
  } catch {}
}

# One handler per connection, run on a pool of runspaces so a slow connection cannot block the rest.
$handler = {
  param($client, $root, $rootDir, $port, $dataDir, $lock)
  $types = @{
    '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
    '.mjs' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'; '.webp' = 'image/webp'; '.avif' = 'image/avif'; '.png' = 'image/png'
    '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.svg' = 'image/svg+xml'
    '.woff2' = 'font/woff2'; '.wasm' = 'application/wasm'; '.mp3' = 'audio/mpeg'
    '.ogg' = 'audio/ogg'; '.wav' = 'audio/wav'; '.txt' = 'text/plain; charset=utf-8'
    '.ico' = 'image/x-icon'
  }
  $reasons = @{ 200 = 'OK'; 302 = 'Found'; 400 = 'Bad Request'; 403 = 'Forbidden'; 404 = 'Not Found'; 405 = 'Method Not Allowed'
    408 = 'Request Timeout'; 412 = 'Precondition Failed'; 413 = 'Payload Too Large'; 428 = 'Precondition Required'; 500 = 'Internal Server Error' }
  $json = 'application/json; charset=utf-8'
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $invariant = [System.Globalization.CultureInfo]::InvariantCulture
  $stampFormat = "yyyyMMdd'T'HHmmss'Z'"
  $maxHome = 1048576
  $historyGap = [TimeSpan]::FromMinutes(10)
  $historyKeep = 40
  $historyDays = 14 # and beyond those the last one of each day, for this many days
  $replacedKeep = 7 # per slot: the last state of games that another game replaced

  # ---- the home copy's second copy (same rules as server.js) ----
  function Get-Stamp([DateTime]$t) { $t.ToString($stampFormat, $invariant) }
  # A file is written whole to a temporary file next to it and flushed to the disk, so a power cut cannot leave an
  # empty or half file, then moved over the old one. A failed write takes its temporary file away again.
  function Write-Atomic([string]$file, [byte[]]$bytes) {
    $tmp = $file + '.' + [System.Guid]::NewGuid().ToString('N') + '.tmp'
    try {
      $out = New-Object System.IO.FileStream($tmp, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
      try {
        $out.Write($bytes, 0, $bytes.Length)
        $out.Flush($true)
      } finally {
        $out.Dispose()
      }
    } catch {
      try { [System.IO.File]::Delete($tmp) } catch {}
      throw
    }
    for ($try = 1; $true; $try++) {
      try {
        if ([System.IO.File]::Exists($file)) { [void][System.IO.File]::Replace($tmp, $file, [NullString]::Value) } else { [System.IO.File]::Move($tmp, $file) }
        return
      } catch {
        if ($try -ge 5) {
          try { [System.IO.File]::Delete($tmp) } catch {}
          throw
        }
        Start-Sleep -Milliseconds 100
      }
    }
  }
  # The history files of a slot, oldest first (those of deleted and replaced games are not listed).
  function Get-History([string]$histDir, [int]$n) {
    $names = New-Object 'System.Collections.Generic.List[string]'
    if ([System.IO.Directory]::Exists($histDir)) {
      foreach ($f in [System.IO.Directory]::GetFiles($histDir, "slot${n}-*.json")) {
        $name = [System.IO.Path]::GetFileName($f)
        if ($name -cmatch "^slot${n}-\d{8}T\d{6}Z\.json$") { [void]$names.Add($name) }
      }
    }
    $names.Sort([System.StringComparer]::Ordinal)
    return ,$names
  }
  # The time for the slot's next history name: now, or just after its newest name when the clock is behind that one.
  # Names of deleted and replaced games count too, so the names always tell which came first.
  function Get-NextTime([string]$histDir, [int]$n) {
    $newest = ''
    foreach ($f in [System.IO.Directory]::GetFiles($histDir, "slot${n}-*.json")) {
      if ([System.IO.Path]::GetFileName($f) -cmatch "^slot${n}-(\d{8}T\d{6}Z)(-(deleted|replaced)(-\d+)?)?\.json$") {
        if ([string]::CompareOrdinal($Matches[1], $newest) -gt 0) { $newest = $Matches[1] }
      }
    }
    $next = [DateTime]::UtcNow
    if ($newest -ne '') {
      $after = [DateTime]::ParseExact($newest, $stampFormat, $invariant, [System.Globalization.DateTimeStyles]::AssumeUniversal -bor [System.Globalization.DateTimeStyles]::AdjustToUniversal).AddSeconds(1)
      if ($after -gt $next) { $next = $after }
    }
    return $next
  }
  # What a saved game must be: a JSON object with a number v. (A text starting with "{" is an object, whatever
  # ConvertFrom-Json does with arrays on this PowerShell.)
  function Test-Save([string]$text) {
    if ($text.TrimStart([char[]]@(' ', "`t", "`r", "`n")).StartsWith('{') -eq $false) { return $false }
    try { $o = ConvertFrom-Json -InputObject $text -ErrorAction Stop } catch { return $false }
    if ($null -eq $o -or $o -isnot [System.Management.Automation.PSCustomObject]) { return $false }
    if (-not ($o.PSObject.Properties.Name -ccontains 'v')) { return $false }
    $v = $o.v
    return ($v -is [int] -or $v -is [long] -or $v -is [double] -or $v -is [decimal] -or $v -is [System.Numerics.BigInteger])
  }
  # The newest history file that holds a save; $null when there is none or the slot was deleted after it.
  function Get-NewestHistory([string]$histDir, [int]$n) {
    $deleted = ''
    if ([System.IO.Directory]::Exists($histDir)) {
      foreach ($f in [System.IO.Directory]::GetFiles($histDir, "slot${n}-*-deleted*.json")) {
        if ([System.IO.Path]::GetFileName($f) -cmatch "^slot${n}-(\d{8}T\d{6}Z)-deleted(-\d+)?\.json$") {
          if ([string]::CompareOrdinal($Matches[1], $deleted) -gt 0) { $deleted = $Matches[1] }
        }
      }
    }
    $names = Get-History $histDir $n
    for ($i = $names.Count - 1; $i -ge 0; $i--) {
      $at = $names[$i] -replace '^slot\d-|\.json$', ''
      # A deleted game must not come back by itself.
      if ([string]::CompareOrdinal($at, $deleted) -le 0) { return $null }
      # Another program may hold the file for a moment. An older game must not become the current one because of that.
      $old = $null
      for ($try = 1; $try -le 5 -and $null -eq $old; $try++) {
        if ($try -gt 1) { Start-Sleep -Milliseconds 100 }
        try {
          $old = $utf8.GetString([System.IO.File]::ReadAllBytes([System.IO.Path]::Combine($histDir, $names[$i])))
        } catch {
          # Still held (sharing or lock violation) after the last try: the game asks again, as with server.js. A file
          # that cannot be read at all stays in the folder, and an older one is tried.
          $why = $_.Exception.GetBaseException().HResult -band 0xFFFF
          if ($try -eq 5 -and ($why -eq 32 -or $why -eq 33)) { throw }
        }
      }
      if ($null -ne $old -and (Test-Save $old)) { return $old }
    }
    return $null
  }
  # The newest good history file becomes the current save. Without one the slot is empty, so the browser's copy fits.
  function Restore-HomeState([string]$stateFile, [string]$histDir, [int]$n) {
    $old = Get-NewestHistory $histDir $n
    if ($null -eq $old) { return @{ revision = 'empty'; text = $null } }
    $revision = Commit-HomeState $stateFile ([string]$old)
    return @{ revision = $revision; text = [string]$old }
  }
  # A state file that does not parse is moved aside, and the newest good history file takes its place.
  function Read-HomeState([string]$stateFile, [string]$legacyFile, [string]$histDir, [int]$n) {
    $homeDir = [System.IO.Path]::GetDirectoryName($stateFile)
    try {
      $stateText = [System.IO.File]::ReadAllText($stateFile, $utf8)
    } catch [System.IO.FileNotFoundException], [System.IO.DirectoryNotFoundException] {
      # The current save was damaged and moved aside, so the older slotN.json is not the current game.
      if ([System.IO.Directory]::Exists($homeDir) -and [System.IO.Directory]::GetFiles($homeDir, "slot${n}.state.damaged-*").Length -gt 0) {
        return Restore-HomeState $stateFile $histDir $n
      }
      try {
        $legacyText = $utf8.GetString([System.IO.File]::ReadAllBytes($legacyFile))
      } catch [System.IO.FileNotFoundException], [System.IO.DirectoryNotFoundException] {
        return @{ revision = 'empty'; text = $null }
      }
      $sha = [System.Security.Cryptography.SHA256]::Create()
      try { $hash = [BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($legacyText))).Replace('-', '').ToLowerInvariant() }
      finally { $sha.Dispose() }
      return @{ revision = "legacy-$hash"; text = $legacyText }
    }
    $state = $null
    try { $state = ConvertFrom-Json -InputObject $stateText -ErrorAction Stop } catch {}
    if ($null -eq $state -or $state -isnot [System.Management.Automation.PSCustomObject] -or
        -not ($state.PSObject.Properties.Name -ccontains 'revision') -or
        -not ($state.PSObject.Properties.Name -ccontains 'text') -or
        $state.revision -isnot [string] -or $state.revision -cnotmatch '^[a-f0-9]{32}$' -or
        ($null -ne $state.text -and ($state.text -isnot [string] -or -not (Test-Save $state.text)))) {
      $base = "slot${n}.state.damaged-$(Get-Stamp ([DateTime]::UtcNow))"
      $aside = [System.IO.Path]::Combine($homeDir, "$base.json")
      for ($i = 2; [System.IO.File]::Exists($aside); $i++) { $aside = [System.IO.Path]::Combine($homeDir, "$base-$i.json") }
      [System.IO.File]::Move($stateFile, $aside)
      return Restore-HomeState $stateFile $histDir $n
    }
    return @{ revision = $state.revision; text = $state.text }
  }
  # A game whose day or steps played go down is another game, not the next save of the same one.
  function Test-GoesBack([string]$old, [string]$new) {
    try {
      $a = ConvertFrom-Json -InputObject $old -ErrorAction Stop
      $b = ConvertFrom-Json -InputObject $new -ErrorAction Stop
    } catch { return $false }
    foreach ($k in @('day', 'ticks')) {
      $x = $a.$k
      $y = $b.$k
      if (($x -is [int] -or $x -is [long] -or $x -is [double] -or $x -is [decimal]) -and
          ($y -is [int] -or $y -is [long] -or $y -is [double] -or $y -is [decimal]) -and $y -lt $x) { return $true }
    }
    return $false
  }
  # Is it ten minutes since the slot's newest history file?
  function Test-HistoryDue([string]$histDir, [int]$n) {
    $list = Get-History $histDir $n
    if ($list.Count -eq 0) { return $true }
    $now = [DateTime]::UtcNow
    $last = [DateTime]::ParseExact(($list[$list.Count - 1] -replace '^slot\d-|\.json$', ''), $stampFormat, $invariant, [System.Globalization.DateTimeStyles]::AssumeUniversal -bor [System.Globalization.DateTimeStyles]::AdjustToUniversal)
    $since = $now - $last
    if ($since -lt [TimeSpan]::Zero) {
      # The clock was set back: the file's own time keeps the gap between copies.
      $since = $now - [System.IO.File]::GetLastWriteTimeUtc([System.IO.Path]::Combine($histDir, $list[$list.Count - 1]))
    }
    return ($since -lt [TimeSpan]::Zero -or $since -ge $historyGap)
  }
  # After a save is in place: the dated copies of it, and of the game before it when that was another game. The save comes
  # first, because a copy that fails must never stop it, and none is made on a nearly full disk, where it would take the
  # room of the next save.
  function Add-DatedCopy([string]$histDir, [int]$n, [AllowNull()]$before, [string]$text) {
    [void][System.IO.Directory]::CreateDirectory($histDir)
    $free = [long]::MaxValue
    try { $free = (New-Object System.IO.DriveInfo $histDir).AvailableFreeSpace } catch {} # a network folder has no drive
    if ($free -lt 3 * $utf8.GetByteCount($text)) { throw 'the disk is nearly full' }
    $replaced = ($null -ne $before) -and (Test-GoesBack $before $text)
    if ($replaced) {
      # Under a name of its own: among the dated copies the new game's would push it out in one long day.
      Write-Atomic ([System.IO.Path]::Combine($histDir, "slot${n}-$(Get-Stamp (Get-NextTime $histDir $n))-replaced.json")) $utf8.GetBytes($before)
      $ends = New-Object 'System.Collections.Generic.List[string]'
      foreach ($f in [System.IO.Directory]::GetFiles($histDir, "slot${n}-*-replaced.json")) { [void]$ends.Add($f) }
      $ends.Sort([System.StringComparer]::Ordinal)
      for ($i = 0; $i -lt $ends.Count - $replacedKeep; $i++) { [System.IO.File]::Delete($ends[$i]) }
    }
    # The first save of a new game is kept at once, or the newest history file would still be the old game.
    if (-not $replaced -and $null -ne $before -and -not (Test-HistoryDue $histDir $n)) { return }
    Write-Atomic ([System.IO.Path]::Combine($histDir, "slot${n}-$(Get-Stamp (Get-NextTime $histDir $n)).json")) $utf8.GetBytes($text)
    $list = Get-History $histDir $n
    $days = New-Object 'System.Collections.Generic.HashSet[string]'
    $today = (Get-Stamp ([DateTime]::UtcNow)).Substring(0, 8)
    for ($i = $list.Count - 1; $i -ge 0; $i--) {
      $day = $list[$i].Substring(6, 8)
      # Named while the clock was ahead (or after such a name): the file's own time says which day it was.
      if ([string]::CompareOrdinal($day, $today) -gt 0) {
        $day = (Get-Stamp ([System.IO.File]::GetLastWriteTimeUtc([System.IO.Path]::Combine($histDir, $list[$i])))).Substring(0, 8)
      }
      $lastOfDay = $days.Add($day)
      if (($list.Count - $i) -le $historyKeep -or ($lastOfDay -and $days.Count -le $historyDays)) { continue }
      [System.IO.File]::Delete([System.IO.Path]::Combine($histDir, $list[$i]))
    }
  }
  function Commit-HomeState([string]$stateFile, [AllowNull()]$value) {
    $revision = [System.Guid]::NewGuid().ToString('N')
    $state = @{ revision = $revision; text = $value }
    $encoded = ConvertTo-Json -InputObject $state -Compress
    Write-Atomic $stateFile $utf8.GetBytes($encoded)
    return $revision
  }
  try {
    $client.ReceiveTimeout = 15000
    $client.SendTimeout = 30000
    $stream = $client.GetStream()
    # Read the request head (up to the blank line, at most 16 KB).
    $buf = New-Object byte[] 16384
    $len = 0
    $head = ''
    while ($len -lt $buf.Length) {
      $n = $stream.Read($buf, $len, $buf.Length - $len)
      if ($n -le 0) { break }
      $len += $n
      $head = [System.Text.Encoding]::ASCII.GetString($buf, 0, $len)
      if ($head.Contains("`r`n`r`n")) { break }
    }
    $headEnd = $head.IndexOf("`r`n`r`n")
    $lineEnd = $head.IndexOf("`r`n")
    if ($lineEnd -lt 0) { $lineEnd = $head.Length }
    $parts = $head.Substring(0, $lineEnd).Split(' ')
    # The header lines, names in lower case.
    $headers = @{}
    if ($headEnd -ge 0) {
      foreach ($line in $head.Substring(0, $headEnd).Split([string[]]@("`r`n"), [System.StringSplitOptions]::None) | Select-Object -Skip 1) {
        $colon = $line.IndexOf(':')
        if ($colon -gt 0) { $headers[$line.Substring(0, $colon).Trim().ToLowerInvariant()] = $line.Substring($colon + 1).Trim() }
      }
    }
    $code = 200
    $ctype = 'text/plain; charset=utf-8'
    $body = [byte[]]@()
    $extra = ''
    $custom = $false
    $drain = 0
    $method = ''
    $file = $null
    if ($parts.Length -lt 2) {
      $code = 400
    } else {
      $method = $parts[0]
      $target = $parts[1]
      $pathOnly = $target
      $q = $pathOnly.IndexOfAny([char[]]'?#')
      if ($q -ge 0) { $pathOnly = $pathOnly.Substring(0, $q) }
      try {
        $rel = [System.Uri]::UnescapeDataString($pathOnly)
      } catch {
        $rel = $null
      }
      $hostName = $headers['host']
      if ($null -ne $hostName -and $hostName -match '^localhost(:(\d+))?$') {
        # One address, so one browser storage: localhost is sent on to 127.0.0.1 (same port, same path and query).
        $toPort = $Matches[2]
        if (-not $toPort) { $toPort = [string]$port }
        $code = 302
        $custom = $true
        $ctype = $null
        $extra = "Location: http://127.0.0.1:${toPort}${target}`r`n"
      } elseif ($hostName -ne "127.0.0.1:${port}" -and -not ($port -eq 80 -and $hostName -eq '127.0.0.1')) {
        # Any other name is a web page whose own name was pointed at this computer (as in server.js).
        $code = 403
      } elseif ([string]::Equals($rel, '/api/players', [System.StringComparison]::Ordinal)) {
        # The game asks once at boot whether this is players mode; the home copy answers with an empty list (as server.js
        # does), so there is no 404 in the browser console.
        $custom = $true
        $ctype = $json
        $body = $utf8.GetBytes('{"players":[]}')
      } elseif ($null -ne $rel -and $rel.StartsWith('/api/home/', [System.StringComparison]::Ordinal)) {
        $custom = $true
        $ctype = $json
        $homeDir = [System.IO.Path]::Combine($dataDir, 'home')
        $histDir = [System.IO.Path]::Combine($homeDir, 'history')
        if ($rel -cmatch '^/api/home/save/([123])$') {
          $slot = [int]$Matches[1]
          $slotFile = [System.IO.Path]::Combine($homeDir, "slot${slot}.json")
          $stateFile = [System.IO.Path]::Combine($homeDir, "slot${slot}.state.json")
          $text = $null
          if ($method -eq 'PUT') {
            # Read the body: at most 1 MB, exactly Content-Length bytes.
            $cl = [long]0
            if ($headers.ContainsKey('transfer-encoding')) {
              $code = 400; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Bad request')
            } elseif ($headers.ContainsKey('content-length') -and -not [long]::TryParse($headers['content-length'], [System.Globalization.NumberStyles]::None, $invariant, [ref]$cl)) {
              $code = 400; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Bad request')
            } elseif ($cl -gt $maxHome) {
              $code = 413; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Too large')
              if ($headEnd -ge 0) { $drain = [Math]::Min($cl - ($len - ($headEnd + 4)), 16777216) }
            } elseif ($headEnd -lt 0) {
              $code = 400; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Bad request')
            } else {
              $bytes = New-Object byte[] ([int]$cl)
              $have = [Math]::Min([int]$cl, $len - ($headEnd + 4))
              if ($have -gt 0) { [System.Array]::Copy($buf, $headEnd + 4, $bytes, 0, $have) }
              try {
                while ($have -lt $bytes.Length) {
                  $n = $stream.Read($bytes, $have, $bytes.Length - $have)
                  if ($n -le 0) { break }
                  $have += $n
                }
              } catch {
                $have = -1
              }
              if ($have -lt 0) {
                $code = 408; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Too slow')
              } elseif ($have -lt $bytes.Length) {
                $code = 400; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Bad request')
              } else {
                $text = $utf8.GetString($bytes)
              }
            }
          }
          $done = $false
          if ($method -eq 'PUT' -and $null -eq $text) { $done = $true }
          if (-not $done) {
            [System.Threading.Monitor]::Enter($lock)
            try {
              if ($method -eq 'GET') {
                $state = Read-HomeState $stateFile $slotFile $histDir $slot
                $etag = '"' + $state.revision + '"'
                $extra = "ETag: $etag`r`n"
                if ($null -ne $state.text) {
                  $body = $utf8.GetBytes($state.text)
                } else {
                  $code = 404; $body = $utf8.GetBytes('{"error":"none"}')
                }
              } elseif ($method -eq 'PUT' -or $method -eq 'DELETE') {
                if (-not $headers['if-match']) {
                  $code = 428; $body = $utf8.GetBytes('{"error":"revision required"}')
                } elseif ($method -eq 'PUT' -and -not (Test-Save $text)) {
                  $code = 400; $body = $utf8.GetBytes('{"error":"not a save"}')
                } else {
                  $state = Read-HomeState $stateFile $slotFile $histDir $slot
                  $etag = '"' + $state.revision + '"'
                  if ($headers['if-match'] -cne $etag) {
                    $code = 412; $body = $utf8.GetBytes('{"error":"revision conflict"}')
                  } elseif ($method -eq 'DELETE' -and $null -eq $state.text) {
                    $code = 404; $body = $utf8.GetBytes('{"error":"none"}')
                    $extra = "ETag: $etag`r`n"
                  } else {
                    if ($method -eq 'DELETE') {
                      # Without this copy nothing is deleted.
                      [void][System.IO.Directory]::CreateDirectory($histDir)
                      $dest = [System.IO.Path]::Combine($histDir, "slot${slot}-$(Get-Stamp (Get-NextTime $histDir $slot))-deleted.json")
                      Write-Atomic $dest $utf8.GetBytes($state.text)
                      $nextText = $null
                    } else {
                      [void][System.IO.Directory]::CreateDirectory($homeDir)
                      $nextText = $text
                    }
                    $revision = Commit-HomeState $stateFile $nextText
                    if ($method -eq 'PUT') {
                      try {
                        Add-DatedCopy $histDir $slot $state.text $text
                      } catch {
                        [System.Console]::WriteLine("The game in slot $slot is saved, but its dated copy is not: $_")
                      }
                    }
                    $extra = 'ETag: "' + $revision + '"' + "`r`n"
                    $body = $utf8.GetBytes('{"ok":true}')
                  }
                }
              } else {
                $code = 405; $body = $utf8.GetBytes('{"error":"method"}')
              }
            } catch {
              $code = 500; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Server error')
            } finally {
              [System.Threading.Monitor]::Exit($lock)
            }
          }
        } else {
          $code = 404; $ctype = 'text/plain; charset=utf-8'; $body = $utf8.GetBytes('Not found')
        }
      } elseif ($method -ne 'GET' -and $method -ne 'HEAD') {
        $code = 405
      } else {
        if ($null -eq $rel -or -not $rel.StartsWith('/')) {
          $code = 400
        } elseif ($rel.Contains([string][char]0) -or (($rel -split '[\\/]') -contains '..') -or $rel.Contains(':')) {
          $code = 403
        } else {
          $path = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $rel.TrimStart('/').Replace('/', [string][System.IO.Path]::DirectorySeparatorChar)))
          if ([System.IO.Directory]::Exists($path)) { $path = [System.IO.Path]::Combine($path, 'index.html') }
          if (-not ($path -eq $root -or $path.StartsWith($rootDir, [System.StringComparison]::OrdinalIgnoreCase))) {
            $code = 403
          } elseif (-not [System.IO.File]::Exists($path)) {
            $code = 404
          } else {
            $file = $path
          }
        }
      }
    }
    $size = 0
    if ($custom) {
      $size = $body.Length
    } elseif ($code -eq 200 -and $null -ne $file) {
      $body = [System.IO.File]::ReadAllBytes($file)
      $size = $body.Length
      $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
      if ($types.ContainsKey($ext)) { $ctype = $types[$ext] } else { $ctype = 'application/octet-stream' }
    } else {
      $msg = $reasons[$code]
      if ($null -eq $msg) { $msg = 'Error' }
      $text = $msg
      if ($code -eq 404) { $text = 'Not found' }
      $body = [System.Text.Encoding]::UTF8.GetBytes($text)
      $size = $body.Length
    }
    $reason = $reasons[$code]
    $hdr = "HTTP/1.1 $code $reason`r`n"
    if ($null -ne $ctype) { $hdr += "Content-Type: $ctype`r`n" }
    $hdr += "Content-Length: $size`r`n$($extra)Cache-Control: no-store`r`nX-Content-Type-Options: nosniff`r`nConnection: close`r`n`r`n"
    $hb = [System.Text.Encoding]::ASCII.GetBytes($hdr)
    $stream.Write($hb, 0, $hb.Length)
    if ($method -ne 'HEAD' -and $size -gt 0) { $stream.Write($body, 0, $size) }
    $stream.Flush()
    # Read and drop what a refused (too large) body still sends, so closing the socket cannot cut the answer short.
    if ($drain -gt 0) {
      try {
        $client.ReceiveTimeout = 3000
        $sink = New-Object byte[] 65536
        while ($drain -gt 0) {
          $n = $stream.Read($sink, 0, [int][Math]::Min($sink.Length, $drain))
          if ($n -le 0) { break }
          $drain -= $n
        }
      } catch {}
    }
  } catch {
    # A browser may cancel a request half way: ignore it and carry on.
  } finally {
    try { $client.Close() } catch {}
  }
}

$pool = [System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspacePool(2, 16)
$pool.Open()
$jobs = New-Object System.Collections.ArrayList

if (-not $NoBrowser -and $env:WS_NO_BROWSER -ne '1') {
  if ($env:WS_GIFT_PROFILE -eq '1') {
    $edge = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) |
      Where-Object { -not [string]::IsNullOrWhiteSpace($_) } |
      ForEach-Object { Join-Path $_ 'Microsoft\Edge\Application\msedge.exe' } |
      Where-Object { [System.IO.File]::Exists($_) } | Select-Object -First 1
    if (-not $edge) {
      Write-Host 'Microsoft Edge was not found. Install Edge or open this gift on a computer with Edge.'
      $listener.Stop()
      $pool.Close()
      exit 1
    }
    $profile = [System.IO.Path]::Combine($here, 'data', 'edge-profile')
    try {
      Start-Process -FilePath $edge -ArgumentList @("--user-data-dir=`"$profile`"", '--no-first-run', "http://127.0.0.1:$Port/")
    } catch {
      Write-Host 'Could not open Microsoft Edge. Close this window and try again.'
      $listener.Stop()
      $pool.Close()
      exit 1
    }
  } else {
    try { Start-Process "http://127.0.0.1:$Port/" } catch {}
  }
}
Write-Host "Ellie's game is open in your browser (http://127.0.0.1:$Port/)."
Write-Host 'To stop it, close this window.'

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    $ps = [System.Management.Automation.PowerShell]::Create()
    $ps.RunspacePool = $pool
    [void]$ps.AddScript($handler).AddArgument($client).AddArgument($root).AddArgument($rootDir).AddArgument($Port).AddArgument($dataDir).AddArgument($lock)
    $handle = $ps.BeginInvoke()
    [void]$jobs.Add(@{ ps = $ps; handle = $handle })
    # Tidy finished handlers.
    if ($jobs.Count -gt 32) {
      for ($i = $jobs.Count - 1; $i -ge 0; $i--) {
        if ($jobs[$i].handle.IsCompleted) {
          $jobs[$i].ps.Dispose()
          $jobs.RemoveAt($i)
        }
      }
    }
  }
} finally {
  $listener.Stop()
  $pool.Close()
}
