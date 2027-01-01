import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './domain.mjs';
import { paymentPdfBlock } from './sepa-payment.mjs';

const script = fileURLToPath(new URL('./invoice-pdf.py',import.meta.url));
const bundled = resolve(dirname(process.execPath),'../../python/python.exe');
const local = fileURLToPath(new URL(process.platform === 'win32' ? './.venv-pdf/Scripts/python.exe' : './.venv-pdf/bin/python',import.meta.url));
export const pdfPython = () => process.env.PRAXIS_PDF_PYTHON || (existsSync(local) ? local :
  process.platform !== 'win32' ? 'python3' : existsSync(bundled) ? bundled : 'python');

export function renderInvoicePdf({invoice,cancellation=null,annexes=[]}) {
  const {number,date,due,sender,recipient,items,mkv,hkpBilling,body,amount,replacementOf} = invoice;
  check(number && date && sender?.name && recipient?.name && Array.isArray(items),
    'Die festgeschriebenen Rechnungsdaten sind für die PDF-Ausgabe unvollständig.',409);
  const payload = {
    invoice:{number,date,due,sender,recipient,items:items.map(({type,code,description,reason,tooth,quantity,fee,factor,date,amount,minutes,completion,partialBasis}) =>
      ({type,code,description,reason,tooth,quantity,fee,factor,date,amount,minutes,completion,partialBasis})),mkv,body,amount,replacementOf,
      hkpBilling:hkpBilling ? {gross:hkpBilling.gross,funding:hkpBilling.funding,credit:hkpBilling.credit,
        mode:hkpBilling.mode,completed:hkpBilling.completed,coveredCost:hkpBilling.coveredCost,
        repairWaiver:Boolean(hkpBilling.repairWaiver),partialReview:Boolean(hkpBilling.partialReview)} : null},
    cancellation:cancellation ? {number:cancellation.number,date:cancellation.date,reason:cancellation.reason} : null,
    annexes:annexes.map(({filename}) => filename),
    payment:cancellation ? null : paymentPdfBlock(sender,number,amount),
  };
  return renderPdf(payload,cancellation?.timestamp || invoice.released || date);
}

export function renderPaymentNoticePdf(data) {
  const {title,number,date,deadline,sender,recipient,invoiceNumber,invoiceDate,amount,net,open} = data;
  return renderPdf({paymentNotice:{title,number,date,deadline,sender,recipient,invoiceNumber,invoiceDate,amount,net,open},
    payment:paymentPdfBlock(sender,invoiceNumber,open)},data.released);
}

export function renderCorrespondencePdf(data,sections,templateTitle) {
  const {title,number,date,sender,patient,recipient,released,replacementNumber} = data;
  return renderPdf({letter:{title,number,date,sender,patient,recipient,sections,templateTitle,replacementNumber}},released);
}
export function renderPatientHandoutPdf({data,version,practice,patientName,issuedAt,issuedDate}) {
  const {title,date,body,language = 'de'} = data;
  const {name,street,city} = practice;
  return renderPdf({handout:{title,date,body,language,version,practice:{name,street,city},patientName,issuedDate,
    copyLabel:data.copy ? data.copyLabel : ''}},issuedAt);
}

export function renderMkvPdf({data,issuedAt}) {
  const {mkv} = data;
  const p = mkv?.prepared;
  check(data.type === 'MKV' && p?.version && p.date && p.practiceName && p.patientName &&
    Array.isArray(mkv.baselines) && Array.isArray(mkv.items),
    'Die festgeschriebenen Angaben zur Mehrkostenvereinbarung sind unvollständig.',409);
  return renderPdf({fillingAgreement:data},issuedAt);
}

function renderPdf(payload,timestamp) {
  const issued = Date.parse(timestamp);
  const rendered = spawnSync(pdfPython(),['-I','-B',script],{
    input:JSON.stringify(payload),maxBuffer:8 * 1024 * 1024,timeout:10000,windowsHide:true,
    env:{...process.env,SOURCE_DATE_EPOCH:Number.isFinite(issued) ? String(Math.floor(issued/1000)) : ''},
  });
  check(rendered.status !== 2 || rendered.stderr?.toString() !== 'unsupported-character',
    'Mindestens ein Zeichen wird von der eingebetteten PDF-Schrift nicht unterstützt. Prüfen Sie die Dokumentangaben.',422);
  check(rendered.status === 0 && rendered.stdout?.subarray(0,5).toString() === '%PDF-',
    'Die PDF-Ausgabe ist fehlgeschlagen. Prüfen Sie Python und ReportLab auf dem Server.',503);
  return rendered.stdout;
}
