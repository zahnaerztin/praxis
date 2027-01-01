import { randomUUID } from 'node:crypto';

const profiles = 'https://gematik.de/fhir/eeb/StructureDefinition/';
const scalar = (name,value) => '<' + name + ' value="' + value + '"/>';
const profile = name => '<meta>' + scalar('profile',name) + '</meta>';
const period = (name,from,until) => '<' + name + '>' + scalar('start',from) + scalar('end',until) + '</' + name + '>';
const id = (system,value) => '<identifier><system value="' + system + '"/><value value="' + value + '"/></identifier>';
const urn = name => 'https://fiktiv.praxis.invalid/fhir/' + name;
const entry = (resource,resourceId,content) => '<entry>' + scalar('fullUrl',urn(resource + '/' + resourceId)) +
  '<resource><' + resource + '>' + scalar('id',resourceId) + content + '</' + resource + '></resource></entry>';

export function eebFixture({bundle=randomUUID(),legacy=false,first='Ada',last='Beispiel',birth='1990-01-05',member='X000000001',
  ik='100000001',coverageStart,from='2026-04-01',until='2026-06-30',clearing='',beneficiary='Patient/example'}={}) {
  const header = profile(profiles + 'EEBBescheinigungHeader') +
    (!legacy ? '<extension url="' + profiles + 'versionEEB"><valueCode value="2.0"/></extension>' +
      '<extension url="' + profiles + 'servicePeriod">' + period('valuePeriod',from,until) + '</extension>' : '') +
    (clearing ? '<extension url="' + profiles + 'KVNRinClearing">' + scalar('valueDate',clearing) + '</extension>' : '') +
    '<eventCoding><system value="https://gematik.de/fhir/directory/CodeSystem/OrganizationProfessionOID"/>' +
    '<code value="1.2.276.0.76.4.50"/></eventCoding><source>' + scalar('endpoint',urn('source')) + '</source>' +
    '<focus>' + scalar('reference','Patient/example') + '</focus><focus>' + scalar('reference','Coverage/example') + '</focus>';
  const patient = profile(legacy ? 'https://fhir.kbv.de/StructureDefinition/KBV_PR_FOR_Patient|1.2' : profiles + 'EEBPatient') +
    (member ? id('http://fhir.de/sid/gkv/kvid-10',member) : '') +
    '<name><use value="official"/>' + scalar('family',last) + scalar('given',first) + '</name>' + scalar('birthDate',birth);
  const payor = code => '<payor>' + id('http://fhir.de/sid/arge-ik/iknr',code) + scalar('display','Fiktive Krankenkasse') + '</payor>';
  const coverage = profile(profiles + (legacy ? 'EEBCoverageEgkNoAddressLine' : 'EEBCoverageVSDM')) +
    '<status value="active"/><type><coding><system value="http://fhir.de/CodeSystem/versicherungsart-de-basis"/>' +
    '<code value="GKV"/></coding></type><beneficiary>' + scalar('reference',beneficiary) +
    '</beneficiary>' + period('period',coverageStart || (legacy ? from : '1900-01-01'),until) +
    payor(ik) + (legacy ? '' : payor('100000007'));
  return '<?xml version="1.0" encoding="UTF-8"?><Bundle xmlns="http://hl7.org/fhir">' +
    profile(profiles + 'EEBBescheinigungBundle') + id('urn:ietf:rfc:3986','urn:uuid:' + bundle) +
    '<type value="message"/>' + scalar('timestamp',from + 'T09:00:00+02:00') +
    entry('MessageHeader','example',header) + entry('Patient','example',patient) + entry('Coverage','example',coverage) + '</Bundle>';
}
