export const dicomIdentityKey = value => String(value || '').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('de-DE');

export function dicomSeriesIssue(images,expectedBirth) {
  const first = images[0]?.info;
  if (!first || images.some(({info}) => info.study !== first.study || info.series !== first.series))
    return 'Wählen Sie Aufnahmen einer einzigen DICOM-Studie und Serie.';
  if (new Set(images.map(({info}) => info.uid)).size !== images.length)
    return 'Eine DICOM-Bildkennung ist in der Auswahl mehrfach enthalten.';
  if (images.some(({identity}) => identity.birth && identity.birth !== expectedBirth))
    return 'Mindestens ein DICOM-Geburtsdatum weicht von dieser Akte ab.';
  if (images.some(({identity}) => !identity.number && !identity.name && !identity.birth))
    return 'Mindestens eine Datei besitzt keine lesbaren Angaben zur Patientenidentität.';
  for (const key of ['number','issuer','name']) {
    if (new Set(images.map(({identity}) => dicomIdentityKey(identity[key])).filter(Boolean)).size > 1)
      return 'Die DICOM-Köpfe enthalten unterschiedliche Angaben zur Patientenidentität.';
  }
  return '';
}

const dot = (a,b) => a.reduce((sum,value,index) => sum + value*b[index],0);
const nearlyEqual = (a,b,tolerance) => a.every((value,index) => Math.abs(value-b[index]) <= tolerance);

export function orderedDicomStack(images) {
  if (images.length < 2 || images.some(({dicom}) => !dicom.stackPreview || !dicom.geometry)) return null;
  const first = images[0].dicom;
  const [x,y,z,u,v,w] = first.geometry.orientation;
  const row = [x,y,z], column = [u,v,w];
  if (Math.abs(dot(row,row)-1) > 0.001 || Math.abs(dot(column,column)-1) > 0.001 || Math.abs(dot(row,column)) > 0.001) return null;
  if (images.some(({dicom}) => dicom.study !== first.study || dicom.series !== first.series || dicom.geometry.frame !== first.geometry.frame ||
    dicom.width !== first.width || dicom.height !== first.height ||
    !nearlyEqual(dicom.geometry.orientation,first.geometry.orientation,0.001) ||
    !nearlyEqual(dicom.geometry.spacing,first.geometry.spacing,0.001))) return null;
  const normal = [y*w-z*v,z*u-x*w,x*v-y*u];
  const projected = images.map(image => ({image,position:dot(image.dicom.geometry.position,normal)})).sort((a,b) => a.position-b.position);
  if (projected.some((entry,index) => index > 0 && entry.position-projected[index-1].position < 0.001)) return null;
  return projected.map(entry => entry.image);
}
