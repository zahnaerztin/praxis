import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEbzTestHkp,buildEbzTestHkpExtension,hkpFirstIssueDate,prepareHkp} from '../ebz.mjs';
import {buildEbzHkpTransferArtifact,verifyEbzHkpTransferArtifact} from '../ebz-hkp-transfer.mjs';
import {hkpEbzAmendmentReview,hkpEbzContent} from '../hkp-ebz-compare.mjs';
import {readEbzHkpParties,readEbzHkpTransferApplication} from '../ebz-reply.mjs';

const person={details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice={street:'Musterweg 1',email:''};
const data={title:'Fiktiver HKP',date:'2026-12-01',body:'Versorgung',subsidy:'750',care:'Gleichartige Versorgung',
  standard:'Regelversorgung',planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'KM'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],
  goz:[{number:'2200',count:'1',regions:'16',title:'Krone'}],hBema:'500',hGoz:'400',materials:'850'};
const input={synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00'};

test('ZER amendment comparison ignores ordering while retaining clinical, regional and quantity changes',()=>{
  const previous = prepareHkp({...data,teeth:[...data.teeth,{tooth:'17',finding:'f',standard:'B',therapy:'BM'}],
    findings:[{number:'1.1',regions:'16,17',count:'2'},{number:'1.3',regions:'16',count:'1'}]}).hkp;
  const reordered = {...previous,teeth:[...previous.teeth].reverse(),findings:[...previous.findings].reverse()
    .map(row => ({...row,regions:[...row.regions].reverse()}))};
  assert.equal(hkpEbzContent(reordered),hkpEbzContent(previous));
  assert.deepEqual(hkpEbzAmendmentReview(previous,reordered),
    {teeth:[],removedFindings:[],addedFindings:[],notesChanged:false,observation:'unchanged'});
  const changed = {...reordered,teeth:reordered.teeth.map(row => row.tooth === '16' ? {...row,finding:'k'} : row),
    findings:reordered.findings.map(row => row.number === '1.1' ? {...row,regions:['17'],count:'1'} : row)};
  const review = hkpEbzAmendmentReview(previous,changed);
  assert.equal(review.observation,'changed');
  assert.deepEqual(review.teeth,[{tooth:'16',before:{finding:'ww',standard:'K',therapy:'KM'},after:{finding:'k',standard:'K',therapy:'KM'}}]);
  assert.deepEqual(review.removedFindings,[{number:'1.1',regions:['16','17'],count:'2'}]);
  assert.deepEqual(review.addedFindings,[{number:'1.1',regions:['17'],count:'1'}]);
  assert.equal(hkpEbzAmendmentReview(previous,{...previous,materials:99000}).observation,'unchanged');
  assert.equal(hkpEbzAmendmentReview(previous,{...previous,remarks:'Geänderter Freitextbefund'}).observation,'review');
  const duplicated = {...previous,findings:[...previous.findings,previous.findings[0]]};
  assert.deepEqual(hkpEbzAmendmentReview(previous,duplicated).addedFindings,[previous.findings[0]]);
});

test('ZER transfer XML preserves the original issue date, clinical fields and subsidy key in both official schemas',async t=>{
  const schemaRoot=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory=schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-zer-transfer-')) : null;
  if (directory) t.after(()=>rm(directory,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  const previous=buildEbzTestHkp({plan:{data:prepareHkp({...data,remarks:'Kontrolle & Nachsorge'})},patient:person,practice,
    input:{...input,submissionDate:'2026-12-02',cardDate:'2026-12-02',replacementNumber:'123456789'}});
  const source=readEbzHkpTransferApplication(previous.xml);
  const base={original_order_number:source.orderNumber,payerName:'Testkasse & Partner',payerId:'100000002',
    newCoverageStart:'2026-12-10'};
  const newInsured={insuredType:'3',personGroup:'00',insuredNumber:'X000000001'};
  assert.throws(()=>buildEbzHkpTransferArtifact({source,review:{...base,submissionDate:'2026-12-11'},
    input:{...newInsured,insuredNumber:''}}),/Krankenversichertennummer erforderlich/);
  for (const [schemaVersion,submissionDate] of [['2.1.0','2026-12-11'],['3.0.0','2027-01-02']]) {
    const review={...base,submissionDate};
    const artifact=buildEbzHkpTransferArtifact({source,review,input:newInsured,now:new Date(submissionDate+'T09:00:00Z')});
    assert.equal(artifact.schema,schemaVersion);
    const parsed=verifyEbzHkpTransferArtifact(source,review,{...artifact,schemaVersion});
    assert.equal(parsed.parties.insured.Ersatznummer,undefined);
    assert.equal(parsed.parties.insured.Karteneinlesedatum,undefined);
    assert.equal(parsed.parties.insured.Krankenkasse,base.payerName);
    assert.equal(parsed.parties.insured.Krankenversichertennummer,newInsured.insuredNumber);
    assert.equal(parsed.processing,'10');
    assert.equal(parsed.issued,'2026-12-01');
    assert.equal(parsed.orderNumber.slice(9,13),'2612');
    assert.match(artifact.xml,/<zer:Zuschusshoehe>0<\/zer:Zuschusshoehe>/);
    assert.throws(()=>verifyEbzHkpTransferArtifact(source,review,{...artifact,schemaVersion,
      xml:artifact.xml.replace('Kontrolle &amp; Nachsorge','Andere Behandlung')}),/passt nicht/);
    assert.throws(()=>verifyEbzHkpTransferArtifact(source,review,{...artifact,schemaVersion,
      xml:artifact.xml.replace('</zer:Herstellungsort>','</zer:Herstellungsort><zer:Unerwartet>0</zer:Unerwartet>')}));
    if (directory) {
      const file=join(directory,schemaVersion+'.xml');
      await writeFile(file,artifact.xml);
      const validate=spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schemaVersion),file],
        {encoding:'utf8',timeout:15000});
      assert.ifError(validate.error);
      assert.equal(validate.status,0,validate.stderr + validate.stdout);
    }
  }
});

