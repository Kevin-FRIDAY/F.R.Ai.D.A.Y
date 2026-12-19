'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const fs=require('node:fs');
const path=require('node:path');
const {assertRequest,runCadWorker,PROTOCOL,validatePrimitive,validateAssembly}=require('./worker-host');
function req(overrides={}){return {protocol:PROTOCOL,requestId:'req-001',projectId:'press-demo',revision:1,operation:'validate_shape',units:'mm',model:{shape:'box',widthMm:10,depthMm:20,heightMm:5},...overrides};}
function assemblyModel(){return {parts:[
 {id:'base',model:{shape:'box',widthMm:100,depthMm:80,heightMm:10},positionMm:[0,0,0]},
 {id:'column-left',model:{shape:'box',widthMm:10,depthMm:10,heightMm:100},positionMm:[0,0,10],rotationDeg:[0,0,0]},
 {id:'column-right',model:{shape:'box',widthMm:10,depthMm:10,heightMm:100},positionMm:[90,0,10]},
 {id:'hydraulic-cylinder',model:{shape:'cylinder',radiusMm:8,heightMm:60},positionMm:[50,40,110]}
]};}
function fakeSpawn(response,exitCode=0){return (_p,_a,opts)=>{assert.equal(opts.shell,false);const c=new EventEmitter();c.stdin=new PassThrough();c.stdout=new PassThrough();c.stderr=new PassThrough();c.kill=()=>true;c.stdin.on('finish',()=>process.nextTick(()=>{if(response!==null)c.stdout.end(response);else c.stdout.end('');c.stderr.end('');c.emit('close',exitCode,null);}));return c;};}
test('validates the documented hydraulic press assembly example',()=>{const example=JSON.parse(fs.readFileSync(path.join(__dirname,'examples','hydraulic-press-assembly.json'),'utf8'));assert.doesNotThrow(()=>assertRequest(example,65536));assert.equal(example.model.parts.length,16);assert.equal(example.model.joints.length,10);});
test('serializes a bounded JSONL box request',()=>{const line=assertRequest(req(),4096);assert.equal(line.split('\n').length,2);assert.equal(JSON.parse(line).model.shape,'box');});
test('accepts cylinder, plate, hex bolt, hex nut and washer primitives',()=>{
 assert.equal(validatePrimitive({shape:'cylinder',radiusMm:12,heightMm:40}).shape,'cylinder');
 assert.equal(validatePrimitive({shape:'plate_with_hole',widthMm:100,depthMm:80,heightMm:8,holeRadiusMm:10}).shape,'plate_with_hole');
 assert.equal(validatePrimitive({shape:'hex_bolt',acrossFlatsMm:17,headHeightMm:7,shaftDiameterMm:10,shaftLengthMm:60}).shape,'hex_bolt');
 assert.equal(validatePrimitive({shape:'hex_nut',acrossFlatsMm:17,heightMm:8,boreDiameterMm:10}).shape,'hex_nut');
 assert.equal(validatePrimitive({shape:'washer',outerDiameterMm:24,innerDiameterMm:10,thicknessMm:2}).shape,'washer');
});
test('rejects invalid fastener geometry',()=>{
 assert.throws(()=>validatePrimitive({shape:'hex_bolt',acrossFlatsMm:10,headHeightMm:5,shaftDiameterMm:12,shaftLengthMm:30}),/smaller/);
 assert.throws(()=>validatePrimitive({shape:'hex_nut',acrossFlatsMm:10,heightMm:5,boreDiameterMm:10}),/too large/);
 assert.throws(()=>validatePrimitive({shape:'washer',outerDiameterMm:10,innerDiameterMm:10,thicknessMm:2}),/smaller/);
});
test('rejects unknown fields, unsupported shapes and invalid dimensions',()=>{assert.throws(()=>validatePrimitive({shape:'box',widthMm:1,depthMm:2,heightMm:3,command:'rm'}),/Unsupported/);assert.throws(()=>validatePrimitive({shape:'sphere',radiusMm:2}),/Unsupported/);assert.throws(()=>validatePrimitive({shape:'box',widthMm:0,depthMm:2,heightMm:3}),/finite positive/);assert.throws(()=>validatePrimitive({shape:'plate_with_hole',widthMm:20,depthMm:20,heightMm:2,holeRadiusMm:10}),/smaller/);});
test('accepts a bounded multi-part assembly with placements, joints and collision option',()=>{
 const m=assemblyModel();
 m.parts.push(
  {id:'bolt-01',model:{shape:'hex_bolt',acrossFlatsMm:17,headHeightMm:7,shaftDiameterMm:10,shaftLengthMm:60},positionMm:[15,15,20]},
  {id:'nut-01',model:{shape:'hex_nut',acrossFlatsMm:17,heightMm:8,boreDiameterMm:10},positionMm:[15,15,72]},
  {id:'washer-01',model:{shape:'washer',outerDiameterMm:24,innerDiameterMm:10,thicknessMm:2},positionMm:[15,15,68]}
 );
 m.joints=[{id:'frame-fixed-01',type:'fixed',partA:'base',partB:'column-left',originMm:[5,5,10],axis:[0,0,1]},
  {id:'ram-slide-01',type:'slider',partA:'column-left',partB:'hydraulic-cylinder',originMm:[5,5,40],axis:[0,0,1],limitsMm:[0,600]},
  {id:'hinge-01',type:'revolute',partA:'column-right',partB:'hydraulic-cylinder',originMm:[90,5,40],axis:[0,1,0],limitsDeg:[-15,15]}];
 m.collisionCheck=true;
 assert.equal(validateAssembly(m).parts.length,7);
 const line=assertRequest(req({operation:'validate_assembly',model:m}),16384);
 assert.equal(JSON.parse(line).model.joints.length,3);
});
test('rejects duplicate IDs, malformed transforms and excessive part count',()=>{const duplicate=assemblyModel();duplicate.parts[1].id='base';assert.throws(()=>validateAssembly(duplicate),/unique safe/);const badVector=assemblyModel();badVector.parts[0].positionMm=[1,2];assert.throws(()=>validateAssembly(badVector),/three-number/);const badRotation=assemblyModel();badRotation.parts[0].rotationDeg=[0,NaN,0];assert.throws(()=>validateAssembly(badRotation),/invalid coordinate/);const tooMany={parts:Array.from({length:101},(_,i)=>({id:'p'+i,model:{shape:'box',widthMm:1,depthMm:1,heightMm:1},positionMm:[0,0,0]}))};assert.throws(()=>validateAssembly(tooMany),/between 1 and 100/);});
test('validates mechanical joint endpoints, axes and limits',()=>{
 const m=assemblyModel();m.joints=[{id:'j1',type:'fixed',partA:'base',partB:'column-left',originMm:[0,0,0],axis:[0,0,1]}];
 assert.equal(validateAssembly(m).joints.length,1);
 const unknown=assemblyModel();unknown.joints=[{id:'j1',type:'fixed',partA:'base',partB:'missing',originMm:[0,0,0],axis:[0,0,1]}];assert.throws(()=>validateAssembly(unknown),/endpoints/);
 const zeroAxis=assemblyModel();zeroAxis.joints=[{id:'j1',type:'slider',partA:'base',partB:'column-left',originMm:[0,0,0],axis:[0,0,0]}];assert.throws(()=>validateAssembly(zeroAxis),/non-zero/);
 const wrongLimits=assemblyModel();wrongLimits.joints=[{id:'j1',type:'revolute',partA:'base',partB:'column-left',originMm:[0,0,0],axis:[0,0,1],limitsMm:[0,10]}];assert.throws(()=>validateAssembly(wrongLimits),/limitsDeg/);
 const badRange=assemblyModel();badRange.joints=[{id:'j1',type:'slider',partA:'base',partB:'column-left',originMm:[0,0,0],axis:[0,0,1],limitsMm:[10,0]}];assert.throws(()=>validateAssembly(badRange),/ordered finite/);
});
test('rejects invalid collision option and too many joints',()=>{
 const bad=assemblyModel();bad.collisionCheck='yes';assert.throws(()=>validateAssembly(bad),/boolean/);
 const many=assemblyModel();many.joints=Array.from({length:301},(_,i)=>({id:'j'+i,type:'fixed',partA:'base',partB:'column-left',originMm:[0,0,0],axis:[0,0,1]}));assert.throws(()=>validateAssembly(many),/300 joints/);
});

