// BEMA 120: four independent criteria and an optional second direction.
export const kfo120Points = [[1,3,5],[1,3],[1,2,3],[1,3,10]];
export function kfo120Assessment(score) {
  if (!score || typeof score !== 'object') return null;
  const values = kfo120Points.map((choices,index) => {
    const raw = score[String(index + 1)];
    if (raw === '' || raw === null || raw === undefined) return null;
    const number = Number(raw);
    return choices.includes(number) ? number : null;
  });
  if (values.some(value => value === null)) return null;
  const rawExtra = score.extra3;
  const extra = rawExtra === '' || rawExtra === null || rawExtra === undefined ? 0 : Number(rawExtra);
  if (![0,2,3].includes(extra) || extra === values[2]) return null;
  const points = values.reduce((sum,value) => sum + value,extra);
  return {points,grade:points <= 8 ? 'a' : points <= 10 ? 'b' : points <= 12 ? 'c' : 'd'};
}
