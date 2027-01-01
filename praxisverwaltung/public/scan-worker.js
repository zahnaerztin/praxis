import { readStl } from './stl-geometry.js';

self.addEventListener('message',({data:buffer}) => {
  try {
    const scan = readStl(buffer,{geometry:true});
    self.postMessage(scan,[scan.positions.buffer]);
  } catch (error) {
    self.postMessage({error:error.message});
  }
},{once:true});
