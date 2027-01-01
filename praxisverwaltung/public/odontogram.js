import { permanentArches,primaryArches,surfaceHasRestoration,surfaceLabel,surfaceMark,toothSurfacePositions,toothSurfaces } from './tooth-findings.js';
import { periodontalProbe,periodontalSiteRows,periodontalSites } from './periodontal-sites.js';
export { permanentArches };
const profiles = {
  incisor:['M10 15C7 17 6 22 8 25Q15 28 24 25C27 22 25 17 22 15Z','M11 18Q15 19 21 18','M11 16C11 12 13 5 16 3C19 5 21 12 21 16'],
  canine:['M10 15Q6 21 10 25L16 29L22 25Q26 21 22 15Z','M16 17V25','M12 16Q12 8 15 3Q19 3 21 16'],
  premolar:['M9 15Q5 19 8 24Q15 30 24 24Q27 19 22 15Z','M11 21Q16 18 21 21M16 18V25','M10 16Q10 10 12 5Q15 4 16 12Q18 6 20 5Q23 8 22 16'],
  molar:['M7 16Q3 19 6 24Q10 28 16 26Q22 28 26 24Q29 19 24 16Z','M9 21L15 19L22 22M14 17L15 19L15 25M21 18L19 20','M9 16Q8 10 11 4Q13 4 15 13Q18 7 20 4Q23 7 23 16'],
};
export const toothProfile = tooth => Number(tooth[1]) <= 2 ? 'incisor' : tooth[1] === '3' ? 'canine' :
  (Number(tooth[0]) >= 5 || Number(tooth[1]) >= 6) ? 'molar' : 'premolar';
const marks = {
  'Zahn':['documented','Erfasst'],
  'Vorhandener Befund':['documented','Befund vorhanden'],
  'Implantat':['implant','Implantat'],
  'Fehlt':['missing','Fehlt'],
  'Nicht erhaltungswürdig':['attention','Nicht erhaltungswürdig'],
  'Herausnehmbarer Ersatz':['implant','Herausnehmbarer Ersatz'],
  'Nicht beurteilbar':['unknown','Nicht beurteilbar'],
  'Nicht durchgebrochen':['unknown','Nicht durchgebrochen'],
  'Wurzelrest':['attention','Wurzelrest'],
  'Brückenglied':['implant','Brückenglied'],
};
export const chartAppearance = item => item?.accent || marks[item?.status]?.[0];
const diagnosisCount = item => Number.isSafeInteger(item?.diagnosisCount) && item.diagnosisCount > 0 ? item.diagnosisCount : 0;
const markLabel = item => [marks[item?.status]?.[1],item?.detail,item?.count != null ? item.count + ' Messstellen' : '',
  diagnosisCount(item) ? diagnosisCount(item) + (diagnosisCount(item) === 1 ? ' offene Diagnose' : ' offene Diagnosen') : '']
  .filter(Boolean).join(' · ');
const siteNames = new Map(periodontalSites);

function toothIcon(tooth) {
  const [crown,fissure,root] = profiles[toothProfile(tooth)];
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="dental-root" d="' + root +
    '"/><path class="dental-crown" d="' + crown + '"/><path class="dental-fissure" d="' + fissure +
    '"/><path class="dental-cross" d="M7 7L25 25M25 7L7 25"/></svg>';
}

