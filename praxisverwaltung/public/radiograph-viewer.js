class RadiographViewer extends HTMLElement {
  connectedCallback() {
    if (this.worker) return;
    this.innerHTML = '<div class="radiograph-stage"><canvas role="img" aria-label="Röntgenvorschau" tabindex="0"></canvas></div>' +
      '<p class="radiograph-status" role="status">Die lokale Vorschau wird geladen.</p>' +
      '<div class="radiograph-controls" hidden><div class="actions">' +
      '<button class="btn" type="button" data-zoom="increase">Vergrößern</button>' +
      '<button class="btn" type="button" data-zoom="decrease">Verkleinern</button>' +
      '<button class="btn" type="button" data-zoom="fit">Bild einpassen</button>' +
      '<button class="btn" type="button" data-default-window>Originalfenster</button></div>' +
      '<div class="radiograph-window"><label>Fensterlage<input type="range" name="center"></label>' +
      '<label>Fensterbreite<input type="range" name="width"></label>' +
      '<label class="check-field"><input type="checkbox" name="invert">Grauwerte umkehren</label></div></div>';
    this.canvas = this.querySelector('canvas');
    this.surface = document.createElement('canvas');
    this.controls = this.querySelector('.radiograph-controls');
    this.status = this.querySelector('.radiograph-status');
    this.center = this.querySelector('[name="center"]');
    this.width = this.querySelector('[name="width"]');
    this.invert = this.querySelector('[name="invert"]');
    this.zoom = this.initialView?.zoom ?? 1;
    this.x = this.initialView?.x ?? 0;
    this.y = this.initialView?.y ?? 0;
    this.request = 0;
    this.abort = new AbortController();
    const listeners = {signal:this.abort.signal};
    this.resize = new ResizeObserver(() => this.draw());
    this.resize.observe(this.canvas);
    this.controls.addEventListener('change',() => this.renderPixels(),listeners);
    this.controls.addEventListener('click',event => {
      const action = event.target.closest('button');
      if (action?.dataset.zoom) {
        const zoom = action.dataset.zoom;
        this.zoom = zoom === 'fit' ? 1 : Math.max(1,Math.min(5,this.zoom*(zoom === 'increase' ? 1.25 : 0.8)));
        this.draw();
      }
      if (action?.hasAttribute('data-default-window')) this.resetWindow();
    },listeners);
    this.canvas.addEventListener('pointerdown',event => {
      if (event.button !== 0 || this.zoom === 1) return;
      this.canvas.setPointerCapture(event.pointerId);
      this.pointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
    },listeners);
    this.canvas.addEventListener('pointermove',event => {
      if (this.pointer?.id !== event.pointerId) return;
      this.x += event.clientX-this.pointer.x;
      this.y += event.clientY-this.pointer.y;
      this.pointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
      this.draw();
    },listeners);
    this.canvas.addEventListener('lostpointercapture',() => { this.pointer = null; },listeners);
    this.canvas.addEventListener('keydown',event => {
      const shift = {ArrowLeft:[-32,0],ArrowRight:[32,0],ArrowUp:[0,-32],ArrowDown:[0,32]}[event.key];
      if (!shift || this.zoom === 1) return;
      event.preventDefault();
      this.x += shift[0];
      this.y += shift[1];
      this.draw();
    },listeners);
    this.worker = new Worker('/dicom-worker.js');
    this.worker.onmessage = ({data}) => this.receive(data);
    this.worker.onerror = () => this.failure('Die Röntgenvorschau konnte nicht gestartet werden.');
    this.timer = setTimeout(() => this.failure('Die Röntgenvorschau wurde abgebrochen.'),15000);
    this.worker.postMessage({action:'open',id:this.dataset.record,stack:this.hasAttribute('stack')});
  }
  disconnectedCallback() {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.resize.disconnect();
    this.abort.abort();
  }
  failure(message) {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.controls.hidden = true;
    this.status.textContent = message;
  }
  receive(message) {
    if (message.error) return this.failure(message.error);
    if (message.action === 'opened') {
      this.settings = message.settings;
      const {minimum,maximum,range,center,window} = this.settings;
      const saved = this.initialView;
      this.center.min = Math.min(minimum-range,center,saved?.center ?? center);
      this.center.max = Math.max(maximum+range,center,saved?.center ?? center);
      this.center.step = 'any';
      this.width.min = Math.min(window,Math.max(0.001,range/1024),saved?.window ?? window);
      this.width.max = Math.max(window,range*3,saved?.window ?? window);
      this.width.step = 'any';
      this.resetWindow();
      if (saved) {
        this.center.value = saved.center;
        this.width.value = saved.window;
        this.invert.checked = saved.inverted;
        this.renderPixels();
      }
      return;
    }
    if (message.action !== 'image' || message.request !== this.request) return;
    clearTimeout(this.timer);
    this.surface.width = message.width;
    this.surface.height = message.height;
    this.surface.getContext('2d').putImageData(new ImageData(message.pixels,message.width,message.height),0,0);
    this.controls.hidden = false;
    this.status.textContent = 'Sichtungsvorschau · ' + message.width + ' × ' + message.height + ' Pixel';
    this.draw();
  }
  resetWindow() {
    this.center.value = this.settings.center;
    this.width.value = this.settings.window;
    this.invert.checked = this.settings.inverted;
    this.renderPixels();
  }
  renderPixels() {
    this.worker?.postMessage({action:'render',center:Number(this.center.value),window:Number(this.width.value),
      inverted:this.invert.checked,request:++this.request});
  }
  viewState() {
    if (!this.settings || this.controls.hidden) return null;
    return {center:Number(this.center.value),window:Number(this.width.value),inverted:this.invert.checked,
      zoom:this.zoom,x:this.x,y:this.y};
  }
  draw() {
    if (!this.settings || !this.surface.width) return;
    const canvas = this.canvas;
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    if (!cssWidth || !cssHeight) return;
    const ratio = Math.min(2,window.devicePixelRatio || 1);
    const width = Math.round(cssWidth*ratio);
    const height = Math.round(cssHeight*ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const aspect = this.settings.aspect;
    const displayHeight = Math.min(cssHeight,cssWidth/aspect)*this.zoom;
    const displayWidth = displayHeight*aspect;
    const boundX = Math.max(0,(displayWidth-cssWidth)/2);
    const boundY = Math.max(0,(displayHeight-cssHeight)/2);
    this.x = Math.min(boundX,Math.max(-boundX,this.x));
    this.y = Math.min(boundY,Math.max(-boundY,this.y));
    const context = canvas.getContext('2d');
    context.setTransform(ratio,0,0,ratio,0,0);
    context.clearRect(0,0,cssWidth,cssHeight);
    context.drawImage(this.surface,(cssWidth-displayWidth)/2+this.x,(cssHeight-displayHeight)/2+this.y,displayWidth,displayHeight);
  }
}

customElements.define('radiograph-viewer',RadiographViewer);

class RadiographSeriesViewer extends HTMLElement {
  connectedCallback() {
    if (this.ready) return;
    this.ready = true;
    this.items = JSON.parse(this.dataset.items);
    this.index = Math.max(0,this.items.findIndex(item => item.id === this.dataset.record));
    this.stack = this.hasAttribute('stack');
    this.innerHTML = '<div class="radiograph-series-nav">' +
      '<button class="btn" type="button" data-step="-1">Vorheriges Bild</button>' +
      '<label>Position in der Serie<input type="range" min="1" step="1"></label>' +
      '<button class="btn" type="button" data-step="1">Nächstes Bild</button></div>' +
      '<div class="radiograph-series-caption"><p role="status"></p><a class="text-link">Aufnahme öffnen</a></div>' +
      '<div class="radiograph-series-stage"></div>';
    this.slider = this.querySelector('input');
    this.slider.max = this.items.length;
    this.caption = this.querySelector('[role="status"]');
    this.stage = this.querySelector('.radiograph-series-stage');
    this.previous = this.querySelector('[data-step="-1"]');
    this.next = this.querySelector('[data-step="1"]');
    this.anchor = this.querySelector('.text-link');
    this.slider.addEventListener('input',() => this.navigate(Number(this.slider.value)-1,100));
    this.previous.addEventListener('click',() => this.navigate(this.index-1,0));
    this.next.addEventListener('click',() => this.navigate(this.index+1,0));
    this.navigate(this.index,0);
  }
  disconnectedCallback() { clearTimeout(this.timer); }
  navigate(index,delay) {
    clearTimeout(this.timer);
    this.index = Math.max(0,Math.min(index,this.items.length-1));
    const item = this.items[this.index];
    this.previous.disabled = this.index === 0;
    this.next.disabled = this.index === this.items.length-1;
    this.slider.value = this.index+1;
    const label = (this.stack ? 'Schicht ' : 'Datei ') + (this.index+1) + ' von ' + this.items.length;
    this.slider.setAttribute('aria-valuetext',label);
    this.caption.textContent = label + ' · ' + item.filename;
    this.anchor.href = '#record/' + item.id;
    if (this.stack) this.previousView = this.stage.querySelector('radiograph-viewer')?.viewState() || this.previousView;
    this.stage.textContent = item.preview ? 'Die Vorschau wird geladen.' : 'Für diese Datei ist keine lokale Vorschau verfügbar.';
    if (!item.preview) return;
    const show = () => {
      const viewer = document.createElement('radiograph-viewer');
      viewer.dataset.record = item.id;
      if (this.stack) {
        viewer.setAttribute('stack','');
        viewer.initialView = this.previousView;
      }
      this.stage.replaceChildren(viewer);
    };
    if (delay) this.timer = setTimeout(show,delay);
    else show();
  }
}

customElements.define('radiograph-series-viewer',RadiographSeriesViewer);
