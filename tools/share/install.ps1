# Installs or removes Sahaj for After Effects on Windows, for the current user (no administrator
# rights needed). Run it through "Install Sahaj.bat" or "Uninstall Sahaj.bat" next to it.
param(
    [string]$ExtensionsDir = "$env:APPDATA\Adobe\CEP\extensions",
    [switch]$Uninstall,
    [switch]$SkipAppCheck
)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dst = Join-Path $ExtensionsDir "dev.sahaj.ae"

try {
    if (-not $SkipAppCheck -and (Get-Process -Name AfterFX -ErrorAction SilentlyContinue)) {
        Write-Host "Please close After Effects first, then run this again." -ForegroundColor Yellow
        exit 1
    }

    if ($Uninstall) {
        if (Test-Path $dst) {
            Remove-Item $dst -Recurse -Force
            Write-Host "Removed Sahaj." -ForegroundColor Green
        } else {
            Write-Host "Sahaj isn't installed in $ExtensionsDir."
        }
        Write-Host "Your Sahaj settings and presets stay in $env:APPDATA\Sahaj. Delete that folder to remove them too."
        exit 0
    }

    Write-Host "Installing Sahaj for After Effects" -ForegroundColor Cyan
    Write-Host "by Haneesh Raj Banisetti. Free and open source (MIT License, see LICENSE.txt)." -ForegroundColor DarkGray

    # 1. The extension. A .zxp is a signed zip; it is unpacked into your per-user Adobe extensions folder.
    $zxp = Get-ChildItem -Path $here -Filter "Sahaj-*.zxp" | Sort-Object Name -Descending | Select-Object -First 1
    if (-not $zxp) { throw "Couldn't find Sahaj-*.zxp next to this script. Unzip the whole download first." }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    New-Item -ItemType Directory -Force $ExtensionsDir | Out-Null
    if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
    [IO.Compression.ZipFile]::ExtractToDirectory($zxp.FullName, $dst)
    if (-not (Test-Path (Join-Path $dst "CSXS\manifest.xml"))) { throw "The package looks damaged. Download it again." }
    Write-Host "  Installed $($zxp.BaseName)"

    # 2. Let After Effects load extensions that don't come from Adobe Exchange (CEP 11 and 12).
    #    Only the one value is set: New-Item -Force on an existing key would wipe its other values.
    foreach ($v in 11, 12) {
        $key = "HKCU:\Software\Adobe\CSXS.$v"
        if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
        Set-ItemProperty -Path $key -Name PlayerDebugMode -Value "1" -Type String
    }
    Write-Host "  Allowed After Effects to load it"

    Write-Host ""
    Write-Host "Done." -ForegroundColor Green
    Write-Host "Open After Effects, then Window > Extensions > Sahaj. Sahaj Mini, the slim bar of favorites, is in the same menu."
} catch {
    Write-Host ""
    Write-Host "That didn't work: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