test('rejects unknown top-level fields',()=>{assert.throws(()=>assertRequest(req({unexpected:'value'}),4096),/Unsupported request field/);});
test('rejects unsafe operation, units and oversized payload',()=>{assert.throws(()=>assertRequest(req({operation:'shell'}),4096),/Unsupported/);assert.throws(()=>assertRequest(req({units:'inch'}),4096),/mm/);assert.throws(()=>assertRequest(req({model:{shape:'box',widthMm:1,depthMm:2,heightMm:3,extra:'x'.repeat(5000)}}),100),/Unsupported/);});
test('requires a trusted absolute executable',async()=>{await assert.rejects(runCadWorker(req(),{workerPath:'worker'}),/absolute/);});
test('requires an isolated absolute job directory for STEP exports',async()=>{
 const exportRequest=req({operation:'export_step_ap242'});
 await assert.rejects(runCadWorker(exportRequest,{workerPath:'/trusted/worker'}),/per-job working directory/);
 const out=JSON.stringify({protocol:PROTOCOL,requestId:'req-001',status:'passed'})+'\n';
 const result=await runCadWorker(exportRequest,{workerPath:'/trusted/worker',cwd:'/trusted/jobs/job-001',spawn:fakeSpawn(out)});
 assert.equal(result.status,'passed');
});
test('accepts a matching response envelope',async()=>{const out=JSON.stringify({protocol:PROTOCOL,requestId:'req-001',status:'passed'})+'\n';const r=await runCadWorker(req(),{workerPath:'/trusted/worker',spawn:fakeSpawn(out)});assert.equal(r.status,'passed');});
test('rejects mismatched IDs and malformed output',async()=>{const wrong=JSON.stringify({protocol:PROTOCOL,requestId:'wrong',status:'passed'})+'\n';await assert.rejects(runCadWorker(req(),{workerPath:'/trusted/worker',spawn:fakeSpawn(wrong)}),/envelope/);await assert.rejects(runCadWorker(req(),{workerPath:'/trusted/worker',spawn:fakeSpawn('not-json\n')}),/invalid JSON/);});
test('rejects non-zero exit',async()=>{await assert.rejects(runCadWorker(req(),{workerPath:'/trusted/worker',spawn:fakeSpawn(null,7)}),/failed/);});