test('ZER test corrections bind the approved original and validate under both official schemas',async t=>{
  const schemaRoot=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory=schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-zer-change-')) : null;
  if (directory) t.after(()=>rm(directory,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  const plan={data:prepareHkp(data)};
  const first=buildEbzTestHkp({plan,patient:person,practice,input:{...input,submissionDate:'2026-12-02'}});
  const original={orderNumber:first.orderNumber,issued:'2026-12-01',firstIssued:'2026-12-01',approved:'2026-12-03',parties:readEbzHkpParties(first.xml)};
  const updated={data:prepareHkp({...data,date:'2026-12-04',materials:'900',
    additionalDetails:{codes:['08','01','09'],upperAge:'15',lowerAge:'9'}})};
  for (const [schema,day] of [['2.1.0','2026-12-05'],['3.0.0','2027-01-02']]) {
    const changed=buildEbzTestHkp({plan:updated,patient:person,practice,input:{...input,submissionDate:day},original});
    assert.notEqual(changed.orderNumber,first.orderNumber);
    assert.match(changed.xml,/<zer:Verarbeitungskennzeichen>21<\/zer:Verarbeitungskennzeichen>/);
    assert.ok(changed.xml.includes('<zer:Antragsnummer_urspruenglicher_Behandlungsplan>'+first.orderNumber));
    assert.match(changed.xml,/<zer:Weitere_Angaben><zer:Angabe>01<\/zer:Angabe><zer:Angabe>08<\/zer:Angabe><zer:Angabe>09<\/zer:Angabe><zer:Alter_OK>15<\/zer:Alter_OK><zer:Alter_UK>9<\/zer:Alter_UK><\/zer:Weitere_Angaben>/);
    assert.deepEqual(readEbzHkpParties(changed.xml),original.parties);
    if (directory) {
      const file=join(directory,schema+'.xml');
      await writeFile(file,changed.xml);
      const validate=spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],
        {encoding:'utf8',timeout:15000});
      assert.ifError(validate.error);
      assert.equal(validate.status,0,validate.stderr + validate.stdout);
    }
  }
  assert.throws(()=>buildEbzTestHkp({plan:{data:prepareHkp({...data,date:'2026-12-02'})},patient:person,practice,input,original}),/Genehmigung/);
  assert.throws(()=>buildEbzTestHkp({plan:updated,patient:{details:{...person.details,member:'X000000002'}},practice,input,original}),/versicherte Person/);
  assert.throws(()=>buildEbzTestHkp({plan:updated,patient:person,practice,input:{...input,synthetic:false},original}),/fiktiver Daten/);
});

