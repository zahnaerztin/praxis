'use strict';

const $ = selector => document.querySelector(selector);
const format = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const friendly = {
  Praxis: 'Praxis', Prueffall_Abgrenzung: 'Prüf- und Abgrenzungsfall',
  Versorgung_PLZ: 'Versorgung nach PLZ', Einwohner_PLZ: 'Einwohner nach PLZ',
  Feldbelege: 'Feldbeleg', Bezirk_Uebersicht: 'Bezirksübersicht', Lesehinweis: 'Lesehinweis',
  Arbeitsblatt_Ergaenzung: 'Arbeitsblatt-Ergänzung', Amtlicher_Versorgungsstand: 'Amtlicher Versorgungsstand',
  Quellenpruefung: 'Quellenprüfung', Aenderungsprotokoll: 'Änderungsprotokoll',
  massgeblich: 'Maßgeblich', historisch: 'Historisch', Zusammenfuehrung: 'Zusammenführung',
  Strasse_Hausnummer: 'Straße und Hausnummer', Modellindex_Prozent: 'Modellindex (%)',
  Einwohner_Bezirksanteil: 'Einwohner im Bezirksanteil', Datensatz_ID: 'Datensatz-ID',
  Praxis_ID: 'Praxis-ID', Versionsstatus: 'Versionsstatus', OePNV: 'ÖPNV',
  Hauptlisten_Eintrag: 'Eintrag der Hauptliste', Prueffall_Eintrag: 'Eintrag der Prüfliste',
  Versorgung_PLZ_Eintrag: 'Eintrag der PLZ-Versorgung'
};
const label = value => friendly[value] || value?.replaceAll('_', ' ') || '—';
const normalize = value => value.toLocaleLowerCase('de-DE').replaceAll('ß', 'ss').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const searchable = value => normalize(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const num = value => value?.trim() ? Number(value.replace(',', '.')) : NaN;
const layerTitles = { practice: 'Praxiseinträge', review: 'Prüffälle', coverage: 'Bezirk-PLZ-Auswertungen' };
const coverageColors = ['#d9b388', '#e7d8a1', '#a8c6ae', '#4b856c', '#d2d3cc'];
const cityBounds = [[52.338, 13.087], [52.676, 13.761]];
const archiveForm = $('#archive-filters');
const detail = $('#detail');
const sources = $('#sources');
const pageSize = 15;
const selection = { lane: 'practice', district: '', postcode: '', terms: [], group: null, page: 1, unmapped: false };
let map, districts, outlines, points, areas, districtShapes, postcodeShapes;
let data, summary, coverageGeometry, postalGeometry, mapRows, shownRows;
let archivePage = 1;
let archiveFilter = new URLSearchParams();
let archiveRequest = 0;
let detailRequest = 0;
let selectedId;
let pendingMapFit;
const staticData = document.querySelector('meta[name="atlas-static-data"]')?.content;
let archiveWorker;
let workerRequest = 0;
const workerTasks = new Map();

function node(tag, value = '', className = '') {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function button(text, onClick, className = 'plain') {
  const element = node('button', text, className);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

async function get(path) {
  const url = new URL(path.replace(/^\//, ''), document.baseURI);
  if (staticData && url.pathname.includes('/api/')) {
    const operation = url.pathname.split('/').pop();
    if (operation === 'record' || operation === 'records') return requestArchive(operation, url.search);
    const response = await fetch(`${staticData}/${operation}.json`);
    if (!response.ok) throw new Error('Daten konnten nicht geladen werden.');
    return response.json();
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error('Daten konnten nicht geladen werden.');
  return response.json();
}

function requestArchive(operation, query) {
  if (!archiveWorker) {
    archiveWorker = new Worker(`archive-worker.js?data=${encodeURIComponent(staticData)}`);
    archiveWorker.addEventListener('message', ({ data }) => {
      const task = workerTasks.get(data.id);
      if (!task) return;
      workerTasks.delete(data.id);
      if (data.error) task.reject(new Error(data.error));
      else task.resolve(data.result);
    });
    archiveWorker.addEventListener('error', () => {
      for (const { reject } of workerTasks.values()) reject(new Error('Das Datenarchiv konnte nicht geladen werden.'));
      workerTasks.clear();
      archiveWorker.terminate();
      archiveWorker = null;
    });
  }
  return new Promise((resolve, reject) => {
    const id = ++workerRequest;
    workerTasks.set(id, { resolve, reject });
    archiveWorker.postMessage({ id, operation, query });
  });
}

function options(element, values, placeholder) {
  element.replaceChildren(new Option(placeholder, ''), ...values.map(value => new Option(label(value), value)));
}

function fillSummary() {
  for (const [layer, title] of Object.entries(layerTitles)) {
    const total = summary.layers.find(item => item.value === layer)?.count ?? 0;
    const block = node('div');
    const number = node('dd', format.format(total));
    const term = node('dt', title);
    block.append(term, number);
    block.style.display = 'flex';
    block.style.flexDirection = 'column-reverse';
    $('#overview').append(block);
  }
  const date = summary.source.match(/(\d{4})-(\d{2})-(\d{2})(?=\.csv$)/);
  if (date) {
    $('#edition').textContent = `Recherche vom ${date[3]}.${date[2]}.${date[1]}`;
    $('#edition').hidden = false;
  }
  $('#archive-intro').textContent = `${format.format(summary.total)} Datensätze · ${summary.columns.length} Originalspalten`;
  $('#source-name').textContent = summary.source;
  const districtNames = summary.districts.map(item => item.value).filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'));
  options($('#map-district'), districtNames, 'Alle Bezirke');
  options(archiveForm.elements.district, districtNames, 'Alle Bezirke');
  options(archiveForm.elements.kind, summary.kinds.map(item => item.value).sort((a, b) => label(a).localeCompare(label(b), 'de')), 'Alle Datensatzarten');
  options(archiveForm.elements.version, summary.versions.map(item => item.value), 'Alle Versionen');
  options(archiveForm.elements.postcode, summary.postcodes, 'Alle PLZ');
}

function initMap(districtGeometry) {
  map = L.map('map', { scrollWheelZoom: false, minZoom: 8, maxZoom: 17, zoomSnap: 0.25, attributionControl: false });
  L.control.attribution({ prefix: false }).addAttribution('© GeoBasis-DE / <a href="https://www.bkg.bund.de">BKG</a> (2026) <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · <a href="https://daten.berlin.de/datensaetze/postleitzahlen-wfs-ac0f18fd">Amt für Statistik Berlin-Brandenburg 2026 / Postleitzahlen</a>').addTo(map);
  L.imageOverlay('geo/stadtkarte.jpg', [[52.15, 12.57], [52.85, 14.20]], { className: 'atlas-base', interactive: false }).addTo(map);
  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
  const zoomIn = $('.leaflet-control-zoom-in');
  const zoomOut = $('.leaflet-control-zoom-out');
  zoomIn.title = 'Vergrößern';
  zoomOut.title = 'Verkleinern';
  zoomIn.setAttribute('aria-label', zoomIn.title);
  zoomOut.setAttribute('aria-label', zoomOut.title);
  const researched = new Set(summary.districts.map(item => item.value));
  districtShapes = new Map();
  districts = L.geoJSON(districtGeometry, {
    style: item => districtStyle(item),
    onEachFeature: (item, path) => {
      const { district } = item.properties;
      districtShapes.set(district, path);
      path.bindTooltip(district, { sticky: true, direction: 'top', className: 'district-label' });
      if (researched.has(district)) path.on('click', () => filterDistrict(district));
    }
  }).addTo(map);
  map.createPane('coverage');
  map.getPane('coverage').style.zIndex = '420';
  map.createPane('postcode');
  map.getPane('postcode').style.zIndex = '425';
  outlines = L.layerGroup().addTo(map);
  areas = L.layerGroup().addTo(map);
  points = L.layerGroup().addTo(map);
  postcodeShapes = new Map(postalGeometry.features.map(item => [item.properties.postcode, item]));
  fitCity();
  map.on('zoomend moveend', renderPoints);
  map.on('focus', () => map.scrollWheelZoom.enable());
  map.on('blur', () => map.scrollWheelZoom.disable());
}

function districtStyle(item) {
  const active = item.properties.district === selection.district;
  const included = summary.districts.some(district => item.properties.district === district.value);
  return {
    color: active ? '#314c3b' : '#596b56', weight: active ? 2.3 : 1,
    dashArray: !included && !active ? '4 3' : null,
    fillColor: included ? '#b5c3a5' : '#d7d6cf', fillOpacity: active ? .27 : included ? .18 : .38
  };
}

function fitCity() {
  map.fitBounds(cityBounds, { padding: [14, 14], animate: false });
}

function filterDistrict(district) {
  selection.district = district;
  $('#map-district').value = district;
  selection.postcode = '';
  refreshMap();
  fitFilter();
}

function fitFilter() {
  const postcode = postcodeShapes.get(selection.postcode);
  const area = coverageGeometry.get(`${mapRows.find(row => row.district === selection.district)?.code}:${selection.postcode}`);
  const bounds = area ? L.geoJSON(area).getBounds() : postcode ? L.geoJSON(postcode).getBounds()
    : districtShapes.get(selection.district)?.getBounds();
  if (bounds?.isValid()) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
  else fitCity();
}

function legendChip(text, color, className = '') {
  const chip = node('span');
  const swatch = node('i', '', className);
  if (color) swatch.style.backgroundColor = color;
  chip.append(swatch, document.createTextNode(text));
  return chip;
}

function renderLegend() {
  const legend = $('#legend');
  if (selection.lane === 'coverage') {
    legend.replaceChildren(node('strong', 'Recherche-Modellindex'),
      ...['unter 75 %', '75 bis unter 100 %', '100 bis unter 125 %', 'ab 125 %', 'ohne Wert'].map(
        (text, index) => legendChip(text, coverageColors[index], 'square')
      ));
  } else {
    const review = selection.lane === 'review';
    legend.replaceChildren(legendChip(review ? 'Prüffall mit Adresse' : 'Praxiseintrag mit Adresse', review ? '#805411' : '#a53d26'),
      node('span', 'Zahl im Kreis = gebündelte Einträge'), legendChip('Bezirk außerhalb der Recherche', '', 'hollow'));
  }
}

function getCoverageColor(value) {
  const index = num(value);
  if (!Number.isFinite(index)) return coverageColors[4];
  if (index < 75) return coverageColors[0];
  if (index < 100) return coverageColors[1];
  if (index < 125) return coverageColors[2];
  return coverageColors[3];
}

function renderAreas() {
  areas.clearLayers();
  if (selection.lane !== 'coverage') return;
  for (const row of mapRows) {
    const shape = coverageGeometry.get(`${row.code}:${row.postcode}`);
    if (!shape) continue;
    const active = row.id === selectedId;
    L.geoJSON(shape, { pane: 'coverage', style: {
      color: active ? '#162f25' : '#536a57', weight: active ? 3 : 1,
      fillColor: getCoverageColor(row.index), fillOpacity: .74
    } }).on('click', () => showMapRecord(row)).bindTooltip(
      node('span', `${row.district} · ${row.postcode} · ${metric(row)}`)
    ).addTo(areas);
  }
}

function metric(row) {
  return Number.isFinite(num(row.index)) ? `Modellindex ${format.format(num(row.index))} %` : 'Modellindex ohne Angabe';
}

function renderPoints() {
  points?.clearLayers();
  if (!points || !mapRows || selection.lane === 'coverage') return;
  const groups = new Map();
  const zoom = map.getZoom();
  for (const row of mapRows) {
    if (!row.coordinates) continue;
    const p = map.project(row.coordinates, zoom);
    const key = zoom >= 17 ? row.coordinates.join(',') : `${Math.floor(p.x / 34)},${Math.floor(p.y / 34)}`;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const multi = group.length > 1;
    const size = multi ? (group.length > 99 ? 36 : 29) : (zoom < 11 ? 11 : 14);
    const active = group.some(row => row.id === selectedId);
    const content = node('span', multi ? String(group.length) : '', `atlas-marker ${selection.lane} ${active ? 'selected' : ''}`);
    const position = group.reduce((sum, row) => [sum[0] + row.coordinates[0] / group.length, sum[1] + row.coordinates[1] / group.length], [0, 0]);
    const title = multi ? `${group.length} Einträge` : group[0].name || group[0].id;
    const marker = L.marker(position, {
      icon: L.divIcon({ className: 'atlas-icon', html: content, iconSize: [size, size] }),
      title, alt: title, zIndexOffset: active ? 1000 : 0
    }).on('click', () => {
      if (!multi) return showMapRecord(group[0]);
      selection.unmapped = false;
      selection.group = new Set(group.map(row => row.id));
      selection.page = 1;
      renderMapList();
      const groupBounds = L.latLngBounds(group.map(row => row.coordinates));
      if (groupBounds.getNorthEast().equals(groupBounds.getSouthWest())) {
        map.setView(position, Math.max(zoom, 15), { animate: false });
      } else {
        map.fitBounds(groupBounds, { maxZoom: 17, padding: [75, 75], animate: false });
      }
    }).addTo(points);
    marker.getElement()?.setAttribute('aria-label', title);
  }
}

function refreshMap() {
  selection.page = 1;
  selection.group = null;
  selection.unmapped = false;
  selectedId = null;
  const eligible = data.filter(row => row.lane === selection.lane && (!selection.district || row.district === selection.district));
  const postcodes = [...new Set(eligible.map(row => row.postcode).filter(code => /^\d{5}$/.test(code)))].sort();
  if (!postcodes.includes(selection.postcode)) selection.postcode = '';
  options($('#map-postcode'), postcodes, 'Alle PLZ');
  $('#map-postcode').value = selection.postcode;
  mapRows = eligible.filter(row => (!selection.postcode || row.postcode === selection.postcode) &&
    selection.terms.every(term => row.search.includes(term)));
  document.querySelectorAll('[data-layer]').forEach(control => control.setAttribute('aria-pressed', String(control.dataset.layer === selection.lane)));
  districts.setStyle(districtStyle);
  outlines.clearLayers();
  const outline = postcodeShapes.get(selection.postcode);
  if (outline) L.geoJSON(outline, { pane: 'postcode', interactive: false, style: { color: '#30463b', dashArray: '5 4', weight: 2, fill: false } }).addTo(outlines);
  renderAreas();
  renderPoints();
  renderLegend();
  renderMapList();
}

function hasGeometry(row) {
  return row.lane === 'coverage' ? coverageGeometry.has(`${row.code}:${row.postcode}`) : Boolean(row.coordinates);
}

function renderMapList() {
  const eligible = selection.group ? mapRows.filter(row => selection.group.has(row.id)) : mapRows;
  const unmapped = eligible.filter(row => !hasGeometry(row));
  shownRows = selection.unmapped ? unmapped : eligible;
  const missing = unmapped.length;
  const count = $('#map-count');
  count.replaceChildren(document.createTextNode(`${format.format(shownRows.length)} Einträge`));
  if (missing) count.append(node('small', ` · ${format.format(missing)} ${selection.lane === 'coverage' ? 'ohne Fläche' : 'ohne Marker'}`));
  $('#unmapped').hidden = !missing;
  $('#unmapped').setAttribute('aria-pressed', String(selection.unmapped));
  $('#unmapped').textContent = selection.unmapped ? 'Alle Treffer' : selection.lane === 'coverage' ? 'Ohne Fläche anzeigen' : 'Ohne Marker anzeigen';
  $('#clear-cluster').hidden = !selection.group;
  const pages = Math.max(1, Math.ceil(shownRows.length / pageSize));
  const list = $('#map-results');
  list.replaceChildren();
  for (const row of shownRows.slice((selection.page - 1) * pageSize, selection.page * pageSize)) {
    const item = node('li');
    const control = button('', () => showMapRecord(row, true), 'result');
    control.append(node('span', row.lane === 'coverage' ? `${row.postcode || 'Ohne PLZ'} · ${row.district}` : row.name || row.id, 'result-title'));
    const description = row.lane === 'coverage'
      ? `${metric(row)}${coverageGeometry.has(`${row.code}:${row.postcode}`) ? '' : ' · Ohne Fläche'}`
      : [[row.address, row.postcode].filter(Boolean).join(', '), row.district,
        !row.coordinates ? 'Ohne Marker' : row.precision === 'Adressbereich' ? 'Adressbereich' : ''].filter(Boolean).join(' · ');
    control.append(node('span', description, 'result-sub'));
    item.append(control);
    list.append(item);
  }
  if (!list.children.length) list.append(node('li', 'Keine Einträge für diese Auswahl.', 'empty'));
  list.scrollTop = 0;
  $('#map-page').textContent = `Seite ${selection.page} / ${pages}`;
  $('#map-prev').disabled = selection.page <= 1;
  $('#map-next').disabled = selection.page >= pages;
}

function showMapRecord(row, zoom = false) {
  selectedId = row.id;
  const shape = coverageGeometry.get(`${row.code}:${row.postcode}`);
  if (zoom && row.coordinates) map.setView(row.coordinates, Math.max(map.getZoom(), 14), { animate: false });
  if (zoom && row.lane === 'coverage' && shape) map.fitBounds(L.geoJSON(shape).getBounds(), { padding: [40, 40], maxZoom: 14, animate: false });
  renderAreas();
  renderPoints();
  openRecord(row.id, row);
}

function addField(list, key, value) {
  const group = node('div');
  const term = node('dt', label(key));
  term.title = key;
  const description = node('dd');
  if (value.length > 500 || key.endsWith('_JSON')) {
    const fold = node('details');
    fold.append(node('summary', 'Inhalt anzeigen'), node('pre', value));
    description.append(fold);
  } else if (/^https?:\/\/\S+$/i.test(value)) {
    const link = node('a', value);
    link.href = value;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    description.append(link);
  } else {
    description.textContent = value;
  }
  group.append(term, description);
  list.append(group);
}

async function openRecord(id, mapRow) {
  const request = ++detailRequest;
  $('#detail-kind').textContent = id;
  $('#detail-title').textContent = 'Datensatz wird geladen …';
  $('#detail-location').textContent = '';
  const body = $('#detail-body');
  body.replaceChildren();
  if (!detail.open) detail.showModal();
  try {
    const row = await get(`/api/record?id=${encodeURIComponent(id)}`);
    if (request !== detailRequest) return;
    $('#detail-kind').textContent = `${label(row.Datensatzart)} · ${id}`;
    $('#detail-title').textContent = row.Praxisname || row.Personenname || row.Merkmal ||
      (row.Versorgung_PLZ_Eintrag === '1' ? `Versorgung · ${row.PLZ}` : row.Originalblatt || label(row.Datensatzart));
    $('#detail-location').textContent = [row.Strasse_Hausnummer, row.PLZ || row.PLZ_Gruppe, row.Bezirk].filter(Boolean).join(' · ');
    const actions = node('div', '', 'detail-actions');
    if (row.Praxis_Schluessel) actions.append(button('Alle Einträge zu dieser Praxis', () => openArchive({ practice: row.Praxis_Schluessel }), 'outline'));
    if (row.Bezirk && (row.PLZ || row.PLZ_Gruppe)) actions.append(button('Weitere Daten zu Bezirk und PLZ', () => openArchive({
      district: row.Bezirk, postcode: row.PLZ || row.PLZ_Gruppe
    }), 'outline'));
    if (row.Bezugs_Datensatz_ID && row.Bezugs_Datensatz_ID !== id) {
      actions.append(button('Bezugsdatensatz öffnen', () => openRecord(row.Bezugs_Datensatz_ID), 'outline'));
    }
    const location = mapRow || data.find(item => item.id === id);
    if (location && !mapRow) actions.append(button('In der Kartenansicht öffnen', () => revealMapRow(location), 'outline'));
    if (!location && districtShapes.has(row.Bezirk)) {
      actions.append(button('Gebiet auf der Karte zeigen', () => revealMapRow({
        lane: 'practice', district: row.Bezirk, postcode: row.PLZ || row.PLZ_Gruppe || ''
      }), 'outline'));
    }
    if (actions.children.length) body.append(actions);
    if (mapRow && mapRow.lane !== 'coverage') body.append(node('p', mapRow.coordinates
      ? `Kartenzuordnung · ${mapRow.precision}` : 'Für diesen Eintrag wurde keine eindeutige Hausadresse zugeordnet.'));
    if (mapRow?.lane === 'coverage') body.append(node('p', `${metric(mapRow)} · Bezirk und PLZ bilden eine gemeinsame Auswertung.`));
    const fields = node('dl', '', 'fields');
    for (const key of summary.columns) {
      if (Object.hasOwn(row, key)) addField(fields, key, row[key]);
    }
    body.append(fields);
    const missing = summary.columns.filter(key => !Object.hasOwn(row, key));
    if (missing.length) {
      const empty = node('details');
      empty.append(node('summary', `${missing.length} leere Originalfelder anzeigen`), node('p', missing.join(', ')));
      body.append(empty);
    }
    detail.scrollTop = 0;
  } catch (error) {
    if (request === detailRequest) $('#detail-title').textContent = error.message;
  }
}

function revealMapRow(row) {
  detail.close();
  selection.lane = row.lane;
  selection.district = row.district;
  selection.postcode = row.postcode;
  selection.terms = [];
  $('#map-district').value = row.district;
  $('#map-search').value = '';
  pendingMapFit = row;
  if (location.hash === '#karte' || !location.hash) showView(false);
  else location.hash = 'karte';
}

function openArchive(filters = {}) {
  if (detail.open) detail.close();
  if (sources.open) sources.close();
  archiveFilter = new URLSearchParams(filters);
  archivePage = 1;
  for (const control of archiveForm.elements) {
    if (control.name) control.value = archiveFilter.get(control.name) ?? '';
  }
  if (location.hash === '#daten') loadArchive(1);
  else location.hash = 'daten';
}

async function loadArchive(page = archivePage) {
  const request = ++archiveRequest;
  const params = new URLSearchParams(archiveFilter);
  params.set('page', page);
  $('#archive-count').textContent = 'Datensätze werden geladen …';
  const list = $('#archive-results');
  try {
    const results = await get(`/api/records?${params}`);
    if (request !== archiveRequest) return;
    archivePage = results.page;
    $('#archive-count').textContent = `${format.format(results.count)} Datensätze`;
    $('#archive-scope').textContent = params.has('practice') ? `Praxis-Schlüssel ${params.get('practice')}` : '';
    list.replaceChildren();
    for (const row of results.items) {
      const tr = node('tr');
      const title = node('td');
      title.append(button(row.title || row.id, () => openRecord(row.id)), node('small', row.title ? row.id : row.subtitle));
      tr.append(title, node('td', label(row.kind)), node('td', [row.district, row.postcode].filter(Boolean).join(' · ') || '—'), node('td', label(row.version)));
      list.append(tr);
    }
    if (!results.items.length) {
      const tr = node('tr');
      const cell = node('td', 'Keine Datensätze für diese Auswahl.', 'empty');
      cell.colSpan = 4;
      tr.append(cell);
      list.append(tr);
    }
    $('#jump-page').value = results.page;
    $('#jump-page').max = results.pages;
    $('#archive-pages').textContent = `von ${format.format(results.pages)}`;
    $('#archive-prev').disabled = results.page <= 1;
    $('#archive-next').disabled = results.page >= results.pages;
  } catch (error) {
    if (request === archiveRequest) $('#archive-count').textContent = error.message;
  }
}

function showView(archive) {
  $('#map-view').hidden = archive;
  $('#archive-view').hidden = !archive;
  for (const [selector, active] of [['#nav-archive', archive], ['#nav-map', !archive]]) {
    if (active) $(selector).setAttribute('aria-current', 'page');
    else $(selector).removeAttribute('aria-current');
  }
  if (archive) return loadArchive();
  requestAnimationFrame(() => {
    map.invalidateSize();
    if (pendingMapFit) {
      const row = pendingMapFit;
      refreshMap();
      fitFilter();
      if (row.coordinates) map.setView(row.coordinates, 15);
      selectedId = row.id;
      renderAreas();
      renderPoints();
      const index = mapRows.findIndex(item => item.id === row.id);
      if (index >= 0) {
        selection.page = Math.floor(index / pageSize) + 1;
        renderMapList();
      }
      pendingMapFit = null;
    }
  });
}

function events() {
  document.querySelectorAll('[data-layer]').forEach(control => control.addEventListener('click', () => {
    selection.lane = control.dataset.layer;
    refreshMap();
  }));
  $('#map-district').addEventListener('change', event => filterDistrict(event.target.value));
  $('#map-postcode').addEventListener('change', event => {
    selection.postcode = event.target.value;
    refreshMap();
    fitFilter();
  });
  $('#map-search').addEventListener('input', event => {
    selection.terms = searchable(event.target.value).split(' ').filter(Boolean);
    refreshMap();
  });
  $('#reset-map').addEventListener('click', () => {
    selection.postcode = '';
    selection.terms = [];
    $('#map-search').value = '';
    filterDistrict('');
  });
  $('#clear-cluster').addEventListener('click', () => {
    selection.group = null;
    selection.page = 1;
    renderMapList();
  });
  $('#unmapped').addEventListener('click', () => {
    selection.unmapped = !selection.unmapped;
    selection.page = 1;
    renderMapList();
  });
  for (const [name, offset] of [['prev', -1], ['next', 1]]) {
    $(`#map-${name}`).addEventListener('click', () => { selection.page += offset; renderMapList(); });
    $(`#archive-${name}`).addEventListener('click', () => loadArchive(archivePage + offset));
  }
  archiveForm.addEventListener('submit', event => {
    event.preventDefault();
    const practice = archiveFilter.get('practice');
    archiveFilter = new URLSearchParams([...new FormData(archiveForm)].filter(([, value]) => value.trim()));
    if (practice) archiveFilter.set('practice', practice);
    loadArchive(1);
  });
  $('#archive-clear').addEventListener('click', () => openArchive());
  $('#jump-form').addEventListener('submit', event => {
    event.preventDefault();
    loadArchive(Number($('#jump-page').value));
  });
  $('#credits').addEventListener('click', () => sources.showModal());
  $('#open-notes').addEventListener('click', () => sources.showModal());
  $('#reading-notes').addEventListener('click', () => openArchive({ kind: 'Lesehinweis' }));
  document.querySelectorAll('.close-dialog').forEach(control => control.addEventListener('click', () => control.closest('dialog').close()));
  window.addEventListener('hashchange', () => showView(location.hash === '#daten'));
}

async function start() {
  try {
    const [stats, items, districtGeometry, postcodes, coverage] = await Promise.all([
      get('/api/summary'), get('/api/map'), get('/geo/districts.json'), get('/geo/postcodes.json'), get('/geo/coverage.json')
    ]);
    summary = stats;
    data = items.map(row => ({ ...row, search: searchable([row.name, row.address, row.postcode, row.district, row.status, row.type, row.model, row.id].join(' ')) }));
    postalGeometry = postcodes;
    coverageGeometry = new Map(coverage.features.map(item => [item.properties.key, item]));
    fillSummary();
    $('#load-status').hidden = true;
    $('#map-view').hidden = false;
    initMap(districtGeometry);
    refreshMap();
    events();
    showView(location.hash === '#daten');
  } catch (error) {
    $('#load-status').hidden = false;
    $('#load-status').textContent = error.message;
    console.error(error);
  }
}

start();
