import { check, decimal, field, validateRecord } from './domain.mjs';

export function prepareEstimate(input) {
  const {title,date,body,items,amount,billingAddress} = validateRecord('invoice',{
    title:input.title,date:input.date,body:input.body,recipientName:input.recipientName,recipientStreet:input.recipientStreet,
    recipientCity:input.recipientCity,items:Array.isArray(input.items) ? input.items.map(item => item && {...item,date:input.date}) : input.items,
  });
  check(amount > 0,'Die geschätzten Gesamtkosten müssen größer als null sein.');
  check(body,'Beschreiben Sie die geplante Behandlung.');
  const labAmount = sumLabor(items);
  const lab = items.some(item => item.type === 'Labor') ? {
    name:field(input.labName,'Labor',200,true),
    place:field(input.labPlace,'Herstellungsort',200,true),
    basis:field(input.labBasis,'Grundlage der Laborkalkulation',2000,true),
  } : null;
  return {type:'KVA',title,date,body,amount,subsidy:0,status:'Entwurf',kva:{items,lab,labAmount,billingAddress}};
}

export const sumLabor = items => items.reduce((sum,item) => sum + (item.type === 'Labor' ? item.amount : 0),0);

export const exceedsLaborEstimate = (forecast,estimate) => estimate > 0 && forecast * 100 > estimate * 115;
export const requiresLaborNotice = (forecast,estimate) =>
  estimate === 0 ? forecast > 0 : exceedsLaborEstimate(forecast,estimate);

export function laborForecast(input) {
  return {amount:decimal(input.amount,'Aktuell erwartete Laborkosten',0,100000000),
    reason:field(input.reason,'Grund der aktualisierten Laborkosten',3000,true)};
}

export function publicEstimate(data) {
  const {kva:{items,lab,labAmount,issued,notice},...plan} = data;
  return {...plan,kva:{items:items.map(({tooth,type,code,description,quantity,fee,factor,amount}) =>
    ({tooth,type,code,description,quantity,fee,factor,amount})),lab:lab ? {name:lab.name,place:lab.place} : null,
    labAmount,issued,forecast:notice?.forecast || null}};
}
