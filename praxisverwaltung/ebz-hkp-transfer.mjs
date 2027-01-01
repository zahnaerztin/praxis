import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {check,day,field,one} from './domain.mjs';
import {buildTestApplication} from './ebz.mjs';
import {readEbzHkpTransferApplication} from './ebz-reply.mjs';

const xmlEscape = value => String(value).replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
function renderZer({name,value}) {
  const content = Array.isArray(value) ? value.map(renderZer).join('') : xmlEscape(value);
  return '<zer:' + name + '>' + content + '</zer:' + name + '>';
}
const zer = (name,value) => ({name,value});
const compactDate = date => date.replaceAll('-','');
const insuredTypes = ['0','1','3','5'];
const personGroups = ['00','04','06','07','08','09'];

export const hkpTransferXmlDigest = xml => createHash('sha256').update(xml,'utf8').digest('hex');

function transferParties(source,review,input) {
  const {Krankenkasse,Krankenversichertennummer,Ersatznummer,Karteneinlesedatum,...identity} = source.parties.insured;
  const enteredNumber = field(input.insuredNumber,'Fiktive Krankenversichertennummer',10);
  const insuredNumber = Krankenversichertennummer || enteredNumber;
  check(/^[A-Z]\d{9}$/.test(insuredNumber || ''),'Für die neue Kasse ist eine fiktive Krankenversichertennummer erforderlich.');
  check(!enteredNumber || enteredNumber === insuredNumber,'Die fiktive Krankenversichertennummer weicht vom Bezugsantrag ab.');
  const cardReadDate = day(input.cardReadDate,'Einlesedatum des neuen Anspruchsnachweises',false);
  check(!cardReadDate || (cardReadDate >= review.newCoverageStart && cardReadDate <= review.submissionDate),
    'Das Einlesedatum muss zwischen dem neuen Leistungsbeginn und dem Test-Erstellungsdatum liegen.');
  return {payerId:review.payerId,provider:source.parties.provider,insured:{
    Krankenkasse:review.payerName,Krankenversichertennummer:insuredNumber,...identity,
    Versichertenart:one(input.insuredType,insuredTypes,'Versichertenart'),
    Besondere_Personengruppe:one(input.personGroup,personGroups,'Besondere Personengruppe'),
    Karteneinlesedatum:compactDate(cardReadDate),
  }};
}

export function hkpTransferArtifactMatches(source,review,artifact,input) {
  const expected = transferParties(source,review,input).insured;
  const actual = artifact.parties.insured;
  return Object.entries(expected).every(([name,value]) => value === (actual[name] || ''));
}

export function buildEbzHkpTransferArtifact({source,review,input,now}) {
  check(source.change === '0' && source.parties.payerId !== review.payerId &&
    source.orderNumber === review.original_order_number,'Der Bezugsantrag passt nicht zur fiktiven Kassenwechselprüfung.',409);
  const parties = transferParties(source,review,input);
  const [type,...clinical] = source.clinical;
  return buildTestApplication({type:'ZER',issued:source.issued,input:review,parties,now,render:orderNumber => [
    zer('Verarbeitungskennzeichen','10'),zer('Antragsnummer',orderNumber),zer('Ausstellungsdatum',compactDate(source.issued)),
    type,zer('Krankenkassenwechsel_Behandlerwechsel','3'),...clinical,zer('Krankenkassenwechsel',[
      zer('Antragsnummer_vorherige_Krankenkasse',source.orderNumber),zer('IK_vorherige_Krankenkasse',source.parties.payerId),
    ]),
  ].map(renderZer)});
}

export function verifyEbzHkpTransferArtifact(source,review,artifact) {
  const parsed = readEbzHkpTransferApplication(artifact.xml);
  const {Krankenversichertennummer:insuredNumber,Versichertenart:insuredType,Besondere_Personengruppe:personGroup,
    Karteneinlesedatum:card} = parsed.parties.insured;
  const cardReadDate = card ? card.slice(0,4) + '-' + card.slice(4,6) + '-' + card.slice(6) : '';
  const expected = transferParties(source,review,{insuredNumber,insuredType,personGroup,cardReadDate});
  if (!card) delete expected.insured.Karteneinlesedatum;
  const schema = review.submissionDate >= '2027-01-01' ? '3.0.0' : '2.1.0';
  check(source.change === '0' && source.orderNumber === review.original_order_number &&
    source.payerId !== parsed.payerId && parsed.orderNumber === artifact.orderNumber && parsed.orderNumber !== source.orderNumber &&
    parsed.processing === '10' && parsed.change === '3' && parsed.date === review.submissionDate && parsed.issued === source.issued &&
    parsed.schema === schema && parsed.schema === artifact.schemaVersion &&
    artifact.filename === 'TEBZ0_' + parsed.orderNumber + '_' + compactDate(parsed.date) + parsed.time.replaceAll(':','') + '.xml' &&
    parsed.previous?.Antragsnummer_vorherige_Krankenkasse === source.orderNumber &&
    parsed.previous?.IK_vorherige_Krankenkasse === source.payerId &&
    isDeepStrictEqual(expected,parsed.parties) && isDeepStrictEqual(source.clinical,parsed.clinical),
  'Der ZER-Kassenwechsel-Testantrag passt nicht zur gespeicherten Prüfung und zum genehmigten Bezugsantrag.');
  return parsed;
}
