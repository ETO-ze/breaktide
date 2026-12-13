param([string]$Sdk = $env:ANDROID_HOME, [string]$Jdk = $env:JAVA_HOME)
$ErrorActionPreference = 'Stop'
$Root=Split-Path -Parent $PSScriptRoot
if (!$Sdk) { $Sdk=Join-Path (Split-Path -Parent $Root) '.android-build-tools\sdk' }
if (!$Jdk) { $Jdk='C:\Program Files\Java\jdk-21' }
$env:JAVA_HOME=$Jdk
$tools=Join-Path $Sdk 'build-tools\35.0.0'
$platform=Join-Path $Sdk 'platforms\android-35\android.jar'
$assets=Join-Path $Root 'dist'
$work=Join-Path $Root '.scratch\android'
$key=Join-Path $Root '.scratch\breaktide-test.p12'
$manifest=[xml](Get-Content "$Root\android\AndroidManifest.xml" -Raw -Encoding UTF8)
$version=$manifest.manifest.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid APK version' }
$out=Join-Path $Root "releases\Breaktide-$version.apk"
$env:TEMP=Join-Path $Root '.scratch\tmp'
$env:TMP=$env:TEMP
foreach($dir in @($work,"$work\classes","$work\dex",$env:TEMP,"$Root\releases")) {
    if (!(Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
}
foreach($file in @("$assets\index.html","$assets\app.js","$tools\aapt2.exe",$platform,"$Jdk\bin\javac.exe")) {
    if (!(Test-Path -LiteralPath $file)) { throw "Missing $file" }
}
function Invoke-AndroidBuildStep {
    param([string]$Exe,[string[]]$Params)
    & $Exe @Params
    if($LASTEXITCODE -ne 0){ throw "Android build failed: $Exe ($LASTEXITCODE)" }
}
Push-Location -LiteralPath $work
try {
    Invoke-AndroidBuildStep "$tools\aapt2.exe" @('compile','--dir',"$Root\android\res",'-o','res.zip')
    Invoke-AndroidBuildStep "$tools\aapt2.exe" @('link','-I',$platform,'--manifest',"$Root\android\AndroidManifest.xml",'-o','base.apk','res.zip')
    Invoke-AndroidBuildStep "$Jdk\bin\javac.exe" @('-encoding','UTF-8','-source','8','-target','8','-Xlint:-options','-bootclasspath',$platform,'-d','classes',"$Root\android\src\MainActivity.java")
    Invoke-AndroidBuildStep "$Jdk\bin\jar.exe" @('cf','classes.jar','-C','classes','.')
    Invoke-AndroidBuildStep "$Jdk\bin\java.exe" @('-Xmx384m','-cp',"$tools\lib\d8.jar",'com.android.tools.r8.D8','--lib',$platform,'--min-api','26','--output','dex','classes.jar')
    # Some Windows builds of aapt2 use backslashes for nested asset paths.
    # Use ZIP's forward slash separator explicitly before aligning and signing.
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $apk=[IO.Compression.ZipFile]::Open("$work\base.apk",[IO.Compression.ZipArchiveMode]::Update)
    try {
        foreach($file in Get-ChildItem -LiteralPath $assets -Recurse -File) {
            $name='assets/'+$file.FullName.Substring($assets.Length+1).Replace('\','/')
            if ($name -notmatch '^assets/(?:(?:art|icons|fonts)/[\w.-]+\.(?:webp|png|woff2|svg)|app\.js|index\.html|style\.css|THIRD-PARTY\.txt)$') { throw "Unexpected asset: $name" }
            $level=if($file.Extension -in '.woff2','.png','.webp'){[IO.Compression.CompressionLevel]::NoCompression}else{[IO.Compression.CompressionLevel]::Optimal}
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk,$file.FullName,$name,$level) | Out-Null
        }
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk,"$work\dex\classes.dex",'classes.dex') | Out-Null
    } finally { $apk.Dispose() }
    Invoke-AndroidBuildStep "$tools\zipalign.exe" @('-f','-p','4','base.apk','aligned.apk')
    if (!(Test-Path -LiteralPath $key)) {
        Invoke-AndroidBuildStep "$Jdk\bin\keytool.exe" @('-genkeypair','-keystore',$key,'-alias','breaktide-test','-dname','CN=Breaktide Local Prototype','-keyalg','RSA','-keysize','2048','-validity','3650','-storetype','PKCS12','-storepass','android','-keypass','android','-noprompt')
    }
    Invoke-AndroidBuildStep "$Jdk\bin\java.exe" @('-Xmx256m','-jar',"$tools\lib\apksigner.jar",'sign','--ks',$key,'--ks-key-alias','breaktide-test','--ks-pass','pass:android','--v4-signing-enabled','false','--out',$out,'aligned.apk')
    Invoke-AndroidBuildStep "$Jdk\bin\java.exe" @('-Xmx256m','-jar',"$tools\lib\apksigner.jar",'verify','--verbose','--print-certs',$out)
    Invoke-AndroidBuildStep "$tools\zipalign.exe" @('-c','4',$out)
    Invoke-AndroidBuildStep "$tools\aapt2.exe" @('dump','permissions',$out)
    $hasher = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $hasher.ComputeHash([System.IO.File]::ReadAllBytes($out))
        Write-Output ("APK SHA256 " + [BitConverter]::ToString($hash).Replace('-','').ToLowerInvariant())
    } finally { $hasher.Dispose() }
} finally {Pop-Location}
