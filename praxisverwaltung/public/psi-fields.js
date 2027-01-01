export const psiSextants = [
  {id:'S1',label:'Oberkiefer rechts',teeth:['17','16','15','14'],indexTooth:'16',alternatives:['15','17']},
  {id:'S2',label:'Oberkiefer vorne',teeth:['13','12','11','21','22','23'],indexTooth:'11',alternatives:['12','21']},
  {id:'S3',label:'Oberkiefer links',teeth:['24','25','26','27'],indexTooth:'26',alternatives:['25','27']},
  {id:'S4',label:'Unterkiefer links',teeth:['34','35','36','37'],indexTooth:'36',alternatives:['35','37']},
  {id:'S5',label:'Unterkiefer vorne',teeth:['33','32','31','41','42','43'],indexTooth:'31',alternatives:['32','41']},
  {id:'S6',label:'Unterkiefer rechts',teeth:['47','46','45','44'],indexTooth:'46',alternatives:['45','47']},
];
export const psiCodes = [
  ['0','Flache Sondierung ohne Blutung oder auffällige Ablagerungen und Ränder'],
  ['1','Flache Sondierung mit Blutung'],
  ['2','Flache Sondierung mit Zahnstein oder auffälligen Restaurationsrändern'],
  ['3','Sondierung im markierten Bereich der PSI-Sonde'],
  ['4','Sondierung über dem markierten Bereich der PSI-Sonde'],
  ['X','Sextant mit weniger als zwei Zähnen'],
  ['NE','Nicht erhoben'],
];

export function psiMethod(birth,date) {
  const age = Number(date.slice(0,4)) - Number(birth.slice(0,4)) - Number(date.slice(5) < birth.slice(5));
  return age < 18 ? 'Indexzähne' : 'Sextanten';
}

export function psiBefore(older,newer) {
  return older.date < newer.date || (older.date === newer.date && Boolean(older.examinationTime) &&
    Boolean(newer.examinationTime) && older.examinationTime < newer.examinationTime);
}

export function psiPrevious(rows,current) {
  const ambiguousSameDay = rows.some(row => row !== current && (!row.id || row.id !== current.id) &&
    row.data.date === current.data.date && !psiBefore(row.data,current.data) && !psiBefore(current.data,row.data));
  if (ambiguousSameDay) return null;
  const eligible = rows.filter(row => psiBefore(row.data,current.data));
  return eligible.find(candidate => eligible.every(other => other === candidate || psiBefore(other.data,candidate.data))) || null;
}
