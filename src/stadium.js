import * as T from 'three';
import { stadiumPoint, field, fieldHeight, stadiumWalks, walkwayHeight, west } from './stadium-layout.js';
import { addMasonry } from './masonry.js';

const matte = color => new T.MeshStandardMaterial({ color, roughness: .9 });
const concrete = matte(0xa8a399), lightConcrete = matte(0xc2b9a8), shadowConcrete = matte(0x817d77);
const aluminum = matte(0xc8c9c4), navy = matte(0x102a42), trim = matte(0xecede0);
const steel = matte(0x54616a), glass = matte(0x4a616d), brick = matte(0x936c59);
const chairback = matte(0x16334d), premiumChairback = matte(0x243e57);
const gold = matte(0xebbb48);
const floodLamp = new T.MeshBasicMaterial({ color: 0xfff0c9 });
addMasonry(brick, true);

export function addRiceStadium(parent, box, lightRoot) {
  const add = (u,y,v,wide,height,long,material) => {
    const [x,z] = stadiumPoint(u,v);
    const mesh = box(parent,x,y,z,wide,height,long,material);
    mesh.rotation.y = -Math.atan2(west[1],west[0]);
    return mesh;
  };
  function letters(lines, width, height, background, color = '#f7f5eb') {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(2048,Math.round(256*width/height));
    canvas.height = Math.round(canvas.width*height/width);
    const ink = canvas.getContext('2d');
    ink.fillStyle = background;
    ink.fillRect(0,0,canvas.width,canvas.height);
    ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillStyle = color;
    const lineHeight = .87*canvas.height/lines.length;
    for (const [i,line] of lines.entries()) {
      ink.font = `900 ${lineHeight * .88}px system-ui,sans-serif`;
      ink.fillText(line,canvas.width/2,canvas.height/2 + (i - (lines.length-1)/2) * lineHeight,canvas.width*.93);
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map, side: T.DoubleSide });
    material.userData.reflectLettering = true;
    return new T.Mesh(new T.PlaneGeometry(width,height),material);
  }
  function panel(u,y,v,w,h,lines,background='#132c46',facing=1) {
    const label=letters(lines,w,h,background);
    const [x,z]=stadiumPoint(u,v);
    label.position.set(x,y,z);
    label.rotation.y=-Math.atan2(west[1],west[0])+(facing<0 ? Math.PI : 0);
    parent.add(label);
  }

  const y = fieldHeight;
  add(0,y-.26,0,2*field.apronWidth,.36,2*field.apronLength,shadowConcrete);
  for(const side of [-1,1]) {
    const sideWidth = field.apronWidth-field.halfWidth;
    const endLength = field.apronLength-field.halfLength;
    add(0,y-.04,side*(field.halfWidth+sideWidth/2),sideWidth,.08,2*field.apronLength,shadowConcrete);
    add(side*(field.halfLength+endLength/2),y-.04,0,2*field.halfWidth,.08,endLength,shadowConcrete);
  }

  // Paint every field marking onto one planar surface, so the markings stay flush.
  const pitch = document.createElement('canvas');
  pitch.width=960; pitch.height=2160;
  const ink=pitch.getContext('2d'), width=pitch.width, height=pitch.height;
  const step=height/120;
  ink.fillStyle='#142d48';
  ink.fillRect(0,0,width,height);
  for(let band=0;band<20;band++){
    ink.fillStyle=band%2===0?'#477735':'#3f6e31';
    ink.fillRect(0,(10+band*5)*step,width,5*step+.5);
  }
  ink.fillStyle='#eff3dc';
  for(let row=10;row<=110;row++){
    const y=row*step;
    if(row%5===0) ink.fillRect(0,y-1.1,width,2.2);
    else for(const x of [20,width*.37,width*.63,width-31]) ink.fillRect(x,y-1.1,11,2.2);
  }
  ink.fillRect(0,0,5,height);ink.fillRect(width-5,0,5,height);
  ink.fillRect(0,0,width,4);ink.fillRect(0,height-4,width,4);
  function paint(text,x,y,angle,size,maxWidth){
    ink.save();ink.translate(x,y);ink.rotate(angle);
    ink.font=`900 ${size}px system-ui,sans-serif`;ink.textAlign='center';ink.textBaseline='middle';
    ink.fillText(text,0,0,maxWidth);
    ink.restore();
  }
  paint('RICE OWLS',width/2,5*step,0,98,width*.88);
  paint('RICE OWLS',width/2,115*step,Math.PI,98,width*.88);
  for(let i=10;i<=90;i+=10){
    const yards=Math.min(i,100-i).toString();
    paint(yards,103,(10+i)*step,Math.PI/2,42,64);
    paint(yards,width-103,(10+i)*step,-Math.PI/2,42,64);
  }
  ink.save();
  ink.translate(width / 2, height / 2);
  ink.rotate(Math.PI / 2);
  ink.font = 'italic bold 166px Georgia, serif';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.lineJoin = 'round';
  ink.lineWidth = 8;
  ink.strokeStyle = '#ededdd';
  ink.fillStyle = '#102a42';
  ink.strokeText('R', 0, 8);
  ink.fillText('R', 0, 8);
  ink.restore();
  const pitchMap=new T.CanvasTexture(pitch);pitchMap.colorSpace=T.SRGBColorSpace;pitchMap.anisotropy=4;
  const pitchMaterial=new T.MeshStandardMaterial({map:pitchMap,roughness:.94});
  pitchMaterial.userData.reflectLettering=true;
  const paintedField=new T.Mesh(new T.PlaneGeometry(2*field.halfWidth,2*field.halfLength),pitchMaterial);
  const [pitchX,pitchZ]=stadiumPoint(0,0);
  paintedField.position.set(pitchX,y,pitchZ);
  paintedField.rotation.order='YXZ';
  paintedField.rotation.set(-Math.PI/2,-Math.atan2(west[1],west[0]),0);
  parent.add(paintedField);
  for (const end of [-1,1]) {
    add(end*57.6,y+1.55,0,.145,3.1,.14,gold);
    add(end*55.9,y+3.1,0,5.64,.13,.14,gold);
    add(end*56.7,y+3.1,0,.14,.13,1.8,gold);
    for (const v of [-2.82,2.82]) add(end*55.9,y+5.15,v,.105,4.1,.105,gold);
  }
  for(const side of [-1,1]){
    // Retaining wall between the field and the open lower bowl.
    add(0,y+.64,side*33.6,.63,1.28,123,brick);
    for(let row=0;row<29;row++){
      const v=side*(34.4+row*.97), seatY=y+.85+row*.27;
      add(0,seatY-.38,v,1.04,.76,126+row*.12,concrete);
      for(let section=-3;section<=3;section++) {
        const u = section * 17.55;
        // The west lower bowl has individual navy chairbacks, with a
        // distinct premium group in the three midfield sections.
        if (side > 0 && row < 16) {
          const seat = Math.abs(section) <= 1 ? premiumChairback : chairback;
          for (let chair = -12; chair <= 12; chair++) {
            const place = u + chair * .64;
            add(place,seatY+.21,v+.11,.38,.09,.52,seat);
            add(place,seatY+.42,v+.31,.09,.46,.52,seat);
          }
        } else {
          add(u,seatY+.079,v+.19*side,.34,.14,16.5,aluminum);
        }
      }
    }
    for (let row = 0; row < 29; row++) {
      const rise = y + .85 + row * .27;
      const distance = side * (34.4 + row * .97);
      for (let aisle = -3; aisle <= 2; aisle++) {
        add((aisle+.5)*17.55,rise+.006,distance,.94,.025,.94,lightConcrete);
      }
    }
    // Upper decks have exposed piers, a cantilever edge and center aisles.
    add(0,3.15,side*63.2,4.6,.52,144,lightConcrete);
    for(let row=0;row<31;row++){
      const distance=63.8+row*1.035, seatY=4.78+row*.395;
      const span=132-row*.57;
      add(0,seatY-.36,side*distance,1.11,.72,span,concrete);
      const section=span/8;
      for(let block=0;block<8;block++){
        add((block-3.5)*section,seatY+.082,side*(distance+.21),.30,.16,section-1.07,aluminum);
      }
    }
    add(0,17.31,side*96.2,1.35,.6,128,shadowConcrete);
    for(let u=-64;u<=64;u+=8) {
      add(u,5.85,side*82,.77,11.6,.87,shadowConcrete);
      add(u,7.8,side*90,.93,15.7,.99,lightConcrete);
    }
    for(const u of [-58,-32,-10,14,38,60]){
      add(u,23.5,side*96.5,.31,14.7,.31,steel);
      add(u,31.2,side*96.35,1.44,.55,3.36,steel);
      add(u,31.2,side*95.59,.115,.33,2.98,floodLamp);
    }
  }
  // The eight east-side Flight Decks sit just beyond the last lower-bowl row.
  for (let deck = -4; deck < 4; deck++) {
    const u = (deck + .5) * 14.8;
    const floor = y + 8.8;
    add(u,floor-.11,-61.05,2.15,.22,5.7,shadowConcrete);
    add(u,floor+.49,-60.02,.08,.98,5.7,steel);
    add(u,floor+.49,-62.08,.08,.98,5.7,steel);
    for (const end of [-1, 1]) {
      add(u+end*2.82,floor+.49,-61.05,2.15,.98,.08,steel);
      add(u+end*1.35,floor+.78,-60.63,.59,.09,1.96,trim);
      for (let chair = -1; chair <= 1; chair++) {
        add(u+end*1.35+chair*.58,floor+.53,-61.42,.44,.43,.47,chairback);
      }
    }
  }
  add(0,9.45,94.5,.62,3.5,117,brick);
  add(0,19.05,90.15,5.18,4.2,88,navy);
  add(0,21.46,90.1,6.4,.64,91,shadowConcrete);
  for(let u=-41;u<=41;u+=3.2) add(u,19.55,87.5,.17,1.66,2.9,glass);
  const pressSign = letters(['RICE STADIUM'],28,1.52,'#102a42');
  const [pressX,pressZ] = stadiumPoint(0,87.39);
  pressSign.position.set(pressX,17.94,pressZ);
  pressSign.rotation.y=Math.atan2(west[0]*-1,west[1]*-1);
  parent.add(pressSign);
  for(const v of [-6,6]) add(83.7,3.42,v,1.15,11.6,1.2,steel);
  add(83.45,12.04,0,16.7,8.6,1.63,navy);
  panel(82.59,12.12,0,15.8,7.63,['RICE STADIUM','HOME       VISITOR'],'#132c46',-1);

  for (const walk of stadiumWalks) {
    const a = stadiumPoint(walk.from,walk.left), b = stadiumPoint(walk.from,walk.right);
    const c = stadiumPoint(walk.to,walk.left), d = stadiumPoint(walk.to,walk.right);
    const [low,high] = [walk.startHeight,walk.endHeight];
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([
      a[0],low,a[1],c[0],high,c[1],b[0],low,b[1],
      b[0],low,b[1],c[0],high,c[1],d[0],high,d[1]
    ],3));
    geometry.computeVertexNormals();
    const ramp = new T.Mesh(geometry,lightConcrete);
    // The local U/V axes use the field's southwest end as their positive orientation.
    if (geometry.attributes.normal.getY(0) < 0) {
      geometry.setIndex([0,2,1,3,5,4]);
      geometry.computeVertexNormals();
    }
    ramp.receiveShadow = true;
    parent.add(ramp);
    for(const v of [walk.left,walk.right]) {
      for(let u=walk.from+.7;u<walk.to;u+=3.1) add(u,walkwayHeight(walk,u)-1.32,v,.28,2.64,.36,shadowConcrete);
    }
  }
  function rail(from,to,v,walk) {
    for(let u=from;u<to;u+=2.5) {
      const end=Math.min(u+2.5,to);
      const startY=walkwayHeight(walk,u),endY=walkwayHeight(walk,end);
      add(u,startY+.6,v,.09,1.2,.1,steel);
      const mid=(u+end)/2, bar=add(mid,(startY+endY)/2+1.12,v,.085,.09,Math.hypot(end-u,endY-startY),steel);
      bar.rotateX(-Math.atan2(endY-startY,end-u));
    }
  }
  rail(45,67.7,25.5,stadiumWalks[3]);
  rail(45,67.7,31.5,stadiumWalks[3]);
  for (const u of [68,72]) {
    add(u,4.73,48.45,33.9,.085,.087,steel);
    for (let v=33;v<65.4;v+=2.7) add(u,4.17,v,.085,1.17,.087,steel);
  }
  for(const v of [65.75,74.25]) add(90,3.55,v,.64,3.55,.73,brick);
  add(90,5.74,70,11.8,.64,1.12,navy);
  panel(90.59,5.75,70,10.7,.51,['RICE STADIUM   ·   GATE 1'] );
  add(76,3.96,67.2,.19,2.74,.19,steel);
  panel(76.16,5,68.42,3.9,.61,['‹  BOWL']);
  add(71,4.45,35,.19,2.6,.19,steel);
  const fieldSign=letters(['FIELD  ›'],4.55,.63,'#132c46');
  const [signX,signZ]=stadiumPoint(71,35.22);
  fieldSign.position.set(signX,5.37,signZ);
  fieldSign.rotation.y=Math.atan2(...west);
  parent.add(fieldSign);

  if (lightRoot) {
    for (const side of [-1,1]) {
      const light=new T.SpotLight(0xffeed4,4250,134,Math.PI/3.4,.72);
      const [x,z]=stadiumPoint(side*24,side*94);
      const [tx,tz]=stadiumPoint(side*18,-side*6);
      light.position.set(x,30.5,z);
      light.target.position.set(tx,y,tz);
      lightRoot.add(light,light.target);
    }
  }
}
