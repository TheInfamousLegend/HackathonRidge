class GreenStudio extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({mode:'open'});
    root.innerHTML = `<style>
      :host{display:block;color:#372d35;font:15px/1.45 system-ui,sans-serif}*{box-sizing:border-box}
      h1,h2,p{margin:0}h1{font:normal clamp(34px,4.6vw,62px) Georgia;color:#5c0029;letter-spacing:-.045em}
      h2{font:normal 24px Georgia;color:#5c0029}.intro{margin:5px 0 20px;color:#665b63}
      .studio{overflow:hidden;border:1px solid #857c8d;border-radius:14px;background:white}
      .bar,footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px}
      .bar{background:#382c37;color:white}.bar b{margin-right:auto}
      .split{display:grid;grid-template-columns:minmax(0,1fr) 270px}
      .viewport{position:relative;background:radial-gradient(ellipse at center,#193d51,#071724)}
      canvas{display:block;width:100%;height:clamp(410px,56vh,690px);touch-action:none}
      #tag{pointer-events:none;position:absolute;top:12px;left:12px;background:#142836eb;color:#ddf6e8;padding:5px 10px;border-radius:5px;font-size:13px}
      aside{background:#faf9f5;padding:18px;border-left:1px solid #d3cbd0}label{display:block;font-weight:600;margin:14px 0 5px}
      select,button{font:inherit;border:1px solid #978891;border-radius:6px;padding:6px 10px;background:white;color:#392d35}
      button{cursor:pointer}button:disabled{opacity:.48;cursor:default}select{width:100%}
      .tools{display:grid;gap:6px;margin:10px 0}.tools button{text-align:left}.tools [aria-pressed=true]{background:#acf7c1;border-color:#497660}
      .action{background:#5c0029;color:white;padding:9px 12px;width:100%;margin:12px 0 5px}
      #existing{margin:8px 0;padding-left:0;list-style:none}#existing li{display:flex;align-items:center;justify-content:space-between;gap:6px;border-top:1px solid #ddd3d8;padding:6px 0;font-size:14px}
      #existing button{font-size:13px}footer{border-top:1px solid #ddd3d8;justify-content:space-between}
      #status{color:#5c0029}small{color:#655b64}button:focus-visible,select:focus-visible{outline:3px solid #94bfbe}
      @media(max-width:760px){.split{grid-template-columns:1fr}canvas{height:360px}aside{border-left:0}.bar b{width:100%}}
    </style>
    <h1>Greenspace studio</h1><p class="intro">Select a building or open lot, then design its planting.</p>
    <div class="studio"><div class="bar"><b>District model</b><button id="orbit">Orbit view</button><button id="top">Top view</button><button id="out" aria-label="Zoom out">−</button><button id="in" aria-label="Zoom in">+</button><button id="undo">Undo</button><button id="redo">Redo</button></div>
    <div class="split"><div class="viewport"><canvas aria-label="3D city design map. Choose a site on the map or from the site selector."></canvas><span id="tag"></span></div>
    <aside><h2>Site design</h2><label for="site">Building or open lot</label><select id="site"></select>
    <label>Planting options</label><div class="tools"></div><label for="density">Planting density</label><select id="density"><option value="1">Light</option><option value="2" selected>Medium</option><option value="3">Dense</option></select>
    <button class="action" id="apply">Apply planting</button><ul id="existing"></ul></aside></div>
    <footer><span role="status" id="status"></span><small>Click to select · Drag to orbit · Shift-drag to pan · Scroll to zoom</small></footer></div>`;
    const $ = id => root.getElementById(id);
    const canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d');
    const project=this.dataset.project;
    const storageKey=project?'groveform:project:'+project+':v1':'groveform:green-studio:v1';
    let seed=crypto.getRandomValues(new Uint32Array(1))[0];
    if(project){
      try{
        const savedSeed=localStorage.getItem(storageKey+':seed');
        if(savedSeed!==null && /^\d+$/.test(savedSeed))seed=Number(savedSeed)>>>0;
        else localStorage.setItem(storageKey+':seed',String(seed));
      }catch{}
      root.querySelector('h1').textContent=this.dataset.name;
    }
    function random(){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      return seed/4294967296;
    }
    const city = createCity(project,random);
    const options = {
      roof:['Green roof','building'], terrace:['Rooftop trees','building'], wall:['Living façade','building'],
      park:['Pocket park','lot'], grove:['Tree grove','lot'], rain:['Rain garden','lot']
    };
    const sites = new Map(city.sites.map(s=>[s.id,s]));
    const nearest = type => city.sites.filter(s=>s.type===type).sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))[0];
    let site = nearest('building'), tool='roof', edits={};
    const past=[], future=[];
    if(project){
      const plants={alder:['grove','park'],harbour:['rain','park'],juniper:['park','grove']}[project];
      for(const s of city.sites){
        if(Math.hypot(s.x,s.y)>6)continue;
        if(s.type==='lot')edits[s.id]={[plants[0]]:2+Math.floor(random()*2),[plants[1]]:1+Math.floor(random()*2)};
        else if(random()<.32)edits[s.id]={[random()<.65?'roof':'terrace']:1+Math.floor(random()*3)};
      }
      site=nearest('lot');tool=plants[0];
    }
    try { const raw=localStorage.getItem(storageKey);
      const saved=raw===null?edits:JSON.parse(raw);edits={};
      for(const [id,features] of Object.entries(saved)){
        for(const [key,n] of Object.entries(features||{})){
          if(sites.has(id)&&options[key]?.[1]===sites.get(id).type&&[1,2,3].includes(n)) (edits[id]??={})[key]=n;
        }
      }
    } catch {}
    for(const type of ['building','lot']){
      const group=document.createElement('optgroup');group.label=type==='lot'?'Open lots':'Buildings';
      const list=city.sites.filter(s=>s.type===type).sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y));
      for(const s of list)group.append(new Option((type==='lot'?'Open lot ':'Building ')+s.id,s.id));
      $('site').append(group);
    }
    let yaw=.57,pitch=.72,scale=1,focus=[site.x,site.y],pan=[0,0],hits=[],drag=null,frame=0;
    function requestDraw(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
    function select(s,recenter){
      site=s;
      if(options[tool][1]!==s.type)tool=s.type==='lot'?'park':'roof';
      if(recenter){focus=[s.x,s.y];pan=[0,0]}
      $('density').value=String(edits[s.id]?.[tool]||2);
      refresh();
    }
    function refresh(){
      $('site').value=site.id;
      const group=root.querySelector('.tools');group.replaceChildren();
      for(const [key,[name,type]] of Object.entries(options)){
        if(type!==site.type)continue;
        const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',key===tool);
        b.onclick=()=>{tool=key;$('density').value=String(edits[site.id]?.[tool]||2);refresh()};group.append(b);
      }
      const features=edits[site.id]||{};$('existing').replaceChildren();
      for(const [key,n] of Object.entries(features)){
        const li=document.createElement('li');li.append(options[key][0]+' · '+['','Light','Medium','Dense'][n]);
        const b=document.createElement('button');b.textContent='Remove';b.setAttribute('aria-label','Remove '+options[key][0]);
        b.onclick=()=>update(key,0);li.append(b);$('existing').append(li);
      }
      $('undo').disabled=!past.length;$('redo').disabled=!future.length;
      $('apply').textContent=(features[tool]?'Update ':'Add ')+options[tool][0].toLowerCase();
      $('tag').textContent=(site.type==='lot'?'Open lot ':'Building ')+site.id;
      $('status').textContent=Object.keys(edits).length+' planted sites in this design';
      requestDraw();
    }
    function store(){refresh();try{localStorage.setItem(storageKey,JSON.stringify(edits))}catch{$('status').textContent='Design available for this session only.'}}
    function update(key,n){
      if((edits[site.id]?.[key]||0)===n)return;
      past.push(JSON.stringify(edits));if(past.length>75)past.shift();future.length=0;
      if(n)(edits[site.id]??={})[key]=n;
      else{delete edits[site.id][key];if(!Object.keys(edits[site.id]).length)delete edits[site.id]}
      store();
    }
    function travel(from,to){if(from.length){to.push(JSON.stringify(edits));edits=JSON.parse(from.pop());store()}}
    $('apply').onclick=()=>update(tool,Number($('density').value));
    $('undo').onclick=()=>travel(past,future);$('redo').onclick=()=>travel(future,past);
    $('site').onchange=()=>select(sites.get($('site').value),true);
    function zoom(k){scale=Math.min(4,Math.max(.2,scale*k));requestDraw()}
    $('in').onclick=()=>zoom(1.25);$('out').onclick=()=>zoom(.8);
    $('top').onclick=()=>{pitch=Math.PI/2;yaw=0;requestDraw()};
    $('orbit').onclick=()=>{pitch=.72;yaw=.57;requestDraw()};
    function draw(){
      const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
      const dpr=Math.min(2,devicePixelRatio||1),unit=Math.min(w,h)*.095*scale;
      if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);hits=[];
      const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
      function project([x,y,z]){
        x-=focus[0];y-=focus[1];const d=x*s+y*c;
        return [w/2+pan[0]+unit*(x*c-y*s),h/2+pan[1]+unit*(d*sp-(z+.7)*cp),d*cp+z*sp];
      }
      function path(points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))}
      function polygon(points,fill,stroke,id){
        const p=points.map(project);
        if(p.every(v=>v[0]<0)||p.every(v=>v[0]>w)||p.every(v=>v[1]<0)||p.every(v=>v[1]>h))return;
        path(p);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
        if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.85;ctx.stroke()}
        if(id)hits.push({id,p});
      }
      for(const f of city.faces)if(!f.stroke)polygon(f.points,f.fill);
      for(const p of city.paths){path(p.points.map(project));ctx.strokeStyle=p.color;ctx.lineWidth=p.width;ctx.stroke()}
      function canopy(x,y,z,r,id){
        const [a,b]=project([x,y,z]),[u,v]=project([x,y,z+r*1.4]);
        ctx.strokeStyle='#725b41';ctx.lineWidth=Math.max(1,r*unit*.22);ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(u,v);ctx.stroke();
        const radius=r*unit;
        const grad=ctx.createRadialGradient(u-radius*.28,v-radius*.38,0,u,v,radius);
        grad.addColorStop(0,'#ceef9f');grad.addColorStop(.5,'#77be7d');grad.addColorStop(1,'#39775c');
        ctx.fillStyle=grad;ctx.beginPath();ctx.arc(u,v,radius,0,Math.PI*2);ctx.fill();hits.push({id,u,v,radius});
      }
      function patch(s,sx,sy,color,z,dx=0,dy=0){
        polygon([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[s.x+dx+u*s.w*sx,s.y+dy+v*s.d*sy,z]),color,'#accfaa',s.id);
      }
      function planting(s){
        const e=edits[s.id]||{},z=s.z+.018;
        if(e.roof)patch(s,.47+.12*e.roof,.55+.11*e.roof,'#75ad73',z);
        if(e.park){patch(s,.94,.92,'#8fc782',z);patch(s,.15,.89,'#dfd2ad',z+.01)}
        if(e.rain)patch(s,.60,.24+.10*e.rain,'#6ebba9',z+.028,0,-s.d*.12);
        const count=e.terrace||e.grove||0;
        for(let i=0;i<count;i++)canopy(s.x+(i%2?-.44:.38)*s.w,s.y+(i-1)*s.d*.48,z,.17,s.id);
        if(e.park)for(let i=0;i<e.park;i++)canopy(s.x-.52*s.w,s.y+(i-1)*s.d*.53,z,.13,s.id);
      }
      for(const s of city.sites.filter(s=>s.type==='lot')){
        polygon(s.footprint,'#48716d','#7aabb1',s.id);planting(s);
      }
      const buildings=city.sites.filter(s=>s.type==='building').sort((a,b)=>project([a.x,a.y,a.z])[2]-project([b.x,b.y,b.z])[2]);
      for(const b of buildings){
        const {bottom,footprint:roof}=b;
        const sides=bottom.map((p,i)=>{const j=(i+1)%4;return {i,pts:[p,bottom[j],roof[j],roof[i]],depth:(project(p)[2]+project(bottom[j])[2])/2}}).sort((a,b)=>a.depth-b.depth);
        for(const side of sides){
          const wall=edits[b.id]?.wall;
          polygon(side.pts,'rgba(66,140,182,.55)','rgba(141,207,231,.62)',b.id);
          if(wall){
            const [a,d,topD,topA]=side.pts;
            const blend=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
            for(let j=0;j<wall;j++){const u=.12+j*.27;
              polygon([blend(a,d,u),blend(a,d,u+.18),blend(topA,topD,u+.18),blend(topA,topD,u)],'#64a578',null,b.id)}
          }
        }
        polygon(roof,'#688fa4','#a7d3e2',b.id);planting(b);
      }
      path(site.footprint.map(project));ctx.closePath();ctx.strokeStyle='#ffe1a3';ctx.lineWidth=2.5;ctx.stroke();
    }
    function hit(x,y){
      for(let i=hits.length-1;i>=0;i--){const h=hits[i];
        if(h.radius){if(Math.hypot(x-h.u,y-h.v)<=h.radius)return sites.get(h.id);continue}
        let inside=false;
        for(let k=0,j=h.p.length-1;k<h.p.length;j=k++){
          const [a,b]=h.p[k],[c,d]=h.p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
        }
        if(inside)return sites.get(h.id);
      }
    }
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw,pitch,pan:[...pan],panMode:e.shiftKey||e.button===1,moved:false}};
    canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)<4&&!drag.moved)return;drag.moved=true;
      if(drag.panMode)pan=[drag.pan[0]+dx,drag.pan[1]+dy];else{yaw=drag.yaw+dx*.009;pitch=Math.max(.16,Math.min(Math.PI/2,drag.pitch+dy*.008))}
      requestDraw()};
    canvas.onpointerup=e=>{if(drag&&!drag.moved){const s=hit(e.offsetX,e.offsetY);if(s)select(s,false)}drag=null};
    canvas.onpointercancel=()=>{drag=null};canvas.oncontextmenu=e=>e.preventDefault();
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015))},{passive:false});
    new ResizeObserver(requestDraw).observe(canvas);refresh();
  }
}
customElements.define('green-studio',GreenStudio);
