export const dicomMaxBytes = 64 * 1024 * 1024;
export const dicomSeriesMaxBytes = 512 * 1024 * 1024;
export const dicomSeriesMaxFiles = 1000;
export const radiographTypes = ['Einzelzahnaufnahme','Bissflügelaufnahme','Panoramaschichtaufnahme','DVT / CT','Sonstige Röntgenaufnahme'];
export const radiographOrigins = ['In der Praxis aufgenommen','Extern übernommen'];
export const radiographRegions = ['Oberkiefer','Unterkiefer','Beide Kiefer','Einzelzahn oder Teilbereich','Andere Region'];
const prefix = '1.2.840.10008.';
const storage = prefix + '5.1.4.1.1.';
const classes = new Map([
  ['1',['Computed Radiography',true]],['1.1',['Digitales Röntgen',true]],
  ['1.1.1',['Digitales Röntgen · Rohbild',false]],['1.3',['Intraorales Röntgen',true]],
  ['1.3.1',['Intraorales Röntgen · Rohbild',false]],['2',['CT',false]],['2.1',['Enhanced CT',false]],
  ['2.2',['Legacy Converted Enhanced CT',false]],['7',['Sekundäraufnahme',true]],['13.1.2',['Kraniofaziales 3D-Röntgen',false]],
].map(([suffix,properties]) => [storage + suffix,properties]));
const littleEndian = new Set([prefix + '1.2',prefix + '1.2.1']);
const bigEndian = prefix + '1.2.2';
const compressed = new Set(['1.2.5','1.2.4.50','1.2.4.51','1.2.4.57','1.2.4.70','1.2.4.80','1.2.4.81',
  '1.2.4.90','1.2.4.91','1.2.4.201','1.2.4.202','1.2.4.203'].map(suffix => prefix + suffix));
const pixelTag = 'x7fe00010';
const validUid = value => value.length <= 64 && /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))+$/u.test(value);

function assert(condition,message) {
  if (!condition) throw new Error(message);
}
const str = (ds,tag) => ds.string(tag)?.trim() || '';
const part10 = 'Wählen Sie eine gültige DICOM-Part-10-Bilddatei.';

function digitDate(value) {
  if (!/^\d{8}$/.test(value)) return '';
  const iso = value.slice(0,4) + '-' + value.slice(4,6) + '-' + value.slice(6);
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === iso ? iso : '';
}

function readPatientText(ds,tag) {
  const charset = str(ds,'x00080005');
  const element = ds.elements[tag];
  if (!element || element.length > 1024) return '';
  const input = ds.byteArray.subarray(element.dataOffset,element.dataOffset + element.length);
  let decoded;
  if (!charset || charset === 'ISO_IR 6') decoded = Array.from(input).every(value => value < 128) ? str(ds,tag) : '';
  else {
    const encoding = {'ISO_IR 192':'utf-8','ISO_IR 100':'iso-8859-1','ISO_IR 101':'iso-8859-2'}[charset];
    if (!encoding) return '';
    try { decoded = new TextDecoder(encoding,{fatal:true}).decode(input); }
    catch { return ''; }
  }
  return decoded.replace(/[\u0000-\u001f\u007f]/g,'').trim();
}

function geometryValues(ds,tag,length) {
  const parts = str(ds,tag).split('\\').map(part => part.trim());
  if (parts.length !== length || parts.some(part => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(part))) return null;
  const numbers = parts.map(Number);
  return numbers.every(number => Number.isFinite(number) && Math.abs(number) < 1e6) ? numbers : null;
}

const usablePixelSpacing = values => values?.every(value => value >= 0.0001 && value <= 100);

function displayPixelAspect(ds,spacing) {
  const pair = [spacing,geometryValues(ds,'x00181164',2),geometryValues(ds,'x00182010',2)].find(usablePixelSpacing);
  if (pair) return pair[1]/pair[0];
  const ratio = str(ds,'x00280034').split('\\').map(value => value.trim());
  if (ratio.length === 2 && ratio.every(value => /^\+?\d{1,12}$/.test(value) && Number(value) > 0))
    return Number(ratio[1])/Number(ratio[0]);
  return 1;
}

function encapsulated(bytes,offset) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let items = 0;
  let withData = false;
  while (offset + 8 <= bytes.length && items < 100000) {
    const group = view.getUint16(offset,true);
    const element = view.getUint16(offset+2,true);
    const length = view.getUint32(offset+4,true);
    if (group !== 0xfffe) return false;
    if (element === 0xe0dd) return items > 1 && withData && length === 0;
    if (element !== 0xe000 || length % 2 || (!items && length % 4) || offset + 8 + length > bytes.length) return false;
    if (items && length) withData = true;
    items++;
    offset += 8 + length;
  }
  return false;
}

