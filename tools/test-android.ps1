param([ValidateSet('profile','layout','restore','controls','extract','touch','action','match')][string]$Mode='touch',[ValidateSet(8,16,32)][int]$Scale=8,[string]$Serial=$env:ANDROID_SERIAL,[switch]$ReuseProbe)
$ErrorActionPreference='Stop'
if ($Serial -notmatch '^emulator-[0-9]+$') { throw 'Set ANDROID_SERIAL to the ID of a test emulator (the test changes game settings).' }
$root=Split-Path -Parent $PSScriptRoot
$work=Join-Path $root '.scratch\touch'
$log=Join-Path $root 'output\android04'
$jdk=$env:JAVA_HOME
$sdk=$env:ANDROID_HOME
if (!$sdk) { $sdk=Join-Path (Split-Path -Parent $root) '.android-build-tools\sdk' }
if (!$jdk) { $jdk='C:\Program Files\Java\jdk-21' }
$bt=Join-Path $sdk 'build-tools\35.0.0'
$platform=Join-Path $sdk 'platforms\android-35\android.jar'
$key=Join-Path $root '.scratch\breaktide-test.p12'
$adb=(Get-Command adb.exe -ErrorAction Stop).Source
$probe='io.breaktide.touchtests/.TouchTest'
if (!(Test-Path -LiteralPath $key)) { throw 'Build the local game with npm run android and install it on your test emulator first.' }
function Invoke-ProbeBuild([string]$Program,[string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Failed: $Program" }
}
function Save-ProbeFrame([string]$Id) {
  if ($Id -notmatch '^[a-z0-9-]+$') { throw "Unexpected screenshot ID $Id" }
  $job=New-Object System.Diagnostics.Process
  $job.StartInfo.FileName=$adb
  $job.StartInfo.Arguments="-s $Serial exec-out screencap -p"
  $job.StartInfo.RedirectStandardOutput=$true
  $job.StartInfo.UseShellExecute=$false
  $job.StartInfo.CreateNoWindow=$true
  $file=[IO.File]::Create((Join-Path $log "$Id.png"))
  try {
    [void]$job.Start()
    $job.StandardOutput.BaseStream.CopyTo($file)
    $job.WaitForExit()
    if ($job.ExitCode -ne 0) { throw "Failed to capture $Id" }
  } finally { $file.Dispose(); $job.Dispose() }
}
foreach($dir in @($log,$work,"$work\classes","$work\dex")){[IO.Directory]::CreateDirectory($dir) | Out-Null}
$env:JAVA_HOME=$jdk
Push-Location -LiteralPath $work
try {
  if (!$ReuseProbe) {
  Invoke-ProbeBuild "$bt\aapt2.exe" @('link','-I',$platform,'--manifest',"$root\tests\android\AndroidManifest.xml",'-o','probe.apk')
  Invoke-ProbeBuild "$jdk\bin\javac.exe" @('-encoding','UTF-8','--release','8','-Xlint:-options','-classpath',$platform,'-d','classes',"$root\tests\android\TouchTest.java")
  Invoke-ProbeBuild "$jdk\bin\jar.exe" @('cf','classes.jar','-C','classes','.')
  Invoke-ProbeBuild "$jdk\bin\java.exe" @('-Xmx320m','-cp',"$bt\lib\d8.jar",'com.android.tools.r8.D8','--lib',$platform,'--min-api','26','--output','dex','classes.jar')
  Invoke-ProbeBuild "$jdk\bin\jar.exe" @('uf','probe.apk','-C','dex','classes.dex')
  Invoke-ProbeBuild "$bt\zipalign.exe" @('-f','4','probe.apk','aligned.apk')
  Invoke-ProbeBuild "$jdk\bin\java.exe" @('-Xmx256m','-jar',"$bt\lib\apksigner.jar",'sign','--ks',$key,'--ks-key-alias','breaktide-test','--ks-pass','pass:android','--v4-signing-enabled','false','--out','test.apk','aligned.apk')
  Invoke-ProbeBuild $adb @('-s',$Serial,'install','-r','test.apk')
  }
  $oldEncoding=[Console]::OutputEncoding
  try {
    [Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
    $lines=New-Object System.Collections.Generic.List[string]
    $success=$false
    & $adb -s $Serial shell am instrument -w -r -e mode $Mode -e scale $Scale $probe | ForEach-Object {
      $lines.Add($_)
      if ($_ -match '^INSTRUMENTATION_STATUS: picture=([a-z0-9-]+)') {Save-ProbeFrame $Matches[1]}
      if ($_ -match '^INSTRUMENTATION_RESULT: summary=\w+ PASS [0-9]+') {$success=$true}
      if ($_ -notmatch '^INSTRUMENTATION_STATUS_CODE') {Write-Output $_}
    }
    [IO.File]::WriteAllLines("$log\$Mode-$Scale.log",$lines,[Text.Encoding]::UTF8)
    if (!$success -or !($lines -contains 'INSTRUMENTATION_CODE: -1')) {throw "Android $Mode test failed"}
  } finally {[Console]::OutputEncoding=$oldEncoding}
} finally { Pop-Location }
