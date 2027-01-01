import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './domain.mjs';
import { pdfPython } from './invoice-pdf.mjs';

const script = fileURLToPath(new URL('./portal-pdf.py',import.meta.url));
const issues = {
  active:'Das PDF enthält aktive Funktionen, externe Aktionen oder eingebettete Dateien. Verwenden Sie eine statische PDF-Kopie.',
  locked:'Das PDF ist verschlüsselt. Reichen Sie eine lesbare PDF-Kopie ohne Kennwort ein.',
  invalid:'Das PDF konnte nicht vollständig geprüft werden. Erstellen Sie eine neue PDF-Kopie.',
  limit:'Das PDF überschreitet die Prüfgrenzen. Verwenden Sie einzelne PDFs mit höchstens 150 Seiten.',
  'hkp-preview':'Dieses PDF ist eine interne HKP-Prüfausgabe. Wählen Sie die ausgefüllte Patienteninformation auf dem vorgesehenen Formular.',
};

export async function inspectPortalPdf(content,{rejectHkpPreview=false} = {}) {
  const result = await new Promise(resolve => {
    const child = execFile(pdfPython(),['-I','-B',script,...(rejectHkpPreview ? ['--reject-hkp-preview'] : [])],{
      maxBuffer:16 * 1024,timeout:6500,windowsHide:true,
    },(error,stdout) => resolve({error,stdout}));
    child.stdin.on('error',() => {});
    child.stdin.end(content);
  });
  check(!result.error?.killed,'Das PDF hat die maximale Prüfzeit überschritten. Verwenden Sie eine weniger komplexe Datei.',422);
  check(!result.error,'Die PDF-Prüfung ist derzeit nicht verfügbar.',503);
  const reply = result.stdout.trim();
  check(!Object.hasOwn(issues,reply),issues[reply],422);
  const pages = Number(reply);
  check(Number.isInteger(pages) && pages >= 1 && pages <= 150,'Die PDF-Prüfung lieferte kein gültiges Ergebnis.',503);
  return pages;
}
