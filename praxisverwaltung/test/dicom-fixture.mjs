const implicitSyntax = '1.2.840.10008.1.2';
const explicitSyntax = implicitSyntax + '.1';
export const dicomFixtureUid = '2.25.640000000000000000000000001';
const classUid = '1.2.840.10008.5.1.4.1.1.1.3';

function element(group,key,vr,value,implicit=false,undefinedLength=false) {
  const wide = implicit || ['OB','OW','SQ','UN','UT'].includes(vr);
  const header = Buffer.alloc(implicit || !wide ? 8 : 12);
  header.writeUInt16LE(group,0);
  header.writeUInt16LE(key,2);
  if (!implicit) header.write(vr,4,'ascii');
  if (implicit || wide) header.writeUInt32LE(undefinedLength ? 0xFFFFFFFF : value.length,implicit ? 4 : 8);
  else header.writeUInt16LE(value.length,6);
  return Buffer.concat([header,value]);
}

function padded(value,vr) {
  const bytes = Buffer.from(value,'ascii');
  return bytes.length%2 ? Buffer.concat([bytes,Buffer.from([vr === 'UI' ? 0 : 32])]) : bytes;
}

function ushort(value) {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16LE(value);
  return bytes;
}

export function fixtureDicom({uid=dicomFixtureUid,syntax=explicitSyntax,patientName='Beispiel^Ada',birth='19900105',
  acquisition='20250103',width=256,height=192,photo='MONOCHROME2',sampleBias=0,frames=1,compressed=false,
  sopClass=classUid,series='2.25.640000000000000000000000011',instance,position,orientation=[1,0,0,0,1,0],
  spacing=position ? '0.3\\0.4' : '',imagerSpacing='',scannedSpacing='',pixelRatio=''}={}) {
  const header = Buffer.alloc(132);
  header.write('DICM',128);
  const meta = Buffer.concat([
    element(2,1,'OB',Buffer.from([0,1])),
    element(2,2,'UI',padded(sopClass,'UI')),
    element(2,3,'UI',padded(uid,'UI')),
    element(2,0x10,'UI',padded(syntax,'UI')),
    element(2,0x12,'UI',padded('2.25.640000000000000000000000007','UI')),
  ]);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(meta.length);
  const implicit = syntax === implicitSyntax;
  const tag = (group,key,vr,value) => element(group,key,vr,typeof value === 'string' ? padded(value,vr) : value,implicit);
  const pixels = Buffer.alloc(width*height*frames*2);
  for (let y=0;y<height*frames;y++) for (let x=0;x<width;x++) {
    const level = Math.round(x/Math.max(1,width-1)*4095);
    pixels.writeUInt16LE(Math.min(4095,Math.max(0,level+sampleBias)),(y*width+x)*2);
  }
  const image = compressed ? Buffer.from('feff00e000000000feff00e004000000ffd8ffd9feffdde000000000','hex') : pixels;
  return Buffer.concat([header,element(2,0,'UL',length),meta,
    tag(8,0x16,'UI',sopClass),tag(8,0x18,'UI',uid),tag(8,0x22,'DA',acquisition),tag(8,0x60,'CS',position ? 'CT' : 'IO'),
    tag(0x10,0x10,'PN',patientName),tag(0x10,0x20,'LO','FIKTIVE-QUELLE-77'),tag(0x10,0x30,'DA',birth),
    ...(imagerSpacing ? [tag(0x18,0x1164,'DS',imagerSpacing)] : []),
    ...(scannedSpacing ? [tag(0x18,0x2010,'DS',scannedSpacing)] : []),
    tag(0x20,0x0d,'UI','2.25.640000000000000000000000010'),tag(0x20,0x0e,'UI',series),
    ...(instance === undefined ? [] : [tag(0x20,0x13,'IS',String(instance))]),
    ...(position ? [tag(0x20,0x32,'DS',position.join('\\')),tag(0x20,0x37,'DS',orientation.join('\\')),
      tag(0x20,0x52,'UI','2.25.640000000000000000000000104')] : []),
    tag(0x28,2,'US',ushort(1)),tag(0x28,4,'CS',photo),...(frames > 1 ? [tag(0x28,8,'IS',String(frames))] : []),
    tag(0x28,0x10,'US',ushort(height)),tag(0x28,0x11,'US',ushort(width)),
    ...(spacing ? [tag(0x28,0x30,'DS',spacing)] : []),...(pixelRatio ? [tag(0x28,0x34,'IS',pixelRatio)] : []),
    tag(0x28,0x100,'US',ushort(16)),
    tag(0x28,0x101,'US',ushort(12)),tag(0x28,0x102,'US',ushort(11)),tag(0x28,0x103,'US',ushort(0)),
    tag(0x28,0x1050,'DS','2048'),tag(0x28,0x1051,'DS','4096'),
    element(0x7fe0,0x10,compressed ? 'OB' : 'OW',image,implicit,compressed),
  ]);
}
