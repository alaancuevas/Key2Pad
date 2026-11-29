# Full local build on Windows: drivers, ViGEmClient, native addon, app, installer.
$ErrorActionPreference = 'Stop'

function Step($name, $command) {
    Write-Host $name -ForegroundColor Cyan
    Invoke-Expression $command
    if ($LASTEXITCODE -ne 0) { Write-Error "$name failed."; exit 1 }
}

Step 'Fetching driver installers...' 'npm run fetch-drivers'
Step 'Building ViGEmClient...' 'npm run build:vigem'
Step 'Building native addon...' 'npm run build:native'
Step 'Compiling app...' 'npm run build'
Step 'Packaging installer...' 'npm run dist -- --publish never'

Write-Host 'Done. The installer is in release/.' -ForegroundColor Green
