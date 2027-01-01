import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './domain.mjs';
import { pdfPython } from './invoice-pdf.mjs';

const script = fileURLToPath(new URL('./kva-pdf.py',import.meta.url));

export function renderKvaPdf(data,{kind,forecast} = {}) {
  const {title,body,amount,kva} = data;
  const {items,lab,labAmount,issued} = kva || {};
  check(['estimate','notice'].includes(kind) && issued?.sender?.name && issued?.recipient?.name &&
    issued?.patient?.name && issued?.date && Array.isArray(items) &&
    (kind !== 'notice' || forecast?.date && Number.isInteger(forecast.amount)),
  'Die festgeschriebenen Angaben für das KVA-Dokument sind unvollständig.',409);
  const payload = {kind,title,body,amount,labAmount,issued,
    lab:lab ? {name:lab.name,place:lab.place} : null,
    items:items.map(({tooth,type,code,description,quantity,fee,factor,amount}) =>
      ({tooth,type,code,description,quantity,fee,factor,amount})),
    forecast:kind === 'notice' ? {amount:forecast.amount,reason:forecast.reason,date:forecast.date,version:forecast.version} : null};
  const timestamp = Date.parse(kind === 'notice' ? forecast.date : issued.date);
  const rendered = spawnSync(pdfPython(),['-I','-B',script],{
    input:JSON.stringify(payload),maxBuffer:8 * 1024 * 1024,timeout:10000,windowsHide:true,
    env:{...process.env,SOURCE_DATE_EPOCH:Number.isFinite(timestamp) ? String(Math.floor(timestamp / 1000)) : ''},
  });
  check(rendered.status !== 2 || rendered.stderr?.toString() !== 'unsupported-character',
    'Mindestens ein Zeichen wird von der eingebetteten PDF-Schrift nicht unterstützt. Prüfen Sie die Dokumentangaben.',422);
  check(rendered.status === 0 && rendered.stdout?.subarray(0,5).toString() === '%PDF-',
    'Die KVA-PDF-Ausgabe ist fehlgeschlagen. Prüfen Sie Python und ReportLab auf dem Server.',503);
  return rendered.stdout;
}
