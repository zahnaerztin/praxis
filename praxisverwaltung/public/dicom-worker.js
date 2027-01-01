importScripts('/dicom-parser.js');

const format = import('./dicom-format.js');
let preview;

self.addEventListener('message',async ({data:message}) => {
  try {
    const {readDicom,previewPixels,windowPixels,dicomMaxBytes} = await format;
    if (message.action === 'inspect') {
      if (!message.file?.size || message.file.size > dicomMaxBytes) throw new Error('Wählen Sie eine DICOM-Datei bis 64 MiB.');
      const buffer = await message.file.arrayBuffer();
      const {info,identity} = readDicom(new Uint8Array(buffer),self.dicomParser);
      const bytes = await crypto.subtle.digest('SHA-256',buffer);
      const digest = Array.from(new Uint8Array(bytes),value => value.toString(16).padStart(2,'0')).join('');
      self.postMessage({action:'inspected',info,identity,digest});
    } else if (message.action === 'open') {
      const response = await fetch('/api/radiographs/' + message.id + '/file');
      if (!response.ok) throw new Error('Die Originaldatei konnte nicht geladen werden.');
      preview = previewPixels(readDicom(new Uint8Array(await response.arrayBuffer()),self.dicomParser),{stack:message.stack === true});
      const {data,...settings} = preview;
      self.postMessage({action:'opened',settings});
    } else if (message.action === 'render' && preview) {
      const pixels = windowPixels(preview,message.center,message.window,message.inverted);
      self.postMessage({action:'image',pixels,width:preview.width,height:preview.height,request:message.request},[pixels.buffer]);
    }
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : 'Die lokale DICOM-Prüfung ist fehlgeschlagen.'});
  }
});
