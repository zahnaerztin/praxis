import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEbzTestHkp,prepareHkp} from '../ebz.mjs';
import {readEbzHkpParties} from '../ebz-reply.mjs';

const person={details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice={street:'Musterweg 1',email:''};
const data={title:'Fiktiver HKP',date:'2026-12-01',body:'Versorgung',subsidy:'750',care:'Gleichartige Versorgung',
  standard:'Regelversorgung',planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'KM'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],
  goz:[{number:'2200',count:'1',regions:'16',title:'Krone'}],hBema:'500',hGoz:'400',materials:'850'};
const input={synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00'};

test('ZER test corrections bind the approved original and validate under both official schemas',async t=>{
  const schemaRoot=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory=schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-zer-change-')) : null;
  if (directory) t.after(()=>rm(directory,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  const plan={data:prepareHkp(data)};
  const first=buildEbzTestHkp({plan,patient:person,practice,input:{...input,submissionDate:'2026-12-02'}});
  const original={orderNumber:first.orderNumber,issued:'2026-12-01',approved:'2026-12-03',parties:readEbzHkpParties(first.xml)};
  const updated={data:prepareHkp({...data,date:'2026-12-04',materials:'900'})};
  for (const [schema,day] of [['2.1.0','2026-12-05'],['3.0.0','2027-01-02']]) {
    const changed=buildEbzTestHkp({plan:updated,patient:person,practice,input:{...input,submissionDate:day},original});
    assert.notEqual(changed.orderNumber,first.orderNumber);
    assert.match(changed.xml,/<zer:Verarbeitungskennzeichen>21<\/zer:Verarbeitungskennzeichen>/);
    assert.ok(changed.xml.includes('<zer:Antragsnummer_urspruenglicher_Behandlungsplan>'+first.orderNumber));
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
