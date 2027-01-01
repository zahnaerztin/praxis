export const maxStlBytes = 64 * 1024 * 1024;
export const maxStlTriangles = 1_200_000;

const invalid = message => { throw new Error(message || 'Die Datei enthält keine gültige STL-Oberfläche.'); };
const scalar = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
const triplet = [scalar,scalar,scalar].map(part => '(' + part + ')').join('[ \\t]+');
const normalLine = new RegExp('^facet[ \\t]+normal[ \\t]+' + triplet + '$','i');
const vertexLine = new RegExp('^vertex[ \\t]+' + triplet + '$','i');
const binaryStride = 50;

function readBinary(bytes,view,count,submit) {
  const points = new Float64Array(9);
  for (let face=0;face<count;face++) {
    const offset = 84 + face*binaryStride;
    for (let axis=0;axis<3;axis++) {
      if (!Number.isFinite(view.getFloat32(offset+axis*4,true))) invalid('Die STL-Datei enthält ungültige Normalen.');
    }
    for (let index=0;index<9;index++) points[index] = view.getFloat32(offset+12+index*4,true);
    submit(points);
  }
}

function readAscii(bytes,submit) {
  let contents;
  try { contents = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { invalid(); }
  const points = new Float64Array(9);
  let index = 0, inside = false, solids = 0;
  // Iterate without constructing a separate array containing every line of a large scan.
  const lines = /[^\r\n]+/g;
  for (const match of contents.matchAll(lines)) {
    const line = match[0].trim();
    if (!line) continue;
    if (line.length > 4096) invalid('Die STL-Datei enthält eine ungewöhnlich lange Zeile.');
    if (!inside) {
      if (!/^solid(?:[ \t].*)?$/i.test(line)) invalid();
      inside = true;
      solids++;
    } else if (index === 0) {
      if (/^endsolid(?:[ \t].*)?$/i.test(line)) inside = false;
      else {
        const values = normalLine.exec(line);
        if (!values || values.slice(1).some(value => !Number.isFinite(Number(value)))) invalid();
        index++;
      }
    } else if (index === 1) {
      if (!/^outer[ \t]+loop$/i.test(line)) invalid();
      index++;
    } else if (index <= 4) {
      const values = vertexLine.exec(line);
      if (!values) invalid();
      for (let axis=0;axis<3;axis++) points[(index-2)*3+axis] = Math.fround(Number(values[axis+1]));
      index++;
    } else if (index === 5) {
      if (!/^endloop$/i.test(line)) invalid();
      index++;
    } else {
      if (!/^endfacet$/i.test(line)) invalid();
      submit(points);
      index = 0;
    }
  }
  if (inside || !solids) invalid('Die textbasierte STL-Datei ist unvollständig.');
}

export function readStl(input,{geometry=false}={}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (!bytes.length || bytes.length > maxStlBytes) invalid('Wählen Sie eine STL-Datei bis 64 MiB.');
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const binaryCount = bytes.length >= 84 ? view.getUint32(80,true) : 0;
  const binary = bytes.length >= 84 && 84 + binaryCount*binaryStride === bytes.length;
  if (binaryCount > maxStlTriangles && binary) invalid('Die STL-Datei enthält mehr als 1,2 Millionen Dreiecke.');
  let triangles = 0, degenerate = 0;
  const minimum = [Infinity,Infinity,Infinity];
  const maximum = [-Infinity,-Infinity,-Infinity];
  let positions = geometry ? new Float32Array((binary ? binaryCount : 1024)*9) : null;
  const append = points => {
    if (++triangles > maxStlTriangles) invalid('Die STL-Datei enthält mehr als 1,2 Millionen Dreiecke.');
    for (let index=0;index<9;index++) {
      const coordinate = points[index];
      if (!Number.isFinite(coordinate) || Math.abs(coordinate) > 1e9) invalid('Die STL-Datei enthält ungültige Koordinaten.');
    }
    const ax = points[3]-points[0], ay = points[4]-points[1], az = points[5]-points[2];
    const bx = points[6]-points[0], by = points[7]-points[1], bz = points[8]-points[2];
    if (ay*bz === az*by && az*bx === ax*bz && ax*by === ay*bx) {
      degenerate++;
      return;
    }
    for (let index=0;index<9;index++) {
      const axis = index%3;
      minimum[axis] = Math.min(minimum[axis],points[index]);
      maximum[axis] = Math.max(maximum[axis],points[index]);
    }
    if (!positions) return;
    const offset = (triangles-degenerate-1)*9;
    if (offset >= positions.length) {
      const grown = new Float32Array(Math.min(positions.length*2,maxStlTriangles*9));
      grown.set(positions);
      positions = grown;
    }
    positions.set(points,offset);
  };
  if (binary) readBinary(bytes,view,binaryCount,append);
  else readAscii(bytes,append);
  if (triangles === degenerate) invalid('Die STL-Datei enthält keine darstellbaren Dreiecke.');
  return {format:binary ? 'binary' : 'ascii',triangles,degenerate,minimum,maximum,
    ...(positions ? {positions:positions.subarray(0,(triangles-degenerate)*9)} : {})};
}
