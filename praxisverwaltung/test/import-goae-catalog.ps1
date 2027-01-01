param(
  [Parameter(Mandatory)][string]$SourceXml,
  [string]$Destination = (Join-Path $PSScriptRoot '../goae.json')
)
$ErrorActionPreference = 'Stop'
[xml]$law = Get-Content -LiteralPath $SourceXml -Raw
if ($law.DocumentElement.GetAttribute('doknr') -ne 'BJNR015220982') {
  throw 'Erwartet wird die amtliche XML-Datei BJNR015220982.xml.'
}
$annex = $law.SelectSingleNode("//norm[metadaten/enbez='Anlage']/textdaten")
$tables = $annex.SelectNodes('.//table')
$sections = @{
  1='B I'; 2='B II'; 3='B III'; 4='B IV'; 5='B V'; 6='B VI'
  9='C I'; 10='C II'; 11='C III'; 12='C IV'; 13='C V'; 14='C VI'; 15='C VIII'
  17='E'; 29='L'; 30='L'; 31='L'
}
# The current official XML joins C VI and VII, E I to VII and several L subdivisions in single tables.
foreach ($index in 24,25) { $sections[$index]='J' }
foreach ($index in 35..55) { $sections[$index]='M' }
foreach ($index in 56,57) { $sections[$index]='N' }
foreach ($index in 58..68) { $sections[$index]='O' }
$catalog = [ordered]@{}
foreach ($index in ($sections.Keys | Sort-Object)) {
  $section = $sections[$index]
  $prefix = $section
  foreach ($row in $tables.Item($index).SelectNodes('.//row')) {
    $cells = @($row.SelectNodes('./entry') | ForEach-Object { ($_.InnerText -replace '\s+',' ').Trim() })
    $heading = $cells | Where-Object { $_ } | Select-Object -First 1
    if ($prefix -in 'E','L' -and $heading -match '^([IVX]+)\.') { $section = "$prefix $($Matches[1])" }
    if ($prefix -eq 'C VI' -and $heading -match '^VII\.') { $section = 'C VII' }
    if ($cells.Count -lt 4) { continue }
    $code = $cells[-4] -replace '\s+',''
    if ($code -notmatch '^(?:\d{1,4}[a-z]?|[A-HJ]|K[12])$') { continue }
    if ($section -eq 'B III' -and $code -notin '30','31','34') { continue }
    if ($section -eq 'C I' -and $code -notin '200','204','210','211') { continue }
    if ($prefix -eq 'E' -and $section -notin 'E V','E VI') { continue }
    if ($prefix -eq 'L' -and $section -notin 'L I','L III','L VII','L IX' -and
      $code -notin '2072','2073','2074','2253','2254','2255','2256','2321','2355','2356') { continue }
    if ($section -eq 'M' -and $code -notin '3511','3712','3714','3715','4504','4530','4538','4605','4606','4715') { continue }
    if ($section -eq 'N' -and $code -ne '4852') { continue }
    if ($code -eq 'K1') {
      # The last words and values of this row sit on a second row in the official XML.
      $continuation = @($row.NextSibling.SelectNodes('./entry') | ForEach-Object { $_.InnerText.Trim() })
      if ($continuation[-3] -ne '4. Lebensjahr' -or $continuation[-2] -ne '120') { throw 'Unerwartete Fortsetzung bei K1.' }
      $cells[-3] += ' ' + $continuation[-3]
      $cells[-2] = $continuation[-2]
    }
    if ($code -eq '4504') {
      # The antigen catalog 4500 to 4504 inherits the heading's base points per antiserum.
      $headingRow = $row.PreviousSibling.PreviousSibling.PreviousSibling.PreviousSibling.PreviousSibling.PreviousSibling
      $headingCells = @($headingRow.SelectNodes('./entry') | ForEach-Object { $_.InnerText.Trim() })
      if ($headingCells[-3] -notmatch 'je Antiserum' -or $headingCells[-2] -ne '130') { throw 'Amtliche Position 4504 prüfen.' }
      $cells[-2] = $headingCells[-2]
    }
    if ($cells[-2] -notmatch '^\d+$' -and $code -notin '441','5298') { continue }
    if (!$cells[-3] -or $catalog.Contains($code)) { throw "Unerwartete amtliche Zeile: $code" }
    $description = ($cells[-3] -replace '\s*\.{3,}\s*$','').Trim()
    $points = if ($cells[-2]) { [int]$cells[-2] } else { $null }
    $entry = [ordered]@{description=$description; points=$points; section=$section}
    if ($description -match '(?i)(?:Dauer mindestens|Mindestdauer von) (\d+) Minuten') {
      $entry.minimum = [int]$Matches[1]
    }
    if ($code -eq '3') { $entry.minimum = 10 }
    if ($code -eq '30') { $entry.minimum = 60 }
    if ($section -in 'B II','B V','C VIII' -or $code -in '52','95','96','5298','5328','5335','5377',
      '5732','5733','5803','5832','5833','5841','5852','5853','5854') { $entry.fixed = $true }
    if ($section -in 'C VIII','L V','L VI' -or $code -in '4504','5306','5307','5308','355','356','357') {
      $entry.contextRequired = $true
    }
    if ($code -in 'E','F','G','H','441','5298') { $entry.basis = $true }
    $catalog.Add($code,$entry)
  }
}
$anchors = @{ '1'=80; '3'=150; 'K1'=120; '250a'=40; '269a'=350; '2072'=463; '4504'=130; '5000'=50; '5377'=800; '4852'=174 }
foreach ($anchor in $anchors.GetEnumerator()) {
  if ($catalog[$anchor.Key].points -ne $anchor.Value) { throw "Amtliche Ankerposition prüfen: $($anchor.Key) ($($catalog[$anchor.Key].points))" }
}
if ($catalog.Contains('20') -or $catalog['437'].section -ne 'C VII' -or $catalog['441'].section -ne 'C VIII' -or
  $catalog['5298'].section -ne 'O' -or $catalog['2253'].section -ne 'L V') {
  throw "Abschnittsauswahl prüfen: 20=$($catalog.Contains('20')), 437=$($catalog['437'].section), 441=$($catalog['441'].section), 5298=$($catalog['5298'].section), 2253=$($catalog['2253'].section)."
}
$metadata = [ordered]@{
  source='https://www.gesetze-im-internet.de/go__1982/anlage.html'
  basis='GOÄ, amtliches Gebührenverzeichnis, Auswahl gemäß § 6 Abs. 2 GOZ'
  entries=$catalog
}
$metadata | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $Destination -Encoding utf8NoBOM
