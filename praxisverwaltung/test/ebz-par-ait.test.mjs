import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEbzTestPar } from '../ebz.mjs';

const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  submissionDate:'2027-01-02',issueDate:'2027-01-02',parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',
  systemic:'0',other:'0',ait:[{tooth:'16',code:'AITb'}]};

function periodontalStatus(depth) {
  return {kind:'parstatus',data:{type:'Erstbefund',date:'2027-01-01',diagnosis:'Parodontitis',extent:'Generalisiert',
    tobacco:'Kein Konsum',diabetes:'Nein',toothLoss:0,stage:'III',grade:'B',
    teeth:[1,2,3,4].flatMap(q => Array.from({length:8},(_,index) => {
      const tooth = String(q * 10 + index + 1);
      return tooth === '16' ? {tooth,status:'Zahn',sites:{MV:{depth,bleeding:true},DV:{depth:3,bleeding:false}}} :
        {tooth,status:'Fehlt'};
    }))}};
}

test('AIT is planned only for a tooth with a documented probing depth of at least 4 mm', () => {
  assert.throws(() => buildEbzTestPar({status:periodontalStatus(3),patient,practice,input}), /mindestens eine Sondierungstiefe von 4 mm/);
  const result = buildEbzTestPar({status:periodontalStatus(4),patient,practice,input});
  assert.match(result.xml, /<para:AIT>1<\/para:AIT>/);
});