test('ZER corrections preserve the first issue date across multiple amendments',()=>{
  const first=buildEbzTestHkp({plan:{data:prepareHkp(data)},patient:person,practice,input:{...input,submissionDate:'2026-12-02'}});
  const original={orderNumber:first.orderNumber,issued:'2026-12-01',firstIssued:'2026-12-01',approved:'2026-12-03',parties:readEbzHkpParties(first.xml)};
  const changed=buildEbzTestHkp({plan:{data:prepareHkp({...data,date:'2027-01-02',materials:'900'})},patient:person,practice,
    input:{...input,submissionDate:'2027-01-02'},original});
  assert.match(changed.xml,/<zer:Zuschusshoehe>0<\/zer:Zuschusshoehe>/);
  const entries = {
    second:{id:'first',plan:'plan',issued:'2026-12-01'},
    third:{id:'second',plan:'plan',issued:'2027-01-02'},
  };
  const firstIssued=hkpFirstIssueDate({id:'third',plan:'plan',issued:'2027-01-04'},id=>entries[id]);
  assert.equal(firstIssued,'2026-12-01');
  const next=buildEbzTestHkp({plan:{data:prepareHkp({...data,date:'2027-01-06',materials:'950'})},patient:person,practice,
    input:{...input,submissionDate:'2027-01-06'},original:{orderNumber:changed.orderNumber,issued:'2027-01-02',
      firstIssued,approved:'2027-01-05',parties:readEbzHkpParties(changed.xml)}});
  assert.match(next.xml,/<zer:Zuschusshoehe>0<\/zer:Zuschusshoehe>/);
  const newPlan=buildEbzTestHkp({plan:{data:prepareHkp({...data,date:'2027-01-02'})},patient:person,practice,
    input:{...input,submissionDate:'2027-01-02'}});
  assert.match(newPlan.xml,/<zer:Zuschusshoehe>4<\/zer:Zuschusshoehe>/);
  assert.throws(()=>hkpFirstIssueDate({id:'first',plan:'plan',issued:'2026-12-01'},()=>({id:'first',plan:'plan',issued:'2026-12-01'})),/ungültig/);
});

test('the first MIT 7 test notice must be created within the initial approval period',()=>{
  const plan = {data:prepareHkp({...data,date:'2027-01-30'})};
  const reference = buildEbzTestHkp({plan,patient:person,practice,input:{...input,submissionDate:'2027-01-30'}});
  const original = {orderNumber:reference.orderNumber,issued:'2027-01-30',approved:'2027-01-31',
    parties:readEbzHkpParties(reference.xml)};
  const notice = {synthetic:true,unchanged:true,issueDate:'2027-07-31',submissionDate:'2027-07-31'};
  const initial = buildEbzTestHkpExtension({original,input:notice});
  assert.match(initial.xml,/<mit:Art_der_Mitteilung>7<\/mit:Art_der_Mitteilung>/);
  assert.throws(() => buildEbzTestHkpExtension({original,input:{...notice,submissionDate:'2027-08-01'}}),/Bewilligungsfrist/);
  const correction = buildEbzTestHkpExtension({original,previous:{issued:notice.issueDate,orderNumber:initial.orderNumber},
    input:{...notice,issueDate:'2027-08-01',submissionDate:'2027-08-01'}});
  assert.match(correction.xml,/<mit:Verarbeitungskennzeichen>21<\/mit:Verarbeitungskennzeichen>/);
});
