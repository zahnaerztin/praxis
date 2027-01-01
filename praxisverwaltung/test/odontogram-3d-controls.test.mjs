import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import * as three from 'three';
import {surfaceHasRestoration,surfaceMark,toothSurfaces} from '../public/tooth-findings.js';

const source = await readFile(new URL('../public/odontogram-3d.js',import.meta.url),'utf8');
const code = source.replace(/^import .*;\r?\n/gm,'').replace('export function createDentalViewer','function createDentalViewer');

class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = new Map();
    this.events = new Map();
    this.dataset = {};
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name,value) { this.attributes.set(name,value); }
  addEventListener(name,fn) { this.events.set(name,fn); }
  setPointerCapture() {}
  getContext() {return {beginPath(){},arc(){},fill(){},stroke(){},fillText(){}};}
}

function harness(onPick = () => {}) {
  let model, pitch;
  const renderer = class {
    constructor() { this.domElement = new Element('canvas'); }
    setPixelRatio() {}
    render(scene,camera) {
      model = scene;
      pitch = Math.asin(-new three.Vector3(0,0,-1).applyQuaternion(camera.quaternion).y);
    }
    dispose() {}
    forceContextLoss() {}
  };
  const chartAppearance = state => state?.status === 'Fehlt' ? 'missing' : 'normal';
  const create = runInNewContext(code + '\ncreateDentalViewer',{
    THREE:{...three,WebGLRenderer:renderer},AbortController,document:{createElement:tag => new Element(tag)},
    window:{devicePixelRatio:1},ResizeObserver:class {observe(){} disconnect(){}},
    chartAppearance,toothProfile:() => 'molar',surfaceHasRestoration,surfaceMark,toothSurfaces,
  });
  const host = new Element('div');
  const viewer = create(host,[['16','13'],['46','43']],onPick,{surfaces:true});
  const [stage,toolbar] = host.children;
  const [canvas] = stage.children;
  return {
    viewer,canvas,toolbar,get pitch(){return pitch;},get model(){return model;},
    press(label) { toolbar.children.find(item => item.textContent === label).events.get('click')(); },
    drag(dx,dy) {
      canvas.events.get('pointerdown')({isPrimary:true,button:0,pointerId:1,clientX:0,clientY:0});
      canvas.events.get('pointermove')({pointerId:1,clientX:dx,clientY:dy});
      canvas.events.get('pointercancel')();
    },
  };
}

test('dragging after the occlusal view keeps the camera near the selected tooth angle',() => {
  const h = harness();
  const {viewer,press,drag} = h;
  try {
    for (const [tooth,angle] of [['16',-1.5],['46',1.5]]) {
      viewer.setState(new Map(),tooth);
      press('Kau- oder Schneidefläche');
      assert.ok(Math.abs(h.pitch-angle) < 0.0001);
      drag(6,0);
      assert.ok(Math.abs(h.pitch-angle) < 0.0001);
      drag(0,angle < 0 ? 7 : -7);
      assert.ok(Math.abs(Math.abs(h.pitch)-1.46) < 0.0001);
    }
  } finally { viewer.dispose(); }
});

test('3D diagnosis markers follow the FDI position independently of a missing crown',() => {
  const h = harness();
  try {
    h.viewer.setState(new Map([['16',{status:'Fehlt',diagnosisCount:1}],['46',{diagnosisCount:2}],
      ['13',{diagnosisCount:0}],['43',{diagnosisCount:'3'}]]),'13');
    const markers = new Map();
    h.model.traverse(object => { if (object.isSprite) markers.set(object.userData.tooth,object); });
    assert.deepEqual([...markers.keys()],['16','13','46','43']);
    assert.equal(markers.get('16').visible,true);
    assert.equal(markers.get('46').visible,true);
    assert.equal(markers.get('13').visible,false);
    assert.equal(markers.get('43').visible,false);
    const missingTooth = markers.get('16').parent;
    assert.equal(missingTooth.children.find(object => object.geometry?.type === 'BufferGeometry').visible,false);
    assert.ok(missingTooth.children.filter(object => object.geometry?.type === 'SphereGeometry').every(object => !object.visible));
    h.viewer.setState(new Map([['16',{status:'Fehlt',diagnosisCount:1}]]),'16');
    h.press('Kau- oder Schneidefläche');
    assert.ok(markers.get('16').position.x > 0.8);
    assert.ok(markers.get('16').scale.x < 0.4);
    h.viewer.setState(new Map([['16',{status:'Fehlt'}]]),'16');
    assert.ok([...markers.values()].every(object => !object.visible));
  } finally { h.viewer.dispose(); }
});
