'use strict';
(function attach(root,factory){
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.FridayCADConverter=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 const MAX_PARTS=100;
 const SAFE_ID=/^[A-Za-z0-9._-]{1,64}$/;
 function finitePositive(value,label,maximum=100000){
  if(typeof value!=='number'||!Number.isFinite(value)||value<=0||value>maximum)throw new Error(label+' must be a finite positive number within 100000 mm');
 }
 function safeId(value){
  if(typeof value!=='string')throw new Error('Part ID must be a string');
  const id=value.replace(/[^A-Za-z0-9._-]/g,'-');
  if(!SAFE_ID.test(id))throw new Error('Part ID is invalid after normalization');
  return id;
 }
 function position(value,label){
  if(!Array.isArray(value)||value.length!==3||value.some(n=>typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>100000))
   throw new Error(label+' must be a bounded three-number vector');
  return value;
 }
 function meshPartsToAssemblyRequest(parts,options={}){
  if(!options||typeof options!=='object'||Array.isArray(options))throw new Error('Converter options must be an object');
  if(!Array.isArray(parts))throw new Error('Mesh parts must be an array');
  const nativeParts=[],ids=new Set();
  for(const part of parts){
   if(!part||typeof part!=='object')throw new Error('Mesh part must be an object');
   const idBase=safeId(part.id);
   if(part.kind==='box'){
    const dims=part.dimensions_mm;
    if(!Array.isArray(dims)||dims.length!==3)throw new Error('Box dimensions must be a three-number array');
    dims.forEach((v,i)=>finitePositive(v,'Box dimension '+i));
    if(!Array.isArray(part.centers_mm)||part.centers_mm.length<1)throw new Error('Box centers must be a non-empty array');
    for(let i=0;i<part.centers_mm.length;i++){
     const id=safeId(idBase+'-'+(i+1));
     if(ids.has(id))throw new Error('Duplicate converted part ID: '+id);
     ids.add(id);
     const center=position(part.centers_mm[i],'Box center');
     const lower=position([center[0]-dims[0]/2,center[1]-dims[1]/2,center[2]-dims[2]/2],'Box lower corner');
     nativeParts.push({id,model:{shape:'box',widthMm:dims[0],depthMm:dims[1],heightMm:dims[2]},
      positionMm:lower,rotationDeg:[0,0,0]});
    }
   }else if(part.kind==='cylinder'){
    const d=part.dimensions_mm,center=position(part.center_mm,'Cylinder center');
    if(!d||typeof d!=='object')throw new Error('Cylinder dimensions are required');
    finitePositive(d.diameter,'Cylinder diameter');finitePositive(d.height,'Cylinder height');
    const id=idBase;
    if(ids.has(id))throw new Error('Duplicate converted part ID: '+id);
    ids.add(id);
    const base=position([center[0],center[1]-d.height/2,center[2]],'Cylinder base');
    nativeParts.push({id,model:{shape:'cylinder',radiusMm:d.diameter/2,heightMm:d.height},
     positionMm:base,rotationDeg:[-90,0,0]});
   }else{
    throw new Error('Unsupported mesh part kind: '+String(part.kind));
   }
   if(nativeParts.length>MAX_PARTS)throw new Error('Native OCCT request exceeds 100 primitive instances');
  }
  if(nativeParts.length<1)throw new Error('Native OCCT request needs at least one primitive instance');
  const requestId=options.requestId||('press-'+Date.now());
  const projectId=options.projectId||'hydraulic-press-concept';
  const revision=options.revision===undefined?1:options.revision;
  if(typeof requestId!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(requestId))throw new Error('Invalid requestId');
  if(typeof projectId!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(projectId))throw new Error('Invalid projectId');
  if(!Number.isSafeInteger(revision)||revision<1)throw new Error('revision must be a positive safe integer');
  return {protocol:'friday.cad/1',requestId,projectId,revision,operation:'validate_assembly',units:'mm',
   model:{parts:nativeParts,collisionCheck:false}};
 }
 return {meshPartsToAssemblyRequest};
});