export function readDicom(bytes,parser) {
  assert(bytes.length > 132 && bytes.length <= dicomMaxBytes,part10);
  let meta;
  try { meta = parser.readPart10Header(bytes); }
  catch { throw new Error(part10); }
  const syntax = str(meta,'x00020010');
  assert(littleEndian.has(syntax) || syntax === bigEndian || compressed.has(syntax),
    'Diese DICOM-Transfersyntax wird beim Import nicht unterstützt.');
  let ds;
  try { ds = parser.parseDicom(bytes,{untilTag:pixelTag}); }
  catch { throw new Error('DICOM-Bilddaten oder Kopfdaten sind unvollständig.'); }
  const classUid = str(ds,'x00080016');
  const uid = str(ds,'x00080018');
  const study = str(ds,'x0020000d');
  const series = str(ds,'x0020000e');
  assert(classes.has(classUid),'Diese DICOM-Objektklasse wird nicht als Röntgenbild archiviert.');
  assert(classUid === str(meta,'x00020002') && uid === str(meta,'x00020003') && [uid,study,series].every(validUid),
    'Bild-, Studien- oder Serienkennung der DICOM-Datei ist ungültig.');
  const width = ds.uint16('x00280011');
  const height = ds.uint16('x00280010');
  const allocated = ds.uint16('x00280100');
  const stored = ds.uint16('x00280101');
  const high = ds.uint16('x00280102');
  const representation = ds.uint16('x00280103');
  const samples = ds.uint16('x00280002');
  const photo = str(ds,'x00280004');
  const count = str(ds,'x00280008');
  assert(!count || /^[1-9]\d{0,4}$/.test(count),'Die Anzahl der DICOM-Bildebenen ist ungültig.');
  const frames = count ? Number(count) : 1;
  const pixel = ds.elements[pixelTag];
  assert(width > 0 && height > 0 && [1,3].includes(samples) && [1,8,16,32].includes(allocated) &&
    stored > 0 && stored <= allocated && [0,1].includes(representation) && pixel && pixel.dataOffset < bytes.length,
    'Das DICOM-Objekt enthält keine unterstützten Rasterbilddaten.');
  const isCompressed = compressed.has(syntax);
  if (isCompressed) {
    assert(pixel.hadUndefinedLength && encapsulated(bytes,pixel.dataOffset),'Die komprimierten Bildfragmente sind unvollständig.');
  } else {
    const countSamples = photo === 'YBR_FULL_422' && samples === 3 ? 2 : samples;
    const length = Math.ceil(width * height * frames * countSamples * allocated / 8);
    assert(!pixel.hadUndefinedLength && pixel.length === length + length%2 && pixel.dataOffset + pixel.length <= bytes.length,
      'Die Größe der DICOM-Pixeldaten stimmt nicht mit den Bildangaben überein.');
  }
  const rawAcquisition = str(ds,'x00080022');
  const acquisition = digitDate(rawAcquisition);
  const acquisitionInvalid = Boolean(rawAcquisition && !acquisition);
  const polarity = str(ds,'x20500020');
  const fn = str(ds,'x00281056') || 'LINEAR';
  const intercept = ds.floatString('x00281052') ?? 0;
  const slope = ds.floatString('x00281053') ?? 1;
  const level = ds.floatString('x00281050');
  const window = ds.floatString('x00281051');
  const hasWindow = Number.isFinite(level) && Number.isFinite(window) && window >= (fn === 'LINEAR' ? 1 : Number.EPSILON);
  const [classLabel,projectionPreview] = classes.get(classUid);
  const displayable = littleEndian.has(syntax) && samples === 1 && frames === 1 &&
    ['MONOCHROME1','MONOCHROME2'].includes(photo) && [8,16].includes(allocated) && high === stored-1 &&
    !ds.elements.x00283000 && !ds.elements.x20500010 && (!ds.elements.x00283010 || hasWindow) &&
    ['','IDENTITY','INVERSE'].includes(polarity) && ['LINEAR','LINEAR_EXACT','SIGMOID'].includes(fn) &&
    Number.isFinite(intercept) && Number.isFinite(slope) && slope !== 0 && Math.abs(intercept) < 1e9 && Math.abs(slope) < 1e6;
  const rawBirth = str(ds,'x00100030');
  const birth = digitDate(rawBirth);
  assert(!rawBirth || birth,'Das Geburtsdatum im DICOM-Kopf ist ungültig.');
  const identity = {name:readPatientText(ds,'x00100010'),number:readPatientText(ds,'x00100020'),issuer:readPatientText(ds,'x00100021'),birth};
  const instanceTag = str(ds,'x00200013');
  const instance = /^[-+]?\d{1,9}$/.test(instanceTag) ? Number(instanceTag) : null;
  const frame = str(ds,'x00200052');
  const position = geometryValues(ds,'x00200032',3);
  const orientation = geometryValues(ds,'x00200037',6);
  const spacing = geometryValues(ds,'x00280030',2);
  const localizer = /(?:^|\\)(?:LOCALIZER|SCOUT)(?:\\|$)/i.test(str(ds,'x00080008'));
  const geometry = validUid(frame) && position && orientation && usablePixelSpacing(spacing) ?
    {frame,position,orientation,spacing} : null;
  const preview = projectionPreview && displayable;
  const stackPreview = classUid === storage + '2' && !localizer && !!geometry && displayable;
  const info = {uid,study,series,syntax,classUid,classLabel,width,height,frames,stored,photo,acquisition,acquisitionInvalid,
    preview,isCompressed,instance,geometry,stackPreview};
  return {info,identity,ds,layout:{allocated,representation,pixelOffset:pixel.dataOffset,level,window,hasWindow,fn,intercept,slope,
    pixelAspect:displayPixelAspect(ds,spacing),
    inverted:polarity ? polarity === 'INVERSE' : photo === 'MONOCHROME1'}};
}

