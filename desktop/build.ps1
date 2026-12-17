param(
    [string]$Page = (Join-Path $PSScriptRoot '..\index.html'),
    [string]$Output = (Join-Path $PSScriptRoot '..\dist\听屿.exe'),
    [string]$Cache = (Join-Path $env:TEMP 'TingyuDesktopBuild'),
    [string]$Icon = (Join-Path $PSScriptRoot '..\assets\icon.ico'),
    [switch]$SmokeTest
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) { throw '需要 .NET Framework 的 x64 C# 编译器。' }
if (!(Test-Path -LiteralPath $Page)) { throw '请先在项目目录构建 index.html。' }
$Page = (Resolve-Path -LiteralPath $Page).Path
$Output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($Output)) -Force | Out-Null
New-Item -ItemType Directory -Path $Cache -Force | Out-Null
$Cache = (Resolve-Path -LiteralPath $Cache).Path
$version = '1.0.4370.26'
$checksum = '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'
$archive = Join-Path $Cache 'webview2.zip'
$sdk = Join-Path $Cache "sdk-$version"
if (!(Test-Path -LiteralPath $archive) -or ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $checksum)) {
    $uri = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Invoke-WebRequest -Uri $uri -OutFile $archive -UseBasicParsing -TimeoutSec 90
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $checksum) { throw 'WebView2 SDK 的校验值不正确。' }
if (!(Test-Path -LiteralPath "$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll")) {
    Expand-Archive -LiteralPath $archive -DestinationPath $sdk -Force
}
$notices = Join-Path $Cache 'Notices.txt'
$licenses = @("$sdk\LICENSE.txt", "$sdk\NOTICE.txt")
$fontLicense = Join-Path $PSScriptRoot '..\assets\OFL.txt'
if (Test-Path -LiteralPath $fontLicense) { $licenses += $fontLicense }
Get-Content -LiteralPath $licenses -Encoding UTF8 | Set-Content -LiteralPath $notices -Encoding UTF8
$core = 'Microsoft.Web.WebView2.Core.dll'
$win = 'Microsoft.Web.WebView2.WinForms.dll'
$flags = @('/nologo','/target:winexe','/optimize+','/platform:x64','/codepage:65001',
    '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.dll','/reference:System.Core.dll',
    "/reference:$sdk\lib\net462\$core", "/reference:$sdk\lib\net462\$win",
    "/resource:$sdk\lib\net462\$core,$core", "/resource:$sdk\lib\net462\$win,$win",
    "/resource:$sdk\runtimes\win-x64\native\WebView2Loader.dll,WebView2Loader.dll",
    "/resource:$Page,index.html","/resource:$notices,Notices.txt",
    "/win32manifest:$PSScriptRoot\app.manifest", "/out:$Output")
if (Test-Path -LiteralPath $Icon) { $flags += "/win32icon:$Icon" }
& $compiler @flags "$PSScriptRoot\Tingyu.cs"
if ($LASTEXITCODE -ne 0) { throw '桌面程序编译失败。' }
Get-Item -LiteralPath $Output | Select-Object -Property FullName,Length
if ($SmokeTest) {
    $report = Join-Path $Cache 'tingyu-smoke.log'
    $process = Start-Process -FilePath $Output -ArgumentList '--smoke-test' -WindowStyle Hidden -WorkingDirectory $Cache -PassThru
    if (!$process.WaitForExit(45000)) { $process.Kill(); throw '桌面测试超时。' }
    if (Test-Path -LiteralPath $report) { Get-Content -LiteralPath $report -Encoding UTF8 }
    if ($process.ExitCode -ne 0) { throw "桌面测试失败。退出码 $($process.ExitCode)" }
}
