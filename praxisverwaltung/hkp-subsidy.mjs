import editions from './hkp-subsidy-rates.json' with { type:'json' };
import { check, day, one } from './domain.mjs';

const findingNumbers = new Set(Object.values(editions).flatMap(edition => Object.keys(edition.amounts)));
export const isHkpSubsidyFinding = number => findingNumbers.has(number);
export const hkpSubsidyRateChoices = Object.freeze([...new Set(Object.values(editions).flatMap(edition => edition.rates))].sort((a,b) => a - b));

// Referenzwerte, keine Prüfung der Befunde, Kombinierbarkeit oder des Leistungsanspruchs.
// Je Zeile: ohne Bonus, Bonus 1, Bonus 2 und 100 %; Beträge in Cent.
export function estimateHkpSubsidy({approvalDate, findings, bonus, hardship}) {
  const date = day(approvalDate,'Voraussichtliches Bewilligungsdatum');
  const year = Number(date.slice(0,4));
  const edition = editions[year];
  check(edition,'Für das voraussichtliche Bewilligungsjahr liegen keine geprüften Festzuschusswerte vor.');
  one(bonus,['0','1','2'],'Bonusnachweis');
  check(typeof hardship === 'boolean','Härtefallangabe ist ungültig.');
  check(Array.isArray(findings) && findings.length > 0 && findings.length <= 99,'Bitte einen bis 99 Festzuschussbefunde angeben.');
  const column = hardship ? 3 : Number(bonus);
  const lines = findings.map(row => {
    check(row && typeof row === 'object' && !Array.isArray(row),'Festzuschussbefund ist ungültig.');
    const values = Object.hasOwn(edition.amounts,row.number) ? edition.amounts[row.number] : null;
    check(values,'Für den angegebenen Befund liegen keine Festzuschusswerte vor.');
    const rawCount = String(row.count ?? '');
    check(/^(?:[1-9][0-9]?)$/.test(rawCount),'Anzahl des Festzuschussbefunds ist ungültig.');
    const count = Number(rawCount);
    const unitAmount = values[column];
    return {number:row.number,count,unitAmount,amount:unitAmount * count};
  });
  return {amount:lines.reduce((sum,row) => sum + row.amount,0),year,rate:edition.rates[column],
    provisional:edition.provisional,source:edition.source,lines};
}
