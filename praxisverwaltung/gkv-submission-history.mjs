export const gkvSubmissionActions = ['send','receipt','query','reply','statement','correct','void'];
const gkvCorrectableActions = ['receipt','query','reply','statement'];

export function gkvSubmissionState(events) {
  const corrected = new Set(events.filter(event => event.data.action === 'correct').map(event => event.data.correctedEvent));
  const active = events.filter(event => !corrected.has(event.id) && event.data.action !== 'correct');
  const latestEffective = active.at(-1);
  if (latestEffective.data.action === 'void') return {openQueries:[],correctable:[],options:[],latestEffective};

  const pending = new Map();
  let lastQuery;
  for (const event of events) {
    if (event.data.action === 'query') {
      lastQuery = event.id;
      if (!corrected.has(event.id)) pending.set(event.id,event);
    }
    if (event.data.action === 'reply' && !corrected.has(event.id)) pending.delete(event.data.query ?? lastQuery);
  }
  const correctable = active.filter(event => gkvCorrectableActions.includes(event.data.action) &&
    (event.data.action !== 'query' || pending.has(event.id))).map(event => event.id);
  const hasReceipt = active.some(event => event.data.action === 'receipt');
  return {openQueries:[...pending.values()],correctable,latestEffective,
    options:[...(hasReceipt ? [] : ['receipt']),'query',...(pending.size ? ['reply'] : []),'statement',
      ...(correctable.length ? ['correct'] : []),'void']};
}
