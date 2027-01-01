import assert from 'node:assert/strict';
import {test} from 'node:test';
import dicomParser from 'dicom-parser';
import {readDicom,previewPixels} from '../public/dicom-format.js';
import {fixtureDicom} from './dicom-fixture.mjs';

const image = settings => readDicom(fixtureDicom({width:64,height:64,...settings}),dicomParser);
const ct = '1.2.840.10008.5.1.4.1.1.2';

test('projection and CT stack use the same row and column spacing for image proportions',() => {
  const projection = image({spacing:'0.3\\0.4',imagerSpacing:'0.5\\0.5'});
  const slice = image({sopClass:ct,position:[0,0,0]});
  assert.equal(projection.info.geometry,null);
  assert.equal(slice.info.stackPreview,true);
  assert.equal(previewPixels(projection).aspect,previewPixels(slice,{stack:true}).aspect);
  assert.ok(Math.abs(previewPixels(projection).aspect-4/3) < 1e-12);
});

test('projection proportions can use imager spacing, scanned spacing or integer pixel aspect ratio',() => {
  assert.equal(previewPixels(image({imagerSpacing:'0.3\\0.6',scannedSpacing:'0.2\\0.2',pixelRatio:'2\\3'})).aspect,2);
  assert.equal(previewPixels(image({spacing:'0\\0.4',scannedSpacing:'0.2\\0.3'})).aspect,0.3/0.2);
  assert.equal(previewPixels(image({pixelRatio:'6\\5'})).aspect,5/6);
  assert.equal(previewPixels(image({pixelRatio:'1.5\\3'})).aspect,1);
  assert.equal(previewPixels(image({pixelRatio:'0\\3'})).aspect,1);
});

test('downsampling does not change the proportions of the original pixel matrix',() => {
  const preview = previewPixels(image({width:3000,height:11}));
  assert.equal(preview.width,2048);
  assert.equal(preview.aspect,3000/11);
});