export function previewPixels({info,ds,layout},{stack=false}={}) {
  assert(info.preview || (stack && info.stackPreview),'Die lokale Vorschau ist für dieses Bildformat nicht verfügbar.');
  const scale = Math.min(1,2048/Math.max(info.width,info.height));
  const width = Math.max(1,Math.round(info.width * scale));
  const height = Math.max(1,Math.round(info.height * scale));
  const data = new Float32Array(width * height);
  const bytes = ds.byteArray;
  const buffer = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const readValue = layout.representation ? tag => ds.int16(tag) : tag => ds.uint16(tag);
  const pad = readValue('x00280120');
  const padLimit = readValue('x00280121') ?? pad;
  const low = Math.min(pad,padLimit);
  const high = Math.max(pad,padLimit);
  const mask = (1 << info.stored)-1;
  const sign = 1 << (info.stored-1);
  let minimum = Infinity;
  let maximum = -Infinity;
  for (let y=0;y<height;y++) {
    const sourceRow = Math.round(y*(info.height-1)/Math.max(height-1,1)) * info.width;
    for (let x=0;x<width;x++) {
      const source = sourceRow + Math.round(x*(info.width-1)/Math.max(width-1,1));
      const offset = layout.pixelOffset + source*layout.allocated/8;
      const bits = (layout.allocated === 8 ? buffer.getUint8(offset) : buffer.getUint16(offset,true)) & mask;
      const raw = layout.representation ? (bits ^ sign)-sign : bits;
      const value = raw >= low && raw <= high ? NaN : raw*layout.slope + layout.intercept;
      data[y*width+x] = value;
      if (Number.isFinite(value)) {
        minimum = Math.min(minimum,value);
        maximum = Math.max(maximum,value);
      }
    }
  }
  assert(Number.isFinite(minimum),'Das Bild enthält keine darstellbaren Grauwerte.');
  const range = Math.max(1,maximum-minimum);
  const center = layout.hasWindow ? layout.level : (minimum+maximum+(layout.fn === 'LINEAR' ? 1 : 0))/2;
  const window = layout.hasWindow ? layout.window : range + (layout.fn === 'LINEAR' ? 1 : 0);
  const aspect = info.width / info.height * layout.pixelAspect;
  return {data,width,height,center,window,inverted:layout.inverted,fn:layout.fn,minimum,maximum,range,aspect};
}

export function windowPixels(preview,center,window,inverted) {
  const output = new Uint8ClampedArray(preview.width*preview.height*4);
  for (let i=0;i<preview.data.length;i++) {
    const pixel = preview.data[i];
    let gray = 0;
    if (Number.isFinite(pixel)) {
      let level;
      if (preview.fn === 'SIGMOID') level = 1/(1+Math.exp(-4*(pixel-center)/window));
      else if (preview.fn === 'LINEAR_EXACT') level = (pixel-center)/window + 0.5;
      else level = window <= 1 ? Number(pixel > center-0.5) : (pixel-center+0.5)/(window-1) + 0.5;
      const normalized = Math.min(1,Math.max(0,level));
      gray = 255*(inverted ? 1-normalized : normalized);
    }
    const offset = i*4;
    output[offset] = output[offset+1] = output[offset+2] = gray;
    output[offset+3] = 255;
  }
  return output;
}
