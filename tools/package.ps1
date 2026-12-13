param([switch]$PC)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root 'releases'
$build = Join-Path $root 'output\package'
$version = (Get-Content -LiteralPath "$root\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
$base = "Breaktide-$version"
if ($PC) {
  $version = (Get-Content -LiteralPath "$root\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).pcVersion
  $base = "Breaktide-PC-$version"
  $guide = "$root\docs\pc\PC-Guide.html"
  if (-not (Test-Path -LiteralPath $guide)) { throw "Run npm run guide:pc before packaging" }
  [IO.File]::Copy("$release\Breaktide-Web.html","$release\$base.html",$true)
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
New-Item -ItemType Directory -Path $build -Force | Out-Null
function Get-BreaktideDigest([string]$Path) {
  $hash = [Security.Cryptography.SHA256]::Create()
  $stream = [IO.File]::OpenRead($Path)
  try { return [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
  finally { $stream.Dispose(); $hash.Dispose() }
}
function New-BreaktideBundle([string]$Name,[System.Collections.IDictionary]$Files) {
  $target = Join-Path $build $Name
  $hashes = [ordered]@{}
  $file = [IO.File]::Open($target, [IO.FileMode]::Create)
  # Use the runtime's UTF8 singleton so .NET Framework sets ZIP bit 11.
  $archive = New-Object IO.Compression.ZipArchive($file,[IO.Compression.ZipArchiveMode]::Create,$false,[Text.Encoding]::UTF8)
  try {
    foreach($entry in $Files.Keys) {
      if ($entry -match '(^|/)\.\.?(/|$)|^/|[:\\]|\.(p12|keystore|jks|idsig|pem)$|(^|/)(node_modules|\.scratch|\.playwright-cli|\.git)(/|$)') { throw "Unsafe path $entry" }
      $path = $Files[$entry]
      $hashes[$entry] = Get-BreaktideDigest $path
      $compression = if ($entry -match '\.(png|webp|woff2|mp4|apk|zip)$') { [IO.Compression.CompressionLevel]::NoCompression } else { [IO.Compression.CompressionLevel]::Optimal }
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$path,$entry,$compression) | Out-Null
    }
  } finally { $archive.Dispose(); $file.Dispose() }
  $check = [IO.Compression.ZipFile]::OpenRead($target)
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    if ($check.Entries.Count -ne $Files.Count) { throw "Wrong file count in $Name" }
    foreach($item in $check.Entries) {
      $stream = $item.Open()
      try {
        $digest = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','').ToLowerInvariant()
        if ($hashes[$item.FullName] -cne $digest) { throw "Mismatched content $($item.FullName)" }
      } finally { $stream.Dispose() }
    }
  } finally { $check.Dispose(); $sha.Dispose() }
  [IO.File]::Copy($target,(Join-Path $release $Name),$true)
  Write-Output "$Name verified $($hashes.Count) files"
}

$source = [ordered]@{}
$permitted = @('src','public','art-source','tests','tools','android\AndroidManifest.xml','android\res','android\src','docs','README.md','.gitignore','.prettierrc.json','package-lock.json','package.json','tsconfig.json')
foreach ($segment in $permitted) {
  foreach ($f in Get-ChildItem -LiteralPath (Join-Path $root $segment) -Recurse -File -Force | Sort-Object FullName) {
    $entry = 'breaktide/' + $f.FullName.Substring($root.Length+1).Replace('\','/')
    $source[$entry] = $f.FullName
  }
}
foreach ($expected in 'breaktide/src/main.ts','breaktide/README.md','breaktide/android/src/MainActivity.java','breaktide/package-lock.json','breaktide/public/art/port.webp') {
  if (!$source.Contains($expected)) { throw "Required file missing: $expected" }
}
New-BreaktideBundle "$base-Source.zip" $source
if ($PC) {
  $play = [ordered]@{
    "$base.html" = "$release\$base.html"
    'PC-Guide.html' = $guide
    'THIRD-PARTY.txt' = "$root\dist\THIRD-PARTY.txt"
    'QA/pc.json' = "$root\docs\pc\pc.json"
    'QA/browser.json' = "$root\docs\pc\browser.json"
    'QA/performance.json' = "$root\docs\pc\performance.json"
  }
} else {
  $play = [ordered]@{
    'Breaktide-Web.html' = "$release\Breaktide-Web.html"
    "$base.apk" = "$release\$base.apk"
    'THIRD-PARTY.txt' = "$root\dist\THIRD-PARTY.txt"
    'Start.txt' = "$root\docs\mobile\Start.txt"
    'PC-Guide.html' = "$root\docs\pc\PC-Guide.html"
  }
}
$inner = foreach ($entry in $play.Keys) { "$(Get-BreaktideDigest $play[$entry])  $entry" }
[IO.File]::WriteAllLines("$build\SHA256SUMS.txt", [string[]]$inner, $utf8)
$play['SHA256SUMS.txt'] = "$build\SHA256SUMS.txt"
New-BreaktideBundle "$base-Play.zip" $play
if(!$PC){
  $published = foreach ($name in @("$base.apk",'Breaktide-Web.html',"$base-Play.zip")){
    "$(Get-BreaktideDigest (Join-Path $release $name))  $name"
  }
  [IO.File]::WriteAllLines("$release\$base-SHA256.txt",[string[]]$published,$utf8)
}
$hashes = foreach ($name in (Get-ChildItem -LiteralPath $release -File | Where-Object { $_.Extension -in '.zip','.mp4','.html','.apk' } | Sort-Object Name | ForEach-Object Name)) {
  $path = Join-Path $release $name
  if ([IO.File]::Exists($path)) { "$(Get-BreaktideDigest $path)  $name" }
}
[IO.File]::WriteAllLines("$release\SHA256SUMS.txt",[string[]]$hashes,$utf8)
$hashes
