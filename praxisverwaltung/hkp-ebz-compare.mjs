// Only fields transmitted in ZER belong in this comparison. GOZ line amounts
// are used in patient documents; the EBZ contains the overall GOZ honorarium.
export function hkpEbzContent(hkp) {
  const {codes = [],upperAge = null,lowerAge = null} = hkp.additionalDetails || {};
  return JSON.stringify([
    hkp.teeth,hkp.findings,hkp.bema,
    hkp.goz.map(({amount,...item}) => item),
    hkp.remarks,hkp.remarkCodes,hkp.hBema,hkp.hGoz,hkp.materials,hkp.total,
    hkp.planType,hkp.labLocation,hkp.bonus,hkp.hardship,
    {codes,upperAge,lowerAge},Boolean(hkp.directBilling || hkp.care === 'Andersartige Versorgung'),
  ]);
}
