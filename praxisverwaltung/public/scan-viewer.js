import * as THREE from '/three.module.js';

function geometryFrom(source) {
  const {minimum,maximum,positions} = source;
  const center = minimum.map((value,axis) => (value+maximum[axis])/2);
  const span = Math.max(...maximum.map((value,axis) => value-minimum[axis]));
  const normalized = positions;
  for (let index=0;index<normalized.length;index++) normalized[index] = (normalized[index]-center[index%3])*10/span;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(normalized,3));
  geometry.computeVertexNormals();
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3(...minimum.map((value,axis) => (value-center[axis])*10/span)),
    new THREE.Vector3(...maximum.map((value,axis) => (value-center[axis])*10/span)),
  );
  return geometry;
}

function displayScan(host,renderer,geometry,onLost) {
  const events = new AbortController();
  const bindings = {signal:events.signal};
  const stage = document.createElement('div');
  stage.className = 'dental-stage scan-stage';
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','Intraoralscan in 3D. Pfeiltasten zum Drehen, Plus und Minus zum Zoomen.');
  stage.append(canvas);
  const toolbar = document.createElement('div');
  toolbar.className = 'dental-toolbar dental-3d-controls';
  toolbar.setAttribute('role','group');
  toolbar.setAttribute('aria-label','Ansicht des 3D-Scans');
  const material = new THREE.MeshStandardMaterial({color:0xf6e3c4,roughness:0.62,side:THREE.DoubleSide});
  const model = new THREE.Mesh(geometry,material);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef4f1);
  scene.add(model,new THREE.HemisphereLight(0xfffcf7,0x557268,2.1));
  const key = new THREE.DirectionalLight(0xffffff,2.25);
  key.position.set(6,12,10);
  const fill = new THREE.DirectionalLight(0xe3f6ff,0.65);
  fill.position.set(-11,-1,5);
  scene.add(key,fill);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));

  const camera = new THREE.PerspectiveCamera(42,1,0.1,100);
  let yaw = 0.27,pitch = 0.29,distance = 18,fit = 18;
  let adjusted = false;
  function draw() {
    const horizontal = distance*Math.cos(pitch);
    camera.position.set(Math.sin(yaw)*horizontal,Math.sin(pitch)*distance,Math.cos(yaw)*horizontal);
    camera.lookAt(0,0,0);
    renderer.render(scene,camera);
  }
  function turn(horizontal,vertical) {
    adjusted = true;
    yaw += horizontal;
    pitch = THREE.MathUtils.clamp(pitch+vertical,-1.5,1.5);
    draw();
  }
  function zoom(change) {
    adjusted = true;
    distance = THREE.MathUtils.clamp(distance*change,fit*0.35,fit*3);
    draw();
  }
  function fitModel() {
    const horizontal = Math.cos(pitch);
    const outward = new THREE.Vector3(Math.sin(yaw)*horizontal,Math.sin(pitch),Math.cos(yaw)*horizontal);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),outward).normalize();
    const up = new THREE.Vector3().crossVectors(outward,right);
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    const frame = geometry.boundingBox;
    let needed = 0;
    for (const x of [frame.min.x,frame.max.x]) for (const y of [frame.min.y,frame.max.y]) for (const z of [frame.min.z,frame.max.z]) {
      const corner = new THREE.Vector3(x,y,z);
      needed = Math.max(needed,corner.dot(outward) + Math.max(Math.abs(corner.dot(up))/tangent,
        Math.abs(corner.dot(right))/(tangent*camera.aspect)));
    }
    fit = Math.max(6,needed*1.24);
    distance = fit;
    draw();
  }
  function button(label,action) {
    const control = document.createElement('button');
    control.className = 'btn';
    control.type = 'button';
    control.textContent = label;
    control.addEventListener('click',action,bindings);
    toolbar.append(control);
    return control;
  }
  button('Ausgangsansicht',() => {yaw=0.27;pitch=0.29;adjusted=false;fitModel();});
  button('Links drehen',() => turn(-0.3,0));
  button('Rechts drehen',() => turn(0.3,0));
  button('Vergrößern',() => zoom(0.8));
  button('Verkleinern',() => zoom(1.25));
  const wireframe = button('Drahtgitter',() => {
    material.wireframe = !material.wireframe;
    wireframe.setAttribute('aria-pressed',String(material.wireframe));
    draw();
  });
  wireframe.setAttribute('aria-pressed','false');
  const hint = document.createElement('p');
  hint.className = 'dental-3d-help';
  hint.textContent = 'Ziehen oder Pfeiltasten zum Drehen. Die Ansicht normalisiert die Modellgröße für den Bildschirm.';
  host.replaceChildren(stage,toolbar,hint);

  let drag;
  canvas.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  },bindings);
  canvas.addEventListener('pointermove',event => {
    if (drag?.id !== event.pointerId) return;
    turn((drag.x-event.clientX)/150,(event.clientY-drag.y)/175);
    drag.x = event.clientX;
    drag.y = event.clientY;
  },bindings);
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type,event => {if (drag?.id === event.pointerId) drag = null;},bindings);
  }
  canvas.addEventListener('keydown',event => {
    const action = {
      ArrowLeft:() => turn(-0.2,0),ArrowRight:() => turn(0.2,0),
      ArrowUp:() => turn(0,0.2),ArrowDown:() => turn(0,-0.2),
      '+':() => zoom(0.8),'-':() => zoom(1.25),
    }[event.key];
    if (typeof action !== 'function') return;
    event.preventDefault();
    action();
  },bindings);
  canvas.addEventListener('webglcontextlost',event => {event.preventDefault();onLost();},bindings);
  const observer = new ResizeObserver(([entry]) => {
    const {width,height} = entry.contentRect;
    if (!width || !height) return;
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
    if (adjusted) draw();
    else fitModel();
  });
  observer.observe(stage);
  return () => {
    events.abort();
    observer.disconnect();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

class ScanViewer extends HTMLElement {
  loading = null;
  worker = null;
  dispose = null;
  connectedCallback() {
    this.showButton('3D-Modell anzeigen');
  }
  disconnectedCallback() {
    this.loading?.abort();
    this.loading = null;
    this.worker?.terminate();
    this.worker = null;
    this.dispose?.();
    this.dispose = null;
  }
  showButton(label,message='') {
    const hint = document.createElement('p');
    hint.setAttribute('role','status');
    hint.textContent = message;
    const button = document.createElement('button');
    button.className = 'btn primary';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click',() => this.load(),{once:true});
    this.replaceChildren(...(message ? [hint] : []),button);
  }
  async load() {
    if (this.loading) return;
    const controller = new AbortController();
    this.loading = controller;
    let renderer, geometry;
    try {
      const progress = document.createElement('p');
      progress.setAttribute('role','status');
      progress.textContent = 'Der Scan wird geladen und für die Ansicht aufbereitet …';
      this.replaceChildren(progress);
      try { renderer = new THREE.WebGLRenderer({antialias:true}); }
      catch { throw new Error('Die 3D-Anzeige benötigt WebGL. Das STL-Original bleibt herunterladbar.'); }
      const response = await fetch(this.dataset.source,{signal:controller.signal});
      if (!response.ok) throw new Error('Der Scan konnte nicht geladen werden. Prüfen Sie Ihre Anmeldung.');
      const bytes = await response.arrayBuffer();
      if (this.loading !== controller || !this.isConnected) return;
      const worker = new Worker('/scan-worker.js',{type:'module'});
      this.worker = worker;
      const data = await new Promise((resolve,reject) => {
        controller.signal.addEventListener('abort',() => reject(new DOMException('Abgebrochen','AbortError')),{once:true});
        worker.addEventListener('message',({data}) => data.error ? reject(new Error(data.error)) : resolve(data),{once:true});
        worker.addEventListener('error',() => reject(new Error('Die 3D-Datei konnte nicht dargestellt werden.')),{once:true});
        worker.postMessage(bytes,[bytes]);
      });
      if (this.loading !== controller || !this.isConnected) return;
      geometry = geometryFrom(data);
      this.dispose = displayScan(this,renderer,geometry,() => {
        this.dispose?.();
        this.dispose = null;
        this.showButton('Erneut versuchen','Die Verbindung zur Grafikkarte wurde unterbrochen.');
      });
      renderer = null;
      geometry = null;
    } catch (error) {
      if (this.loading === controller && this.isConnected) this.showButton('Erneut versuchen',error.message);
    } finally {
      if (this.loading === controller) {
        this.loading = null;
        this.worker?.terminate();
        this.worker = null;
      }
      geometry?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
  }
}
customElements.define('scan-viewer',ScanViewer);
