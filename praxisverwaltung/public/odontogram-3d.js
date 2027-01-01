import * as THREE from '/three.module.js';
import { chartAppearance,toothProfile } from './odontogram.js';
import { periodontalProbe,periodontalSites } from './periodontal-sites.js';
import { surfaceHasRestoration,surfaceMark,toothSurfaces } from './tooth-findings.js';

const shape = {
  incisor:[0.65,0.42,1.42,3.8,0.06],
  canine:[0.65,0.57,1.50,2.4,0.27],
  premolar:[0.71,0.68,1.31,2.7,0.15],
  molar:[0.86,0.84,1.23,3.1,0.18],
};
const colors = {
  normal:0xfff1d7,documented:0xc2eadc,missing:0x9caeaa,implant:0xa8c6e7,
  attention:0xf2bc94,unknown:0xd9cce7,restored:0x8dbbe5,active:0x58b9ab,
};
const rings = [[0,0.67],[0.20,0.84],[0.53,1],[0.83,0.98],[0.94,0.85],[1,0.50],[1.02,0.001]];
const archPitchLimit = 1.05;
const toothPitchLimit = 1.5;

function diagnosisMarkerTexture() {
  const badge = document.createElement('canvas');
  badge.width = badge.height = 64;
  const context = badge.getContext('2d');
  context.beginPath();
  context.arc(32,32,28,0,Math.PI*2);
  context.fillStyle = '#6941a5';
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 5;
  context.stroke();
  context.fillStyle = '#ffffff';
  context.font = 'bold 35px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('D',32,33);
  const texture = new THREE.CanvasTexture(badge);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function crownGeometry(profile) {
  const [width,depth,height,exponent,cusps] = shape[profile];
  const vertices = [], indices = [];
  const segments = 28;
  for (let ring=0;ring<rings.length;ring++) {
    const [rise,girth] = rings[ring];
    for (let segment=0;segment<segments;segment++) {
      const angle = segment/segments*Math.PI*2;
      const cosine = Math.cos(angle), sine = Math.sin(angle);
      const cross = (unit,size) => Math.sign(unit)*Math.abs(unit)**(2/exponent)*size*girth;
      const relief = profile === 'canine' ? 1-Math.abs(cosine) : Math.cos(angle*(profile === 'molar' ? 4 : 2));
      vertices.push(cross(cosine,width),rise*height + cusps*relief*Math.max(0,(rise-0.65)/0.37),cross(sine,depth));
      if (ring === rings.length-1) continue;
      const a = ring*segments+segment, c = ring*segments+(segment+1)%segments;
      indices.push(a,a+segments,c,c,a+segments,c+segments);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createDentalViewer(host,arches,onPick,{periodontal=false,surfaces=false,fixedTooth='',onContextLost=()=>{}}={}) {
  const renderer = new THREE.WebGLRenderer({antialias:true,alpha:false});
  const abort = new AbortController();
  const options = {signal:abort.signal};
  const material = color => new THREE.MeshStandardMaterial({color,roughness:0.44});
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf4f8f6);
  const camera = new THREE.PerspectiveCamera(39,1,0.1,90);
  const focus = new THREE.Vector3(0,0,-0.8);
  let yaw = 0, pitch = 0.12, distance = 31;
  let isolated = Boolean(fixedTooth), inspected = fixedTooth;
  const setView = (side,tilt) => {
    yaw = side;
    pitch = tilt;
    redraw();
  };
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label','Drehbares schematisches 3D-Gebiss');
  canvas.addEventListener('webglcontextlost',onContextLost,options);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
  const stage = document.createElement('div');
  stage.className = 'dental-stage';
  stage.append(canvas);
  const toolbar = document.createElement('div');
  toolbar.className = 'dental-toolbar dental-3d-controls';
  toolbar.setAttribute('role','group');
  toolbar.setAttribute('aria-label','3D-Ansicht ausrichten');
  const addControl = (label,apply) => {
    const button = document.createElement('button');
    button.className = 'btn';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click',apply,options);
    toolbar.append(button);
    return button;
  };
  const frontAngle = () => isolated ? meshes.get(inspected)?.group.rotation.y || 0 : 0;
  addControl('Frontal',() => setView(frontAngle(),0.12));
  addControl('Von rechts',() => setView(frontAngle()-0.74,0.14));
  addControl('Von links',() => setView(frontAngle()+0.74,0.14));
  addControl('Von oben',() => setView(frontAngle(),0.78));
  if (periodontal) {
    addControl('Von innen',() => setView(Math.PI,0.12));
    addControl('Ansicht zurücksetzen',() => {
      distance = 31;
      setView(0,0.12);
    });
  }
  let isolationButton, chewingButton;
  if (surfaces) {
    addControl('Von innen',() => setView(frontAngle()+Math.PI,0.12));
    if (!fixedTooth) isolationButton = addControl('Einzelzahn',() => frameTooth(!isolated));
    chewingButton = addControl('Kau- oder Schneidefläche',() => {
      if (!inspected) return;
      if (!isolated) frameTooth(true);
      setView(frontAngle(),meshes.get(inspected).upper ? -toothPitchLimit : toothPitchLimit);
    });
  }
  const zoom = amount => {
    distance = isolated ? THREE.MathUtils.clamp(distance+amount/5,3.3,9) : THREE.MathUtils.clamp(distance+amount,18,46);
    redraw();
  };
  addControl('Vergrößern',() => zoom(-4));
  addControl('Verkleinern',() => zoom(4));
  host.replaceChildren(stage,toolbar);
  const helper = document.createElement('p');
  helper.className = 'dental-3d-help';
  helper.textContent = periodontal ?
    'Ziehen zum Drehen. Punkte am Zahn sind Messstellen. Rot markiert eine Sondierungsblutung, Gelb die gewählte Stelle.' :
    surfaces ? 'Punkte wählen eine Zahnfläche. Ein blauer Ring zeigt eine vorhandene Versorgung. Im Einzelzahn sind auch die Kontaktflächen zugänglich.' :
      'Ziehen zum Drehen. Zahn im Modell oder über seine FDI-Nummer auswählen.';
  host.append(helper);
  const light = new THREE.DirectionalLight(0xfff9f0,2.2);
  light.position.set(-5,9,13);
  scene.add(light,new THREE.HemisphereLight(0xffffff,0x899892,2.0));

  const geometry = new Map(Object.keys(shape).map(profile => [profile,crownGeometry(profile)]));
  const gap = new THREE.TorusGeometry(0.43,0.10,8,24);
  const probeGeometry = periodontal || surfaces ? new THREE.SphereGeometry(0.145,12,8) : null;
  const probeMaterials = periodontal ? {
    empty:material(0x76888f),measured:material(0x08788a),bleeding:material(0xa41f32),
    increase:material(0xa41f32),decrease:material(0x27834d),steady:material(0x08788a),selected:material(0xffbf47),
  } : null;
  const surfaceMaterials = surfaces ? {
    empty:material(0x76888f),documented:material(0x0f8679),attention:material(0xaf4b13),
    restored:material(0x235fac),unknown:material(0x7d508f),selected:material(0xffbf47),
  } : null;
  const bandGeometry = surfaces ? new THREE.TorusGeometry(0.179,0.025,8,24) : null;
  const bandMaterial = surfaces ? new THREE.MeshBasicMaterial({color:0x235fac}) : null;
  const diagnosisTexture = periodontal ? null : diagnosisMarkerTexture();
  const diagnosisMaterial = diagnosisTexture ? new THREE.SpriteMaterial({
    map:diagnosisTexture,depthTest:false,depthWrite:false,toneMapped:false,
  }) : null;
  const meshes = new Map();
  const gums = [];
  const gumMaterial = material(0xcf8e92);
  arches.forEach((row,arch) => {
    const y = arch ? -2.95 : 2.95;
    const coords = row.map((_,index) => {
      const center = index-(row.length-1)/2;
      const x = center*(row.length === 16 ? 1.31 : 1.62);
      const z = 4.9-Math.pow(Math.abs(center)/((row.length-1)/2),1.85)*10.7;
      return new THREE.Vector3(x,y+(arch ? -0.3 : 0.3),z);
    });
    row.forEach((tooth,index) => {
      const {x,z} = coords[index];
      const profile = toothProfile(tooth);
      const group = new THREE.Group();
      group.position.set(x,y,z);
      group.rotation.order = 'YXZ';
      const before = coords[Math.max(0,index-1)], after = coords[Math.min(row.length-1,index+1)];
      group.rotation.y = Math.atan2(before.z-after.z,after.x-before.x);
      if (!arch) group.rotation.z = Math.PI;
      const enamel = material(colors.normal);
      const crown = new THREE.Mesh(geometry.get(profile),enamel);
      const marker = new THREE.Mesh(gap,enamel);
      marker.position.y = 0.66;
      crown.userData.tooth = marker.userData.tooth = tooth;
      group.add(crown,marker);
      const proximal = (index < row.length/2 ? 1 : -1)*(arch ? 1 : -1);
      const [width,depth,height] = shape[profile];
      const diagnosis = diagnosisMaterial ? new THREE.Sprite(diagnosisMaterial) : null;
      if (diagnosis) {
        diagnosis.position.set(0,height+0.38,depth*0.28);
        diagnosis.scale.set(0.44,0.44,1);
        diagnosis.renderOrder = 2;
        diagnosis.userData.tooth = tooth;
        diagnosis.visible = false;
        group.add(diagnosis);
      }
      const probes = new Map(), faces = new Map();
      if (periodontal) {
        for (const [site] of periodontalSites) {
          const point = new THREE.Mesh(probeGeometry,probeMaterials.empty);
          const offset = site.startsWith('M') ? proximal : site.startsWith('D') ? -proximal : 0;
          point.position.set(offset*width*0.73,height*0.35,(site.endsWith('V') ? 1 : -1)*depth*1.04);
          point.userData = {tooth,site};
          point.visible = false;
          group.add(point);
          probes.set(site,point);
        }
      }
      if (surfaces) {
        const locations = {
          m:[proximal*width*1.04,height*.54,0,proximal,0,0],
          d:[-proximal*width*1.04,height*.54,0,-proximal,0,0],
          o:[0,height*1.11,0,0,1,0],
          v:[0,height*.54,depth*1.04,0,0,1],
          l:[0,height*.54,-depth*1.04,0,0,-1],
          z:[0,height*.09,depth*.79,0,0,1],
        };
        for (const [site] of toothSurfaces(tooth)) {
          const [px,py,pz,nx,ny,nz] = locations[site];
          const normal = new THREE.Vector3(nx,ny,nz);
          const point = new THREE.Mesh(probeGeometry,surfaceMaterials.empty);
          point.position.set(px,py,pz);
          point.userData = {tooth,site};
          point.visible = false;
          const band = new THREE.Mesh(bandGeometry,bandMaterial);
          band.position.copy(point.position).addScaledVector(normal,0.026);
          band.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
          band.visible = false;
          group.add(point,band);
          faces.set(site,{point,band});
        }
      }
      meshes.set(tooth,{group,upper:!arch,width,height,crown,marker,diagnosis,enamel,probes,faces});
      scene.add(group);
    });
    const arc = new THREE.CatmullRomCurve3(coords);
    const gum = new THREE.Mesh(new THREE.TubeGeometry(arc,80,0.71,12,false),gumMaterial);
    scene.add(gum);
    gums.push(gum);
  });
  const pickables = [...meshes.values()].flatMap(({crown,marker,diagnosis,probes,faces}) =>
    [crown,marker,...(diagnosis ? [diagnosis] : []),...probes.values(),...[...faces.values()].map(({point}) => point)]);
  function frameTooth(isolate) {
    isolated = isolate && meshes.has(inspected);
    for (const [tooth,{group,width,diagnosis}] of meshes) {
      group.visible = !isolated || tooth === inspected;
      if (diagnosis && group.visible) {
        diagnosis.position.x = isolated ? width + 0.3 : 0;
        const size = isolated ? 0.28 : 0.44;
        diagnosis.scale.set(size,size,1);
      }
    }
    for (const gum of gums) gum.visible = !isolated;
    if (isolated) {
      const {group,height,upper} = meshes.get(inspected);
      focus.copy(group.position);
      focus.y += height*.52*(upper ? -1 : 1);
    } else focus.set(0,0,-0.8);
    distance = isolated ? 4.8 : 31;
    isolationButton?.setAttribute('aria-pressed',String(isolated));
    canvas.dataset.framing = isolated ? 'tooth' : 'arch';
    setView(frontAngle(),0.12);
  }
  function redraw() {
    const horizontal = distance*Math.cos(pitch);
    camera.position.set(focus.x+Math.sin(yaw)*horizontal,focus.y+Math.sin(pitch)*distance,focus.z+Math.cos(yaw)*horizontal);
    camera.lookAt(focus);
    renderer.render(scene,camera);
  }
  let activePointer = null;
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  canvas.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button !== 0) return;
    activePointer = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
    canvas.setPointerCapture(event.pointerId);
  },options);
  canvas.addEventListener('pointermove',event => {
    if (activePointer?.id !== event.pointerId) return;
    const dx = event.clientX-activePointer.x, dy = event.clientY-activePointer.y;
    if (!activePointer.moved && Math.hypot(dx,dy) < 5) return;
    activePointer = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:true};
    const limit = isolated ? toothPitchLimit : archPitchLimit;
    setView(yaw-dx/138,THREE.MathUtils.clamp(pitch+dy/175,-limit,limit));
  },options);
  canvas.addEventListener('pointerup',event => {
    if (activePointer?.id !== event.pointerId) return;
    const moved = activePointer.moved;
    activePointer = null;
    if (moved) return;
    const box = canvas.getBoundingClientRect();
    point.set((event.clientX-box.left)/box.width*2-1,-((event.clientY-box.top)/box.height*2-1));
    ray.setFromCamera(point,camera);
    const hits = ray.intersectObjects(pickables.filter(o => o.visible && o.parent.visible),false);
    const pick = hits.find(hit => hit.object.isSprite) || hits[0];
    if (pick) onPick(pick.object.userData.tooth,pick.object.userData.site);
  },options);
  canvas.addEventListener('pointercancel',() => { activePointer = null; },options);
  const resize = new ResizeObserver(([entry]) => {
    const {width,height} = entry.contentRect;
    if (!width || !height) return;
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
    redraw();
  });
  resize.observe(stage);
  return {
    setState(states,selected,selectedSite,probingView='depth') {
      const previous = inspected;
      inspected = meshes.has(selected) ? selected : fixedTooth;
      if (isolationButton) {
        isolationButton.disabled = !inspected;
        isolationButton.setAttribute('aria-pressed',String(isolated && Boolean(inspected)));
      }
      if (chewingButton) chewingButton.disabled = !inspected;
      if (periodontal) {
        canvas.dataset.probeView = probingView;
        const meaning = {
          depth:'Rot zeigt eine Sondierungsblutung.',
          delta:'Rot zeigt eine tiefere, Grün eine flachere und Blau eine unveränderte Messstelle.',
          bleeding:'Rot zeigt Blutung nur aktuell oder bei beiden Messungen, Grün nur zuvor und Blau keine Blutung.',
        };
        helper.textContent = 'Ziehen zum Drehen. Punkte am Zahn sind Messstellen. ' + meaning[probingView] + ' Gelb markiert die Auswahl.';
      }
      for (const [tooth,{crown,marker,diagnosis,enamel,probes,faces}] of meshes) {
        const state = states.get(tooth);
        const appearance = chartAppearance(state) || 'normal';
        enamel.color.setHex(tooth === selected ? colors.active : colors[appearance]);
        crown.visible = appearance !== 'missing';
        marker.visible = !crown.visible;
        if (diagnosis) diagnosis.visible = Number.isSafeInteger(state?.diagnosisCount) && state.diagnosisCount > 0;
        const measurable = !state?.status || ['Zahn','Implantat'].includes(state.status);
        for (const [site,point] of probes) {
          const item = periodontalProbe(state?.sites?.[site],state?.previous?.[site],probingView);
          const active = tooth === selected && site === selectedSite;
          point.visible = probingView === 'depth' ? measurable && (item.current.entered || tooth === selected) :
            measurable && (item.delta !== null || active);
          point.material = active ? probeMaterials.selected : probeMaterials[item.tone || 'empty'];
          point.scale.setScalar(active ? 1.36 : 1);
        }
        const hasSurfaces = !state?.status || ['Zahn','Vorhandener Befund'].includes(state.status) || state.pending;
        for (const [site,{point,band}] of faces) {
          const item = state?.surfaces?.[site];
          const active = tooth === selected && site === selectedSite;
          point.visible = hasSurfaces && (Boolean(item) || tooth === selected);
          point.material = active ? surfaceMaterials.selected : surfaceMaterials[surfaceMark(item) || 'empty'];
          point.scale.setScalar(active ? 1.17 : 1);
          band.visible = point.visible && surfaceHasRestoration(item);
        }
      }
      if (isolated && (previous !== inspected || !canvas.dataset.framing)) frameTooth(true);
      else redraw();
    },
    dispose() {
      resize.disconnect();
      abort.abort();
      for (const {enamel} of meshes.values()) enamel.dispose();
      for (const mesh of gums) mesh.geometry.dispose();
      for (const shape of geometry.values()) shape.dispose();
      gap.dispose();
      probeGeometry?.dispose();
      if (probeMaterials) for (const probeMaterial of Object.values(probeMaterials)) probeMaterial.dispose();
      if (surfaceMaterials) for (const surfaceMaterial of Object.values(surfaceMaterials)) surfaceMaterial.dispose();
      bandGeometry?.dispose();
      bandMaterial?.dispose();
      diagnosisTexture?.dispose();
      diagnosisMaterial?.dispose();
      gumMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
    },
  };
}
