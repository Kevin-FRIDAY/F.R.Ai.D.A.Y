'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {meshPartsToAssemblyRequest}=require('./press-mesh-converter');
const {assertRequest}=require('./worker-host');
function sampleParts(){
 return [
  {id:'F-001',kind:'box',dimensions_mm:[1600,1200,300],centers_mm:[[0,160,0]]},
  {id:'F-002',kind:'box',dimensions_mm:[260,3500,260],centers_mm:[[0,2000,-500],[0,2000,500],[1000,2000,-500],[1000,2000,500]]},
  {id:'F-006',kind:'box',dimensions_mm:[1500,500,1100],centers_mm:[[0,3900,0]]},
  {id:'F-007',kind:'box',dimensions_mm:[1200,380,1000],centers_mm:[[0,1100,0]]},
  {id:'F-008',kind:'box',dimensions_mm:[800,140,600],centers_mm:[[0,1360,0]]},
  {id:'F-009',kind:'box',dimensions_mm:[800,140,600],centers_mm:[[0,1900,0]]},
  {id:'F-010',kind:'box',dimensions_mm:[1000,320,900],centers_mm:[[0,2200,0]]},
  {id:'F-011',kind:'cylinder',dimensions_mm:{diameter:640,height:850},center_mm:[0,3200,0]},
  {id:'F-012',kind:'cylinder',dimensions_mm:{diameter:290,height:900},center_mm:[0,2600,0]},
  {id:'F-013',kind:'box',dimensions_mm:[110,1700,110],centers_mm:[[-500,2000,-300],[500,2000,300]]},
  {id:'F-015',kind:'box',dimensions_mm:[850,1150,720],centers_mm:[[-2000,1500,0]]},
  {id:'F-016',kind:'box',dimensions_mm:[600,1450,450],centers_mm:[[2000,1600,0]]},
  {id:'F-017',kind:'box',dimensions_mm:[70,2200,1700],centers_mm:[[-1800,2000,0]]},
  {id:'F-018',kind:'box',dimensions_mm:[70,2200,1700],centers_mm:[[1800,2000,0]]},
  {id:'F-019',kind:'box',dimensions_mm:[480,850,360],centers_mm:[[2100,1300,0]]},
  {id:'F-020',kind:'box',dimensions_mm:[420,80,420],centers_mm:[[-600,30,-400],[600,30,-400],[-600,30,400],[600,30,400]]}
 ];
}
test('converts the 16-record hydraulic press mesh to 23 bounded OCCT primitives',()=>{
 const request=meshPartsToAssemblyRequest(sampleParts(),{requestId:'press-test-01'});
 assert.equal(request.model.parts.length,23);
 assert.equal(request.model.parts.filter(p=>p.model.shape==='box').length,21);
 assert.equal(request.model.parts.filter(p=>p.model.shape==='cylinder').length,2);
 assert.equal(request.model.collisionCheck,false);
 assert.doesNotThrow(()=>assertRequest(request,65536));
});
test('places box primitives by their lower corner and cylinders along the preview Y axis',()=>{
 const request=meshPartsToAssemblyRequest([
  {id:'box',kind:'box',dimensions_mm:[10,20,30],centers_mm:[[100,200,300]]},
  {id:'cyl',kind:'cylinder',dimensions_mm:{diameter:8,height:40},center_mm:[1,2,3]}
 ],{requestId:'placement-test'});
 assert.deepEqual(request.model.parts[0].positionMm,[95,190,285]);
 assert.deepEqual(request.model.parts[1].positionMm,[1,-18,3]);
 assert.deepEqual(request.model.parts[1].rotationDeg,[-90,0,0]);
});
test('rejects empty, unsupported, duplicate and oversized mesh input',()=>{
 assert.throws(()=>meshPartsToAssemblyRequest([]),/at least one/);
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'x',kind:'mesh'}]),/Unsupported/);
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'x',kind:'box',dimensions_mm:[1,1,1],centers_mm:[[0,0,0],[0,0,0]]},{id:'x-1',kind:'cylinder',dimensions_mm:{diameter:1,height:1},center_mm:[0,0,0]}]),/Duplicate/);
 const tooMany=Array.from({length:101},(_,i)=>({id:'p'+i,kind:'box',dimensions_mm:[1,1,1],centers_mm:[[0,0,0]]}));
 assert.throws(()=>meshPartsToAssemblyRequest(tooMany),/100/);
});
test('rejects malformed dimensions, centers and unsafe request metadata',()=>{
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'x',kind:'box',dimensions_mm:[1,0,1],centers_mm:[[0,0,0]]}]),/positive/);
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'x',kind:'box',dimensions_mm:[1,1,1],centers_mm:[[0,Infinity,0]]}]),/vector/);
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'x',kind:'cylinder',dimensions_mm:{diameter:1,height:1},center_mm:[0,0,0]}],{projectId:'../unsafe'}),/projectId/);
});

test('rejects dimensions beyond the native worker maximum and non-object options',()=>{
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'huge',kind:'box',dimensions_mm:[100001,1,1],centers_mm:[[0,0,0]]}]),/100000 mm/);
 assert.throws(()=>meshPartsToAssemblyRequest([{id:'huge',kind:'cylinder',dimensions_mm:{diameter:100001,height:1},center_mm:[0,0,0]}]),/100000 mm/);
 assert.throws(()=>meshPartsToAssemblyRequest([],[]),/options must be an object/);
});
