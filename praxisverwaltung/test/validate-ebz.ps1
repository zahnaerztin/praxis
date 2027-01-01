param(
  [Parameter(Mandatory=$true)][string]$SchemaDirectory,
  [Parameter(Mandatory=$true)][string]$XmlFile
)
$ErrorActionPreference = 'Stop'
$root = @(Get-ChildItem -LiteralPath $SchemaDirectory -Recurse -Filter 'EEBZ0-DAT-*.xsd' -File)
if ($root.Count -ne 1) { throw 'Eindeutiges EBZ-Hauptschema fehlt.' }
$settings = [System.Xml.XmlReaderSettings]::new()
$settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
$settings.ValidationType = [System.Xml.ValidationType]::Schema
$settings.Schemas.XmlResolver = [System.Xml.XmlUrlResolver]::new()
$null = $settings.Schemas.Add('http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0', $root[0].FullName)
$settings.Schemas.Compile()
$settings.Schemas.XmlResolver = $null
$reader = [System.Xml.XmlReader]::Create($XmlFile,$settings)
try {
  while ($reader.Read()) {}
} finally {
  $reader.Dispose()
}
