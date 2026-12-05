const gridColumns=16, gridRows=16, blockWidth=2.25, blockDepth=1.875;
const halfWidth=gridColumns*blockWidth/2, halfDepth=gridRows*blockDepth/2;
function createCity(project=null, random=Math.random){
 const sites=[];
 const faces=[], paths=[];
 const riverOffset=project==='harbour'?1.8:4.6;
 const riverX=y=>riverOffset+1.2*Math.sin(.42*y);
 function elevation(x,y){
   const hill=.95*Math.exp(-((x+5)**2+(y-3)**2)/13)+.56*Math.exp(-((x+3)**2+(y+6)**2)/10);
   const valley=.28*Math.exp(-((x-riverX(y))**2)/1.8);
   return -1.26+hill+.13*Math.sin(.68*x+.4*y)-valley;
 }
 const ground=(x,y,lift=0)=>[x,y,elevation(x,y)+lift];
 function surface(points,fill,stroke,site=null){const mid=points[0].map((_,i)=>points.reduce((n,p)=>n+p[i],0)/points.length);faces.push({points,mid,fill,stroke,site})}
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
   const seed=project?Math.floor(random()*101):(col*37+row*17+lot*61)%101;
   if(Math.abs(x-riverX(y))<1.1)continue;
   const id=String.fromCharCode(65+col)+(row+1)+(lot?'b':'a');
   const parkZone=project==='alder'?Math.abs(x)<1.5&&Math.abs(y)<5:
       project==='harbour'?Math.abs(x-riverX(y))<2.5&&Math.abs(y)<5:
       Math.hypot(x,y)<1.8;
   if(parkZone||seed%11===0){
     const footprint=[[-.42,-.76],[.42,-.76],[.42,.76],[-.42,.76]].map(([u,v])=>ground(x+u,y+v,.045));
     sites.push({id,x,y,type:'lot',w:.42,d:.76,z:elevation(x,y)+.06,footprint});
     continue;
   }
   const w=.28+.07*(seed%3),d=.42+.08*(seed%4);
   const bottom=[[x-w,y-d],[x+w,y-d],[x+w,y+d],[x-w,y+d]].map(([u,v])=>ground(u,v,.035));
   const height=Math.max(...bottom.map(p=>p[2]))+.25+seed%5*.12+1.8*Math.exp(-((x+3)**2+(y+2)**2)/7);
   const roof=bottom.map(([u,v])=>[u,v,height]);
   sites.push({id,x,y,type:'building',w,d,z:height,footprint:roof,bottom});
   bottom.forEach((p,i)=>{const j=(i+1)%4;surface([p,bottom[j],roof[j],roof[i]],i%2?'rgba(38,116,185,.27)':'rgba(61,158,220,.29)','rgba(100,204,255,.43)',id)});
   surface(roof,'rgba(94,191,246,.48)','rgba(152,225,255,.76)',id);
 }
 return {faces,paths,sites};
}
