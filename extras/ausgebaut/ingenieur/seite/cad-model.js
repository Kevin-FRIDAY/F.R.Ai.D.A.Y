/* FRIDAY CAD exchange layer.
 * Builds a named, parametric hydraulic-press assembly as closed triangle-mesh parts.
 * Exports OBJ, binary STL, BOM CSV and assembly JSON. This is mesh exchange, NOT B-Rep/STEP.
 */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const panel = $("#cadWorkspace");
  if (!panel) return;
  const state = { parts: [], model: null };
  const steelDensity = 7850, polyDensity = 1200;
  const mm = (v) => Math.max(1, Number(v) || 1);
  const vec = (a,b) => [b[0]-a[0],b[1]-a[1],b[2]-a[2]];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit = (v) => { const n=Math.hypot(...v)||1; return v.map(x=>x/n); };
  function triangle(a,b,c,out){ out.push({p:[a,b,c],n:unit(cross(vec(a,b),vec(a,c)))}); }
  function boxMesh(size,center){
    const [sx,sy,sz]=size.map(mm).map(v=>v/2),[x,y,z]=center;
    const p=[[-sx,-sy,-sz],[sx,-sy,-sz],[sx,sy,-sz],[-sx,sy,-sz],[-sx,-sy,sz],[sx,-sy,sz],[sx,sy,sz],[-sx,sy,sz]].map(q=>[q[0]+x,q[1]+y,q[2]+z]);
    const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]],out=[];
    for(const f of faces){triangle(p[f[0]],p[f[1]],p[f[2]],out);triangle(p[f[0]],p[f[2]],p[f[3]],out);}
    return out;
  }
  function cylinderMesh(radius,height,center,segments=32){
    const [cx,cy,cz]=center,r=mm(radius),h=mm(height),out=[];
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
      const p0=[cx+r*Math.cos(a),cy-h/2,cz+r*Math.sin(a)],p1=[cx+r*Math.cos(b),cy-h/2,cz+r*Math.sin(b)];
      const p2=[cx+r*Math.cos(b),cy+h/2,cz+r*Math.sin(b)],p3=[cx+r*Math.cos(a),cy+h/2,cz+r*Math.sin(a)];
      triangle(p0,p2,p1,out);triangle(p0,p3,p2,out);
      triangle([cx,cy-h/2,cz],p0,p1,out);triangle([cx,cy+h/2,cz],p2,p3,out);
    }
    return out;
  }
  function addBox(id,name,size,center,material="S355-Stahl",density=steelDensity,qty=1,kind="box",centers=null){
    const locations=centers||[center],triangles=locations.flatMap(c=>boxMesh(size,c)),volume=size[0]*size[1]*size[2]/1e9,mass=volume*density*locations.length;
    state.parts.push({id,name,kind,material,density_kg_m3:density,quantity:locations.length,dimensions_mm:size,centers_mm:locations,volume_each_m3:volume,mass_total_kg:mass,triangles});
  }
  function addCylinder(id,name,radius,height,center,material="Hydraulikstahl",density=steelDensity,qty=1){
    const triangles=cylinderMesh(radius,height,center),volume=Math.PI*radius*radius*height/1e9,mass=volume*density*qty;
    state.parts.push({id,name,kind:"cylinder",material,density_kg_m3:density,quantity:qty,dimensions_mm:{diameter:radius*2,height},center_mm:center,volume_each_m3:volume,mass_total_kg:mass,triangles});
  }
  function validateMesh(parts){
    let openEdges=0,degenerateTriangles=0,inwardComponents=0;const invalidParts=[];
    for(const part of parts){const edges=new Map();let signedVolume=0,partDegenerate=0,partOpen=0;
      for(const tri of part.triangles){const [a,b,c]=tri.p,ab=vec(a,b),ac=vec(a,c),area=Math.hypot(...cross(ab,ac))*.5;if(area<1e-8){degenerateTriangles++;partDegenerate++;}
        signedVolume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
        for(const [u,v] of [[a,b],[b,c],[c,a]]){const pointKey=q=>q.map(n=>Number(n.toFixed(6)).toString()).join(",");const key=[pointKey(u),pointKey(v)].sort().join("|");edges.set(key,(edges.get(key)||0)+1);}
      }
      for(const n of edges.values())if(n!==2){openEdges++;partOpen++;}
      if(signedVolume<=0)inwardComponents++;
      if(partOpen||partDegenerate||signedVolume<=0)invalidParts.push({id:part.id,openEdges:partOpen,degenerateTriangles:partDegenerate,signedVolume_mm3:signedVolume});
    }
    return{componentCount:parts.length,openEdges,degenerateTriangles,inwardComponents,closedComponents:parts.length-invalidParts.length,invalidParts,passed:openEdges===0&&degenerateTriangles===0&&inwardComponents===0};
  }
  function buildPress(){
    state.parts=[];
    const L=mm(Number($("#span")?.value||4.8)*1000),W=mm(Number($("#width")?.value||2.4)*1000),H=mm(Number($("#height")?.value||4.5)*1000);
    const tableW=mm(Number($("#tableWidth")?.value||1200)),tableD=mm(Number($("#tableDepth")?.value||900));
    const force=Number($("#pressForce")?.value||2500),stroke=Number($("#pressStroke")?.value||600);
    if(!Number.isFinite(force)||force<=0)throw Error("Presskraft muss eine positive Zahl sein.");
    if(!Number.isFinite(stroke)||stroke<=0||stroke>H*.5)throw Error("Der eingegebene Hub muss positiv sein und darf höchstens die halbe Maschinenhöhe betragen.");
    if(tableW>L*.75||tableD>W*.75)throw Error("Pressentisch überschreitet 75 % der Maschinenhülle. Bitte Maße oder Maschinenhülle anpassen.");
    const x=L*.37,z=W*.34,baseY=160,bedY=H*.25,topY=H*.88,strokeOffset=stroke*.25;
    addBox("F-001","Grundrahmen / Maschinenbett",[L*.94,W*.88,300],[0,baseY,0]);
    addBox("F-002","Portalstützen",[260,H*.78,260],[0,H*.5,0],"S355-Stahl",steelDensity,1,"box",[[-x,H*.5,-z],[x,H*.5,-z],[-x,H*.5,z],[x,H*.5,z]]);
    addBox("F-006","Oberholm / Pressenkopf",[L*.9,500,W*.82],[0,topY,0]);
    addBox("F-007","Pressentisch / Aufspannplatte",[tableW*1.35,380,tableD*1.35],[0,bedY,0]);
    addBox("F-008","Untere Werkzeugplatte",[tableW*.72,140,tableD*.72],[0,bedY+260,0],"Werkzeugstahl",steelDensity);
    addBox("F-009","Obere Werkzeugplatte",[tableW*.72,140,tableD*.72],[0,bedY+850-strokeOffset,0],"Werkzeugstahl",steelDensity);
    addBox("F-010","Stößel / Pressschlitten",[L*.42,320,W*.55],[0,bedY+1100-strokeOffset,0]);
    addCylinder("F-011","Hydraulikzylinder-Gehäuse",320,850,[0,topY-700,0]);
    addCylinder("F-012","Kolbenstange",145,900,[0,topY-1450-strokeOffset,0],"Vergütungsstahl");
    addBox("F-013","Führungsschienen",[110,H*.38,110],[0,H*.48,0],"Vergütungsstahl",steelDensity,1,"box",[[-x*.8,H*.48,-z*.72],[x*.8,H*.48,z*.72]]);
    addBox("F-015","Hydraulikaggregat",[850,1150,720],[-L*.58,H*.34,0],"Stahl / Hydraulikkomponenten",steelDensity);
    addBox("F-016","Schaltschrank",[600,1450,450],[L*.58,H*.36,0],"Stahlblech",steelDensity);
    addBox("F-017","Schutzscheiben / Einhausung",[70,H*.48,W*.72],[-L*.49,H*.48,0],"Polycarbonat",polyDensity);
    addBox("F-018","Schutzscheiben / Einhausung",[70,H*.48,W*.72],[L*.49,H*.48,0],"Polycarbonat",polyDensity);
    addBox("F-019","Bedienpult",[480,850,360],[L*.68,H*.3,0],"Stahlblech",steelDensity);
    addBox("F-020","Ankerplatten (schematisch)",[420,80,420],[0,30,0],"S355-Stahl",steelDensity,1,"box",[[-x,30,-z],[x,30,-z],[-x,30,z],[x,30,z]]);
    const meshValidation=validateMesh(state.parts);
    state.model={name:"Hydraulische Metallpresse – Konzeptbaugruppe",objectClass:"machine",units:"mm",meshValidation,envelope_mm:{length:L,width:W,height:H},pressForce_kN:force,stroke_mm:stroke,table_mm:{width:tableW,depth:tableD},partCount:state.parts.length,triangleCount:state.parts.reduce((n,p)=>n+p.triangles.length,0),massEstimate_kg:state.parts.reduce((n,p)=>n+p.mass_total_kg,0),massMethod:"Brutto-Hüllvolumen × angenommene Materialdichte; keine reale Bauteilmassenberechnung",geometryType:"closed_triangle_mesh_components",cadKernel:"not_connected"};
    return state.model;
  }
  function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function objText(){
    let out=["# FRIDAY Universal Workshop – concept mesh export","# Units: mm","# Not a B-Rep CAD model; not for manufacture."],offset=1;
    for(const p of state.parts){out.push("o "+p.id+"_"+p.name.replace(/[^A-Za-z0-9_-]/g,"_"));const verts=new Map();for(const t of p.triangles)for(const v of t.p){const k=v.join(",");if(!verts.has(k)){verts.set(k,offset);out.push("v "+v.join(" "));offset++;}}
      for(const t of p.triangles){const ids=t.p.map(v=>verts.get(v.join(",")));out.push("f "+ids.join(" "));}
    }
    return out.join("\n")+"\n";
  }
  function stlBlob(){
    const count=state.parts.reduce((n,p)=>n+p.triangles.length,0),buffer=new ArrayBuffer(84+count*50),view=new DataView(buffer);
    const header="FRIDAY CONCEPT MESH - UNITS=MM - NOT FOR MANUFACTURE";for(let i=0;i<header.length;i++)view.setUint8(i,header.charCodeAt(i));
    view.setUint32(80,count,true);let offset=84;
    for(const p of state.parts)for(const t of p.triangles){for(let i=0;i<3;i++)view.setFloat32(offset+i*4,t.n[i],true);offset+=12;for(const v of t.p){for(let i=0;i<3;i++)view.setFloat32(offset+i*4,v[i],true);offset+=12;}view.setUint16(offset,0,true);offset+=2;}
    return new Blob([buffer],{type:"model/stl"});
  }
  function csvText(){const rows=[["Teil-ID","Bauteil","Anzahl","Materialannahme","Abmessungen mm","Volumen je Teil m3","Masse gesamt kg","Status"],...state.parts.map(p=>[p.id,p.name,p.quantity,p.material,JSON.stringify(p.dimensions_mm),p.volume_each_m3.toFixed(6),p.mass_total_kg.toFixed(2),"Konzept / unvalidiert"] )];return rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(";")).join("\r\n");}

  function nativeAssemblyRequest(){
    if(!window.FridayCADConverter?.meshPartsToAssemblyRequest)throw new Error("Native CAD converter is not loaded.");
    return window.FridayCADConverter.meshPartsToAssemblyRequest(state.parts);
  }
  function exportNativeRequest(){
    const request=nativeAssemblyRequest();
    download("friday-metallpresse-occt-auftrag.json",new Blob([JSON.stringify(request,null,2)],{type:"application/json"}));
  }
  function render(){
    let model;
    try{model=buildPress();}catch(e){$("#cadStatus").textContent="CAD-Modell nicht erzeugt: "+e.message;$("#cadSummary").textContent="Eingaben prüfen";$("#cadMass").textContent="—";$("#cadParts").replaceChildren();return false;}
    const flat=[];
    for(const part of state.parts){const color=part.material==="Polycarbonat"?[.24,.57,.68]:/Hydraulik|Werkzeug|Verguetungs/.test(part.material)?[.95,.42,.14]:/Schaltschrank|Stahlblech/.test(part.material)?[.13,.17,.21]:[.48,.61,.7];for(const tri of part.triangles)for(const v of tri.p)flat.push(v[0]/1000,v[1]/1000,v[2]/1000,...color);}
    window.FridayWorkshopSetMesh?.(flat);
    $("#cadSummary").textContent=model.partCount+" benannte Baugruppen-Teile · "+model.triangleCount+" Dreiecke · "+model.envelope_mm.length+" × "+model.envelope_mm.width+" × "+model.envelope_mm.height+" mm";
    $("#cadMass").textContent=(model.massEstimate_kg/1000).toLocaleString("de-DE",{maximumFractionDigits:1})+" t (Brutto-Schätzung)";
    const tbody=$("#cadParts");tbody.replaceChildren();
    for(const p of state.parts){const tr=document.createElement("tr");for(const v of [p.id,p.name,p.quantity,p.material]){const td=document.createElement("td");td.textContent=v;tr.appendChild(td);}tbody.appendChild(tr);}
    $("#cadStatus").textContent=(model.meshValidation.passed?"Mesh-Topologie: "+model.meshValidation.closedComponents+" Komponenten geschlossen, ohne degenerierte Dreiecke. ":"Mesh-Topologieprüfung fehlgeschlagen. ")+"OBJ/STL bleiben triangulierte Konzeptgeometrie; ein vereinfachter nativer OCCT-Auftrag kann separat exportiert werden. Der Worker ist noch nicht mit Friday verbunden.";
    return model.meshValidation.passed;
  }
  function requirePress(){if($("#category")?.value!=="machine"){ $("#cadStatus").textContent="Der detaillierte Stücklisten-/Mesh-Export ist derzeit für die hydraulische Metallpresse verfügbar. Andere Objektklassen bleiben im allgemeinen Konzeptmodell.";return false;}return true;}
  $("#cadObj").addEventListener("click",()=>{if(requirePress()&&render())download("friday-metallpresse.obj",new Blob([objText()],{type:"text/plain"}));});
  $("#cadStl").addEventListener("click",()=>{if(requirePress()&&render())download("friday-metallpresse.stl",stlBlob());});
  $("#cadBom").addEventListener("click",()=>{if(requirePress()&&render())download("friday-metallpresse-stueckliste.csv",new Blob([csvText()],{type:"text/csv;charset=utf-8"}));});
  $("#cadJson").addEventListener("click",()=>{if(requirePress()&&render()){const clean={...state.model,parts:state.parts.map(({triangles,...p})=>p)};download("friday-metallpresse-baugruppe.json",new Blob([JSON.stringify(clean,null,2)],{type:"application/json"}));}});
  $("#cadNative").addEventListener("click",()=>{if(requirePress()&&render()){try{exportNativeRequest();$("#cadStatus").textContent="OCCT-Auftrag exportiert. Er enthält vereinfachte Hüllkörper und ist noch nicht mit einem Friday-Server verbunden.";}catch(e){$("#cadStatus").textContent=e.message;}}});
  $("#generate").addEventListener("click",()=>{if($("#category").value==="machine")render();});$("#category").addEventListener("change",()=>{if(requirePress())render();});
  if($("#category").value==="machine")render();
  window.FridayCAD={buildPress:()=>buildPress(),getParts:()=>state.parts.map(({triangles,...p})=>({...p,triangleCount:triangles.length})),getMeshValidation:()=>state.model?.meshValidation||null,getModel:()=>state.model,exportOBJ:objText,exportSTL:stlBlob,exportNativeRequest:nativeAssemblyRequest};
})();