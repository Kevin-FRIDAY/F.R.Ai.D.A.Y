'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
const PROTOCOL = 'friday.cad/1';
const OPERATIONS = new Set(['validate_shape','export_step_ap242','validate_assembly','export_assembly_step_ap242']);
const MAX_DIMENSION_MM = 100000;
const MAX_ASSEMBLY_PARTS = 100;
function finitePositive(value,label,maximum=MAX_DIMENSION_MM) {
 if(typeof value!=='number'||!Number.isFinite(value)||value<=0||value>maximum) throw new Error(label+' must be a finite positive number within range');
}
function vector3(value,label) {
 if(!Array.isArray(value)||value.length!==3) throw new Error(label+' must be a three-number array');
 for(const n of value) if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>MAX_DIMENSION_MM) throw new Error(label+' contains an invalid coordinate');
}
function validatePrimitive(model) {
 if(!model||typeof model!=='object'||Array.isArray(model)) throw new Error('part model must be an object');
 const schemas={
  box:{keys:['shape','widthMm','depthMm','heightMm'],dimensions:['widthMm','depthMm','heightMm']},
  cylinder:{keys:['shape','radiusMm','heightMm'],dimensions:['radiusMm','heightMm']},
  plate_with_hole:{keys:['shape','widthMm','depthMm','heightMm','holeRadiusMm'],dimensions:['widthMm','depthMm','heightMm']},
  hex_bolt:{keys:['shape','acrossFlatsMm','headHeightMm','shaftDiameterMm','shaftLengthMm'],dimensions:['acrossFlatsMm','headHeightMm','shaftDiameterMm','shaftLengthMm']},
  hex_nut:{keys:['shape','acrossFlatsMm','heightMm','boreDiameterMm'],dimensions:['acrossFlatsMm','heightMm','boreDiameterMm']},
  washer:{keys:['shape','outerDiameterMm','innerDiameterMm','thicknessMm'],dimensions:['outerDiameterMm','innerDiameterMm','thicknessMm']}
 };
 const schema=schemas[model.shape];
 if(!schema) throw new Error('Unsupported CAD primitive');
 for(const key of Object.keys(model)) if(!schema.keys.includes(key)) throw new Error('Unsupported model field: '+key);
 for(const key of schema.dimensions) finitePositive(model[key],key,key==='radiusMm'?MAX_DIMENSION_MM/2:MAX_DIMENSION_MM);
 if(model.shape==='plate_with_hole') {
  finitePositive(model.holeRadiusMm,'holeRadiusMm',Math.min(model.widthMm,model.depthMm)/2);
  if(model.holeRadiusMm>=Math.min(model.widthMm,model.depthMm)/2) throw new Error('holeRadiusMm must be smaller than half the smaller plate side');
 }
 if(model.shape==='hex_bolt'&&model.shaftDiameterMm>=model.acrossFlatsMm) throw new Error('shaftDiameterMm must be smaller than acrossFlatsMm');
 if(model.shape==='hex_nut'&&model.boreDiameterMm>=model.acrossFlatsMm*.95) throw new Error('boreDiameterMm is too large for the nut');
 if(model.shape==='washer'&&model.innerDiameterMm>=model.outerDiameterMm) throw new Error('innerDiameterMm must be smaller than outerDiameterMm');
 return model;
}
function validateJoints(joints,ids) {
 if(joints===undefined)return [];
 if(!Array.isArray(joints)||joints.length>300)throw new Error('assembly.joints must be an array with at most 300 joints');
 const jointIds=new Set();
 for(const joint of joints){
  if(!joint||typeof joint!=='object'||Array.isArray(joint))throw new Error('Each joint must be an object');
  for(const k of Object.keys(joint))if(!['id','type','partA','partB','originMm','axis','limitsDeg','limitsMm'].includes(k))throw new Error('Unsupported joint field: '+k);
  if(typeof joint.id!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(joint.id)||jointIds.has(joint.id))throw new Error('Joint IDs must be unique safe identifiers');
  jointIds.add(joint.id);
  if(!ids.has(joint.partA)||!ids.has(joint.partB)||joint.partA===joint.partB)throw new Error('Joint endpoints must reference two different existing parts');
  if(!['fixed','revolute','slider'].includes(joint.type))throw new Error('Joint type must be fixed, revolute or slider');
  vector3(joint.originMm,'joint.originMm');vector3(joint.axis,'joint.axis');
  if(Math.hypot(...joint.axis)<1e-9)throw new Error('Joint axis must be non-zero');
  const pair=joint.type==='revolute'?joint.limitsDeg:joint.type==='slider'?joint.limitsMm:undefined;
  if(joint.type==='fixed'&&(joint.limitsDeg!==undefined||joint.limitsMm!==undefined))throw new Error('fixed joints cannot define motion limits');
  if(joint.type==='revolute'&&joint.limitsMm!==undefined)throw new Error('revolute joints use limitsDeg, not limitsMm');
  if(joint.type==='slider'&&joint.limitsDeg!==undefined)throw new Error('slider joints use limitsMm, not limitsDeg');
  if(pair!==undefined&&(!Array.isArray(pair)||pair.length!==2||pair.some(v=>typeof v!=='number'||!Number.isFinite(v))||pair[0]>pair[1]))throw new Error('Joint limits must be an ordered finite pair');
 }
 return joints;
}
function validateAssembly(model) {
 if(!model||typeof model!=='object'||Array.isArray(model)||Object.keys(model).some(k=>!['parts','joints','collisionCheck'].includes(k))) throw new Error('assembly model accepts only parts');
 if(!Array.isArray(model.parts)||model.parts.length<1||model.parts.length>MAX_ASSEMBLY_PARTS) throw new Error('assembly.parts must contain between 1 and 100 parts');
 if(model.collisionCheck!==undefined&&typeof model.collisionCheck!=='boolean')throw new Error('collisionCheck must be boolean');
 const ids=new Set();
 for(const part of model.parts) {
  if(!part||typeof part!=='object'||Array.isArray(part)) throw new Error('Each assembly part must be an object');
  for(const key of Object.keys(part)) if(!['id','model','positionMm','rotationDeg'].includes(key)) throw new Error('Unsupported assembly part field: '+key);
  if(typeof part.id!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(part.id)||ids.has(part.id)) throw new Error('Assembly part IDs must be unique safe identifiers');
  ids.add(part.id);
  vector3(part.positionMm,'positionMm');
  if(part.rotationDeg!==undefined) vector3(part.rotationDeg,'rotationDeg');
  validatePrimitive(part.model);
 }
 validateJoints(model.joints,ids);
 return model;
}
function assertRequest(r,maxBytes=1024*1024) {
 if(!r||typeof r!=='object'||Array.isArray(r)) throw new TypeError('CAD request must be an object');
 for(const key of Object.keys(r))if(!['protocol','requestId','projectId','revision','operation','units','model'].includes(key))throw new Error('Unsupported request field: '+key);
 if(r.protocol!==PROTOCOL) throw new Error('Unsupported CAD protocol');
 if(typeof r.requestId!=='string'||!/^[a-zA-Z0-9._:-]{1,128}$/.test(r.requestId)) throw new Error('Invalid requestId');
 if(typeof r.projectId!=='string'||!/^[a-zA-Z0-9._:-]{1,128}$/.test(r.projectId)) throw new Error('Invalid projectId');
 if(!Number.isSafeInteger(r.revision)||r.revision<1) throw new Error('revision must be a positive safe integer');
 if(!OPERATIONS.has(r.operation)) throw new Error('Unsupported CAD operation');
 if(r.units!=='mm') throw new Error('Only explicit mm units are accepted');
 if(r.operation==='validate_assembly'||r.operation==='export_assembly_step_ap242') validateAssembly(r.model);
 else validatePrimitive(r.model);
 const line=JSON.stringify(r)+'\n';
 if(Buffer.byteLength(line,'utf8')>maxBytes) throw new Error('CAD request exceeds size limit');
 return line;
}
function runCadWorker(request,options={}) {
 const workerPath=options.workerPath;
 if(typeof workerPath!=='string'||!path.isAbsolute(workerPath)) return Promise.reject(new Error('A trusted absolute workerPath must be configured by the host'));
 if((request?.operation==='export_step_ap242'||request?.operation==='export_assembly_step_ap242')&&
    (typeof options.cwd!=='string'||!path.isAbsolute(options.cwd)))
  return Promise.reject(new Error('STEP export requires a trusted absolute per-job working directory'));
 const input=assertRequest(request,options.maxRequestBytes||1048576);
 const spawnProcess=options.spawn||spawn;
 return new Promise((resolve,reject)=>{
  let child;
  try { child=spawnProcess(workerPath,[],{shell:false,windowsHide:true,cwd:options.cwd,env:options.env||{PATH:process.env.PATH||''},stdio:['pipe','pipe','pipe']}); }
  catch(e) { reject(e); return; }
  let stdout='',stderr='',settled=false;
  const finish=(err,value)=>{if(settled)return;settled=true;clearTimeout(timer);err?reject(err):resolve(value);};
  const timer=setTimeout(()=>{child.kill('SIGKILL');finish(new Error('Native CAD worker timed out'));},options.timeoutMs||30000);
  child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
  child.stdout.on('data',chunk=>{stdout+=chunk;if(Buffer.byteLength(stdout,'utf8')>(options.maxResponseBytes||4194304)){child.kill('SIGKILL');finish(new Error('Native CAD response exceeds size limit'));}});
  child.stderr.on('data',chunk=>{if(Buffer.byteLength(stderr,'utf8')<16384)stderr+=chunk.slice(0,16384);});
  child.on('error',e=>finish(e));child.stdin.on('error',e=>finish(e));
  child.on('close',(code,signal)=>{
   if(settled)return;
   if(code!==0){finish(new Error('Native CAD worker failed ('+(signal||code)+')'+(stderr?': '+stderr.trim():'')));return;}
   const lines=stdout.split(/\r?\n/).filter(x=>x.trim());
   if(lines.length!==1){finish(new Error('Native CAD worker must return exactly one JSON response line'));return;}
   let response;try{response=JSON.parse(lines[0]);}catch{finish(new Error('Native CAD worker returned invalid JSON'));return;}
   if(!response||response.protocol!==PROTOCOL||response.requestId!==request.requestId||!['passed','failed','review_required'].includes(response.status)){finish(new Error('Native CAD worker response envelope is invalid'));return;}
   finish(null,response);
  });
  child.stdin.end(input,'utf8');
 });
}
module.exports={PROTOCOL,OPERATIONS,validatePrimitive,validateJoints,validateAssembly,assertRequest,runCadWorker};
