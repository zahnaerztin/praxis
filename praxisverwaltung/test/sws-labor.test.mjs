import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readLabInvoice} from '../lab-invoice.mjs';
import {readSwsLabIdentity,verifySwsLabInvoice} from '../sws-labor.mjs';

// Die Werte sind künstlich. Die Struktur folgt den VDDS-Laborschemata.
function laboratoryInvoice(version,{code='0010',extra=''} = {}) {
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Laborabrechnung xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://invalid.example/untrusted.xsd" Version="${version}">
  <Rechnung Laborname="Fiktives Labor" Herstellungsort="D-Berlin" Abrechnungsbereich="BE" Laborlieferdatum="2020-01-03" Laborrechnungsnummer="LAB-123" Auftragsnummer="LAB-77" Gesamtbetrag_netto="1000" Mehrwertsteuer_gesamt="70" Gesamtbetrag_brutto="1070" ${extra}>
    <MWST-Gruppe Zwischensumme_netto="1000" Mehrwertsteuersatz="70" Mehrwertsteuerbetrag="70">
      <Position Art="BEL" Nummer="${code}" Beschreibung="Fiktives Modell" Einzelpreis="1000" Menge="1000"/>
    </MWST-Gruppe>
  </Rechnung>
</Laborabrechnung>`);
}

test('historische SWS-Laborbelege prüfen jede unterstützte Schemafassung',async () => {
  for (const version of ['4.2','4.3','4.4','4.5']) {
    const bytes = laboratoryInvoice(version);
    const identity = {orderNumber:'LAB-77',receipt:'LAB-123',laboratory:'Fiktives Labor',date:'2020-01-03',schema:version};
    assert.deepEqual(readSwsLabIdentity(bytes),identity);
    assert.deepEqual(await verifySwsLabInvoice(bytes),identity);
    if (version === '4.5') {
      const current = await readLabInvoice(bytes);
      assert.equal(current.schema,'4.5');
      assert.equal(current.order,'LAB-77');
    } else {
      await assert.rejects(readLabInvoice(bytes),/4\.5/);
    }
  }
});

test('historische SWS-Laborbelege lehnen fremde oder unsichere XML-Daten ab',async () => {
  for (const version of ['4.1','4.6','9.9','']) {
    assert.throws(() => readSwsLabIdentity(laboratoryInvoice(version)));
    await assert.rejects(verifySwsLabInvoice(laboratoryInvoice(version)));
  }
  // BEL 0015 wurde erst mit Version 4.5 eingeführt.
  await assert.rejects(verifySwsLabInvoice(laboratoryInvoice('4.2',{code:'0015'})));
  assert.equal((await verifySwsLabInvoice(laboratoryInvoice('4.5',{code:'0015'}))).schema,'4.5');
  await assert.rejects(verifySwsLabInvoice(laboratoryInvoice('4.3',{code:'3805'})));
  assert.equal((await verifySwsLabInvoice(laboratoryInvoice('4.4',{code:'3805'}))).schema,'4.4');
  await assert.rejects(verifySwsLabInvoice(laboratoryInvoice('4.5',{extra:'Unbekannt="1"'})));
  const doctype = Buffer.from(laboratoryInvoice('4.2').toString('utf8').replace(
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE Laborabrechnung [<!ENTITY x SYSTEM "file:///does-not-exist">]>'));
  assert.throws(() => readSwsLabIdentity(doctype));
  await assert.rejects(verifySwsLabInvoice(doctype));
});
