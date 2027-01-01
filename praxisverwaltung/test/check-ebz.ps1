param([string]$Directory = (Join-Path $PSScriptRoot '../data/ebz-schemas'))
$ErrorActionPreference = 'Stop'
$root = New-Item -ItemType Directory -Force -Path $Directory
$baseUrl = 'https://www.gkv-datenaustausch.de/media/dokumente/leistungserbringer_1/zahnaerzte/elektronische_beantragungs__und_genehmigungsverfahren/technische_anlagen_aktuell_5/'
$editions = @(
  @{ Version = '2.1.0'; File = '20250630_XSD_EBZ_log.Version_2.1.0.zip'; Sha = 'F2962BD5FE7D82A9B6C80B0F4E9566A48F78B60F8B328D03804DCAEFC5D8446E' },
  @{ Version = '3.0.0'; File = '20260716_XSD_EBZ_log._Version_3.0.0.zip'; Sha = '76CB912E37EFCBFBCE8D381ABDD72AB859B57BDDA5B1F807CE00F07E8B7B1E86' }
)
foreach ($edition in $editions) {
  $archive = Join-Path $root.FullName ($edition.Version + '.zip')
  if (!(Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -Uri ($baseUrl + $edition.File) -OutFile $archive -TimeoutSec 30
  }
  $hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
  if ($hash -ne $edition.Sha) { throw ('Die offizielle Schema-Datei entspricht nicht der geprüften Ausgabe: ' + $edition.Version) }
  Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $root.FullName $edition.Version) -Force
}
$previous = $env:PRAXIS_EBZ_SCHEMA_DIR
try {
  $env:PRAXIS_EBZ_SCHEMA_DIR = $root.FullName
  node --test (Join-Path $PSScriptRoot '*.test.mjs')
  exit $LASTEXITCODE
} finally {
  $env:PRAXIS_EBZ_SCHEMA_DIR = $previous
}
