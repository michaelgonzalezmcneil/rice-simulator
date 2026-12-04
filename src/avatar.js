import * as T from 'three';

const fabric = color => new T.MeshStandardMaterial({color, roughness:.94});
const sphere = new T.SphereGeometry(1,16,12);
function add(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function joint(parent,x=0,y=0,z=0){
  const bone=new T.Group();bone.position.set(x,y,z);parent.add(bone);return bone;
}
function oval(parent,material,x,y,z,depth,height,width){
  const mesh=add(parent,sphere,material,x,y,z);
  mesh.scale.set(depth,height,width);return mesh;
}

// Horizontal sections run from hem to neck (or ankle to hip).
// Each section defines height, front-to-back radius, width radius and optional offsets.
function tailored(parent,material,sections,power=.85,segments=16){
  const positions=[],indices=[];
  const component=v=>Math.sign(v)*Math.abs(v)**power;
  for(const [y,depth,width,x=0,z=0] of sections){
    for(let i=0;i<segments;i++){
      const a=i*2*Math.PI/segments;
      positions.push(x+depth*component(Math.cos(a)),y,z+width*component(Math.sin(a)));
    }
  }
  for(let row=1;row<sections.length;row++)for(let i=0;i<segments;i++){
    const a=(row-1)*segments+i,b=(row-1)*segments+(i+1)%segments;
    indices.push(a,a+segments,b,b,a+segments,b+segments);
  }
  const end=(sections.length-1)*segments;
  for(let i=1;i<segments-1;i++)indices.push(0,i,i+1,end,end+i+1,end+i);
  return add(parent,geometry(positions,indices),material);
}
function geometry(positions,indices){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
// Bind one continuous piece of fabric across a joint; adjacent rings share the bend.
function articulated(parent,hinge,material,sections){
  const shell=tailored(parent,material,sections,.78);
  const g=shell.geometry,points=g.attributes.position;
  const indices=[],weights=[];
  for(let i=0;i<points.count;i++){
    const weight=1-T.MathUtils.smoothstep(points.getY(i),hinge-.055,hinge+.055);
    indices.push(0,1,0,0);weights.push(1-weight,weight,0,0);
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  parent.remove(shell);
  const mesh=new T.SkinnedMesh(g,material);
  const root=new T.Bone(),tip=new T.Bone();
  tip.position.y=hinge;root.add(tip);mesh.add(root);
  // Bind in limb-local coordinates before attaching to the moving shoulder or hip.
  mesh.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton([root,tip]));mesh.frustumCulled=false;
  parent.add(mesh);return {mesh,tip};
}
function stroke(parent,material,points,radius){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return add(parent,new T.TubeGeometry(curve,8,radius,5,false),material);
}

function makeHead(parent,skin,hair){
  const skull=joint(parent,.012,1.57);
  tailored(skull,skin,[[0,.044,.040,.031],[.028,.074,.061,.015],[.069,.093,.079,.004],
    [.115,.106,.091],[.161,.108,.094,-.003],[.206,.098,.09,-.009],[.242,.066,.062,-.014]]);
  const eye=fabric(0x392b29), white=fabric(0xdac4aa), lip=fabric(0x996750);
  for(const side of [-1,1]){
    oval(skull,skin,-.014,.107,side*.09,.021,.031,.012);
    const socket=joint(skull,.100,.127,side*.042);
    socket.rotation.y=-side*.35;
    oval(socket,white,0,0,0,.005,.0068,.019);
    oval(socket,eye,.004,0,-side*.002,.003,.0068,.008);
    stroke(socket,eye,[[.002,.001,-.018],[.005,.006,0],[.002,.001,.018]],.0015);
    stroke(socket,hair,[[0,.021,-.019],[.002,.024,0],[-.001,.021,.019]],.0032);
  }
  tailored(skull,skin,[[.076,.008,.012,.102],[.087,.015,.016,.107],[.096,.014,.012,.11],[.145,.005,.006,.102]]);
  stroke(skull,lip,[[.095,.053,-.019],[.099,.051,0],[.095,.053,.019]],.0018);
  // A low nape and a higher, side-parted fringe break up the silhouette from every angle.
  const positions=[],indices=[],n=40,rows=12;
  for(let row=0;row<=rows;row++)for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2,front=Math.cos(a);
    const line=.119+.066*front+.013*Math.sin(2*a+.42)+.005*Math.sin(5*a);
    const angle=row/rows*Math.PI/2;
    const t=Math.sin(angle),radius=Math.sqrt(Math.max(0,1-t**3.6));
    positions.push(-.009+.138*Math.cos(a)*radius-.005*t,
      line+(.267-line)*t,.119*Math.sin(a)*radius-.004*t);
    if(row<rows){const x=row*n+i,y=row*n+(i+1)%n;indices.push(x,x+n,y,y,x+n,y+n);}
  }
  add(skull,geometry(positions,indices),hair);
  const fringe=oval(skull,hair,.071,.209,-.018,.049,.033,.083);
  fringe.rotation.x=-.26;fringe.rotation.z=-.18;
  const lock=oval(skull,hair,.047,.183,-.080,.038,.038,.022);lock.rotation.x=-.38;
  const longHair=tailored(skull,hair,[[-.070,.035,.060,-.075],[-.028,.053,.085,-.066],
    [.078,.063,.103,-.055],[.155,.071,.098,-.049],[.186,.071,.089,-.042]]);
  return longHair;
}

export function avatar(){
  const group=new T.Group(),body=joint(group),upper=joint(body,0,.90);
  const cloth=fabric(0x304b78),rib=fabric(0x243b60),denim=fabric(0x27344a);
  const shoe=fabric(0xddd8cb),outsole=fabric(0xb8ada0),skin=fabric(0xd7a17b),hair=fabric(0x35271f);
  const torso=joint(upper,0,-.9);
  tailored(torso,cloth,[[.886,.108,.148],[.91,.122,.158],[1.02,.126,.153],[1.15,.125,.157],
    [1.30,.143,.177],[1.395,.134,.195],[1.435,.112,.18],[1.468,.087,.117],[1.475,.070,.081]],.65);
  const hem=tailored(torso,rib,[[.875,.11,.15],[.882,.118,.154],[.906,.121,.157]],.65);
  tailored(torso,skin,[[1.445,.063,.061],[1.55,.064,.061,.004],[1.615,.059,.057,.012]]);
  const longHair=makeHead(torso,skin,hair);
  const hood=joint(torso);
  tailored(hood,rib,[[1.215,.013,.032,-.146],[1.252,.027,.079,-.148],[1.31,.046,.113,-.138],
    [1.386,.068,.117,-.116],[1.452,.058,.099,-.090],[1.485,.04,.088,-.067]]);
  tailored(hood,cloth,[[1.424,.10,.103,-.012],[1.453,.107,.117,-.019],[1.493,.089,.099,-.028]]);
  const teeCollar=tailored(torso,rib,[[1.454,.081,.085],[1.469,.080,.084],[1.48,.072,.076]]);
  for(const side of [-1,1])
    stroke(hood,shoe,[[.096,1.455,side*.041],[.137,1.406,side*.044],[.146,1.348,side*.051]],.0031);
  tailored(hood,rib,[[.939,.010,.084,.116],[.95,.012,.107,.116],
    [.978,.012,.103,.118],[1.015,.009,.074,.12],[1.024,.009,.066,.12]],.60);
  const stamp=document.createElement('canvas');stamp.width=512;stamp.height=152;
  const ink=stamp.getContext('2d');ink.textAlign='center';ink.fillStyle='white';
  ink.font='bold 123px Georgia';ink.fillText('RICE',256,120);
  const logoMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(stamp),transparent:true,depthWrite:false});
  logoMat.userData.reflectLettering=true;
  // Wrap the lettering around the chest so it sits on the garment in three-quarter views.
  const pos=[],uv=[],idx=[];
  for(let i=0;i<=12;i++){
    const u=i/12,z=(.5-u)*.255;
    for(const [y,v,depth] of [[1.22,0,.138],[1.302,1,.145]]){
      const x=depth*(1-(Math.abs(z)/.171)**(2/.65))**(.65/2)+.002;
      pos.push(x,y,z);uv.push(u,v);
    }
    if(i<12){const j=i*2;idx.push(j,j+2,j+1,j+2,j+3,j+1);}
  }
  const decal=geometry(pos,idx);decal.setAttribute('uv',new T.Float32BufferAttribute(uv,2));add(torso,decal,logoMat);

  tailored(body,denim,[[.852,.060,.083],[.867,.09,.131],[.92,.108,.151],[.973,.103,.145]]);
  const legs=[-1,1].map(side=>{
    const hip=joint(body,0,.907,side*.079);
    const {tip:knee}=articulated(hip,-.416,denim,[
      [-.825,.049,.049],[-.802,.056,.052],[-.666,.060,.056,-.008],
      [-.535,.070,.063,-.012],[-.45,.068,.062],[-.416,.066,.061],[-.38,.068,.064],
      [-.22,.083,.074],[-.07,.096,.084],[.024,.096,.078]]);
    const foot=joint(knee,0,-.405);
    tailored(foot,outsole,[[-.083,.126,.058,.053],[-.070,.132,.061,.052],[-.058,.132,.061,.052]],.64);
    tailored(foot,shoe,[[-.061,.130,.060,.052],[-.038,.126,.058,.051],[-.018,.106,.055,.041],
      [.018,.065,.050,.004],[.04,.047,.046]],.73);
    for(const x of [.055,.082]){
      const y=.046-x*.31;
      stroke(foot,outsole,[[x-.004,y-.008,-.033],[x+.004,y,0],[x,y-.008,.033]],.0027);
    }
    return {hip,knee,foot,side};
  });
  const arms=[-1,1].map(side=>{
    const shoulder=joint(upper,.002,.497,side*.191);
    const {mesh:sleeve,tip:sleeveElbow}=articulated(shoulder,-.288,cloth,[
      [-.53,.044,.040],[-.495,.052,.044],[-.388,.060,.050],[-.315,.058,.049],
      [-.288,.056,.049],[-.248,.059,.052],[-.16,.068,.058],[-.066,.074,.064],
      [-.016,.068,.058],[.017,.049,.045,0,-side*.008],[.035,.024,.027,0,-side*.023]]);
    const shortSleeve=tailored(shoulder,cloth,[[-.161,.066,.057],[-.151,.069,.059],
      [-.070,.074,.064],[-.016,.068,.058],[.017,.049,.045,0,-side*.008],[.035,.024,.027,0,-side*.023]]);
    const {tip:elbow}=articulated(shoulder,-.288,skin,[
      [-.54,.033,.028],[-.457,.044,.036],[-.366,.051,.044],[-.307,.047,.043],
      [-.288,.047,.043],[-.240,.050,.044],[-.148,.058,.049],[-.105,.061,.052]]);
    const cuff=tailored(elbow,rib,[[-.253,.040,.036],[-.224,.047,.040]]);
    const hand=joint(elbow,0,-.25);
    tailored(hand,skin,[[-.103,.021,.018,.006],[-.089,.034,.021,.003],[-.054,.041,.025],
      [-.021,.039,.025],[.014,.032,.027]],.77);
    oval(hand,skin,.031,-.043,-side*.012,.017,.033,.012);
    return {shoulder,elbow,sleeveElbow,hand,shortSleeve,sleeve,cuff,side};
  });
  let female=false;
  function dress(profile){
    female=profile.body==='Female';
    const hoodie=profile.top==='Hoodie';
    cloth.color.set(profile.color);rib.color.copy(cloth.color).multiplyScalar(.74);
    hair.color.set(profile.hair);logoMat.color.set(cloth.color.getHSL({}).l>.48?0x162c49:0xfff5e1);
    longHair.visible=female;hood.visible=hoodie;teeCollar.visible=!hoodie;hem.visible=hoodie;
    group.scale.y=female?.97:1;torso.scale.z=female?.91:1;
    for(const arm of arms){
      arm.shortSleeve.visible=!hoodie;
      arm.sleeve.visible=arm.cuff.visible=hoodie;
    }
  }
  // Feet target the ground or deck. The knee solves toward the front of the avatar.
  function pose(phase=0,amount=0,riding=false){
    body.position.y=riding?-.035:-.012*amount*Math.cos(phase*2);
    upper.rotation.z=riding?-.16:-.026*amount;
    for(const {hip,knee,foot,side} of legs){
      const cycle=phase+(side<0?0:Math.PI);
      const dx=riding?side*.16:.216*amount*Math.sin(cycle);
      const lift=riding?0:.091*amount*Math.max(0,Math.cos(cycle));
      const dy=hip.position.y+body.position.y-.084-lift;
      const length=T.MathUtils.clamp(Math.hypot(dx,dy),.05,.8209);
      const hipAngle=Math.atan2(dx,dy)+Math.acos(T.MathUtils.clamp((.416**2+length**2-.405**2)/(2*.416*length),-1,1));
      hip.position.z=side*(riding?.046:.081);
      hip.rotation.z=hipAngle;
      knee.rotation.z=-Math.acos(T.MathUtils.clamp((length**2-.416**2-.405**2)/(2*.416*.405),-1,1));
      foot.rotation.z=-hipAngle-knee.rotation.z;
    }
    for(const {shoulder,elbow,sleeveElbow,hand,side} of arms){
      shoulder.position.z=side*(female?.177:.194);
      shoulder.rotation.x=-side*(riding?.052:.075);
      shoulder.rotation.z=riding?.45:-.10+side*.39*amount*Math.sin(phase);
      elbow.rotation.z=riding?.88:.18+amount*.13;
      sleeveElbow.rotation.z=elbow.rotation.z;
      hand.rotation.z=riding?-.36:0;
    }
  }
  return {group,dress,pose};
}
