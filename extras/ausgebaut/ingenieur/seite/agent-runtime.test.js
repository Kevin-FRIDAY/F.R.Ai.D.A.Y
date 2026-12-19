"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const runtime=require("./agent-runtime.js");
const makePlan=()=>Array.from({length:10},(_,i)=>({agentId:i+1,role:"R"+(i+1),tasks:["review"],dependencies:i===0?[]:i===8?[1,2,3,4,5,6,7,8]:i===9?[1,7,8,9]:[1]}));
const adapter=id=>async()=>({status:"completed",summary:"R"+id+" geprüft",findings:[],artifacts:[],...(id===9?{gate:{status:"review_required",reason:"Menschliche Fachprüfung offen"}}:{})});
function connect(factory=adapter){const removers=[];for(let id=1;id<=10;id++)removers.push(runtime.register(id,factory(id)));return()=>removers.forEach(fn=>fn());}
test("blockiert ohne echte Adapter statt Agenten vorzutäuschen",async()=>{const r=await runtime.run(makePlan(),{});assert.equal(r.status,"blocked_missing_adapters");assert.equal(r.missingAdapters.length,10);assert.equal(r.releaseAuthorized,false);});
test("führt registrierte Adapter mit Sicherheitsgate aus",async()=>{const disconnect=connect();try{const r=await runtime.run(makePlan(),{project:"test"},{concurrency:4});assert.equal(r.results.length,10);assert.equal(r.safetyGate.status,"review_required");assert.equal(r.releaseAuthorized,false);}finally{disconnect();}});
test("verwirft automatische Freigabe durch Sicherheitsrolle",()=>{assert.throws(()=>runtime.validateResult(9,{status:"completed",summary:"x",findings:[],artifacts:[],gate:{status:"approved"}}),/keine automatische Freigabe/);});
test("verwirft unvollständige Agentenantworten",()=>{assert.throws(()=>runtime.validateResult(3,{status:"completed",summary:"x"}),/findings/);});
test("erkennt doppelte Rollen und zyklische Abhängigkeiten",()=>{const duplicate=makePlan();duplicate[9].agentId=9;assert.throws(()=>runtime.validatePlan(duplicate),/genau einmal/);const cycle=makePlan();cycle[0].dependencies=[2];assert.throws(()=>runtime.validatePlan(cycle),/Zyklische/);});
test("blockiert abhängige Pakete nach Adapterfehler",async()=>{const disconnect=connect(id=>async()=>{if(id===1)throw new Error("Testfehler");return adapter(id)();});try{const r=await runtime.run(makePlan(),{});assert.equal(r.results.find(x=>x.agentId===1).status,"failed");assert.equal(r.results.find(x=>x.agentId===2).status,"blocked");assert.equal(r.status,"completed_with_failures");assert.equal(r.releaseAuthorized,false);}finally{disconnect();}});
test("verlangt ein menschliches Sicherheitsreview",async()=>{const disconnect=connect(id=>async()=>({status:"completed",summary:"ok",findings:[],artifacts:[],...(id===9?{gate:{status:"review_required"}}:{})}));try{const r=await runtime.run(makePlan(),{});assert.equal(r.safetyGate.status,"review_required");assert.equal(r.releaseAuthorized,false);}finally{disconnect();}});
