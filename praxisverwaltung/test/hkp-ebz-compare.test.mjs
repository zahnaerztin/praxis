import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hkpEbzContent} from '../hkp-ebz-compare.mjs';

test('ZER amendment comparison tracks transmitted fields and ignores GOZ line amounts',()=>{
  const base = {teeth:[],findings:[],bema:[],goz:[{number:'2200',count:'1',regions:['16'],title:'Krone'}],
    remarks:'',remarkCodes:[],hBema:0,hGoz:40000,materials:50000,total:90000,planType:'06',
    labLocation:'Berlin',bonus:'0',hardship:false,care:'Gleichartige Versorgung'};
  const empty = {...base,additionalDetails:{codes:[],upperAge:null,lowerAge:null}};
  assert.equal(hkpEbzContent(base),hkpEbzContent(empty));
  assert.equal(hkpEbzContent(base),hkpEbzContent({...empty,goz:[{...base.goz[0],amount:40000}]}));
  assert.notEqual(hkpEbzContent(base),hkpEbzContent({...empty,additionalDetails:{codes:['08'],upperAge:5,lowerAge:null}}));
  assert.notEqual(hkpEbzContent({...empty,additionalDetails:{codes:['08'],upperAge:5,lowerAge:null}}),
    hkpEbzContent({...empty,additionalDetails:{codes:['08'],upperAge:6,lowerAge:null}}));
  assert.notEqual(hkpEbzContent(base),hkpEbzContent({...empty,goz:[{...base.goz[0],title:'Andere Leistung'}]}));
});
