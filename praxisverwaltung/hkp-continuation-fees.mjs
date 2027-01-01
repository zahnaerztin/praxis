import { check, decimal, field, one } from './domain.mjs';
import { bemaBridgeSpan,bemaPartialBases,bemaPartialDeferredBases,bemaPartialPercentOptions,requiresBemaMetalBaseTryIn,gozPartialBases } from './hkp-partial-codes.mjs';
const ancillary = new Set(['Labor','Material','Auslage']);

/**
 * Erstellt Daten für einen revisionssicher abzulegenden fachlichen Prüfstand.
 * `invoice` muss die vom Server aus der eigenen Patientenakte geladene,
 * unveränderliche Freigabefassung der Teilrechnung sein. Der Aufrufer prüft
 * zusätzlich aktuelle Fassung, Patienten- und Folge-HKP-Zuordnung, externe
 * Teilabrechnung und Kassenbewilligung. Diese Funktion erzeugt weder eine
 * Gebührenposition noch eine Forderung oder Abrechnungsfreigabe.
 *
 * Eingaben `fullAmount` und `remainingAmount` sind Eurobeträge; Ergebnisse
 * werden in Cent gespeichert. Für jede bereits berechnete Gebührenposition
 * ist genau ein Eintrag mit `sourceIndex` und fachlichem `reference` nötig.
 */
