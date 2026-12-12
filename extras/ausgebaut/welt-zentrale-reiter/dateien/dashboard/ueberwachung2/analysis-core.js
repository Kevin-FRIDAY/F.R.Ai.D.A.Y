/* FRIDAY Überwachung 2 · deterministic local analysis core */
(() => {
  "use strict";
  const validPosition = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] >= -180 && p[0] <= 180 && p[1] >= -90 && p[1] <= 90;
  const radians = n => n * Math.PI / 180;
  function haversine(a,b) { const dLat=radians(b[1]-a[1]),dLng=radians(b[0]-a[0]),lat1=radians(a[1]),lat2=radians(b[1]);const h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2;return 6371008.8*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h))); }
  function ringArea(ring) { let sum=0;for(let i=0;i<ring.length-1;i++){const p1=ring[i],p2=ring[i+1];sum+=radians(p2[0]-p1[0])*(2+Math.sin(radians(p1[1]))+Math.sin(radians(p2[1])));}return Math.abs(sum*6371008.8*6371008.8/2); }
  function analyzeGeometry(geometry,stats) {
    if(!geometry||typeof geometry!=="object")throw new Error("Geometrie fehlt");
    if(geometry.type==="GeometryCollection"){if(!Array.isArray(geometry.geometries)||!geometry.geometries.length)throw new Error("Geometriesammlung ungültig");geometry.geometries.forEach(g=>analyzeGeometry(g,stats));return;}
    const allowed=["Point","MultiPoint","LineString","MultiLineString","Polygon","MultiPolygon"];
    if(!allowed.includes(geometry.type))throw new Error("Geometrietyp nicht unterstützt: "+geometry.type);
    const positions=[];const walk=value=>{if(validPosition(value)){positions.push(value);return;}if(!Array.isArray(value))throw new Error("Koordinatenstruktur ungültig");value.forEach(walk);};walk(geometry.coordinates);
    if(!positions.length)throw new Error("Keine gültigen Koordinaten");
    const lineLength=line=>{if(!Array.isArray(line)||line.length<2)throw new Error("Linie benötigt mindestens zwei Punkte");for(let i=1;i<line.length;i++)stats.lengthM+=haversine(line[i-1],line[i]);};
    const polygonArea=polygon=>{if(!Array.isArray(polygon)||!polygon.length)throw new Error("Polygonring fehlt");polygon.forEach(ring=>{if(!Array.isArray(ring)||ring.length<4||Math.abs(ring[0][0]-ring[ring.length-1][0])>1e-10||Math.abs(ring[0][1]-ring[ring.length-1][1])>1e-10)throw new Error("Polygonring muss mindestens vier Punkte haben und geschlossen sein");});stats.areaM2+=Math.max(0,ringArea(polygon[0])-polygon.slice(1).reduce((sum,ring)=>sum+ringArea(ring),0));polygon.forEach(ring=>{for(let i=1;i<ring.length;i++)stats.perimeterM+=haversine(ring[i-1],ring[i]);});};
    if(geometry.type==="LineString")lineLength(geometry.coordinates);
    if(geometry.type==="MultiLineString")geometry.coordinates.forEach(lineLength);
    if(geometry.type==="Polygon")polygonArea(geometry.coordinates);
    if(geometry.type==="MultiPolygon")geometry.coordinates.forEach(polygonArea);
    positions.forEach(([lng,lat])=>{stats.minLng=Math.min(stats.minLng,lng);stats.maxLng=Math.max(stats.maxLng,lng);stats.minLat=Math.min(stats.minLat,lat);stats.maxLat=Math.max(stats.maxLat,lat);});
    stats.vertices+=positions.length;stats.geometryTypes[geometry.type]=(stats.geometryTypes[geometry.type]||0)+1;
  }
  function analyzeGeoJSON(raw,sourceFile="GeoJSON") {
    const features=raw?.type==="FeatureCollection"?raw.features:raw?.type==="Feature"?[raw]:[{type:"Feature",properties:{},geometry:raw}];
    if(!Array.isArray(features)||features.length>10000)throw new Error("FeatureCollection ungültig oder über dem 10.000-Feature-Limit.");
    const stats={featureCount:0,invalidFeatures:0,vertices:0,lengthM:0,perimeterM:0,areaM2:0,minLng:Infinity,maxLng:-Infinity,minLat:Infinity,maxLat:-Infinity,geometryTypes:{}},validFeatures=[];
    for(const feature of features){try{if(feature?.type!=="Feature")throw new Error("Feature ungültig");const local={vertices:0,lengthM:0,perimeterM:0,areaM2:0,minLng:Infinity,maxLng:-Infinity,minLat:Infinity,maxLat:-Infinity,geometryTypes:{}};analyzeGeometry(feature.geometry,local);stats.featureCount++;stats.vertices+=local.vertices;stats.lengthM+=local.lengthM;stats.perimeterM+=local.perimeterM;stats.areaM2+=local.areaM2;stats.minLng=Math.min(stats.minLng,local.minLng);stats.maxLng=Math.max(stats.maxLng,local.maxLng);stats.minLat=Math.min(stats.minLat,local.minLat);stats.maxLat=Math.max(stats.maxLat,local.maxLat);Object.entries(local.geometryTypes).forEach(([type,count])=>stats.geometryTypes[type]=(stats.geometryTypes[type]||0)+count);validFeatures.push(feature);}catch{stats.invalidFeatures++;}}
    if(!validFeatures.length)throw new Error("Keine gültigen GeoJSON-Geometrien gefunden.");
    const bounds=Number.isFinite(stats.minLng)?{west:stats.minLng,south:stats.minLat,east:stats.maxLng,north:stats.maxLat,center:{lng:(stats.minLng+stats.maxLng)/2,lat:(stats.minLat+stats.maxLat)/2}}:null;
    const report={format:"friday-geospatial-analysis",version:1,createdAt:new Date().toISOString(),sourceFile,featureCount:stats.featureCount,invalidFeatures:stats.invalidFeatures,vertices:stats.vertices,geometryTypes:stats.geometryTypes,totalLineLengthKm:Number((stats.lengthM/1000).toFixed(3)),polygonPerimeterKm:Number((stats.perimeterM/1000).toFixed(3)),polygonAreaKm2:Number((stats.areaM2/1e6).toFixed(3)),bounds,method:"Spherical haversine distance and spherical ring-area approximation. Polygon areas are approximate; dateline-crossing geometries may need specialized geodesic handling.",privacy:"GeoJSON is parsed locally in browser and not uploaded."};
    return {data:{type:"FeatureCollection",features:validFeatures},stats,report};
  }
  function comparePixels(pixelsA,pixelsB,threshold=35) {
    if(!pixelsA||!pixelsB||pixelsA.length!==pixelsB.length||pixelsA.length%4!==0)throw new Error("Pixelpuffer haben unterschiedliche oder ungültige Größen.");
    if(!Number.isFinite(threshold)||threshold<0||threshold>100)throw new Error("Schwellenwert muss zwischen 0 und 100 liegen.");
    const heatData=new Uint8ClampedArray(pixelsA.length),limit=threshold*4.41;let changedPixels=0,totalDelta=0;
    for(let i=0;i<pixelsA.length;i+=4){const delta=Math.abs(pixelsA[i]-pixelsB[i])+Math.abs(pixelsA[i+1]-pixelsB[i+1])+Math.abs(pixelsA[i+2]-pixelsB[i+2]);const changed=delta>limit;if(changed)changedPixels++;totalDelta+=delta;heatData[i]=255;heatData[i+1]=changed?40:0;heatData[i+2]=changed?20:0;heatData[i+3]=changed?Math.min(235,90+delta/3):0;}
    const totalPixels=pixelsA.length/4;return {heatData,changedPixels,totalPixels,changedPercent:Number((changedPixels/totalPixels*100).toFixed(3)),meanRgbAbsoluteDelta:Number((totalDelta/(totalPixels*3)).toFixed(3))};
  }
  window.FridayAnalysisCore=Object.freeze({validPosition,haversine,ringArea,analyzeGeoJSON,comparePixels});
})();
