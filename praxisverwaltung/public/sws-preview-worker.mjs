import { inspectSwsSourceStream,swsPreviewMaxBytes } from './sws-preview.mjs';

self.addEventListener('message',async event => {
  const {file} = event.data;
  try {
    if (!(file instanceof File)) throw new Error('Wählen Sie eine Systemwechseldatei aus.');
    if (file.size > swsPreviewMaxBytes) throw new Error('Die Datei darf höchstens 128 MiB groß sein.');
    const report = await inspectSwsSourceStream(file.stream(),file.name);
    self.postMessage({report});
  } catch (problem) {
    self.postMessage({error:problem.message || 'Die Datei konnte nicht vorgeprüft werden.'});
  }
});
