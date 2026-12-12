(() => {
"use strict";
const EARTH=6371;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const pointOf=e=>{
 const raw=e?._quake?.coordinates||e?._gdacs?.coordinates||e?._eonet?.coordinates||e?.coordinates;
 if(!Array.isArray(raw)||raw.length<2)return null;
 const lng=Number(raw[0]),lat=Number(raw[1]);
 return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
};
const timeOf=e=>{
 const v=e?._isoDate||e?._quake?.time||e?.date||e?.seendate||e?.publishedAt;
 if(typeof v==="string"&&/^\\d{14}$/.test(v)){const d=new Date(Date.UTC(Number(v.slice(0,4)),Number(v.slice(4,6))-1,Number(v.slice(6,8)),Number(v.slice(8,10)),Number(v.slice(10,12)),Number(v.slice(12,14))));return d.getTime();}
 const d=typeof v==="number"?new Date(v):new Date(v||"");
 return Number.isFinite(d.getTime())?d.getTime():null;
};
const norm=s=>String(s||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/https?:\/\/\S+/g," ").replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(w=>w.length>2).filter(w=>!["the","and","for","der","die","das","und","von","mit","bei","from","this","that"].includes(w));
const jaccard=(a,b)=>{const A=new Set(norm(a)),B=new Set(norm(b));if(!A.size||!B.size)return 0;let n=0;A.forEach(x=>{if(B.has(x))n++;});return n/(A.size+B.size-n);};
function distanceKm(a,b){const rad=x=>x*Math.PI/180,dl=rad(b.lat-a.lat),dn=rad(b.lng-a.lng),x=Math.sin(dl/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dn/2)**2;return 2*EARTH*Math.asin(Math.sqrt(clamp(x,0,1)));}
function detectDuplicates(events,opts={}){
 const maxKm=opts.maxKm??35,maxHours=opts.maxHours??48,minText=opts.minText??.72,pairs=[];
 for(let i=0;i<events.length;i++)for(let j=i+1;j<events.length;j++){
  const a=events[i],b=events[j],sameId=a?._gdacs?.eventId&&a._gdacs.eventId===b?._gdacs?.eventId;
  const sameUrl=a?.url&&a.url===b?.url,ta=timeOf(a),tb=timeOf(b),pa=pointOf(a),pb=pointOf(b);
  const km=pa&&pb?distanceKm(pa,pb):null,hours=ta!==null&&tb!==null?Math.abs(ta-tb)/3600000:null,similarity=jaccard(a?.title,b?.title);
  if(sameId||sameUrl||(similarity>=minText&&((km!==null&&km<=maxKm)||(hours!==null&&hours<=maxHours))))pairs.push({a:i,b:j,similarity:Number(similarity.toFixed(3)),distanceKm:km===null?null:Number(km.toFixed(1)),timeDeltaHours:hours===null?null:Number(hours.toFixed(1)),reason:sameId?"gleiche Ereignis-ID":sameUrl?"gleiche Artikel-URL":"ähnlicher Titel plus räumlich/zeitlich passend"});
 }
 return pairs;
}
function groupEvents(events,opts={}){
 const maxKm=opts.maxKm??100,maxHours=opts.maxHours??72,groups=[];
 events.forEach((event,index)=>{
  const p=pointOf(event),t=timeOf(event);let group=null;
  if(p)group=groups.find(g=>g.center&&distanceKm(p,g.center)<=maxKm&&((t===null||g.times.length===0)||Math.min(...g.times.map(x=>Math.abs(x-t)))<=maxHours*3600000));
  if(!group){group={id:"cluster-"+(groups.length+1),indices:[],center:p,times:[],sources:new Set(),titles:[]};groups.push(group);}
  group.indices.push(index);if(p){const pts=group.indices.map(i=>pointOf(events[i])).filter(Boolean);group.center={lat:pts.reduce((s,x)=>s+x.lat,0)/pts.length,lng:pts.reduce((s,x)=>s+x.lng,0)/pts.length};}
  if(t!==null)group.times.push(t);if(event?.domain)group.sources.add(event.domain);if(event?.title)group.titles.push(String(event.title).slice(0,160));
 });
 return groups.filter(g=>g.indices.length>1).map(g=>({id:g.id,indices:g.indices,center:g.center,sources:[...g.sources],titles:g.titles}));
}
function confidenceScore(event,corroboratingSources=[]){
 const source=String(event?.domain||"").toLowerCase(),sourceScore=/usgs|nasa eonet|gdacs/.test(source)?35:/gdelt/.test(source)?18:10;
 const geo=pointOf(event)?25:0,time=timeOf(event)!==null?15:0,title=String(event?.title||"").trim().length>=12?10:0;
 const independent=new Set(corroboratingSources.map(String).filter(x=>x&&x.toLowerCase()!==source)).size,corroboration=Math.min(15,independent*5);
 const total=sourceScore+geo+time+title+corroboration;
 return {score:total,band:total>=75?"starke Datengrundlage":total>=50?"mittlere Datengrundlage":"schwache Datengrundlage",factors:{source:sourceScore,coordinates:geo,timestamp:time,descriptiveTitle:title,independentSources:corroboration},caveat:"Bewertet nur Datenvollständigkeit und Quellenvielfalt – nicht die Wahrheit oder Schwere des Ereignisses."};
}
function analyzePixelSeries(frames,threshold=35){
 if(!Array.isArray(frames)||frames.length<2)throw new Error("Mindestens zwei Bilder werden benötigt.");
 const pairs=[];
 for(let i=1;i<frames.length;i++){
  const a=frames[i-1],b=frames[i];if(a.width!==b.width||a.height!==b.height)throw new Error("Bilder müssen vor dem Vergleich auf dieselbe Größe gebracht werden.");
  let changed=0,delta=0;const limit=threshold*4.41;
  for(let p=0;p<a.data.length;p+=4){const d=Math.abs(a.data[p]-b.data[p])+Math.abs(a.data[p+1]-b.data[p+1])+Math.abs(a.data[p+2]-b.data[p+2]);if(d>limit)changed++;delta+=d;}
  const count=a.width*a.height;pairs.push({from:a.name,to:b.name,changedPixels:changed,changedPercent:Number((changed/count*100).toFixed(3)),meanRgbAbsoluteDelta:Number((delta/(count*3)).toFixed(3)),width:a.width,height:a.height});
 }
 return {pairs,method:"Lokaler RGB-Pixelvergleich auf einheitlicher Auflösung; keine semantische Objektprüfung."};
}
window.FridayIntelligenceCore=Object.freeze({pointOf,timeOf,norm,jaccard,distanceKm,detectDuplicates,groupEvents,confidenceScore,analyzePixelSeries});
})();