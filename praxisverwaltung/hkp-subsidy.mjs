import editions from './hkp-subsidy-rates.json' with { type:'json' };
import { check, day, one } from './domain.mjs';

const findingNumbers = new Set(Object.values(editions).flatMap(edition => Object.keys(edition.amounts)));
export const isHkpSubsidyFinding = number => findingNumbers.has(number);
export const hkpSubsidyRateChoices = Object.freeze([...new Set(Object.values(editions).flatMap(edition => edition.rates))].sort((a,b) => a - b));
export const hkpSubsidyRateEditions = Object.entries(editions).map(([year,edition]) =>
  ({year:Number(year),rates:edition.rates.map(String),provisional:edition.provisional}));

function approvalEdition(approvalDate) {
  const date = day(approvalDate,'Voraussichtliches Bewilligungsdatum');
  const year = Number(date.slice(0,4));
  const edition = editions[year];
  check(edition,'Für das voraussichtliche Bewilligungsjahr liegen keine geprüften Festzuschusswerte vor.');
  return {date,year,edition};
}

export function hkpManualSubsidyRate(approvalDate,rate) {
  const {date,edition} = approvalEdition(approvalDate);
  const selectedRate = Number(one(rate,edition.rates.map(String),'Festzuschusssatz für das voraussichtliche Bewilligungsjahr'));
  return {approvalDate:date,rate:selectedRate,provisional:edition.provisional};
}

// Referenzwerte, keine Prüfung der Befunde, Kombinierbarkeit oder des Leistungsanspruchs.
// Je Zeile: ohne Bonus, Bonus 1, Bonus 2 und 100 %; Beträge in Cent.
export function estimateHkpSubsidy({approvalDate,planDate,findings,bonus,hardship}) {
  const {date,year,edition} = approvalEdition(approvalDate);
  check(!planDate || date >= day(planDate,'Plandatum'),'Das voraussichtliche Bewilligungsdatum liegt vor dem Heil- und Kostenplan.');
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