export function prepareContinuationFeeReview(invoice,input) {
  check(invoice && typeof invoice === 'object' && invoice.kind === 'invoice' && invoice.patient &&
    typeof invoice.id === 'string' && invoice.id && Number.isSafeInteger(invoice.version) && invoice.version > 0 &&
    invoice.data?.status === 'Freigegeben' && invoice.data.number && typeof invoice.data.hkpBilling?.plan === 'string' &&
    Number.isSafeInteger(invoice.data.hkpBilling.planVersion) && invoice.data.hkpBilling.planVersion > 0 &&
    typeof invoice.data.hkpBilling.partialReview?.id === 'string' &&
    Number.isSafeInteger(invoice.data.hkpBilling.partialReview.version) && invoice.data.hkpBilling.partialReview.version > 0 &&
    Array.isArray(invoice.data.items),
  'Eine festgeschriebene Teilrechnungsfassung aus der Patientenakte ist erforderlich.');
  check(input?.confirmed === true,'Bestätigen Sie den fachlichen Abgleich der Ausgangsleistungen und Resthonorare.');
  const original = invoice.data.items;
  const clinical = original.map((item,index) => ({item,index})).filter(({item}) => !ancillary.has(item.type));
  check(clinical.length && Array.isArray(input.positions) && input.positions.length === clinical.length,
    'Prüfen Sie jede ursprünglich berechnete Gebührenposition genau einmal.');
  const positionsByIndex = new Map();
  for (const value of input.positions) {
    check(value && Number.isInteger(value.sourceIndex) && !positionsByIndex.has(value.sourceIndex),
      'Die Zuordnung zur ursprünglichen Gebührenposition ist ungültig oder doppelt.');
    positionsByIndex.set(value.sourceIndex,value);
  }
  const positions = clinical.map(({item,index}) => {
    const value = positionsByIndex.get(index);
    check(value,'Für eine ursprünglich berechnete Gebührenposition fehlt die Prüfung.');
    check(Number.isSafeInteger(item.amount) && item.amount >= 0 && Number.isSafeInteger(item.quantity) && item.quantity > 0,
      'Die festgeschriebene Ausgangsposition ist unvollständig.');
    const completion = one(item.completion,['Vollständig','Teilleistung'],'Leistungsstand der Ausgangsposition');
    const fullAmount = decimal(value.fullAmount,'Geprüftes volles Honorar der Ausgangsposition',0,9999999999);
    const remainingAmount = decimal(value.remainingAmount,'Geprüftes Resthonorar',0,9999999999);
    const reference = field(value.reference,'Nachweis und fachlicher Prüfvermerk zur Ausgangsposition',2000,true);
    const previousAmount = item.amount;
    check(fullAmount >= previousAmount && remainingAmount <= fullAmount - previousAmount,
      'Das Resthonorar übersteigt den geprüften vollen Betrag abzüglich der bereits berechneten Leistung.');
    let previousPercent = 100;
    let scope = 'Gebührenposition';
    let metalBaseTryInConfirmed = false;
    if (completion === 'Vollständig') {
      check(fullAmount === previousAmount && remainingAmount === 0,
        'Für eine bereits vollständig abgerechnete Leistung ist kein Resthonorar anzusetzen.');
    } else {
      check(item.quantity === 100,'Für mehrere oder halbe Einheiten ist eine getrennte fachliche Prüfung erforderlich.');
      const code = String(item.code || '').toUpperCase();
      const basis = String(item.partialBasis || '').toUpperCase();
      if (item.type === 'BEMA' && code === '99A') {
        check(bemaPartialBases['99A'].includes(basis) && fullAmount === previousAmount && remainingAmount === 0,
          'Für die bereits berechnete anatomische Abformung nach BEMA 99a ist kein Resthonorar dieser Position anzusetzen.');
        previousPercent = null;
        scope = 'Anatomische Abformung nach BEMA 99a';
      } else if (item.type === 'GOZ') {
        check(Object.hasOwn(gozPartialBases,code) && gozPartialBases[code].bases.includes(basis) && /^[1-4][1-8]$/.test(item.tooth || ''),
          'Diese GOZ-Teilleistung benötigt eine zugeordnete Grundleistung und einen einzelnen Zahn.');
        previousPercent = gozPartialBases[code].percent;
      } else if (item.type === 'BEMA') {
        check(!bemaPartialDeferredBases[code]?.includes(basis),
          'BEMA 99c zu 98f benötigt eine gesonderte Prüfung der Interimsversorgung und der Abgrenzung zu 98g. Der Nachweis ist hier noch nicht strukturiert erfassbar.',409);
        check(Object.hasOwn(bemaPartialBases,code) && bemaPartialBases[code].includes(basis),
          'Diese BEMA-Teilleistung benötigt eine passende Grundleistung.');
        check(/^[1-4][1-8]$/.test(item.tooth || '') || (basis === '92' || basis === '93B') && bemaBridgeSpan(item.tooth) ||
          /^99[BC]$/.test(code) && /^(?:OK|UK)$/.test(item.tooth || ''),
          'Diese BEMA-Teilleistung benötigt eine eindeutige Region.');
        previousPercent = Number(one(String(value.previousPercent),['50','75'],'Geprüfter BEMA-Honorarstand'));
        check(bemaPartialPercentOptions(code,basis).includes(previousPercent),
          'Der geprüfte Honorarstand passt nicht zur BEMA-Teilleistung und ihrer Grundleistung.',409);
        if (requiresBemaMetalBaseTryIn(code,basis,previousPercent)) {
          check(value.metalBaseTryInConfirmed === true,
            'Bestätigen Sie die tatsächlich erfolgte Einprobe der Metallbasis für die 75-%-Teilbewertung.',409);
          metalBaseTryInConfirmed = true;
        }
      } else check(false,'Für diese Teilleistungsart ist eine gesonderte fachliche Prüfung erforderlich.');
      // Auf einen Cent begrenzte Abweichung erkennt fehlerhafte Zuordnungen,
      // ohne eine verbindliche kaufmännische Rundung für die Abrechnung zu setzen.
      if (previousPercent !== null) {
        check(Math.abs(previousAmount * 100 - fullAmount * previousPercent) <= 100,
          'Der abgerechnete Betrag passt nicht zum geprüften Honorarstand.');
        check(remainingAmount * 100 <= fullAmount * (100 - previousPercent),
          'Das Resthonorar überschreitet den geprüften verbleibenden Anteil.');
      }
    }
    return {sourceIndex:index,source:{type:item.type,code:item.code,partialBasis:item.partialBasis || '',
      tooth:item.tooth || '',date:item.date,quantity:item.quantity,fee:item.fee ?? null,factor:item.factor ?? null,
      description:item.description || '',amount:previousAmount,completion},
      fullAmount,previousAmount,previousPercent,remainingAmount,reference,feeScope:scope,
      ...(metalBaseTryInConfirmed ? {metalBaseTryInConfirmed:true} : {})};
  });
  return {format:'praxiszimmer.hkp-resthonorar-pruefung.v1',patient:invoice.patient,
    invoice:{id:invoice.id,version:invoice.version,number:invoice.data.number},
    plan:{id:invoice.data.hkpBilling.plan,version:invoice.data.hkpBilling.planVersion},
    review:{...invoice.data.hkpBilling.partialReview},positions,
    remainingTotal:positions.reduce((sum,item) => sum + item.remainingAmount,0),
    note:field(input.note,'Übergreifender fachlicher Prüfvermerk',4000,true)};
}
