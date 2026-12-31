$ErrorActionPreference = 'Stop'
$atlasUrl = 'http://127.0.0.1:8715/'
try {
    $current = Invoke-RestMethod -Uri "${atlasUrl}api/summary" -TimeoutSec 2
} catch {
    $current = $null
}
if ($current.source -like 'Gesamtrecherche_Berlin_*.csv' -and $current.total -gt 0) {
    Start-Process $atlasUrl
    exit 0
}
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodePath = $nodeCommand.Source
if (-not $nodePath) {
    $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' |
        Sort-Object Version -Descending | Select-Object -First 1
    if ($runtime) {
        $candidate = Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe'
        if (Test-Path -LiteralPath $candidate) { $nodePath = $candidate }
    }
}
if (-not $nodePath) {
    Write-Host 'Node.js wurde nicht gefunden. Starten Sie den Praxisatlas in Codex oder installieren Sie Node.js 24 LTS.'
    exit 1
}
Write-Host 'Der Praxisatlas startet im Browser. Beim ersten Start wird die CSV eingelesen.'
Write-Host 'Dieses Fenster betreibt den lokalen Dienst.'
$env:PRAXIS_ATLAS_PORT = '8715'
& $nodePath (Join-Path $PSScriptRoot 'server.mjs') --open
exit $LASTEXITCODE