class DentalChart extends HTMLElement {
  states = new Map();
  selected = '';
  selectedSite = '';
  probingView = 'depth';
  dentition = 'permanent';
  mode = '2d';
  viewer = null;
  loadCount = 0;
  connectedCallback() {
    if (this.ready) {
      if (this.mode === '3d') this.showMode('3d');
      return;
    }
    this.ready = true;
    this.fixedTooth = this.dataset.fixedTooth || '';
    const mixed = this.hasAttribute('mixed') && !this.fixedTooth;
    this.selected = this.fixedTooth || this.dataset.chartSelected || '';
    if (/^[5-8]/.test(this.selected)) this.dentition = 'primary';
    this.innerHTML = '<div class="dental-toolbar"><div role="group" aria-label="Ansicht">' +
      '<button class="btn" type="button" data-chart-mode="2d" aria-pressed="true">2D</button>' +
      '<button class="btn" type="button" data-chart-mode="3d" aria-pressed="false">3D</button></div>' +
      (mixed ? '<div role="group" aria-label="Gebiss"><button class="btn" type="button" data-dentition="permanent" aria-pressed="' +
      (this.dentition === 'permanent') + '">Bleibend</button>' +
      '<button class="btn" type="button" data-dentition="primary" aria-pressed="' +
      (this.dentition === 'primary') + '">Milchgebiss</button></div>' : '') + '</div>' +
      '<div class="dental-viewport" hidden></div><p class="dental-unavailable" role="status" hidden></p>' +
      '<div class="dental-chart-grid"></div><p class="dental-diagnosis-legend" hidden>D = offene Diagnose; die Zahl gibt die Anzahl an.</p>' +
      '<p class="dental-selection" aria-live="polite"></p>';
    if (this.hasAttribute('periodontal')) {
      this.querySelector('.dental-toolbar').insertAdjacentHTML('beforeend',
        '<div data-probe-display role="group" aria-label="Messwerte anzeigen" hidden>' +
        '<button class="btn" type="button" data-probe-view="depth" aria-pressed="true">Aktuelle Tiefe</button>' +
        '<button class="btn" type="button" data-probe-view="delta" aria-pressed="false">Veränderung</button>' +
        '<button class="btn" type="button" data-probe-view="bleeding" aria-pressed="false">Blutungsverlauf</button></div>');
      this.querySelector('.dental-chart-grid').insertAdjacentHTML('afterend',
        '<p class="dental-probe-legend" data-probe-legend></p>');
    }
    if (this.hasAttribute('surfaces')) {
      this.querySelector('.dental-chart-grid').insertAdjacentHTML('afterend',
        '<p class="dental-probe-legend">M mesial · D distal · O Kau- oder Schneidefläche · V vestibulär · L oral · Z zervikal. Ein blauer Rand zeigt eine vorhandene Versorgung.</p>');
    }
    this.addEventListener('click',this.handleClick);
    this.addEventListener('keydown',this.handleKey);
    if (this.dataset.chartStates) this.states = new Map(JSON.parse(this.dataset.chartStates));
    this.drawRows();
  }
  disconnectedCallback() {
    this.loadCount++;
    this.viewer?.dispose();
    this.viewer = null;
  }
  get arches() { return this.dentition === 'primary' ? primaryArches : permanentArches; }
  setState(states,selected=this.selected,site=selected === this.selected ? this.selectedSite : '') {
    this.states = states;
    this.selected = selected;
    this.selectedSite = site;
    for (const button of this.querySelectorAll('[data-dental-tooth]')) {
      const tooth = button.dataset.dentalTooth;
      const item = this.states.get(tooth);
      const mark = chartAppearance(item);
      button.dataset.mark = mark || '';
      button.setAttribute('aria-pressed',String(tooth === selected));
      const badge = markLabel(item);
      button.setAttribute('aria-label','Zahn ' + tooth + (badge ? ' · ' + badge : ''));
      button.title = button.getAttribute('aria-label');
      button.querySelector('small').textContent = (this.hasAttribute('periodontal') && item?.status === 'Zahn' ? item?.count : null) ??
        (item?.count || (mark ? '●' : '·'));
      const diagnosis = button.querySelector('[data-diagnosis-badge]');
      const count = diagnosisCount(item);
      diagnosis.hidden = !count;
      diagnosis.textContent = count > 1 ? 'D' + count : 'D';
    }
    this.querySelector('.dental-diagnosis-legend').hidden = ![...states.values()].some(diagnosisCount);
    this.updateProbeButtons();
    this.updateSurfaceButtons();
    const current = states.get(selected);
    const status = markLabel(current);
    const siteLabel = site ? this.hasAttribute('periodontal') ? siteNames.get(site) + ' (' + site + ') · ' +
      periodontalProbe(current?.sites?.[site],current?.previous?.[site],this.probingView).detail :
      surfaceLabel(toothSurfaces(selected).find(([key]) => key === site)?.[1],current?.surfaces?.[site]) : '';
    this.querySelector('.dental-selection').textContent = selected ?
      'Zahn ' + selected + (status ? ' · ' + status : '') + (siteLabel ? ' · ' + siteLabel : '') : '';
    this.viewer?.setState(states,selected,site,this.probingView);
  }
  updateSurfaceButtons() {
    if (!this.hasAttribute('surfaces')) return;
    for (const button of this.querySelectorAll('[data-dental-surface]')) {
      const {dentalSurface:surface,surfaceTooth:tooth,surfaceName:name} = button.dataset;
      const state = this.states.get(tooth);
      const item = state?.surfaces?.[surface];
      const label = 'Zahn ' + tooth + ' · ' + surfaceLabel(name,item);
      button.title = label;
      button.setAttribute('aria-label',label);
      button.setAttribute('aria-pressed',String(tooth === this.selected && surface === this.selectedSite));
      button.dataset.mark = surfaceMark(item);
      button.dataset.restored = String(surfaceHasRestoration(item));
      button.disabled = Boolean(state?.status && !['Zahn','Vorhandener Befund'].includes(state.status) && !state.pending);
      button.tabIndex = tooth === this.selected ? 0 : -1;
    }
  }
  updateProbeButtons() {
    if (!this.hasAttribute('periodontal')) return;
    const comparing = [...this.states.values()].some(entry => entry.previous && Object.keys(entry.previous).length);
    this.querySelector('[data-probe-display]').hidden = !comparing;
    if (!comparing) this.probingView = 'depth';
    const legends = {
      depth:'Vestibulär außen, oral zur Mitte. Tiefe in mm · * Sondierungsblutung · – ohne Wert · ? Eingabe unvollständig',
      delta:'Aktuelle Tiefe minus frühere Tiefe in mm. Rot tiefer · Grün flacher · Blau unverändert · – ohne Messpaar.',
      bleeding:'Blutung im Vergleich. + nur aktuell · − nur zuvor · * bei beiden · = bei keiner · – ohne Messpaar.',
    };
    this.querySelector('[data-probe-legend]').textContent = legends[this.probingView];
    for (const button of this.querySelectorAll('button[data-probe-view]')) {
      button.setAttribute('aria-pressed',String(button.dataset.probeView === this.probingView));
    }
    for (const button of this.querySelectorAll('[data-probe-site]')) {
      const {probeSite:site,probeTooth:tooth} = button.dataset;
      const state = this.states.get(tooth);
      const {current,previous,token,tone,detail} = periodontalProbe(state?.sites?.[site],state?.previous?.[site],this.probingView);
      const measurement = current.depth === null ? (current.entered ? 'Unvollständige Eingabe' : 'Ohne aktuellen Messwert') :
        current.depth + ' mm' + (current.incomplete ? ', Blutung noch nicht erfasst' : current.bleeding ? ', Sondierungsblutung' : '');
      const label = 'Zahn ' + tooth + ' · ' + siteNames.get(site) + ' (' + site + ') · ' + measurement +
        (previous.depth !== null ? ' · zuvor ' + previous.depth + ' mm' : '') +
        (this.probingView !== 'depth' ? ' · ' + detail : '');
      button.textContent = token;
      button.title = label;
      button.setAttribute('aria-label',label);
      button.setAttribute('aria-pressed',String(tooth === this.selected && site === this.selectedSite));
      button.dataset.probeTone = tone;
      button.disabled = Boolean(state?.status && !['Zahn','Implantat'].includes(state.status) && !state?.previous?.[site]);
      button.tabIndex = tooth === this.selected ? 0 : -1;
    }
  }
  drawRows() {
    this.querySelector('.dental-chart-grid').innerHTML = (this.fixedTooth ? '' :
      '<div class="dental-orientation"><span>Patientenseite rechts</span><span>Patientenseite links</span></div>') +
      this.arches.map((row,index) => {
        const visible = this.fixedTooth ? row.filter(tooth => tooth === this.fixedTooth) : row;
        const jaw = index ? 'Unterkiefer' : 'Oberkiefer';
        return visible.length ? '<section aria-label="' + jaw + '"><h4>' + jaw + '</h4><div class="dental-row ' +
          (index ? 'lower' : 'upper') + '">' + visible.map(tooth => this.positionMarkup(tooth)).join('') + '</div></section>' : '';
      }).join('');
    this.setState(this.states);
  }
  positionMarkup(tooth) {
    const crown = '<button class="dental-tooth" type="button" data-dental-tooth="' + tooth + '" aria-pressed="false">' +
      toothIcon(tooth) + '<span>' + tooth + '</span><small aria-hidden="true"></small>' +
      '<span class="dental-diagnosis-badge" data-diagnosis-badge aria-hidden="true" hidden></span></button>';
    if (this.hasAttribute('surfaces')) {
      const positions = toothSurfacePositions(tooth);
      const controls = toothSurfaces(tooth).map(([key,name]) => '<button class="tooth-face dental-surface" type="button" data-dental-surface="' + key +
        '" data-position="' + positions[key] + '" data-surface-tooth="' + tooth + '" data-surface-name="' + name +
        '" tabindex="-1">' + key.toUpperCase() + '</button>').join('');
      return '<div class="dental-surface-position">' + crown + '<div class="dental-surface-grid">' + controls + '</div></div>';
    }
    if (!this.hasAttribute('periodontal')) return crown;
    const [above,below] = periodontalSiteRows(tooth);
    const strip = list => '<div class="dental-probe-strip">' + list.map(site =>
      '<button class="dental-probe" type="button" data-probe-tooth="' + tooth + '" data-probe-site="' + site + '" tabindex="-1"></button>').join('') + '</div>';
    return '<div class="dental-probe-position">' + strip(above) + crown + strip(below) + '</div>';
  }
  pick(tooth,site='') {
    if (this.fixedTooth && tooth !== this.fixedTooth) return;
    this.dispatchEvent(new CustomEvent('tooth-pick',{bubbles:true,detail:{tooth,site}}));
  }
  handleClick = event => {
    const target = event.target.closest('button');
    if (target?.dataset.dentalTooth) this.pick(target.dataset.dentalTooth);
    if (target?.dataset.probeTooth) this.pick(target.dataset.probeTooth,target.dataset.probeSite);
    if (target?.dataset.surfaceTooth) this.pick(target.dataset.surfaceTooth,target.dataset.dentalSurface);
    if (target?.dataset.probeView) {
      this.probingView = target.dataset.probeView;
      this.setState(this.states);
    }
    if (target?.dataset.chartMode) this.showMode(target.dataset.chartMode);
    if (target?.dataset.dentition && target.dataset.dentition !== this.dentition) {
      this.dentition = target.dataset.dentition;
      for (const button of this.querySelectorAll('[data-dentition]')) button.setAttribute('aria-pressed',String(button === target));
      this.drawRows();
      if (this.selected && !this.arches.some(row => row.includes(this.selected))) {
        // Use the ordinary selection event so editors can save the previous tooth draft.
        const next = this.arches[0][0];
        this.setState(this.states,next,'');
        this.pick(next);
      }
      if (this.mode === '3d') this.showMode('3d');
    }
  };
  handleKey = event => {
    const tooth = event.target.dataset.dentalTooth;
    if (!tooth || this.fixedTooth) return;
    const arch = this.arches.findIndex(row => row.includes(tooth));
    const position = this.arches[arch].indexOf(tooth);
    const next = {ArrowLeft:this.arches[arch][position-1],ArrowRight:this.arches[arch][position+1],
      ArrowUp:this.arches[0][position],ArrowDown:this.arches[1][position]}[event.key];
    if (!next) return;
    event.preventDefault();
    this.querySelector('[data-dental-tooth="' + next + '"]').focus();
  };
  async showMode(mode) {
    const load = ++this.loadCount;
    this.mode = mode;
    this.dataset.mode = mode;
    const viewport = this.querySelector('.dental-viewport');
    const fallback = this.querySelector('.dental-unavailable');
    this.viewer?.dispose();
    this.viewer = null;
    viewport.hidden = mode !== '3d';
    fallback.hidden = true;
    for (const button of this.querySelectorAll('[data-chart-mode]')) button.setAttribute('aria-pressed',String(button.dataset.chartMode === mode));
    if (mode === '2d') return;
    viewport.textContent = '3D-Ansicht wird geladen …';
    const useFallback = () => {
      if (load !== this.loadCount || !this.isConnected) return;
      this.showMode('2d');
      fallback.hidden = false;
      fallback.textContent = 'Die 3D-Ansicht ist auf diesem Gerät nicht verfügbar. Nutzen Sie das 2D-Zahnschema.';
    };
    try {
      const {createDentalViewer} = await import('./odontogram-3d.js');
      if (load !== this.loadCount || !this.isConnected) return;
      this.viewer = createDentalViewer(viewport,this.arches,(tooth,site) => this.pick(tooth,site),
        {periodontal:this.hasAttribute('periodontal'),surfaces:this.hasAttribute('surfaces'),fixedTooth:this.fixedTooth,
          onContextLost:useFallback});
      this.viewer.setState(this.states,this.selected,this.selectedSite,this.probingView);
    } catch {
      useFallback();
    }
  }
}
customElements.define('dental-chart',DentalChart);
