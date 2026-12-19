// Hardcover edition: inset paper block, separate boards, articulated hinges and curved spine. Unlike WebGL texture uploads,
// drawing a local image is supported on ordinary file:// pages without extra flags.
const hardcoverPaper = (() => {
 const paper=document.createElement('canvas');
 paper.width=256;
 paper.height=512;
 const ctx=paper.getContext('2d');
 ctx.fillStyle='#f1eddf';
 ctx.fillRect(0,0,256,512);
 for (let x=0;x<256;x+=2) {
  ctx.fillStyle=x%6?'#e7e2d6':'#d9d2c3';
  ctx.fillRect(x,0,.5,512);
 }
 const shade=ctx.createLinearGradient(0,0,256,0);
 shade.addColorStop(0,'#00000018');
 shade.addColorStop(.2,'#ffffff10');
 shade.addColorStop(1,'#00000010');
 ctx.fillStyle=shade;
 ctx.fillRect(0,0,256,512);
 return paper;
})();
function bookCanvasSize8(canvas){
 const width=canvas.clientWidth,height=canvas.clientHeight;
 const pixelRatio=canvas.dataset.continuousFlight?Math.min(devicePixelRatio||1,1.5):Math.min((devicePixelRatio||1)*2,canvas.closest('.shelf-item7')?2:4);
 return {width,height,renderWidth:Math.round(width*pixelRatio),renderHeight:Math.round(height*pixelRatio)};
}
function mesh8(canvas,d,flightAspect){
 const revision=(canvas._paintRevision||0)+1;canvas._paintRevision=revision;
 const ctx=canvas.getContext('2d');
 if(!ctx){canvas.replaceWith(Object.assign(document.createElement('img'),{src:asset7(d),alt:d.title}));return;}
 const rect=bookCanvasSize8(canvas);
 if(!rect.width||!rect.height)return;
 const {renderWidth,renderHeight}=rect;
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 const size=bookModelSize12(d),split=size.split,thickness=size.depth/size.height;
 const ratio=size.width/size.height,x=ratio/2,y=.5,z=thickness/2,angle=Number(canvas.dataset.angle||.30),tilt=Number(canvas.dataset.tilt||.025)+.12,aspect=flightAspect || rect.width/rect.height;
 const faces=[];
 function box(a,b,lo,hi,board,side){
  const p=[
   [[-a,-b,hi],[a,-b,hi],[a,b,hi],[-a,b,hi]],
   [[a,-b,lo],[-a,-b,lo],[-a,b,lo],[a,b,lo]],
   [[-a,-b,lo],[-a,-b,hi],[-a,b,hi],[-a,b,lo]],
   [[a,-b,hi],[a,-b,lo],[a,b,lo],[a,b,hi]],
   [[-a,b,hi],[a,b,hi],[a,b,lo],[-a,b,lo]],
   [[-a,-b,lo],[a,-b,lo],[a,-b,hi],[-a,-b,hi]]
  ];
  p.forEach((points,i)=>{faces.push({p:points,u:.1,width:.9,page:!board,solid:board&&(i>1||i!==side),light:[1,.7,.76,.88,1,.7][i]});});
 }
 // Paper is recessed behind the two real cover boards.
 box(x-.014,y-.014,-z+.009,z-.009,false);
 faces.forEach(f=>{f.page=true;f.u=0;f.width=1;});
 // Hidden paper faces sit under opaque boards and binding; omit them to prevent painter-order bleed.
 faces.splice(0,3);
 faces.forEach(f=>f.layer=1);
 const paperFaceCount=faces.length;
 box(x,y,z-.006,z+.003,true,0);
 faces.slice(paperFaceCount).forEach(f=>f.layer=2);
 const backStart=faces.length;
 box(x,y,-z-.003,-z+.006,true,1);
 faces.slice(backStart).forEach(f=>f.layer=0);
 // Back artwork is not supplied: use a restrained cover-color material.
 faces.slice(paperFaceCount).forEach(f=>{if(f.u===.1){f.u=split;f.width=1-split;}if(f.p.every(p=>p[2]<0))f.solid=true;});
 // Twelve panels follow the rounded binding. The spine atlas never reaches the front.
 for(let i=0;i<12;i++){
  const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
  const ax=-x-.013*Math.sin(a),az=-z*Math.cos(a),bx=-x-.013*Math.sin(b),bz=-z*Math.cos(b);
  faces.push({p:[[ax,-y,az],[bx,-y,bz],[bx,y,bz],[ax,y,az]],layer:3,u:split*i/12,width:split/12,light:.72+.16*Math.sin((a+b)/2)});
  // Opaque endcaps close the curved binding at the head and tail.
  for(const top of [true,false]){
   const yy=top?y:-y;
   let p=[[ax,yy,az],[-x+.014,yy,az],[-x+.014,yy,bz],[bx,yy,bz]];
   if(top)p=p.reverse();
   faces.push({p,layer:3,solid:true,u:0,width:1,light:top?.94:.7});
  }
 }
 // Narrow bevel bands highlight the board overhang without changing the artwork.
 for(const front of [true,false]){
  const outer=front?z+.003:-z-.003,edge=front?z-.001:-z+.001,bevel=.003;
  const q=[[-x,-y],[x,-y],[x,y],[-x,y]];
  for(let i=0;i<4;i++){
   const a=q[i],b=q[(i+1)%4],inner=p=>[p[0]-Math.sign(p[0])*bevel,p[1]-Math.sign(p[1])*bevel,outer];
   let p=[[...a,edge],[...b,edge],inner(b),inner(a)];
   if(!front)p=p.reverse();
   faces.push({p,layer:front?2:0,solid:true,u:0,width:1,light:i===2?1:.9});
  }
 }
 const sinA=Math.sin(angle),cosA=Math.cos(angle),sinT=Math.sin(tilt),cosT=Math.cos(tilt);
 const halfWidth=x+.014,halfDepth=z+.003;
 const extentX=halfWidth*Math.abs(cosA)+halfDepth*Math.abs(sinA);
 const extentY=y*Math.abs(cosT)+(halfWidth*Math.abs(sinA)+halfDepth*Math.abs(cosA))*Math.abs(sinT);
 const scale=Math.min(5.65/3,.99*aspect/extentX,.99/extentY);
 function project(p){const [a,b,c]=p,rx=a*cosA+c*sinA,rz=-a*sinA+c*cosA,ry=b*cosT-rz*sinT,depth=3-(b*sinT+rz*cosT);return [(rx*scale/aspect+1)*canvas.width/2,(1-ry*scale)*canvas.height/2,depth];}
 function path(points){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();}
 const texture=canvas.closest('.continuous-book-r7')?shelfAtlas7(d):asset7(d);
 function paint(im){
  if(!canvas.isConnected||canvas._paintRevision!==revision)return;
  if(canvas.width!==renderWidth||canvas.height!==renderHeight){canvas.width=renderWidth;canvas.height=renderHeight;}else ctx.clearRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  // The paper sits between the two boards. Their near/far order reverses
  // when viewed from behind. The spine is nearest only on the binding side.
  const frontNear=cosA*cosT>=0;
  const spineNear=sinA*cosT>0; // The binding is on the negative X side.
  const layerOrder=[frontNear?0:2,1,frontNear?2:0,spineNear?3:-1];
  const visible = [];
  for (const face of faces) {
   const points = face.p.map(project);
   const [a,b,c] = points;
   // Flipping the screen Y axis gives front-facing polygons a negative signed area.
   if ((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]) >= 0) continue;
   visible.push({face, points, depth:points.reduce((sum,p)=>sum+p[2],0)});
  }
  visible.sort((a,b)=>layerOrder[a.face.layer]-layerOrder[b.face.layer] || b.depth-a.depth);
  for (const {face,points} of visible) {
   path(points);
   if (face.solid) {
    ctx.fillStyle=d.accent||d.bg||'#66574d';
    ctx.fill();
   } else {
    // Under orthographic projection each textured rectangle is a parallelogram.
    const source=face.page ? hardcoverPaper : im;
    const [bottomLeft,bottomRight,,topLeft]=points;
    ctx.save();
    ctx.setTransform(bottomRight[0]-bottomLeft[0],bottomRight[1]-bottomLeft[1],
                     bottomLeft[0]-topLeft[0],bottomLeft[1]-topLeft[1],topLeft[0],topLeft[1]);
    ctx.drawImage(source,face.u*source.width,0,face.width*source.width,source.height,0,0,1,1);
    ctx.restore();
   }
   if (face.light<1) {
    ctx.fillStyle=`rgba(0,0,0,${1-face.light})`;
    ctx.fill();
   }
  }
  if(canvas.closest('.shelf-item7')){
   let light=canvas.parentElement.querySelector('.book-edge-light');
   if(!light){
    light=document.createElement('canvas');
    light.className='book-edge-light';
    light.setAttribute('aria-hidden','true');
    canvas.after(light);
   }
   light.width=canvas.width;light.height=canvas.height;
   const mask=light.getContext('2d');
   mask.drawImage(canvas,0,0);
   mask.globalCompositeOperation='source-in';
   mask.fillStyle='white';
   mask.fillRect(0,0,light.width,light.height);
  }
  canvas.dataset.rendered='true';canvas.dataset.modelEdition='hardcover';canvas.dataset.faceCount=String(faces.length);
 }
 if(canvas.closest('.detail-object7')){
  let detail=canvas._detailTexture;
  if(!detail||detail.url!==texture){
   detail={url:texture,image:null,paint};
   canvas._detailTexture=detail;
   texture8(texture).then(image=>{
    detail.image=image;
    if(canvas._detailTexture===detail)detail.paint(image);
   });
  }
  detail.paint=paint;
  if(detail.image){paint(detail.image);return;}
  return texture8(shelfAtlas7(d)).then(preview=>{if(!detail.image)paint(preview);});
 }
 return texture8(texture).then(paint).catch(()=>{if(canvas.isConnected&&canvas._paintRevision===revision)canvas.parentElement.innerHTML=flat8(d);});
}
