/* The same articulated geometry exists at every opening angle. A depth buffer
   resolves intersecting projections; no painter sorting or bitmap substitution. */
(()=>{'use strict';

const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const materials=new Map();let paperJob=null;const loadPaper=()=>paperJob??=image(BOOK_READER_PAPER);
function colorCanvas(color,paper=false){const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,64,128);if(paper){for(let y=0;y<128;y+=3){g.fillStyle=y%9?'#e7dfcc':'#bfb297';g.fillRect(0,y,64,.55);}}return c;}
function image(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});}
function packFor(d){let p=materials.get(d.cover);if(!p){p=Promise.all([image(location.protocol === 'file:' ? BOOK_READER_COVERS[d.cover] : 'assets/books/book-'+d.cover+'.webp'),loadPaper()]).then(([cover,paperTexture])=>({cover,paperTexture,paper:colorCanvas('#ede6d5',true),board:colorCanvas(d.accent||d.bg||'#622821')}));materials.set(d.cover,p);p.catch(()=>materials.delete(d.cover));}return p;}
function geometry(d,state){
 const size=bookModelSize12(d), split=size.split;
 const o=clamp(state.open||0),ratio=size.width/size.height,x=ratio/2,y=.5;
 const thick=size.depth/size.height,z=thick/2,plane=z-.009,py=y-.014,w=2*x-.014,faces=[];
 let position=state.spread||0;if(state.turn){const q=state.turn.direction===-1?1-state.turn.progress:state.turn.progress;position=mix(position,state.turn.target??position,q);}
 const fraction=clamp(position/Math.max(1,(state.spreads||18)-1)),leftDepth=Math.max(.008,thick*.64*fraction)*o;
 const hinge=p=>{const a=-Math.PI*o,dx=p[0]+x,dz=p[2]-plane;return[-x+dx*Math.cos(a)+dz*Math.sin(a),p[1],plane-dx*Math.sin(a)+dz*Math.cos(a)];};
 function quad(p,source,u=0,width=1,tag='board',back=null,opacity=1){faces.push({p,source,u,width,tag,back,opacity});}
 function box(a,b,lo,hi,kind,front,transform=p=>p){const points=[[[ -a,-b,hi],[a,-b,hi],[a,b,hi],[-a,b,hi]],[[a,-b,lo],[-a,-b,lo],[-a,b,lo],[a,b,lo]],[[-a,-b,lo],[-a,-b,hi],[-a,b,hi],[-a,b,lo]],[[a,-b,hi],[a,-b,lo],[a,b,lo],[a,b,hi]],[[-a,b,hi],[a,b,hi],[a,b,lo],[-a,b,lo]],[[-a,-b,lo],[a,-b,lo],[a,-b,hi],[-a,-b,hi]]];points.forEach((p,i)=>quad(p.map(transform),kind==='paper'?'paper':i===front?'cover':'board',i===front?split:0,i===front?1-split:1,kind));}
 // A bevel replaces the perimeter of a board, rather than overlapping a full face.
 function board(a,b,lo,hi,kind,transform=p=>p){const e=Math.min(.0015,(hi-lo)*.20),outer=[[-a,-b],[a,-b],[a,b],[-a,b]],inner=outer.map(p=>[p[0]-Math.sign(p[0])*e,p[1]-Math.sign(p[1])*e]);
  const center=inner.map(p=>[...p,hi]),uv=center.map(p=>[split+(1-split)*(p[0]+a)/(2*a),(p[1]+b)/(2*b)]);
  faces.push({p:center.map(transform),source:kind==='front'?'cover':'board',uv,tag:kind});quad(inner.slice().reverse().map(p=>transform([...p,lo])),'board',0,1,kind);
  for(let i=0;i<4;i++){const j=(i+1)%4,A=outer[i],B=outer[j],I=inner[i],J=inner[j];quad([[...A,lo+e],[...B,lo+e],[...B,hi-e],[...A,hi-e]].map(transform),'board',0,1,kind);quad([[...A,hi-e],[...B,hi-e],[...J,hi],[...I,hi]].map(transform),'board',0,1,'bevel');quad([[...A,lo+e],[...I,lo],[...J,lo],[...B,lo+e]].map(transform),'board',0,1,'bevel');}}
 // Original board dimensions, overhang, 12-panel atlas spine and closed paper block.
 box(x-.014,y-.014,-z+.009+leftDepth,plane,'paper',-1,p=>[p[0]<0?-x:p[0],p[1]<0?p[1]-.010:p[1],p[2]]);
 board(x,y,z-.006+leftDepth,z+.003+leftDepth,'front',hinge);
 board(x,y,-z-.003+leftDepth,-z+.006+leftDepth,'back');
 for(let i=0;i<12;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,ax=-x-.013*Math.sin(a),az=-z*Math.cos(a)-o*(z+.014),bx=-x-.013*Math.sin(b),bz=-z*Math.cos(b)-o*(z+.014);quad([[ax,-y,az],[bx,-y,bz],[bx,y,bz],[ax,y,az]],'cover',split*i/12,split/12,'spine');for(const yy of [-y,y])quad([[ax,yy,az],[-x+.014,yy,az],[-x+.014,yy,bz],[bx,yy,bz]],'board',0,1,'spine-cap');}
 const guidePlane=plane+.0004;
 const rest=u=>.006*Math.sin(Math.PI*u)*(1-u);
 const leftAngle=Math.PI*(1-o),leftPoint=(u,v)=>{const zz=guidePlane+.001*u+rest(u),dx=-w*u,dz=zz-guidePlane;return[-x+dx*Math.cos(leftAngle)+dz*Math.sin(leftAngle),(v-.5)*2*py,guidePlane-dx*Math.sin(leftAngle)+dz*Math.cos(leftAngle)];};
 const rightPoint=(u,v)=>[-x+w*u,(v-.5)*2*py,guidePlane+.001*u+rest(u)];
 function grid(point,source,back,tag,nx=24,ny=1){for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=i/nx,b=(i+1)/nx,v=j/ny,t=(j+1)/ny;faces.push({p:[point(a,v),point(b,v),point(b,t),point(a,t)],source,back,tag,uv:tag==='left-page'?[[1-a,v],[1-b,v],[1-b,t],[1-a,t]]:[[a,v],[b,v],[b,t],[a,t]]});}}
 // The left pastedown is the inside of the moving cover; it is never swapped in at 180°.
 if(state.left)grid(leftPoint,state.left,null,'left-page');
 if(state.right)grid(rightPoint,state.right,null,'right-page');
 // Left paper stack closes at the binding, with all three exposed edges connected.
 if(leftDepth>.00001){for(const [a,b]of [[[0,0],[1,0]],[[1,0],[1,1]],[[1,1],[0,1]]]){const A=leftPoint(...a),B=leftPoint(...b),normal=[-Math.sin(leftAngle),0,-Math.cos(leftAngle)],down=p=>p.map((v,k)=>v+normal[k]*leftDepth-(k===1&&p[1]<0?.010:0));quad([A,B,down(B),down(A)],'paper',0,1,'left-edge');}}
 if(state.turn){const t=clamp(state.turn.progress),flex=Math.sin(Math.PI*t),nx=64,ny=6,rows=[];
  for(let j=0;j<=ny;j++){const v=j/ny,row=[],center=-Math.PI*t,bend=.94*flex*(1-.12*flex*(v-.5)),start=center+bend;for(let i=0;i<=nx;i++){const u=i/nx;let dx,dz;if(Math.abs(bend)<1e-5){dx=w*u*Math.cos(center);dz=-w*u*Math.sin(center);}else{const theta=start-2*bend*u;dx=w*(Math.sin(start)-Math.sin(theta))/(2*bend);dz=w*(Math.cos(start)-Math.cos(theta))/(2*bend);}row.push([-x+dx,(v-.5)*2*py+.008*flex*u*u*(v-.5),guidePlane+.0007+dz+.001*u+rest(u)]);}rows.push(row);}

  // One double-sided surface: front/back textures selected by actual face orientation.
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)faces.push({p:[rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i]],uv:[[i/nx,j/ny],[(i+1)/nx,j/ny],[(i+1)/nx,(j+1)/ny],[i/nx,(j+1)/ny]],source:state.turn.front,back:state.turn.back,tag:'turn'});
 }
 return{faces,x,z,plane,o,ratio};
}
function init(canvas){const surface=document.createElement('canvas'),gl=surface.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true,depth:true});if(!gl)throw new Error('此设备未能启用三维翻书，请检查浏览器硬件加速');
 const vs=`attribute vec3 p;attribute vec2 uv;attribute vec3 normal;varying vec2 v;varying vec3 n;varying vec3 world;
 varying float detailLight;
 uniform vec4 camera;uniform vec3 book;void main(){
 // Match the fixed Canvas2D lighting at handoff, before applying camera rotation.
 vec3 local = normal * inversesqrt(max(dot(normal, normal), 1e-16));
 detailLight = 1.0;
 if (local.y < -.999) detailLight = .7;
 else if (local.x > .999) detailLight = .88;
 else if (local.x < 0.0 && abs(local.y) < .001) detailLight = .72 - .16 * local.x;
 else if (local.z < -.999) detailLight = .7;
 float ca=cos(camera.x),sa=sin(camera.x),ct=cos(camera.y),st=sin(camera.y);float rx=p.x*ca+p.z*sa+book.x;float rz=-p.x*sa+p.z*ca;float ry=p.y*ct-rz*st;float vz=p.y*st+rz*ct;float perspective=1.0-book.y*.20*(vz-book.z);gl_Position=vec4(rx*5.65/camera.z/3.0/camera.w,ry*5.65/3.0/camera.w,-vz*.45,perspective);v=uv;world=p;float nr=-normal.x*sa+normal.z*ca;n=vec3(normal.x*ca+normal.z*sa,normal.y*ct-nr*st,normal.y*st+nr*ct);}`;
 const fs=`precision highp float;varying vec2 v;varying vec3 n;varying vec3 world;
 varying float detailLight;
 uniform float readerLight;
 uniform vec3 turnShadow;uniform sampler2D paperTex;uniform sampler2D frontTex;uniform sampler2D backTex;uniform float doublePage;uniform float sheet;void main(){bool back=doublePage>.5&&!gl_FrontFacing;vec2 q=back?vec2(1.0-v.x,v.y):v;vec4 c=back?texture2D(backTex,q):texture2D(frontTex,q);if(sheet>.5){vec3 grain=clamp(texture2D(paperTex,q).rgb,vec3(.78),vec3(1.0));float ink=dot(c.rgb,vec3(.2126,.7152,.0722));float strength=.18+.32*smoothstep(.05,.65,ink);c.rgb*=mix(vec3(1.0),grain,strength);}vec3 raw=gl_FrontFacing?n:-n;vec3 nn=raw*inversesqrt(max(dot(raw,raw),1e-16));float light=.78+.22*abs(dot(nn,normalize(vec3(-.28,.42,1.0))));if (sheet < .5) light = mix(detailLight, light, readerLight);
 if(sheet>.5){float edge=back||(sheet>1.5&&sheet<2.5)?1.0-q.x:q.x;light*=1.0-.12*exp(-edge*60.0);}if(sheet>.5&&sheet<2.5){float delta=(world.x-turnShadow.x)/max(.001,turnShadow.y);light*=1.0-turnShadow.z*exp(-delta*delta);}gl_FragColor=vec4(c.rgb*light,c.a);}`;
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;};
 const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const[name,size,offset]of [['p',3,0],['uv',2,12],['normal',3,20]]){const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,32,offset);}
 const uniforms={};for(const name of ['camera','book','paperTex','frontTex','backTex','doublePage','sheet','turnShadow','readerLight'])uniforms[name]=gl.getUniformLocation(program,name);
 const textures=new WeakMap();let serial=0;const retained=[];
 function texture(source,pinned=false){let t=textures.get(source);if(t){const i=retained.findIndex(e=>e.source===source);if(i>=0){const e=retained.splice(i,1)[0];e.pinned||=pinned;retained.push(e);}return t;}t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);textures.set(source,t);retained.push({source,t,pinned});if(retained.length>18){const i=retained.findIndex(e=>!e.pinned);if(i>=0){const old=retained.splice(i,1)[0];textures.delete(old.source);gl.deleteTexture(old.t);}}serial++;return t;}

 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.clearColor(0,0,0,0);gl.clearDepth(1);
 return{surface,gl,program,uniforms,texture,buffer,dispose(){for(const {t}of retained)gl.deleteTexture(t);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();}};
}
// Allocate once for the whole approach/opening sequence, not once per animation frame.
function fixedSize(canvas,state,maxSize){if(canvas._bookFixedSize)return canvas._bookFixedSize;const width=(maxSize?.width||state.drawWidth||canvas.getBoundingClientRect().width)*1.4,height=(maxSize?.height||state.drawHeight||canvas.getBoundingClientRect().height)*1.4;const pr=Math.min(devicePixelRatio||1,1.35,Math.sqrt(5000000/(width*height)));return canvas._bookFixedSize={width:Math.max(1,Math.round(width*pr)),height:Math.max(1,Math.round(height*pr))};}
function encode(renderer,g,pack){const batches=[],pool=renderer.batchPool??=[];for(const face of g.faces){const sheet=face.tag==='left-page'?2:face.tag==='turn'?3:/page/.test(face.tag)?1:0,source=typeof face.source==='string'?pack[face.source]:face.source,back=face.back||source;if(!source)continue;let batch=batches.find(b=>b.source===source&&b.back===back&&b.sheet===sheet);if(!batch){const index=batches.length;batch=pool[index]??={data:new Float32Array(1024)};batch.source=source;batch.back=back;batch.sheet=sheet;batch.used=0;batches.push(batch);}const uv=face.uv||[[face.u,0],[face.u+face.width,0],[face.u+face.width,1],[face.u,1]];
 for(const ids of [[0,1,2],[0,2,3]]){const A=face.p[ids[0]],B=face.p[ids[1]],C=face.p[ids[2]],ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2],vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;if(batch.used+24>batch.data.length){const next=new Float32Array(batch.data.length*2);next.set(batch.data);batch.data=next;}for(const i of ids){const p=face.p[i],q=uv[i];let at=batch.used;batch.data[at++]=p[0];batch.data[at++]=p[1];batch.data[at++]=p[2];batch.data[at++]=q[0];batch.data[at++]=q[1];batch.data[at++]=nx;batch.data[at++]=ny;batch.data[at++]=nz;batch.used=at;}}}
 const count=batches.reduce((sum,b)=>sum+b.used,0);if(!renderer.vertices||renderer.vertices.length<count){renderer.vertices=new Float32Array(2**Math.ceil(Math.log2(Math.max(1024,count))));renderer.gl.bufferData(renderer.gl.ARRAY_BUFFER,renderer.vertices.byteLength,renderer.gl.DYNAMIC_DRAW);}let offset=0;for(const b of batches){renderer.vertices.set(b.data.subarray(0,b.used),offset);b.first=offset/8;b.count=b.used/8;offset+=b.used;}renderer.gl.bufferSubData(renderer.gl.ARRAY_BUFFER,0,renderer.vertices.subarray(0,count));return batches;
}
async function draw(canvas,d,state){const revision=(canvas._paintRevision||0)+1;canvas._paintRevision=revision;const pack=await packFor(d);if(!canvas.isConnected||revision!==canvas._paintRevision||(state.config&&canvas._bookSession!==(state.owner||state)))return;
 const renderer=canvas._bookDepthRenderer??=init(canvas),{gl,surface,uniforms,texture}=renderer,size=fixedSize(canvas,state),logicalWidth=(state.drawWidth||canvas.getBoundingClientRect().width/1.4)*1.4,logicalHeight=(state.drawHeight||canvas.getBoundingClientRect().height/1.4)*1.4;
 if(surface.width!==size.width||surface.height!==size.height){surface.width=size.width;surface.height=size.height;}gl.viewport(0,0,size.width,size.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const key=[d.cover,state.open||0,state.spread||0,state.spreads||18,state.turn?.progress,state.turn?.target,state.turn?.direction,state.left,state.right,state.turn?.front,state.turn?.back],same=renderer.key&&renderer.key.every((v,i)=>v===key[i]);
 if(!same){renderer.key=key;renderer.mesh=geometry(d,state);renderer.batches=encode(renderer,renderer.mesh,pack);}const g=renderer.mesh,angle=state.state==='reading'?0:Number(canvas.dataset.angle??.30),tilt=state.state==='reading'?.06:Number(canvas.dataset.tilt??.025)+.12;
 gl.uniform1f(uniforms.readerLight,state.readerLight ?? 1);
 gl.uniform4f(uniforms.camera,angle,tilt,logicalWidth/logicalHeight,1.4);gl.uniform3f(uniforms.book,g.o*g.x,g.o,g.plane);gl.uniform1i(uniforms.frontTex,0);gl.uniform1i(uniforms.backTex,1);gl.uniform1i(uniforms.paperTex,2);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,texture(pack.paperTexture,true));
 const moving=g.faces.filter(f=>f.tag==='turn'),flex=state.turn?Math.sin(Math.PI*state.turn.progress):0,shadowX=moving.length?moving.reduce((sum,f)=>sum+f.p[0][0],0)/moving.length:0;gl.uniform3f(uniforms.turnShadow,shadowX,.018+.045*flex,.16*flex);
 for(const batch of renderer.batches){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture(batch.source,[pack.cover,pack.paper,pack.board].includes(batch.source)));gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texture(batch.back,[pack.cover,pack.paper,pack.board].includes(batch.back)));gl.uniform1f(uniforms.doublePage,batch.back!==batch.source?1:0);gl.uniform1f(uniforms.sheet,batch.sheet);gl.drawArrays(gl.TRIANGLES,batch.first,batch.count);}
 if(state.warmOnly)return;
 // No await between committing the completed frame and expanding its transparent CSS area.
 if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height;}const ctx=canvas.getContext('2d');ctx.clearRect(0,0,size.width,size.height);ctx.drawImage(surface,0,0);Object.assign(canvas.style,{position:'absolute',left:'-20%',top:'-20%',width:'140%',height:'140%'});canvas.dataset.readerReady='r12';canvas.dataset.rendered='true';canvas.dataset.modelEdition='depth-curved-paper-r14';
}
window.warmBookReaderR12=async(canvas,d,state,maxSize)=>{fixedSize(canvas,state,maxSize);for(const pose of [{open:.5},{open:1,turn:{progress:.5,direction:1,target:state.spread+1,front:state.right,back:state.left}},{open:0}]){if(state.config&&canvas._bookSession!==state)return;await draw(canvas,d,{...state,...pose,owner:state,warmOnly:true,drawWidth:maxSize.width,drawHeight:maxSize.height});}};

window.warmBookTexturesR13=(canvas,sources)=>{const renderer=canvas._bookDepthRenderer;if(!renderer)return;renderer.gl.activeTexture(renderer.gl.TEXTURE0);for(const source of sources)if(source)renderer.texture(source);};
window.BookReaderMeshR10={geometry};window.loadBookPaperR11=loadPaper;window.drawHongqiReader=draw;
window.disposeBookReaderR10=canvas=>{canvas._bookDepthRenderer?.dispose();delete canvas._bookDepthRenderer;delete canvas._bookFixedSize;};
})();
