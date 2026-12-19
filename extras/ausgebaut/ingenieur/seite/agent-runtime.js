(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.FridayAgentRuntime=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){"use strict";
const REQUIRED=[1,2,3,4,5,6,7,8,9,10],adapters=new Map();
const clone=v=>JSON.parse(JSON.stringify(v));
function register(id,fn){if(!REQUIRED.includes(id))throw new Error("Unbekannte Fachrolle: "+id);if(typeof fn!=="function")throw new TypeError("Adapter muss eine Funktion sein");adapters.set(id,fn);return()=>adapters.delete(id);}
function unregister(id){return adapters.delete(id);}
function list(){return REQUIRED.map(agentId=>({agentId,connected:adapters.has(agentId)}));}
function validatePlan(plan){
 if(!Array.isArray(plan)||plan.length!==10)throw new Error("Es werden genau zehn Fachpakete erwartet");
 const ids=plan.map(p=>p&&p.agentId);
 if(new Set(ids).size!==10||REQUIRED.some(id=>!ids.includes(id)))throw new Error("Jede Fachrolle 1 bis 10 muss genau einmal vorkommen");
 const byId=new Map(plan.map(p=>[p.agentId,p]));
 for(const p of plan){if(!Array.isArray(p.dependencies||[]))throw new Error("Abhängigkeiten müssen als Liste angegeben werden");for(const dep of p.dependencies||[])if(!REQUIRED.includes(dep)||dep===p.agentId)throw new Error("Ungültige oder selbstreferenzierende Abhängigkeit bei Fachrolle "+p.agentId);}
 const visiting=new Set(),visited=new Set();
 function visit(id){if(visiting.has(id))throw new Error("Zyklische Agentenabhängigkeit erkannt");if(visited.has(id))return;visiting.add(id);for(const dep of byId.get(id).dependencies||[])visit(dep);visiting.delete(id);visited.add(id);}
 REQUIRED.forEach(visit);return byId;
}
function validateResult(id,result){
 if(!result||typeof result!=="object"||Array.isArray(result))throw new Error("Adapterantwort muss ein Objekt sein");
 if(typeof result.summary!=="string"||!Array.isArray(result.findings)||!Array.isArray(result.artifacts))throw new Error("Antwort benötigt summary, findings[] und artifacts[]");
 if(!["completed","partial","blocked","review_required"].includes(result.status))throw new Error("Ungültiger Ergebnisstatus");
 if(result.findings.some(x=>!x||typeof x!=="object"||typeof x.title!=="string"||typeof x.status!=="string"))throw new Error("Jeder Befund benötigt title und status");
 if(result.artifacts.some(x=>!x||typeof x!=="object"||typeof x.name!=="string"||typeof x.kind!=="string"))throw new Error("Jedes Artefakt benötigt name und kind");
 if(id===9&&(!result.gate||result.gate.status!=="review_required"))throw new Error("Sicherheitsrolle darf keine automatische Freigabe erteilen; gate muss review_required bleiben");
 return clone(result);
}
async function run(plan,project,options){
 options=options||{};const byId=validatePlan(plan);
 const missing=REQUIRED.filter(id=>!adapters.has(id));if(missing.length)return{status:"blocked_missing_adapters",missingAdapters:missing,results:[],releaseAuthorized:false,message:"Keine Fachagenten ausgeführt. Es fehlen verbundene Modell-/Tool-Adapter."};
 const timeoutMs=Math.min(300000,Math.max(1000,Number(options.timeoutMs)||120000)),concurrency=Math.max(1,Math.min(10,Number(options.concurrency)||4));
 const states=new Map(REQUIRED.map(id=>[id,"queued"])),results=[];
 const emit=e=>{if(typeof options.onEvent==="function")try{options.onEvent(clone(e));}catch(_){}};
 async function executeOne(id){
  const p=byId.get(id);states.set(id,"running");emit({agentId:id,status:"running"});let timer;
  try{
   const task=Promise.resolve().then(()=>adapters.get(id)({agentId:id,role:p.role,tasks:p.tasks,project:clone(project||{}),expectedArtifacts:p.expectedArtifacts||[],acceptanceCriteria:p.acceptanceCriteria||[],riskLevel:p.riskLevel||"unknown",dependencies:(p.dependencies||[]).map(dep=>results.find(r=>r.agentId===dep)).filter(Boolean)}));
   const response=await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Adapter-Timeout nach "+timeoutMs+" ms")),timeoutMs);})]);
   const data=validateResult(id,response),item={agentId:id,role:p.role,status:data.status,result:data,executedAt:new Date().toISOString()};
   results.push(item);states.set(id,data.status);emit({agentId:id,status:data.status});
  }catch(error){const item={agentId:id,role:p.role,status:"failed",error:String(error&&error.message||error)};results.push(item);states.set(id,"failed");emit({agentId:id,status:"failed",error:item.error});}
  finally{if(timer)clearTimeout(timer);}
 }
 const pending=new Set(REQUIRED);
 while(pending.size){
  let progressed=false;
  for(const id of [...pending]){const deps=byId.get(id).dependencies||[];if(deps.some(dep=>["failed","blocked"].includes(states.get(dep)))){pending.delete(id);states.set(id,"blocked");results.push({agentId:id,role:byId.get(id).role,status:"blocked",error:"Mindestens eine erforderliche Abhängigkeit ist fehlgeschlagen oder blockiert."});emit({agentId:id,status:"blocked"});progressed=true;}}
  const ready=[...pending].filter(id=>(byId.get(id).dependencies||[]).every(dep=>["completed","partial","review_required"].includes(states.get(dep))));
  if(!ready.length){if(!progressed){for(const id of pending){states.set(id,"blocked");results.push({agentId:id,role:byId.get(id).role,status:"blocked",error:"Abhängigkeit konnte nicht erfüllt werden."});}pending.clear();}continue;}
  for(let i=0;i<ready.length;i+=concurrency){const batch=ready.slice(i,i+concurrency);await Promise.all(batch.map(async id=>{pending.delete(id);await executeOne(id);}));}
 }
 const safety=results.find(r=>r.agentId===9),failed=results.some(r=>r.status==="failed"||r.status==="blocked");
 const safetyGate=safety&&safety.result&&safety.result.gate?safety.result.gate:{status:"review_required",reason:"Keine gültige unabhängige Sicherheitsbewertung vorhanden"};
 return{status:failed?"completed_with_failures":"completed_review_required",safetyGate,results:results.sort((a,b)=>a.agentId-b.agentId),releaseAuthorized:false,message:"Agentenlauf beendet. Eine Bau-/Fertigungsfreigabe wird durch diesen Ablauf niemals automatisch erteilt."};
}
return{register,unregister,list,run,validatePlan,validateResult};
});