class CubeStudio extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({mode:'open'});
    root.innerHTML = `<style>
*{box-sizing:border-box}:host{display:block;background:#faf9f5;color:#352b31;font:15px/1.45 system-ui,sans-serif}h1{margin:0 0 14px;color:#5c0029;font:normal clamp(32px,4vw,52px) Georgia,serif;letter-spacing:-.04em}.studio{border:1px solid #857c8d;border-radius:12px;overflow:hidden;background:white}.bar,.strip,.controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.bar,.strip{padding:10px 12px}.bar{background:#352b31;color:white}.bar select{background:#51454d;color:white}.strip{border-top:1px solid #ccc4ca;min-height:42px}.split{display:grid;grid-template-columns:minmax(0,1fr) 248px}.viewport{position:relative;background:radial-gradient(ellipse at 50% 45%,#183651,#071624 80%)}.viewport canvas{display:block;width:100%;height:clamp(360px,54vh,650px);touch-action:none;outline-offset:-3px}.hud{position:absolute;top:12px;left:14px;color:#e1e8e4;pointer-events:none;font:13px ui-monospace,monospace}aside{padding:14px;background:#f6f4f4;overflow:auto}h2{font-size:15px;margin:16px 0 7px}h2:first-child{margin-top:0}button,select,input{font:inherit;border-radius:5px;border:1px solid #aaa0a9;padding:5px 8px;background:white;color:#352b31}button{cursor:pointer}button:hover{border-color:#894369}button:disabled{opacity:.45;cursor:default}button[aria-pressed=true]{background:#acf7c1;border-color:#557361}button:focus-visible,select:focus-visible,input:focus-visible,canvas:focus-visible{outline:3px solid #94bfbe}select{max-width:100%}aside select{width:100%}.props{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.props label{font-size:12px}.props input{width:100%}p{margin:8px 0}details{margin:12px}summary{cursor:pointer}small{color:#5b5358}#message{flex:1;min-width:180px}#axes{display:flex;gap:4px}@media(max-width:680px){.split{grid-template-columns:1fr}aside{padding:12px}.viewport canvas{height:340px}.bar{gap:4px}.bar button{padding:4px 6px}}
</style><h1>Cube studio</h1><div class="studio"><div class="bar"><select aria-label="Editing mode" id="mode"><option value="object">Object mode</option><option value="face">Edit faces</option><option value="edge">Edit edges</option><option value="vertex">Edit vertices</option></select><button id="undo">Undo</button><button id="redo">Redo</button><button id="fit">Fit city</button><button id="frame">Frame selection</button><select id="view" aria-label="Camera view"><option>Orbit view</option><option>Front</option><option>Right</option><option>Top</option></select><button id="wire">Wireframe</button></div>
<div class="split"><div class="viewport"><canvas tabindex="0" aria-label="Interactive 3D viewport. Select geometry by clicking. Use the toolbar or keyboard shortcuts to transform it."></canvas><div class="hud" id="hud"></div></div><aside><h2>Scene objects</h2><select aria-label="Selected object" id="objects"></select><div class="controls"><button id="add">Add cube</button><button id="duplicate">Duplicate</button><button id="remove">Delete</button></div><h2>Transform</h2><div class="controls" id="tools"></div><h2>Axis constraint</h2><div id="axes"></div><section id="properties"></section><section id="mesh" hidden><h2>Face tools</h2><div class="controls"><button id="extrude">Extrude</button><button id="inset">Inset</button><button id="subdivide">Subdivide mesh</button></div></section></aside></div>
<div class="strip"><span role="status" id="message"></span><small>Orbit: drag background or right-drag · Zoom: scroll · Pan: Shift + right-drag</small></div>
<details><summary>Keyboard shortcuts</summary><p>G moves, R rotates, S scales. Choose X, Y or Z to constrain the transform, then drag on the selected shape. In Edit mode, click a vertex, edge or face first. E extrudes a face and I insets it. Tab switches modes. Shift+D duplicates an object. Delete removes the object or selected geometry. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes. F frames the selection. Escape cancels a drag.</p></details></div>
`;
    'use strict';
    const $=id=>root.getElementById(id), canvas=root.querySelector('canvas'), ctx=canvas.getContext('2d');
    const axes=['X','Y','Z'], initialFaces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
    let seq=0;
    function cube(){return {name:'Cube '+(++seq),p:[0,0,0],r:[0,0,0],s:[1,1,1],v:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],f:structuredClone(initialFaces)}}
    let objects=[cube()],active=0, mode='object',pick=[],face=-1,tool='Select',axis='Free',wire=false;
    let yaw=.55,pitch=.65,zoom=.52,pan=[0,0],target=[0,0,0],drag=null,polys=[],verts=[],edges=[],unit=1;
    const undo=[],redo=[], storageKey='groveform:cube-studio:1';
    function snapshot(){return JSON.stringify({objects,active,seq})}
    function restore(raw){const v=JSON.parse(raw);objects=v.objects;active=v.active;seq=v.seq;pick=[];face=-1}
    try{const raw=sessionStorage.getItem(storageKey);if(raw)restore(raw)}catch{}
    function persist(){try{sessionStorage.setItem(storageKey,snapshot())}catch{}}
    function remember(before){if(before===snapshot())return;undo.push(before);if(undo.length>75)undo.shift();redo.length=0;persist()}
    function change(fn){const before=snapshot();fn();remember(before);sync()}
    function travel(from,to){if(!from.length)return;to.push(snapshot());restore(from.pop());sync();persist()}
    function notify(t){$('message').textContent=t}
    const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k);
    function center(v){return v.length?mul(v.reduce(add,[0,0,0]),1/v.length):[0,0,0]}
    function rotate(p,a,t){const q=p.slice(),i=(a+1)%3,j=(a+2)%3,c=Math.cos(t),s=Math.sin(t);q[i]=p[i]*c-p[j]*s;q[j]=p[i]*s+p[j]*c;return q}
    function world(o,v){let p=v.map((x,i)=>x*o.s[i]);o.r.forEach((a,i)=>p=rotate(p,i,a*Math.PI/180));return add(p,o.p)}
    let viewWidth=0,viewHeight=0;
    function project(p){const [x,y,z]=sub(p,target),c=Math.cos(yaw),s=Math.sin(yaw),d=x*s+y*c;return [viewWidth/2+pan[0]+unit*(x*c-y*s),viewHeight/2+pan[1]-unit*(z*Math.cos(pitch)-d*Math.sin(pitch)),d*Math.cos(pitch)+z*Math.sin(pitch)]}
    function line(a,b,color,w=1){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...a.slice(0,2));ctx.lineTo(...b.slice(0,2));ctx.stroke()}
    const gridColumns=16, gridRows=16, blockWidth=2.25, blockDepth=1.875;
    const halfWidth=gridColumns*blockWidth/2, halfDepth=gridRows*blockDepth/2;
    function createCity(){
     const faces=[], paths=[];
     const riverX=y=>4.6+1.2*Math.sin(.42*y);
     function elevation(x,y){
       const hill=.95*Math.exp(-((x+5)**2+(y-3)**2)/13)+.56*Math.exp(-((x+3)**2+(y+6)**2)/10);
       const valley=.28*Math.exp(-((x-riverX(y))**2)/1.8);
       return -1.26+hill+.13*Math.sin(.68*x+.4*y)-valley;
     }
     const ground=(x,y,lift=0)=>[x,y,elevation(x,y)+lift];
     function surface(points,fill,stroke){faces.push({points,mid:center(points),fill,stroke})}
     // Triangulate the relief and intersect each triangle with horizontal elevation planes.
     function triangle(points){
       const levels=points.map(p=>p[2]),lo=Math.min(...levels),hi=Math.max(...levels);
       surface(points,'rgba(42,124,194,.19)',null);
       for(let z=Math.ceil(lo/.12)*.12;z<=hi;z+=.12){
         const cross=[];
         points.forEach((a,i)=>{const b=points[(i+1)%3];if((a[2]<z)===(b[2]<z))return;
           const t=(z-a[2])/(b[2]-a[2]);cross.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),z+.008])});
         if(cross.length===2)paths.push({points:cross,color:'rgba(91,199,255,.53)',width:.9});
       }
     }
     for(let x=-halfWidth;x<halfWidth;x+=.75)for(let y=-halfDepth;y<halfDepth;y+=.75){
       const a=ground(x,y),b=ground(x+.75,y),c=ground(x+.75,y+.75),d=ground(x,y+.75);
       triangle([a,b,c]);triangle([a,c,d]);
     }
     for(let y=-halfDepth;y<halfDepth;y+=.25){
       const bank=(v,side)=>ground(riverX(v)+side*.43,v,.025);
       surface([bank(y,-1),bank(y,1),bank(y+.25,1),bank(y+.25,-1)],'rgba(45,194,255,.48)',null);
     }
     function street(fixed,vertical){
       const points=[],limit=vertical?halfDepth:halfWidth;
       for(let n=-limit;n<=limit;n+=.25)points.push(vertical?ground(fixed,n,.04):ground(n,fixed,.04));
       paths.push({points,color:'rgba(136,215,255,.59)',width:1.6});
     }
     for(let x=-halfWidth;x<=halfWidth;x+=blockWidth)street(x,true);
     for(let y=-halfDepth;y<=halfDepth;y+=blockDepth)street(y,false);
     // A repeatable mix of courtyard blocks, mid-rise offices and downtown towers.
     for(let col=0;col<gridColumns;col++)for(let row=0;row<gridRows;row++)for(let lot=0;lot<2;lot++){
       const x=-halfWidth+(col+.27+.46*lot)*blockWidth,y=-halfDepth+(row+.5)*blockDepth;
       const seed=(col*37+row*17+lot*61)%101;
       if(Math.abs(x-riverX(y))<1.1||Math.hypot(x,y)<1.8||seed%11===0)continue;
       const w=.28+.07*(seed%3),d=.42+.08*(seed%4);
       const bottom=[[x-w,y-d],[x+w,y-d],[x+w,y+d],[x-w,y+d]].map(([u,v])=>ground(u,v,.035));
       const height=Math.max(...bottom.map(p=>p[2]))+.25+seed%5*.12+1.8*Math.exp(-((x+3)**2+(y+2)**2)/7);
       const roof=bottom.map(([u,v])=>[u,v,height]);
       bottom.forEach((p,i)=>{const j=(i+1)%4;surface([p,bottom[j],roof[j],roof[i]],i%2?'rgba(38,116,185,.27)':'rgba(61,158,220,.29)','rgba(100,204,255,.43)')});
       surface(roof,'rgba(94,191,246,.48)','rgba(152,225,255,.76)');
     }
     return {faces,paths};
    }
    const city=createCity(),cityLayer=document.createElement('canvas');
    let cityKey='';
    function drawCity(w,h,dpr){
     const key=[w,h,dpr,yaw,pitch,zoom,...pan,...target].join(',');
     if(key!==cityKey){
       cityKey=key;cityLayer.width=canvas.width;cityLayer.height=canvas.height;
       const g=cityLayer.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
       function path(points){g.beginPath();points.forEach((p,i)=>{const [x,y]=project(p);if(i)g.lineTo(x,y);else g.moveTo(x,y)})}
       function paint(f){path(f.points);g.closePath();g.fillStyle=f.fill;g.fill();if(f.stroke){g.strokeStyle=f.stroke;g.lineWidth=.8;g.stroke()}}
       // Draw the surface and its markings first, then depth-sort the transparent architecture.
       const buildings=[];
       for(const f of city.faces){if(f.stroke)buildings.push({f,z:project(f.mid)[2]});else paint(f)}
       for(const p of city.paths){path(p.points);g.strokeStyle=p.color;g.lineWidth=p.width;g.stroke()}
       buildings.sort((a,b)=>a.z-b.z).forEach(({f})=>paint(f));
     }
     ctx.drawImage(cityLayer,0,0,w,h);
    }
    function draw(){
     const w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio||1;
     if(!w||!h)return;viewWidth=w;viewHeight=h;
     if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
     ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);unit=Math.min(w,h)*.115*zoom;
     drawCity(w,h,dpr);
     polys=[];verts=[];edges=[];
     objects.forEach((o,oi)=>{const points=o.v.map(v=>project(world(o,v)));
     if(oi===active){verts=points;const unique=new Map();for(const f of o.f)f.forEach((a,i)=>{const b=f[(i+1)%f.length];unique.set([a,b].sort((x,y)=>x-y).join(','),[a,b])});edges=[...unique.values()]}
     o.f.forEach((ids,fi)=>{const points2=ids.map(i=>points[i]);polys.push({oi,fi,pts:points2,depth:center(points2)[2]})})});
     polys.sort((a,b)=>a.depth-b.depth);
     polys.forEach(({oi,fi,pts})=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
     if(!wire){ctx.fillStyle=oi===active&&fi===face&&mode==='face'?'#dfbb8f':['#9caaa9','#cfddce','#869798','#adbfbc','#99acac','#b6c4bd'][fi%6];ctx.fill()}
     ctx.strokeStyle=oi===active?'#f6bc75':'#6d7d80';ctx.lineWidth=oi===active?1.8:1;ctx.stroke()});
     if(mode==='vertex'||mode==='edge'){if(mode==='edge'&&pick.length===2)line(verts[pick[0]],verts[pick[1]],'#ffb351',4);
     verts.forEach(([x,y],i)=>{ctx.fillStyle=pick.includes(i)?'#ffd893':'#403a40';ctx.beginPath();ctx.arc(x,y,3.5,0,2*Math.PI);ctx.fill()})}
     $('hud').textContent=($('view').value)+' · '+(objects[active]?.name||'No selection');
    }
    function pointIn(x,y,pts){let inside=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [a,b]=pts[i],[c,d]=pts[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside}return inside}
    function dist(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)}
    function setTool(t){tool=t;sync();notify(t==='Select'?'Click to select.':'Drag selected geometry to '+t.toLowerCase()+'.')}
    function controls(id,values,fn){for(const name of values){const b=document.createElement('button');b.textContent=name;b.onclick=()=>fn(name);$(id).append(b)}}
    controls('tools',['Select','Move','Rotate','Scale'],setTool);
    controls('axes',['Free',...axes],a=>{axis=a;sync()});
    function sync(){
     const o=objects[active];$('mode').value=mode;$('objects').replaceChildren(...objects.map((obj,i)=>new Option(obj.name,i,false,i===active)));$('objects').selectedIndex=active;
     for(const [id,selected] of [['tools',tool],['axes',axis]])for(const b of $(id).children)b.setAttribute('aria-pressed',b.textContent===selected);
     $('wire').setAttribute('aria-pressed',wire);$('undo').disabled=!undo.length;$('redo').disabled=!redo.length;$('duplicate').disabled=!o||mode!=='object';$('remove').disabled=!o||(mode!=='object'&&!pick.length);
     $('mesh').hidden=mode!=='face';$('extrude').disabled=$('inset').disabled=!o||face<0;
     const box=$('properties');box.replaceChildren();
     if(o&&mode==='object')for(const [key,title] of [['p','Location'],['r','Rotation (°)'],['s','Scale']]){
     const heading=document.createElement('h2');heading.textContent=title;const grid=document.createElement('div');grid.className='props';box.append(heading,grid);
     axes.forEach((a,i)=>{const label=document.createElement('label'),inp=document.createElement('input');label.textContent=a;inp.type='number';inp.step=key==='r'?'5':'0.1';inp.value=+o[key][i].toFixed(3);inp.setAttribute('aria-label',title+' '+a);inp.onchange=()=>{if(!Number.isFinite(inp.valueAsNumber)||(key==='s'&&inp.valueAsNumber===0)){sync();return}change(()=>o[key][i]=inp.valueAsNumber)};label.append(inp);grid.append(label)})}
     draw();
    }
    function selectMode(m){mode=m;pick=[];face=-1;tool='Select';sync();notify(m==='object'?'Click a cube to select it.':'Click a '+m+' to select it.')}
    $('mode').onchange=e=>selectMode(e.target.value);
    $('objects').onchange=e=>{active=+e.target.value;pick=[];face=-1;sync()};
    $('add').onclick=()=>change(()=>{objects.push(cube());active=objects.length-1;selectMode('object')});
    $('duplicate').onclick=()=>change(()=>{const o=structuredClone(objects[active]);o.name='Cube '+(++seq);o.p[0]+=2.4;objects.push(o);active=objects.length-1});
    $('remove').onclick=()=>change(()=>{const o=objects[active];if(mode==='object'){objects.splice(active,1);active=Math.min(active,objects.length-1)}else if(mode==='face')o.f.splice(face,1);else{
     const removed=new Set(pick);o.f=o.f.filter(f=>mode==='vertex'?!f.some(i=>removed.has(i)):!f.some((a,i)=>removed.has(a)&&removed.has(f[(i+1)%f.length])));
     if(mode==='vertex'){const ids=o.v.map((_,i)=>i).filter(i=>!removed.has(i));o.v=ids.map(i=>o.v[i]);o.f=o.f.map(f=>f.map(i=>ids.indexOf(i)))}}
     pick=[];face=-1});
    $('subdivide').onclick=()=>{
     const o=objects[active];
     if(!o||!o.f.length)return;
     if(o.f.length>1500){notify('Undo a subdivision before adding more detail.');return}
     change(()=>{
       const midpoints=new Map(),quads=[];
       for(const f of o.f){
         const middle=o.v.push(center(f.map(i=>o.v[i])))-1;
         const ring=f.map((a,i)=>{
           const b=f[(i+1)%f.length],key=[Math.min(a,b),Math.max(a,b)].join(',');
           if(!midpoints.has(key))midpoints.set(key,o.v.push(center([o.v[a],o.v[b]]))-1);
           return midpoints.get(key);
         });
         f.forEach((v,i)=>quads.push([v,ring[i],middle,ring[(i+ring.length-1)%ring.length]]));
       }
       o.f=quads;face=-1;pick=[];
     });
     notify('Each face was divided into smaller quads.');
    };
    function modifyFace(kind){change(()=>{const o=objects[active],old=o.f[face],points=old.map(i=>o.v[i]),mid=center(points),a=sub(points[1],points[0]),b=sub(points[2],points[0]);const n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
     const ids=points.map(p=>o.v.push(kind==='Inset'?add(mid,mul(sub(p,mid),.7)):add(p,mul(n,.5/(Math.hypot(...n)||1))))-1);
     old.forEach((v,i)=>{const j=(i+1)%old.length;o.f.push([v,old[j],ids[j],ids[i]])});o.f[face]=ids;pick=ids.slice()});notify(kind==='Inset'?'Face inset by 30%.':'Face extruded by 0.5 local units.')}
    $('extrude').onclick=()=>modifyFace('Extrude');$('inset').onclick=()=>modifyFace('Inset');
    $('undo').onclick=()=>travel(undo,redo);$('redo').onclick=()=>travel(redo,undo);
    $('wire').onclick=()=>{wire=!wire;sync()};
    $('view').onchange=e=>{[yaw,pitch]=({'Front':[0,0],'Right':[Math.PI/2,0],'Top':[0,Math.PI/2],'Orbit view':[.65,.49]})[e.target.value];draw()};
    $('fit').onclick=()=>{
     target=[0,0,0];pan=[0,0];
     const across=2*(Math.abs(Math.cos(yaw))*halfWidth+Math.abs(Math.sin(yaw))*halfDepth);
     const deep=2*(Math.abs(Math.sin(yaw))*halfWidth+Math.abs(Math.cos(yaw))*halfDepth);
     const height=deep*Math.abs(Math.sin(pitch))+5*Math.abs(Math.cos(pitch));
     zoom=.90*Math.min(viewWidth/across,viewHeight/height)/(Math.min(viewWidth,viewHeight)*.115);
     draw();
    };
    $('frame').onclick=()=>{const o=objects[active];const points=o?.v.map(v=>world(o,v))||[];target=center(points);pan=[0,0];zoom=points.length?Math.min(15,2.5/Math.max(.1,...points.map(p=>Math.hypot(...sub(p,target))))):1;draw()};
    function nearest(x,y,choices,distance,limit){return choices.map((item,i)=>({i,d:distance(item)})).filter(v=>v.d<=limit).sort((a,b)=>a.d-b.d)[0]?.i}
    canvas.oncontextmenu=e=>e.preventDefault();
    canvas.onpointerdown=e=>{
     canvas.focus();canvas.setPointerCapture(e.pointerId);const x=e.offsetX,y=e.offsetY;let action='orbit';
     if(e.button===1||e.button===2)action=e.shiftKey?'pan':'orbit';
     else if(e.button===0){const hit=[...polys].reverse().find(p=>pointIn(x,y,p.pts));
     if(mode==='object'&&hit){active=hit.oi;action='object'}
     if(mode==='face'&&hit?.oi===active){face=hit.fi;pick=objects[active].f[face].slice();action='edit'}
     if(mode==='vertex'){const i=nearest(x,y,verts,v=>Math.hypot(x-v[0],y-v[1]),12);if(i!==undefined){pick=[i];action='edit'}}
     if(mode==='edge'){const i=nearest(x,y,edges,([a,b])=>dist(x,y,verts[a],verts[b]),10);if(i!==undefined){pick=edges[i].slice();action='edit'}}
     }
     drag={x,y,action,before:snapshot(),start:structuredClone(objects[active]),yaw,pitch,pan:pan.slice()};sync();
    };
    canvas.onpointermove=e=>{
     if(!drag)return;const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y;
     if(drag.action==='orbit'){yaw=drag.yaw+dx*.009;pitch=Math.max(-1.55,Math.min(1.55,drag.pitch+dy*.009));$('view').value='Orbit view'}
     else if(drag.action==='pan')pan=[drag.pan[0]+dx,drag.pan[1]+dy];
     else if(tool!=='Select'){
     const o=objects[active],base=drag.start,k=axes.indexOf(axis),rot=(dx-dy)*.012,s=Math.exp(Math.max(-5,Math.min(5,(dx-dy)*.009)));
     const groundDepth=dy/(unit*Math.max(.2,Math.abs(Math.sin(pitch))))*Math.sign(Math.sin(pitch)||1);
     const delta=k<0?[dx*Math.cos(yaw)/unit+groundDepth*Math.sin(yaw),-dx*Math.sin(yaw)/unit+groundDepth*Math.cos(yaw),0]:axes.map((_,i)=>i===k?(dx-dy)/unit:0);
     if(mode==='object'){if(tool==='Move')o.p=add(base.p,delta);if(tool==='Rotate')o.r=base.r.map((v,i)=>v+(i===(k<0?2:k)?rot*180/Math.PI:0));if(tool==='Scale')o.s=base.s.map((v,i)=>v*(k<0||k===i?s:1))}
     else{const mid=center(pick.map(i=>base.v[i]));for(const i of pick){const off=sub(base.v[i],mid);if(tool==='Move')o.v[i]=add(base.v[i],delta);if(tool==='Rotate')o.v[i]=add(mid,rotate(off,k<0?2:k,rot));if(tool==='Scale')o.v[i]=add(mid,off.map((v,j)=>v*(k<0||j===k?s:1)))}}
     }
     draw();
    };
    function endDrag(cancel){if(!drag)return;if(cancel){objects[active]=drag.start;if(active<0)delete objects[-1];yaw=drag.yaw;pitch=drag.pitch;pan=drag.pan}else remember(drag.before);drag=null;sync()}
    canvas.onpointerup=()=>endDrag(false);canvas.onpointercancel=()=>endDrag(true);
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.15,Math.min(15,zoom*Math.exp(-e.deltaY*.0015)));draw()},{passive:false});
    root.addEventListener('keydown',e=>{if(e.target.matches('input,select')||e.altKey)return;const k=e.key.toLowerCase();
     if((e.ctrlKey||e.metaKey)&&k==='z'){e.preventDefault();travel(e.shiftKey?redo:undo,e.shiftKey?undo:redo);return}
     if(e.ctrlKey||e.metaKey)return;if(k==='escape'){endDrag(true);return}if(drag)return;
     if(k==='tab'&&e.target===canvas&&!e.shiftKey){e.preventDefault();selectMode(mode==='object'?'face':'object');return}
     if(k==='delete')$('remove').click();else if(k==='d'&&e.shiftKey)$('duplicate').click();else if(k==='f')$('frame').click();else if(k==='e'&&mode==='face')$('extrude').click();else if(k==='i'&&mode==='face')$('inset').click();else if(['x','y','z'].includes(k)){axis=k.toUpperCase();sync()}else if(['g','r','s'].includes(k))setTool({g:'Move',r:'Rotate',s:'Scale'}[k]);
    });
    new ResizeObserver(draw).observe(canvas);sync();notify('Choose Move and drag the cube across the city. Use Z to change elevation.');
  }
}
customElements.define('cube-studio', CubeStudio);
