$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root=Split-Path -Parent $PSScriptRoot
$dist=(Resolve-Path -LiteralPath "$root\dist").Path
$manifest=[xml](Get-Content "$root\android\AndroidManifest.xml" -Raw -Encoding UTF8)
$version=$manifest.manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid APK version' }
if ($manifest.SelectNodes('//uses-permission | //uses-permission-sdk-23').Count) { throw 'Offline app should not request permissions' }
$apk="$root\releases\Breaktide-$version.apk"
$zip=[IO.Compression.ZipFile]::OpenRead($apk)
$sha=[Security.Cryptography.SHA256]::Create()
try {
    if (@($zip.Entries | Where-Object {$_.FullName -match '\.(?:p12|jks|keystore|key|pem|idsig)$'}).Count) { throw 'Unexpected signing file in APK' }
    $all=Get-ChildItem -LiteralPath $dist -Recurse -File
    $count=0
    foreach($file in $all) {
        $name='assets/'+$file.FullName.Substring($dist.Length+1).Replace('\','/')
        $entry=$zip.GetEntry($name)
        if(!$entry){throw "Missing in APK: $name"}
        $local=[BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($file.FullName)))
        $stream=$entry.Open()
        try {$embedded=[BitConverter]::ToString($sha.ComputeHash($stream))} finally {$stream.Dispose()}
        if($embedded -ne $local){throw "Asset mismatch: $name"}
        $count++
    }
    if($count -ne @($zip.Entries | Where-Object {$_.FullName.StartsWith('assets/')}).Count){ throw 'unexpected APK assets' }
    foreach($required in @('classes.dex','AndroidManifest.xml','resources.arsc')){
        if(!$zip.GetEntry($required)){throw "Invalid APK: $required"}
    }
    Write-Output "MATCH: $count / $($all.Count) APK assets match dist byte-for-byte."
    $html=[IO.File]::ReadAllText("$root\releases\Breaktide-Web.html")
    foreach($item in $all){
        if($item.Extension -in '.webp','.png','.woff2','.svg'){
            $data=[Convert]::ToBase64String([IO.File]::ReadAllBytes($item.FullName))
            if(!$html.Contains($data)){throw "Missing inline asset: $($item.Name)"}
        }
    }
    if($html.Contains('<script src=') -or $html.Contains('rel="stylesheet"')){throw 'Single HTML has an external dependency'}
    Write-Output 'MATCH: offline HTML contains all images and font files.'
} finally {$zip.Dispose();$sha.Dispose()}
