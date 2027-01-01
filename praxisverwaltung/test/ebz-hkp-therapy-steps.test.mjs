import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEbzTestHkp,prepareHkp} from '../ebz.mjs';

const patient={details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice={street:'Musterweg 1',email:''};
const data={title:'Fiktiver Therapieschritt',date:'2026-12-01',body:'Versorgung',subsidy:'750',care:'Gleichartige Versorgung',
  standard:'Regelversorgung',planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'f',standard:'K',therapy:'KM'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],
  goz:[{number:'2200',count:'1',regions:'16',title:'Krone'}],hBema:'500',hGoz:'400',materials:'850'};
const input={synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00'};

test('ZER test therapy steps use the official XML structure and reject invalid numbering',async t=>{
  const plan={data:prepareHkp(data)};
  const schemaRoot=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory=schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-zer-steps-')) : null;
  if (directory) t.after(()=>rm(directory,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,day] of [['2.1.0','2026-12-05'],['3.0.0','2027-01-02']]) {
    for (const number of [1,2]) {
      const {xml}=buildEbzTestHkp({plan,patient,practice,input:{...input,submissionDate:day},therapyStep:{count:2,number}});
      assert.match(xml,new RegExp('<zer:Therapieschritt><zer:Anzahl_Therapieschritte>2</zer:Anzahl_Therapieschritte>'+
        '<zer:Nummer_Therapieschritt>'+number+'</zer:Nummer_Therapieschritt></zer:Therapieschritt>'));
      if (directory) {
        const file=join(directory,schema+'-'+number+'.xml');
        await writeFile(file,xml);
        const validate=spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],
          {encoding:'utf8',timeout:15000});
        assert.ifError(validate.error);
        assert.equal(validate.status,0,validate.stderr + validate.stdout);
      }
    }
  }
  for (const therapyStep of [{count:1,number:1},{count:5,number:1},{count:2,number:3},
    {count:2,number:0},{count:'2',number:1},{}]) {
    assert.throws(()=>buildEbzTestHkp({plan,patient,practice,input,therapyStep}),/Therapieschritt/);
  }
  assert.doesNotMatch(buildEbzTestHkp({plan,patient,practice,input}).xml,/<zer:Therapieschritt>/);
});
