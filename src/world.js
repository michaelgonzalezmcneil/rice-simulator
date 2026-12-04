import measuredRoofs from './lidar-roofs.json';
import { isRouteOak } from './route-oaks.mjs';
import { treeTileKey } from './tree-tile-grid.mjs';
import { liveOakPrototype } from './live-oak.js';
import * as T from 'three';
import { addMasonry } from './masonry.js';
import { addAndersonHall } from './anderson-hall.js';
import { addDuncanHall } from './duncan-hall.js';
import { addHerringHall } from './herring-hall.js';
import { addHerzsteinHall } from './herzstein-hall.js';
import { originMeters } from './terrain.json';
import { addEastQuadBuilding, sewallEntranceGrade } from './east-quad-buildings.js';
import { addSouthQuadBuilding } from './south-quad-buildings.js';
import { addResidentialCollege } from './residential-colleges.js';
import { addJonesCentralSouth, splitJonesServery } from './jones-college.js';
import { addMartelStairTower } from './martel-college.js';
import { addWiessDiningHall, splitWiessServery } from './wiess-college.js';
import campus from './campus.json';
import { inside, blocked, polygonIndex } from './geography.js';
import { Grid } from './vendor/campus-toolkit/grid.js';
import landmarks from './landmarks.json';
import { destinations, isMcMurtryCommons } from './campus-places.js';
import { addCollegeArchitecture, addDuncanCommons, addMcMurtryCommons } from './college-architecture.js';
import { addCeremonialEdging, addDuncanPool, addQuadLandscape, onQuadLandscape } from './quad-landscape.js';
import { elevation, terrainMesh } from './terrain.js';
import { stadiumBowlFootprint, stadiumHeight, withinStadiumBowl } from './stadium-layout.js';
import { addRiceStadium } from './stadium.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const route = [
  [30, 10, 'Start'], [56, 22, 'Sewall Hall'], [145, 20, 'South Walk'],
  [191, 7, 'Fondren Library'], [181, -35, 'Library Walk'],
  [105, -40, 'North Walk'], [39, -23, 'Lovett Hall'], [30, 10, 'Finish']
];
export const spawn = [-44, 0];
const material = (color) => new T.MeshStandardMaterial({ color, roughness: 0.9 });
const sand = material(0xe5c9a0), trim = material(0xf6ddba), tile = material(0x934e43);
const dark = material(0x374451), glass = material(0x334b53);
const brick = [0xad7562, 0xc79076, 0xc68a74, 0xba836d].map(material);
const residentialGlass = material(0x536475);
const litWindow = material(0xd8bd8e);
litWindow.emissive.setHex(0xa97a46);
const buffBrick = material(0xc9ad8e);
const warmBrick = material(0xb67c65);
residentialGlass.emissive.setHex(0x302818);
const bark = material(0x625248);
const grass = new T.Color(0x8da858), garden = new T.Color(0x779a53);
const backdrop = material(0x829450);
const blue = material(0x046bff);
const cube = new T.BoxGeometry(1, 1, 1);
const foliage = new T.IcosahedronGeometry(1, 1);
const leaf = [0x628b42, 0x446939, 0x7c9d4b, 0x9ca956].map(material);
[...brick,buffBrick,warmBrick].forEach(addMasonry);

export function box(parent, x,y,z,w,h,d,mat) {
  const mesh = new T.Mesh(cube,mat);
  mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
  return mesh;
}
function surface(parent, polygon, mat, height=0, y=0, holes=[]) {
  const shape = new T.Shape(polygon.map(([x,z])=>new T.Vector2(x,-z)));
  for(const ring of holes)shape.holes.push(new T.Path(ring.map(([x,z])=>new T.Vector2(x,-z))));
  const geometry = height ? new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}) : new T.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  const mesh = new T.Mesh(geometry,mat);
  mesh.position.y=y; parent.add(mesh); return mesh;
}
function walkway(a,b,width,offset,edgeTones) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const length=Math.hypot(dx,dz);
  if(length<.01)return null;
  const geometry=new T.PlaneGeometry(length+width*.63,width,Math.ceil(length/2.5),edgeTones ? edgeTones.length-1 : Math.ceil(width/2));
  if (edgeTones) {
    const position = geometry.attributes.position, uv = geometry.attributes.uv;
    const colors = [];
    for (let i=0; i<position.count; i++) {
      const [across,tone] = edgeTones[Math.round(uv.getY(i)*(edgeTones.length-1))];
      position.setY(i,(across-.5)*width);
      colors.push(tone,tone,tone);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  }
  geometry.rotateX(-Math.PI/2);
  geometry.rotateY(-Math.atan2(dz,dx));
  geometry.translate((a[0]+b[0])/2,0,(a[1]+b[1])/2);
  const points=geometry.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    points.setY(i,elevation(x,z)+offset);
  }
  return geometry;
}
function liftSince(group,index,offset) {
  for(let i=index;i<group.children.length;i++)group.children[i].position.y+=offset;
}
const limestone=material(0xe9d7b7), granite=material(0xd3afa1), recess=material(0x303333);
const archStone = material(0xd6c2a9);
const archShape=new T.Shape();
archShape.moveTo(-1,0);archShape.absarc(0,0,1,Math.PI,0,true);
archShape.lineTo(1,1.14);archShape.lineTo(-1,1.14);archShape.closePath();
const spandrel=new T.ExtrudeGeometry(archShape,{depth:1,bevelEnabled:false,curveSegments:15});
spandrel.rotateY(Math.PI/2);
function arcade(scene,x,z,base,pitch,count,spring,depth,stone){
  const radius=pitch*.46;
  for(let i=0;i<count;i++){
    const center=z+pitch*i;
    const panel=new T.Mesh(spandrel,stone);
    panel.position.set(x,base+spring,center);
    panel.scale.set(depth,radius,radius);scene.add(panel);
    box(scene,x+depth*.5,base+spring*.5,center-pitch*.5,depth,spring,pitch*.1,stone);
    box(scene,x+depth*.5,base+spring-.08,center-pitch*.5,depth+.12,.18,pitch*.18,limestone);
  }
  box(scene,x+depth*.5,base+spring*.5,z+(count-.5)*pitch,depth,spring,pitch*.1,stone);
}
const lovettBrick = material(0xa48065);
const lovettBrickDark = material(0x97735a);
const arcadeRearBrick = material(0x695748);
[lovettBrick, lovettBrickDark, arcadeRearBrick].forEach(finish => addMasonry(finish, true));
const lovettStone = material(0xd5d0c2);
const arcadeSoffit = new T.MeshStandardMaterial({color:0x918879, roughness:1, side:T.DoubleSide});
const arcadeColumn = new T.CylinderGeometry(.215,.275,1,12);
const portalLimestone = material(0xcac5b8);
const portalBrick = material(0x8a6552);
const portalMortar = material(0xae9980);
const carvedStone = [0xb9b6ac, 0xd0ccc0, 0xdad6c9, 0xc4bfb3].map(material);
const arcadeArchBrick = [
  carvedStone[2], material(0x986247), material(0xa27052),
  material(0x925c45), material(0xa87557), material(0x99684d)
];

// Each stone follows the arch so the mortar joints stay radial.
function archCourse(scene, x, spring, inner, width, depth, count, center = 0, finishes = carvedStone) {
  const courses = finishes.map(() => []);
  const pitch = Math.PI / count;
  for (let i = 0; i < count; i++) {
    const start = i * pitch + .005;
    const end = (i + 1) * pitch - .005;
    const outer = inner + width;
    const shape = new T.Shape();
    shape.moveTo(inner * Math.cos(start), inner * Math.sin(start));
    shape.absarc(0, 0, inner, start, end, false);
    shape.lineTo(outer * Math.cos(end), outer * Math.sin(end));
    shape.absarc(0, 0, outer, end, start, true);
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 1, curveSegments: 3
    });
    geometry.rotateY(Math.PI / 2);
    const finish = finishes === carvedStone ? i * 3 + Math.floor(i / 5) : i;
    courses[finish % courses.length].push(geometry);
  }
  // Merge within each finish so the recessed joints only add a few draw calls.
  courses.forEach((pieces, index) => {
    const mesh = new T.Mesh(mergeGeometries(pieces), finishes[index]);
    mesh.position.set(x, spring, center);
    scene.add(mesh);
    pieces.forEach(piece => piece.dispose());
  });
}
const reliefLeaf = new T.SphereGeometry(1, 8, 5);
const balconyColumn = new T.LatheGeometry([
  [.16,0], [.16,.07], [.13,.10], [.13,.16], [.09,.19], [.075,.85],
  [.105,.88], [.105,.92], [.15,.96], [.16,1]
].map(([radius,height]) => new T.Vector2(radius,height)), 14);

function portalCarving(scene, x, spring, radius) {
  // Paired leaves and a bead repeat around the molding and down both jambs.
  const stamp = (y,z,angle) => {
    for (const side of [-1,1]) {
      const leaf = new T.Mesh(reliefLeaf, carvedStone[2]);
      leaf.position.set(x,y + side*.064*Math.sin(angle),z + side*.064*Math.cos(angle));
      leaf.rotation.x = -angle + side*.55;
      leaf.scale.set(.046,.079,.036);
      scene.add(leaf);
    }
    const bead = new T.Mesh(reliefLeaf, carvedStone[1]);
    bead.position.set(x+.014,y,z);
    bead.scale.set(.044,.035,.035);
    scene.add(bead);
  };
  for (let index = 0; index < 52; index++) {
    const angle = (index+.5)*Math.PI/52;
    stamp(spring+radius*Math.sin(angle),radius*Math.cos(angle),angle);
  }
  for (const side of [-1,1]) {
    for (let y=.72; y<spring-.25; y+=.22) stamp(y,side*radius,side === 1 ? 0 : Math.PI);
  }
}

const stoneRoundel = new T.CylinderGeometry(1,1,1,24);
stoneRoundel.rotateZ(Math.PI/2);

function balconyFrieze(scene, face, base, pitch) {
  box(scene,face+.075,base+.69,0,.39,1.38,7.24,portalLimestone);
  box(scene,face+.16,base+1.31,0,.52,.16,7.52,carvedStone[2]);
  for (let bay=0; bay<6; bay++) {
    const z=(bay-2.5)*pitch;
    box(scene,face+.275,base+.59,z,.08,1.01,pitch-.15,carvedStone[0]);
    box(scene,face+.313,base+.57,z,.055,.86,pitch-.31,portalLimestone);
    for (const offset of [-.42,.42]) {
      box(scene,face+.349,base+.59,z+offset,.074,.92,.043,carvedStone[2]);
    }
    box(scene,face+.348,base+.55,z,.074,.57,.047,carvedStone[2]);
    for (const side of [-1,1]) {
      for (let tier=0; tier<3; tier++) {
        const leaf = new T.Mesh(reliefLeaf,carvedStone[1]);
        leaf.position.set(face+.374,base+.34+tier*.18,z+side*.124);
        leaf.rotation.x=side*.68;
        leaf.scale.set(.038,.114,.052);
        scene.add(leaf);
      }
    }
  }
  for (let index=0; index<=6; index++) {
    const z=(index-3)*pitch;
    for (const [x,radius,depth,finish] of [
      [face+.348,.17,.105,carvedStone[2]],
      [face+.406,.126,.034,finialInset],
      [face+.429,.078,.031,carvedStone[0]]
    ]) {
      const disc = new T.Mesh(stoneRoundel,finish);
      disc.position.set(x,base+1.04,z);
      disc.scale.set(depth,radius,radius);
      scene.add(disc);
    }
  }
}

function towerParapet(scene, face, roof) {
  const end = 3.92;
  const panelStone = carvedStone[0];
  // The panel backs sit behind the raised rails and stiles.
  box(scene,face-.11,roof+.33,0,.50,.84,2*end,portalLimestone);
  box(scene,face-.04,roof+.05,0,.68,.19,2*end,lovettStone);
  box(scene,face-.05,roof+.73,0,.73,.14,2*end,carvedStone[2]);
  for (const [center,width] of [[-2.46,1.9],[0,2.78],[2.46,1.9]]) {
    box(scene,face+.147,roof+.36,center,.051,.48,width,panelStone);
    for (const height of [.121,.599]) {
      box(scene,face+.222,roof+height,center,.18,.07,width+.09,lovettStone);
    }
    for (const sign of [-1,1]) {
      box(scene,face+.221,roof+.36,center+sign*width/2,.18,.45,.075,lovettStone);
    }
  }
  for (const sign of [-1,1]) {
    const z = sign*end;
    box(scene,face-.55,roof+.32,z,1.35,.61,.33,portalLimestone);
    box(scene,face-.54,roof+.63,z,1.48,.11,.42,lovettStone);
    box(scene,face-.016,roof+.43,z,.81,1.02,.76,portalLimestone);
    box(scene,face+.393,roof+.45,z,.048,.67,.48,panelStone);
    for (const offset of [-.265,.265]) {
      box(scene,face+.43,roof+.45,z+offset,.085,.73,.09,lovettStone);
    }
    box(scene,face+.04,roof+.95,z,.94,.13,.91,carvedStone[2]);
    box(scene,face+.045,roof+.064,z,.94,.15,.86,lovettStone);
  }
}

function balcony(scene, face, floor) {
  const pitch = 1.2;
  const spring = 2.55;
  const radius = pitch*.46;
  box(scene,face+.13,floor-.04,0,.98,.22,7.52,lovettStone);
  box(scene,face+.17,floor+spring+.72,0,.43,.16,7.36,portalLimestone);
  balconyFrieze(scene,face,floor+spring+.8,pitch);
  for (let bay=0; bay<6; bay++) {
    const z = -3+bay*pitch;
    const panel = new T.Mesh(spandrel,portalLimestone);
    panel.position.set(face+.06,floor+spring,z);
    panel.scale.set(.32,radius,radius);
    scene.add(panel);
    archCourse(scene,face+.38,floor+spring,radius,.106,.085,8,z);
  }
  for (let index=0; index<=6; index++) {
    const z = -3.6+index*pitch;
    const column = new T.Mesh(balconyColumn,lovettStone);
    column.position.set(face+.4,floor+.08,z);
    column.scale.y=spring-.08;
    scene.add(column);
    box(scene,face+.4,floor+spring-.01,z,.38,.095,.37,carvedStone[2]);
  }
}
const libraryBrick = material(0xc79a7b);
const libraryStone = material(0xded1be);
const libraryArcadeShadow = material(0x584d42);
addMasonry(libraryBrick, true);

const archedWindowShape = new T.Shape();
archedWindowShape.moveTo(-.5, 0);
archedWindowShape.lineTo(-.5, .5);
archedWindowShape.absarc(0, .5, .5, Math.PI, 0, true);
archedWindowShape.lineTo(.5, 0);
archedWindowShape.closePath();
const quadWindow = new T.ShapeGeometry(archedWindowShape, 6);
quadWindow.rotateY(Math.PI / 2);
const courtWindow = quadWindow.clone().rotateY(Math.PI);
function archWindow(scene, x, y, z, width, height, finish) {
  const mesh = new T.Mesh(x < 0 ? courtWindow : quadWindow, finish);
  mesh.position.set(x, y, z);
  mesh.scale.set(1, height, width);
  scene.add(mesh);
}
function arcWindowForTower(scene,x,side,z,y,width,height){
  archWindow(scene,x+side*.29,y,z,width+.24,height+.26,limestone);
  archWindow(scene,x+side*.41,y+.12,z,width,height,glass);
}
const balconyIron = new T.MeshStandardMaterial({color:0x26332f,metalness:.42,roughness:.63});
const ironScroll = new T.TorusGeometry(1,.13,5,12);

function wingWindowBay(scene, z) {
  // The lower window opens onto a shallow stone shelf with a three-sided iron rail.
  const sill = 5.42;
  box(scene,8.34,sill,z,.88,.18,1.78,lovettStone);
  box(scene,8.12,7.21,z,.28,3.48,1.52,carvedStone[0]);
  box(scene,8.28,7.21,z,.07,3.2,1.31,lovettStone);
  box(scene,8.322,7.21,z,.02,2.98,1.08,recess);
  box(scene,8.337,7.86,z,.022,1.38,.78,glass);
  box(scene,8.337,6.37,z,.022,1.37,.78,glass);
  box(scene,8.35,7.21,z,.035,2.98,.067,balconyIron);
  box(scene,8.19,8.97,z,.39,.14,1.64,lovettStone);
  box(scene,8.13,9.08,z,.25,.095,1.76,carvedStone[0]);
  for (const side of [-1,1]) {
    box(scene,8.28,7.23,z+side*.66,.13,3.29,.095,carvedStone[2]);
    box(scene,8.73,5.93,z+side*.77,.067,.86,.065,balconyIron);
    for (const y of [5.59,6.32]) box(scene,8.45,y,z+side*.77,.59,.048,.055,balconyIron);
    for (const x of [8.29,8.47,8.63]) box(scene,x,5.96,z+side*.77,.034,.72,.034,balconyIron);
  }
  for (const y of [5.59,6.32]) box(scene,8.73,y,z,.056,.052,1.56,balconyIron);
  for (let index=-3; index<=3; index++) {
    const railZ=z+index*.186;
    box(scene,8.728,5.95,railZ,.027,.72,.024,balconyIron);
    if (index < 3) {
      for (const [height,offset] of [[5.82,.063],[6.08,.122]]) {
        const scroll=new T.Mesh(ironScroll,balconyIron);
        scroll.rotation.y=Math.PI/2;
        scroll.position.set(8.744,height,railZ+offset);
        scroll.scale.set(.052,.112,.074);
        scene.add(scroll);
      }
    }
  }

  const upperSill=11.06;
  box(scene,8.17,upperSill,z,.39,.18,2.41,lovettStone);
  const spring=12.91;
  for (const offset of [-.57,.57]) {
    const center=z+offset;
    archWindow(scene,8.055,upperSill,center,1.16,2.55,carvedStone[0]);
    archWindow(scene,8.092,upperSill+.12,center,.86,2.26,recess);
    archWindow(scene,8.106,upperSill+.26,center,.68,2.07,glass);
    archCourse(scene,8.1,spring,.427,.123,.15,8,center);
    box(scene,8.132,12.04,center,.037,1.38,.045,balconyIron);
    for (const y of [11.65,12.02,12.39,12.76]) box(scene,8.134,y,center,.034,.037,.65,balconyIron);
  }
  for (const offset of [-1.08,0,1.08]) {
    const pier = new T.Mesh(balconyColumn,lovettStone);
    pier.position.set(8.18,upperSill+.09,z+offset);
    pier.scale.set(.61,spring-upperSill-.06,.65);
    scene.add(pier);
    box(scene,8.19,spring-.026,z+offset,.21,.106,.25,carvedStone[2]);
  }
}

const arcadeBaseMolding = new T.LatheGeometry([
  [.334,0], [.348,.018], [.339,.043], [.311,.062], [.282,.073],
  [.273,.086], [.289,.104], [.292,.124], [.278,.145], [.263,.153]
].map(([radius,height]) => new T.Vector2(radius,height)),20);

function arcadeColumnBase(scene, x, z) {
  box(scene,x,.066,z,.85,.132,.85,carvedStone[0]);
  box(scene,x,.144,z,.75,.064,.75,portalLimestone);
  box(scene,x,.187,z,.69,.037,.69,carvedStone[2]);
  const molding = new T.Mesh(arcadeBaseMolding,lovettStone);
  molding.position.set(x,.201,z);
  scene.add(molding);
}

const arcadeCapitalBell = new T.LatheGeometry([
  [.215,0], [.246,.018], [.247,.059], [.224,.079], [.224,.11],
  [.247,.155], [.265,.205], [.304,.251], [.345,.28], [.352,.32]
].map(([radius,height]) => new T.Vector2(radius,height)),16);

function arcadeCapital(scene, x, spring, z) {
  const base = spring-.365;
  const bell = new T.Mesh(arcadeCapitalBell,carvedStone[0]);
  bell.position.set(x,base,z);
  scene.add(bell);
  for (let tier=0; tier<2; tier++) {
    for (let index=0; index<8; index++) {
      const angle = (index+tier*.5)*Math.PI/4;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const leaf = new T.Mesh(reliefLeaf,carvedStone[tier+1]);
      const radius = .232+tier*.055;
      leaf.position.set(x+dx*radius,base+.142+tier*.088,z+dz*radius);
      leaf.scale.set(.062,.10,.067);
      leaf.quaternion.setFromUnitVectors(
        new T.Vector3(0,1,0), new T.Vector3(dx*.42,1,dz*.42).normalize()
      );
      scene.add(leaf);
    }
  }
  for (const side of [-1,1]) {
    const scroll = new T.Mesh(stoneRoundel,carvedStone[2]);
    scroll.position.set(x+.26,spring-.098,z+side*.23);
    scroll.scale.set(.156,.074,.082);
    scene.add(scroll);
    const eye = new T.Mesh(reliefLeaf,carvedStone[0]);
    eye.position.set(x+.348,spring-.098,z+side*.23);
    eye.scale.set(.019,.032,.032);
    scene.add(eye);
  }
  box(scene,x,spring-.035,z,.75,.076,.75,lovettStone);
  box(scene,x,spring+.021,z,.79,.044,.79,carvedStone[2]);
}

const arcadePavingStone = [0xb8ae9b,0xc3b9a6,0xc8beae,0xbeb5a4].map(material);

function arcadePaving(scene, start, length, back, face) {
  const edge = face+.66;
  const mid = start+length/2;
  const floor = .102;
  // A continuous plinth supports the stone flags and forms the low front riser.
  box(scene,(back+edge)/2,-.093,mid,edge-back,.374,length,portalLimestone);
  box(scene,edge+.039,floor-.063,mid,.135,.081,length,carvedStone[0]);
  const rows = 6;
  const columns = Math.ceil(length/.86);
  const depth = (edge-back)/rows;
  const width = length/columns;
  for (let row=0; row<rows; row++) {
    const x = back+(row+.5)*depth;
    for (let column=0; column<columns; column++) {
      const z = start+(column+.5)*width;
      const stone = arcadePavingStone[(row*17+column*7+Math.floor(column/3))%arcadePavingStone.length];
      box(scene,x,floor-.008,z,depth-.014,.024,width-.015,stone);
    }
  }
  for (let column=0; column<columns; column++) {
    const z = start+(column+.5)*width;
    box(scene,edge+.039,floor-.012,z,.164,.03,width-.013,lovettStone);
  }
}

function quadArcade(scene, start, pitch) {
  const spring = 2.35;
  const radius = pitch * .456;
  const face = 8.02;
  const back = 4.66;
  const soffit = new T.CylinderGeometry(radius, radius, face-back, 24, 1, true, 0, Math.PI);
  soffit.rotateZ(Math.PI/2);
  arcadePaving(scene,start,8*pitch,back,face);
  for (let bay = 0; bay < 8; bay++) {
    const center = start + (bay+.5)*pitch;
    const spandrelPanel = new T.Mesh(spandrel, lovettBrick);
    spandrelPanel.position.set(face-.48,spring,center);
    spandrelPanel.scale.set(.48,radius,radius);
    scene.add(spandrelPanel);
    const vault = new T.Mesh(soffit, arcadeSoffit);
    vault.position.set((face+back)/2,spring,center);
    scene.add(vault);
    // Pale moldings frame a radial brick band with regularly spaced stone voussoirs.
    archCourse(scene,face,spring,radius,.065,.17,24,center);
    archCourse(scene,face-.016,spring,radius+.068,.155,.143,37,center,arcadeArchBrick);
    archCourse(scene,face-.01,spring,radius+.228,.068,.16,24,center);
    box(scene,back+.017,2.14,center,.04,4.28,pitch,arcadeRearBrick);
    // Keep the limestone courses aligned from bay to bay and break them at the windows.
    for (const [height,thickness,clearance] of [
      [.67,.106,.745], [1.30,.132,.745], [2.02,.104,.745],
      [2.68,.137,.68], [3.32,.108,0]
    ]) {
      const length = pitch/2-clearance;
      const offset = (pitch/2+clearance)/2;
      for (const side of [-1,1]) {
        box(scene,back+.045,height,center+side*offset,.04,thickness,length,portalLimestone);
      }
    }
    archWindow(scene,back+.043,.64,center,1.45,2.51,portalLimestone);
    archWindow(scene,back+.05,.76,center,1.12,2.23,recess);
    box(scene,back+.052,1.53,center,.018,1.43,.047,arcadeSoffit);
    box(scene,back+.055,.468,center,.09,.10,pitch,carvedStone[0]);
    const lowWindowWidth = .46;
    for (const offset of [-.39,.39]) {
      const z = center+offset;
      // The sill, lintel and jambs project beyond the low glazing.
      box(scene,back+.076,.259,z,.045,.288,lowWindowWidth,recess);
      for (const jamb of [-.253,.253]) {
        box(scene,back+.103,.259,z+jamb,.08,.322,.058,portalLimestone);
      }
      box(scene,back+.112,.114,z,.11,.061,.581,lovettStone);
      box(scene,back+.099,.408,z,.082,.065,.56,portalLimestone);
      box(scene,back+.106,.261,z,.018,.277,.036,arcadeSoffit);
    }
    for (const [offset,width] of [[0,.258],[-(pitch/2+.643)/2,pitch/2-.643],[(pitch/2+.643)/2,pitch/2-.643]]) {
      box(scene,back+.065,.259,center+offset,.082,.318,width,carvedStone[0]);
    }
  }
  for (let bay = 0; bay <= 8; bay++) {
    const z = start+bay*pitch;
    const column = new T.Mesh(arcadeColumn,lovettStone);
    column.position.set(face-.02,1.098,z);
    column.scale.y=1.79;
    scene.add(column);
    arcadeColumnBase(scene,face-.02,z);
    arcadeCapital(scene,face-.02,spring,z);
    box(scene,face-.24,3.6,z,.48,2.58,pitch-2*radius,lovettBrick);
  }
}

const roofBaluster = new T.LatheGeometry([
  [.102,0], [.102,.09], [.068,.15], [.062,.28], [.093,.42],
  [.087,.58], [.057,.71], [.062,.88], [.094,.94], [.094,1]
].map(([radius,height]) => new T.Vector2(radius,height)),12);
const finialInset = material(0x8a8374);

const flagpoleMetal = new T.MeshStandardMaterial({color:0x353b38,metalness:.36,roughness:.61});
const flagpoleShaft = new T.CylinderGeometry(.023,.042,1,8);
const flagpoleTube = new T.CylinderGeometry(1,1,1,8);
const poleAxis = new T.Vector3(0,1,0);

function wingFlagpole(scene, face, y, z) {
  function rod(geometry, start, end, radius = 1) {
    const direction = end.clone().sub(start);
    const mesh = new T.Mesh(geometry,flagpoleMetal);
    mesh.position.copy(start).lerp(end,.5);
    mesh.scale.set(radius,direction.length(),radius);
    mesh.quaternion.setFromUnitVectors(poleAxis,direction.normalize());
    scene.add(mesh);
  }

  const heel = new T.Vector3(face+.14,y,z);
  const tip = new T.Vector3(face+3.8,y+4.65,z+.06);
  const collar = heel.clone().lerp(tip,.085);
  box(scene,face+.076,y-.21,z,.14,.63,.24,flagpoleMetal);
  for (const height of [y+.025,y-.44]) {
    for (const offset of [-.078,.078]) {
      const bolt = new T.Mesh(reliefLeaf,carvedStone[0]);
      bolt.position.set(face+.15,height,z+offset);
      bolt.scale.set(.022,.027,.027);
      scene.add(bolt);
    }
  }
  rod(flagpoleShaft,heel,tip);
  rod(flagpoleTube,heel,collar,.066);
  rod(flagpoleTube,new T.Vector3(face+.15,y-.39,z),collar,.029);
  const cap = new T.Mesh(reliefLeaf,flagpoleMetal);
  cap.position.copy(tip);
  cap.scale.setScalar(.044);
  scene.add(cap);
}

function quadRoofline(scene, start, pitch, roof) {
  const face = 8.02;
  const mid = start + 4*pitch;
  box(scene,face,roof+.07,mid,.72,.22,8*pitch,lovettStone);
  box(scene,face,roof+1.05,mid,.56,.13,8*pitch,carvedStone[2]);

  for (let bay=0; bay<8; bay++) {
    const center = start+(bay+.5)*pitch;
    const count = Math.round((pitch-.72)/.32);
    for (let index=0; index<count; index++) {
      const z = center + ((index+.5)/count-.5)*(pitch-.72);
      const baluster = new T.Mesh(roofBaluster,lovettStone);
      baluster.position.set(face,roof+.18,z);
      baluster.scale.y=.81;
      scene.add(baluster);
    }
  }
  for (let index=0; index<=8; index++) {
    const z = start+index*pitch;
    const pedestal = index === 0 || index === 8;
    const base = pedestal ? roof-.4 : roof-2.23;
    const neck = roof+1.34;
    box(scene,face,base+.13,z,.75,.26,.82,carvedStone[0]);
    box(scene,face,(base+neck)/2,z,.61,neck-base,.66,lovettStone);
    box(scene,face,neck-.045,z,.69,.12,.75,carvedStone[2]);
    if (!pedestal) {
      if (start > 0) wingFlagpole(scene,face+.34,roof-.59,z);
      box(scene,face+.314,roof-.83,z,.036,1.72,.37,finialInset);
      for (const y of [roof-1.42,roof-.83,roof-.24]) {
        const rosette = new T.Mesh(reliefLeaf,carvedStone[1]);
        rosette.position.set(face+.342,y,z);
        rosette.scale.set(.044,.105,.095);
        scene.add(rosette);
      }
    }
    const crest = new T.Mesh(reliefLeaf,lovettStone);
    crest.position.set(face,neck+.26,z);
    crest.scale.set(.32,.4,.32);
    scene.add(crest);
    const medallion = new T.Mesh(reliefLeaf,carvedStone[0]);
    medallion.position.set(face+.267,neck+.29,z);
    medallion.scale.set(.082,.26,.207);
    scene.add(medallion);
  }
}

const spandrelBrick = [0x9e7457,0xaa805f,0xa17a5e,0xb18465].map(material);
const shieldOutline = new T.Shape();
shieldOutline.moveTo(-.29,.25);
shieldOutline.lineTo(.29,.25);
shieldOutline.bezierCurveTo(.27,-.11,.19,-.25,0,-.34);
shieldOutline.bezierCurveTo(-.19,-.25,-.27,-.11,-.29,.25);
shieldOutline.closePath();
const carvedShield = new T.ExtrudeGeometry(shieldOutline, {
  depth:.065,bevelEnabled:true,bevelThickness:.014,bevelSize:.014,bevelSegments:1,curveSegments:8
});
carvedShield.rotateY(Math.PI/2);

function decorateSallyportSpandrel(scene, face, spring, opening) {
  const tile = .28;
  const diagonal = Math.SQRT1_2;
  const pieces = spandrelBrick.map(() => []);
  const brickFace = new T.BoxGeometry(.024,.065,.267);
  for (let row=-14; row<=14; row++) {
    for (let column=-14; column<=14; column++) {
      const upright = (row+column)%2 === 0;
      for (let course=0;course<4;course++) {
        const offset = (course-1.5)*tile/4;
        const u = column*tile + (upright ? offset : 0);
        const v = row*tile + (upright ? 0 : offset);
        const y = 7.35 + (u+v)*diagonal;
        const z = (u-v)*diagonal;
        if (y < spring+.25 || y > 9.05 || Math.abs(z) > 4.7 ||
          Math.hypot(y-spring,z) < opening+.67) continue;
        const piece = brickFace.clone();
        piece.rotateX(upright ? -Math.PI/4 : Math.PI/4);
        piece.translate(face+.019,y,z);
        const finish = Math.abs(row*11+column*7+course*13)%pieces.length;
        pieces[finish].push(piece);
      }
    }
  }
  brickFace.dispose();
  pieces.forEach((course,index) => {
    const mesh = new T.Mesh(mergeGeometries(course),spandrelBrick[index]);
    scene.add(mesh);
    course.forEach(piece => piece.dispose());
  });

  for (const sign of [-1,1]) {
    const center = sign*4.18;
    const y = 8.39;
    const rim = new T.Mesh(carvedShield,carvedStone[2]);
    rim.position.set(face+.072,y,center);
    scene.add(rim);
    const inset = new T.Mesh(carvedShield,carvedStone[0]);
    inset.position.set(face+.145,y+.007,center);
    inset.scale.set(.36,.75,.72);
    scene.add(inset);
    for (const side of [-1,1]) {
      const curl = new T.Mesh(reliefLeaf,carvedStone[2]);
      curl.position.set(face+.185,y-.011,center+side*.056);
      curl.scale.set(.019,.108,.029);
      curl.rotation.x=side*.55;
      scene.add(curl);
    }
  }
}

function sallyportSideWall(scene, sign, tower) {
  const lower = 6.25, upper = 9.42;
  const opening = 5.16, halfWidth = .215;
  // Leave an opening in the outer masonry so the sill and glazing sit in a real reveal.
  box(scene,-.175,tower/2-.4,sign*4.64,15.25,tower+.8,2.72,lovettBrickDark);
  for (const [minY,maxY,minZ,maxZ] of [
    [-.8,lower,3.28,6], [upper,tower,3.28,6],
    [lower,upper,3.28,opening-halfWidth], [lower,upper,opening+halfWidth,6]
  ]) {
    box(scene,7.625,(minY+maxY)/2,sign*(minZ+maxZ)/2,.35,maxY-minY,maxZ-minZ,lovettBrickDark);
  }
  const middle = (lower+upper)/2;
  box(scene,7.46,middle,sign*opening,.027,upper-lower,2*halfWidth,recess);
  box(scene,7.484,middle,sign*opening,.018,upper-lower-.21,.32,glass);
  for (const y of [7,7.77,8.54]) {
    box(scene,7.506,y,sign*opening,.039,.039,.32,balconyIron);
  }
  for (const offset of [-halfWidth,halfWidth]) {
    box(scene,7.705,middle,sign*(opening+offset),.33,upper-lower,.059,carvedStone[0]);
  }
  box(scene,7.78,lower,sign*opening,.52,.134,.59,lovettStone);
  box(scene,7.754,upper,sign*opening,.38,.111,.54,lovettStone);
  for (const [y,minZ,maxZ,height] of [
    [5.16,5.23,5.75,.23], [10.33,4.96,5.68,.40],
    [14.48,3.61,5.68,.38], [17.16,4.91,5.68,.33]
  ]) {
    box(scene,7.851,y,sign*(minZ+maxZ)/2,.12,height,maxZ-minZ,portalLimestone);
  }
}

const lovettRoofTile = material(0x585650);

function lovettWingRoof(scene, from, to, eave, ridge) {
  const nearRidge = from < 0 ? -37 : from;
  const farRidge = to < 0 ? to : 37;
  const halfWidth = 6.55;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    -halfWidth, eave, from, halfWidth, eave, from,
    halfWidth, eave, to, -halfWidth, eave, to,
    0, ridge, nearRidge, 0, ridge, farRidge
  ], 3));
  // The inner ends meet the Sallyport block.
  const faces = [1, 4, 5, 1, 5, 2, 3, 5, 4, 3, 4, 0];
  if (from < 0) faces.push(0, 4, 1);
  if (to > 0) faces.push(2, 5, 3);
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  scene.add(new T.Mesh(geometry, lovettRoofTile));
}

const passageLanternMetal = new T.MeshStandardMaterial({color:0x262824,metalness:.46,roughness:.57});
const passageLanternGlass = material(0x7e7561);
const lanternBody = new T.CylinderGeometry(.252,.195,.49,4,1,false,Math.PI/4);
const lanternHood = new T.CylinderGeometry(.076,.294,.18,4,1,false,Math.PI/4);
const lanternFoot = new T.CylinderGeometry(.205,.085,.13,4,1,false,Math.PI/4);

function addPassageLanterns(scene, opening) {
  for (const sign of [-1,1]) {
    const wall = sign*(opening-.064);
    const center = wall-sign*.46;
    const arm = new T.CatmullRomCurve3([
      new T.Vector3(0,3.14,wall), new T.Vector3(0,3.36,wall-sign*.105),
      new T.Vector3(0,3.44,wall-sign*.28), new T.Vector3(0,3.34,center),
      new T.Vector3(0,3.22,center)
    ]);
    const bracket = new T.TubeGeometry(arm,14,.024,6,false);
    for (const x of [-4.1,1,6.1]) {
      box(scene,x,2.96,wall,.23,.48,.09,passageLanternMetal);
      const hook = new T.Mesh(bracket,passageLanternMetal);
      hook.position.x=x;
      scene.add(hook);
      for (const [geometry, y, finish] of [
        [lanternBody,2.815,passageLanternGlass],
        [lanternHood,3.13,passageLanternMetal],
        [lanternFoot,2.51,passageLanternMetal]
      ]) {
        const part = new T.Mesh(geometry,finish);
        part.position.set(x,y,center);
        scene.add(part);
      }
      for (const dx of [-1,1]) {
        for (const dz of [-1,1]) {
          const stile = box(scene,x+dx*.159,2.815,center+dz*.159,.033,.507,.033,passageLanternMetal);
          stile.rotation.z=-dx*.083;
          stile.rotation.x=dz*.083;
        }
      }
      for (const [y,width] of [[2.574,.294],[3.055,.377]]) {
        box(scene,x,y,center,width,.049,width,passageLanternMetal);
      }
    }
  }
}

const vaultStone = new T.MeshStandardMaterial({color:0xc8bfac,vertexColors:true,roughness:.95});
const vaultMortar = new T.MeshStandardMaterial({
  color:0x827b6f, vertexColors:true, roughness:.98, side:T.DoubleSide
});

function vaultShade(x) {
  return .28+.58*Math.pow(Math.abs(x)/7.425,2);
}

function layVaultStone(scene, spring, radius) {
  const points = [], normals = [], colors = [], faces = [];
  const length = 7.425;
  const courses = 18;
  const angleStep = Math.PI/courses;
  const pitch = .91;
  const joint = .021;
  const tones = [.93,1,1.045,.97,1.025];
  for (let row=0; row<courses; row++) {
    const from = row*angleStep + joint/(2*radius);
    const to = (row+1)*angleStep - joint/(2*radius);
    for (let block=0, start=-length-(row%2)*pitch/2; start<length; block++,start+=pitch) {
      const left = Math.max(start+joint/2,-length);
      const right = Math.min(start+pitch-joint/2,length);
      if (right <= left) continue;
      const tint = tones[(row*11+block*7)%tones.length];
      const first = points.length/3;
      for (let segment=0; segment<=4; segment++) {
        const angle = from+(to-from)*segment/4;
        const y = Math.sin(angle), z = Math.cos(angle);
        for (const x of [left,right]) {
          points.push(x,radius*y,radius*z);
          normals.push(0,-y,-z);
          const shade = vaultShade(x)*tint;
          colors.push(shade,shade,shade);
        }
        if (segment>0) {
          const a = first+(segment-1)*2;
          faces.push(a,a+2,a+3,a,a+3,a+1);
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(faces);
  const stones = new T.Mesh(geometry,vaultStone);
  stones.position.y=spring;
  scene.add(stones);
}

function facade(scene) {
  const wing = 14.4, wingRidge = 16.4;
  const tower = 21.0, centerDeck = 19.9;
  for(const [a,b] of [[-44,-6],[6,42]]){
    const mid=(a+b)/2, width=b-a;
    box(scene,0,(wing+4.8)/2,mid,12.9,wing-4.8,width,lovettBrick);
    lovettWingRoof(scene, a, b, wing, wingRidge);
    box(scene,-.9,1.9,mid,11.1,5.8,width,lovettBrick);
    for(const side of [-1,1]){
      const x=side*7.5;
      box(scene,x,5.2,mid,2.3,.28,width,lovettStone);
      box(scene,x,wing-.4,mid,2.2,.65,width,lovettStone);
      if(side<0)box(scene,x,wing+.15,mid,2.35,.32,width,lovettBrickDark);
      for (const z of [a+1.9,b-1.9]){
        box(scene,x,wing/2,z,2.0,wing+.9,2.9,lovettBrickDark);
        box(scene,x,wing+.42,z,2.18,.24,3.12,lovettStone);
      }
      const pitch=width/8;
      if(side===1){
        quadRoofline(scene,a,pitch,wing);
        quadArcade(scene, a, pitch);
        box(scene,7.5,(wing+5)/2,mid,1,wing-5,width,lovettBrick);
      }else{
        box(scene,x,wing+.91,mid,.46,.17,width,lovettStone);
        for(let z=a+.5;z<b;z+=.74)box(scene,x,wing+.54,z,.36,.63,.19,lovettStone);
        arcade(scene,-8.36,a+pitch/2,5.1,pitch,8,5.85,.94,lovettBrickDark);
        box(scene,-7.37,2.2,mid,1.4,4.4,width,lovettBrick);
        for (const y of [.42,1.26,2.12,3.1,4.1])box(scene,-8.12,y,mid,.14,.19,width,lovettStone);
        for(let i=1;i<8;i++){
          const z=a+i*pitch;
          box(scene,-8.43,8.43,z,.25,5.98,.32,archStone);
          box(scene,-8.52,11.41,z,.32,.34,.51,lovettStone);
        }
      }
      for(let i=0;i<8;i++){
        const z=a+(i+.5)*pitch;
        if(side<0){
          archWindow(scene,-6.61,5.52,z,2.05,7.05,archStone);
          archWindow(scene,-6.72,5.72,z,1.67,6.72,recess);
          box(scene,-6.75,7.25,z,.12,2.8,1.28,glass);
          archWindow(scene,-8.18,1.08,z,1.48,2.85,archStone);
          archWindow(scene,-8.29,1.22,z,1.12,2.58,glass);
        }else{
          // The brick end piers occupy the two end bays.
          if(i>0 && i<7)wingWindowBay(scene,z);
          if(i>0)box(scene,8.13,9.55,z-pitch/2,.38,8.54,.39,lovettStone);
        }
      }
    }
  }
  const opening=3.28,spring=5.1;
  for(const sign of [-1,1])sallyportSideWall(scene,sign,tower);
  const portal=new T.Mesh(spandrel,lovettBrickDark);
  portal.position.set(-7.8,spring,0);portal.scale.set(15.6,opening,opening);scene.add(portal);
  const top=spring+1.14*opening;
  box(scene,0,(top+centerDeck)/2,0,15.6,centerDeck-top,opening*2,lovettBrickDark);
  box(scene,0,centerDeck-.13,0,15.8,.26,12.2,lovettStone);
  for (const x of [-7.8, 7.8]) {
    box(scene,x,(centerDeck+tower)/2,0,.42,tower-centerDeck,12.12,lovettBrickDark);
    box(scene,x,tower,0,.63,.17,12.24,lovettStone);
  }
  for(const z of [-5.6,5.6]){
    box(scene,-5.9,tower+.48,z,1.52,1.1,1.48,lovettBrickDark);
    box(scene,-5.9,tower+1.06,z,1.65,.22,1.6,lovettStone);
  }
  // A pale barrel vault and striped inner walls sit inside the structural arch.
  const lining = new T.CylinderGeometry(opening-.04,opening-.04,14.85,48,12,true,0,Math.PI);
  lining.rotateZ(Math.PI/2);
  const vaultColors = [];
  const vaultPoints = lining.attributes.position;
  for (let i = 0; i < vaultPoints.count; i++) {
    const shade = vaultShade(vaultPoints.getX(i));
    vaultColors.push(shade, shade, shade);
  }
  lining.setAttribute('color', new T.Float32BufferAttribute(vaultColors, 3));
  const vault = new T.Mesh(lining,vaultMortar);
  vault.position.y=spring;
  scene.add(vault);
  layVaultStone(scene,spring,opening-.07);
  for(const sign of [-1,1]){
    box(scene,0,spring/2,sign*(opening-.026),14.85,spring,.07,portalLimestone);
    box(scene,0,.18,sign*(opening-.11),14.85,.31,.2,archStone);
    for(let y=.74;y<spring;y+=.69)box(scene,0,y,sign*(opening-.072),14.85,.095,.04,portalBrick);
  }
  for(const x of [-4.95,-1.65,1.65,4.95]){
    archCourse(scene,x-.24,spring,opening-.27,.32,.48,22);
    for(const z of [-opening+.13,opening-.13]) {
      box(scene,x,spring*.5,z,.48,spring,.33,archStone);
      box(scene,x,spring-.08,z,.53,.15,.40,carvedStone[1]);
    }
  }
  addPassageLanterns(scene,opening);
  const pavingGrade = elevation(0,0);
  function passagePaving(width,depth,x,z,height,finish){
    const plane=new T.PlaneGeometry(width,depth,Math.ceil(width/.8),Math.ceil(depth/.8));
    plane.rotateX(-Math.PI/2);
    plane.translate(x,0,z);
    const points=plane.attributes.position;
    for(let i=0;i<points.count;i++){
      points.setY(i,elevation(points.getX(i),points.getZ(i))-pavingGrade+height);
    }
    plane.computeVertexNormals();
    scene.add(new T.Mesh(plane,finish));
  }
  passagePaving(14.8,6.38,0,0,.105,portalLimestone);
  for(let x=-6.4;x<=6.4;x+=.8)passagePaving(.022,6.36,x,0,.112,archStone);
  for(let z=-2.4;z<=2.4;z+=.8)passagePaving(14.78,.022,0,z,.112,archStone);
  for(const side of [-1,1]){
    const x=side*7.8;
    if (side === 1) {
      for (const [offset, width, relief, count] of [[0, .12, .28, 24], [.13, .26, .36, 32], [.4, .1, .23, 24]]) {
        archCourse(scene, x + .08, spring, opening + offset, width, relief, count);
        for (const sign of [-1, 1]) {
          box(scene,x+.08+relief/2,spring/2,sign*(opening+offset+width/2),relief,spring,width,carvedStone[1]);
        }
      }
      portalCarving(scene,x+.45,spring,opening+.26);
      for (const sign of [-1, 1]) {
        const jamb = sign * (opening + .26);
        box(scene,x+.22,.31,jamb,.66,.62,.65,carvedStone[0]);
        box(scene,x+.24,spring-.06,jamb,.64,.25,.62,carvedStone[2]);
        box(scene,x+.17,2.53,sign*4.77,.32,5.06,1.74,portalLimestone);
        for (const y of [.58, 1.28, 2.25, 2.94, 3.61, 4.29, 4.96]) {
          box(scene,x+.337,y,sign*4.77,.025,.067,1.74,portalBrick);
        }
        for (const y of [.86, 1.7, 2.57, 3.26, 3.93, 4.61]) {
          box(scene,x+.334,y,sign*4.77,.018,.021,1.74,portalMortar);
        }
        for (const z of [4.26, 5.27]) {
          box(scene,x+.334,1.5,sign*z,.018,1.5,.025,portalMortar);
        }
      }
      decorateSallyportSpandrel(scene,x,spring,opening);
      box(scene,x+.18,9.3,0,.34,.22,10.02,carvedStone[2]);
      for (const sign of [-1, 1]) {
        box(scene,x+.18,7.19,sign*4.95,.34,4.1,.15,carvedStone[2]);
      }
    } else {
      for(let k=0;k<3;k++){
        const radius=opening+k*.19;
        const ring=new T.Mesh(new T.RingGeometry(radius,radius+.21,40,1,0,Math.PI),
          new T.MeshStandardMaterial({color:[0xc9ac9f,0xf0dec4,0xcfae92][k],side:T.DoubleSide}));
        ring.rotation.y=Math.PI/2;ring.position.set(x+side*(.26-k*.07),spring,0);scene.add(ring);
        for(const sign of [-1,1])box(scene,ring.position.x,spring/2,sign*(radius+.10),.17,spring,.21,granite);
      }
      for(let step=0;step<=16;step++){
        const theta=(step+.5)*Math.PI/17, radius=opening+.44;
        const stone=box(scene,x+side*.29,spring+Math.sin(theta)*radius,Math.cos(theta)*radius,
          .23,.39,.62,step%3===0?limestone:archStone);
        stone.rotation.x=theta-Math.PI/2;
      }
    }
    for(const sign of [-1,1]){
      if (side < 0) {
        box(scene,x+side*.15,2.49,sign*4.82,.22,4.98,2.32,portalLimestone);
        for(let y=.72;y<4.9;y+=.72)box(scene,x+side*.28,y,sign*4.82,.055,.095,2.32,portalBrick);
      }
      box(scene,x+side*.38,3.7,sign*5.14,.17,1.64,.66,lovettStone);
      if (side === 1) {
        box(scene,x+.48,3.7,sign*5.14,.045,1.36,.45,recess);
        for (const [height, width, length] of [[4.17,.079,.098],[3.85,.113,.26],[3.47,.091,.24],[3.17,.124,.043]]) {
          const relief = new T.Mesh(reliefLeaf, carvedStone[2]);
          relief.position.set(x+.535,height,sign*5.14);
          relief.scale.set(.071,length,width);
          scene.add(relief);
        }
        for (const offset of [-.14,.14]) {
          const fold = box(scene,x+.535,3.64,sign*5.14+offset,.077,.82,.045,carvedStone[0]);
          fold.rotation.x = offset*.68;
        }
      }
      box(scene,x+side*.16,10.4,sign*5.65,.42,20.4,.34,archStone);
      arcWindowForTower(scene,x,side,sign*4.42,tower-5.2,1.04,3.05);
    }
    if (side === 1) {
      for (const y of [11.44, 12.02, 12.6]) {
        box(scene,x+.17,y,0,.27,.25,5.3,portalLimestone);
      }
      archCourse(scene,x+.18,13.12,1.18,.16,.12,24);
    }
    for(const z of [-2.08,-.47,.47,2.08]){
      const center = Math.abs(z)<1;
      const height = side === 1 ? (center ? 2.52 : 2.24) : (center ? 3.48 : 2.92);
      arcWindowForTower(scene,x,side,z,11.12,center?.92:1.06,height);
      if (side === 1) {
        box(scene,x+.43,12.04,z,.045,1.45,.048,carvedStone[0]);
        for (const y of [11.65, 12.05, 12.45]) {
          box(scene,x+.43,y,z,.045,.043,center?.69:.79,carvedStone[0]);
        }
      }
    }
    box(scene,x+side*.12,tower-3.65,0,.27,3.45,7.6,recess);
    if (side === 1) {
      balcony(scene,7.98,tower-5.35);
      towerParapet(scene,7.98,tower);
    } else {
      arcade(scene,-8.3,-3,tower-5.35,1.2,6,2.55,.32,lovettStone);
    }
    for(const y of [10.1,tower-5.6,tower-.65])box(scene,x+side*.16,y,0,.35,.28,12,lovettStone);
  }
}
function batchWorld(group) {
  const batches = new Map();
  group.updateMatrixWorld(true);
  for (const mesh of group.children) {
    mesh.receiveShadow = true;
    mesh.castShadow = !mesh.material.transparent && (mesh.castShadow
      || (mesh.geometry.type !== 'PlaneGeometry'
        && (mesh.position.y > .2 || mesh.geometry.type === 'ExtrudeGeometry')));
    const key = [mesh.geometry.id,mesh.material.id,mesh.castShadow,Math.floor(mesh.position.x/150),Math.floor(mesh.position.z/150)].join(':');
    if (!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(mesh);
  }
  const originals = new Set();
  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue;
    const first = meshes[0];
    const batch = new T.InstancedMesh(first.geometry,first.material,meshes.length);
    batch.receiveShadow = true;
    batch.castShadow = first.castShadow;
    meshes.forEach((mesh,index)=>batch.setMatrixAt(index,mesh.matrixWorld));
    for(const mesh of meshes){ originals.add(mesh); mesh.parent=null; }
    group.add(batch);
  }
  group.children = group.children.filter(child=>!originals.has(child));
}
function pathLamps(scene, parent) {
  const posts = [[-17,-4.8],[-15,4.8],[14,-6],[18,6],[44,-6],[73,3.5],
    [97,-7.3],[125,2.4],[153,-8.3],[180,1.4],[196,-9.8],[195,5]];
  for(const [,kind,x,z,angle] of destinations){
    if(kind!=='college')continue;
    const lx=x+Math.cos(angle)*6+Math.sin(angle)*3, lz=z+Math.sin(angle)*6-Math.cos(angle)*3;
    if(!blocked(lx,lz))posts.push([lx,lz]);
  }
  const lantern = new T.MeshBasicMaterial({color:0xffe5aa});
  const cap = new T.ConeGeometry(.38,.28,4);
  cap.rotateY(Math.PI / 4);
  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const ink = glow.getContext('2d');
  const falloff = ink.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,'rgba(255,218,157,.7)');
  falloff.addColorStop(.25,'rgba(255,186,109,.24)');
  falloff.addColorStop(1,'rgba(255,166,92,0)');
  ink.fillStyle = falloff;
  ink.fillRect(0,0,64,64);
  const texture = new T.CanvasTexture(glow);
  texture.colorSpace = T.SRGBColorSpace;
  const halo = new T.SpriteMaterial({map:texture,blending:T.AdditiveBlending,depthWrite:false});
  const positions = posts.map(([x,z]) => {
    const base = elevation(x,z);
    box(scene,x,base+.15,z,.32,.3,.32,dark);
    box(scene,x,base+1.73,z,.105,3.35,.105,dark);
    box(scene,x,base+3.38,z,.42,.13,.42,dark);
    box(scene,x,base+3.67,z,.34,.48,.34,lantern);
    const roof = new T.Mesh(cap,dark);
    roof.position.set(x,base+4,z);scene.add(roof);
    const sprite = new T.Sprite(halo);
    sprite.position.set(x,base+3.67,z);sprite.scale.setScalar(2.1);
    parent.add(sprite);
    return sprite.position;
  });
  // Keep the lighting cost independent of the number of fixtures across campus.
  const lights = Array.from({length:4}, () => {
    const light = new T.PointLight(0xffbd79,88,22,2);
    parent.add(light);
    return light;
  });
  let lastX = Infinity, lastZ = Infinity;
  return (x,z,daylight) => {
    halo.opacity=1-daylight;
    for(const light of lights)light.intensity=88*(1-daylight);
    if (Math.hypot(x-lastX,z-lastZ)<2) return;
    lastX=x;lastZ=z;
    const distance = p => (p.x-x)**2+(p.z-z)**2;
    positions.sort((a,b) => distance(a)-distance(b));
    lights.forEach((light,i) => light.position.copy(positions[i]));
  };
}
function collegeSigns(parent) {
  const panel=new T.PlaneGeometry(3.2,1.2);
  for(const [name,kind,x,z,angle] of destinations){
    if(kind!=='college')continue;
    const dx=Math.cos(angle), dz=Math.sin(angle);
    const placement = [2.7,-2.7,1.8,-1.8].map(offset => [x+dx*5.5-dz*offset,z+dz*5.5+dx*offset])
      .find(([sx,sz]) => [-1.65,0,1.65].every(delta => !blocked(sx-dz*delta,sz+dx*delta)));
    if (!placement) continue;
    const [sx,sz] = placement;
    const label=document.createElement('canvas');label.width=512;label.height=192;
    const ink=label.getContext('2d');
    ink.fillStyle='#183454';ink.fillRect(0,0,512,192);
    ink.fillStyle='#d8c796';ink.fillRect(20,19,472,3);
    ink.font='19px system-ui';ink.fillStyle='#e7dcc4';ink.fillText('R I C E   U N I V E R S I T Y',24,62);
    ink.fillStyle='#fffdf7';ink.font='42px Georgia';ink.fillText(name,22,133,468);
    const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(panel,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
    mesh.material.userData.reflectLettering=true;
    const base=elevation(sx,sz);
    mesh.position.set(sx,base+1.48,sz);
    mesh.rotation.y=Math.atan2(-Math.cos(angle),-Math.sin(angle));parent.add(mesh);
    for(const side of [-1,1]){
      box(parent,sx+side*Math.sin(angle)*1.15,base+.52,sz-side*Math.cos(angle)*1.15,.10,1.04,.10,dark);
    }
  }
}
const quadBounds = new T.Box3(new T.Vector3(-64, -100, -60), new T.Vector3(228, 100, 40));

export function nearQuad(mesh) {
  return new T.Box3().setFromObject(mesh).intersectsBox(quadBounds);
}

export function createWorld(parent, capture, releasedQuad = false, releasedCrowns, routePaving) {
  const scene = new T.Group();
  parent.add(scene);
  box(scene,820,-9,-160,3500,1,2500,backdrop);
  const turf = {
    water:new T.Color(0x508f9e), grass:garden, pitch:new T.Color(0x668d52), track:new T.Color(0x926e5d),
    stadium:new T.Color(0x929589), parking:new T.Color(0x787c7e)
  };
  const grounds=polygonIndex([
    ...campus.grounds.filter(([kind])=>kind!=='stadium').map(([kind,p,holes=[]])=>[p,holes,kind]),
    ...campus.greens.map(p=>[p,[],'grass']),
    ...campus.grounds.filter(([kind])=>kind==='stadium').map(([kind,p,holes=[]])=>[p,holes,kind])
  ]);
  const terrain = terrainMesh((x,z)=>{
    const color=turf[grounds(x,z)?.[2]]??grass;
    const dapple=Math.sin(x*.17+z*.11)*Math.cos(z*.24)+.45*Math.sin(x*.81-z*.43);
    return color.clone().multiplyScalar(1+dapple*.09);
  });
  if (releasedQuad) for (const tile of terrain.children) tile.visible = !nearQuad(tile);
  parent.add(terrain);
  capture?.("terrain", "Terrain", terrain.children);
  const fallbackPaving = new T.Group();
  const fallbackBuildings = new T.Group();
  parent.add(fallbackPaving, fallbackBuildings);
  const detailedBuildings = new T.Group();
  detailedBuildings.name = "Detailed campus buildings";
  const detailedBuildingNames = new Set();
  if (releasedQuad) parent.add(detailedBuildings);
  function keepDetailedBuilding(name, first) {
    const meshes = scene.children.slice(first);
    capture?.("buildings", name, meshes);
    if (releasedQuad) {
      detailedBuildingNames.add(name);
      detailedBuildings.add(...meshes);
    }
  }
  const pathTiles=new Map(),pathSurfaces=[];
  const pavement = {asphalt:material(0x60626a), concrete:material(0xcac5b8),
    paving_stones:material(0xb2856c), wood:material(0x9c846a), gravel:material(0xb7ab91),
    grass:material(0x839b64), sand};
  const ribbon = releasedQuad && routePaving?.finish('ribbon');
  const edgeTones = [[0,.78],[.034,.86],[.06,1],[.94,1],[.966,.86],[1,.78]];
  function pave(a,b,width,offset,finish=sand){
    const geometry=walkway(a,b,width,offset,finish === ribbon ? edgeTones : undefined);
    if(!geometry)return;
    const points=geometry.attributes.position,last=points.count-1;
    const row=geometry.parameters.widthSegments;
    const corners=[0,row,last,last-row].map(i=>[points.getX(i),points.getZ(i)]);
    pathSurfaces.push([corners,[],offset]);
    const key=Math.floor((a[0]+b[0])/256)+','+Math.floor((a[1]+b[1])/256)+','+finish.id;
    if(!pathTiles.has(key))pathTiles.set(key,{geometries:[],finish});
    pathTiles.get(key).geometries.push(geometry);
  }
  for(const [type,points,surfaceTag,district] of campus.paths)for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1], [bx,bz]=points[i];
    if (withinStadiumBowl((ax+bx)/2,(az+bz)/2)) continue;
    const width={secondary:9.4,tertiary:7.2,service:5.4,residential:5.4,unclassified:5.4,living_street:5.4}[type];
    const finish=pavement[surfaceTag]??(['fine_gravel','unpaved','dirt'].includes(surfaceTag)?pavement.gravel:width?pavement.asphalt:sand);
    const offset = district === "village" ? (width ? .18 : .24) : .07;
    pave(points[i-1],points[i],width??2.6,offset,finish);
  }
  if (!capture && !releasedQuad) {
    for(let i=1;i<route.length;i++)pave(route[i-1],route[i],3.05,.074);
  }
  function addPaving(skipQuad, target = parent) {
    for (const { geometries, finish } of pathTiles.values()) {
      const paving = mergeGeometries(geometries);
      paving.computeVertexNormals();
      if (finish === ribbon) routePaving.project(paving,'ribbon');
      const mesh = new T.Mesh(paving, finish);
      mesh.receiveShadow = true;
      if (!skipQuad || !nearQuad(mesh)) target.add(mesh);
    }
    pathTiles.clear();
  }
  const pathStart = parent.children.length;
  addPaving(releasedQuad, releasedQuad ? fallbackPaving : parent);

  const furnishingStart = scene.children.length;
  addQuadLandscape(scene,box);
  addDuncanPool(scene,box);
  if (releasedQuad) {
    const replaced = scene.children.slice(furnishingStart).filter(nearQuad);
    for (const mesh of replaced) scene.remove(mesh);
    fallbackPaving.add(...scene.children.slice(furnishingStart));
    for (let i=1;i<route.length;i++) pave(route[i-1],route[i],3.05,.074,ribbon || sand);
    addPaving(false);
    if (routePaving) addCeremonialEdging(parent,routePaving);
  }
  capture?.("paths", "Roads, paths and public-space details",
    [...parent.children.slice(pathStart), ...scene.children.slice(furnishingStart)]);
  const buildingStart = scene.children.length;
  const villageWalls = [material(0xd0b092), material(0xcdc1a8), material(0xb48c79)];
  const villageAwnings = [material(0x446052), material(0x46576a), material(0x795953)];
  const roofByBuilding=new Map(campus.roofs.map(([id,points,indices])=>[id,{points,indices}]));
  const detailedHalls = new Map([
    ['Herring Hall', addHerringHall],
    ['Herzstein Hall', addHerzsteinHall],
    ['Duncan Hall', addDuncanHall],
    ['M.D. Anderson Hall', addAndersonHall]
  ]);
  for(const [index,[name,height,mappedOutline,holes,district]] of campus.buildings.entries()) {
    const jonesServery = splitJonesServery(name, mappedOutline);
    const wiessServery = splitWiessServery(name, mappedOutline);
    const p = jonesServery?.remainder ?? wiessServery?.remainder ?? mappedOutline;
    const serverySeam = jonesServery ? p.length - 1 : wiessServery?.seam;
    if(name==='Lovett Hall' || (releasedQuad && name==='Fondren Library')) continue;
    const first=scene.children.length;
    if (stadiumBowlFootprint(name,p)) {
      addRiceStadium(scene,box);
      keepDetailedBuilding("Rice Stadium", first);
      if (name === 'First Community Stadium') detailedBuildingNames.add(name);
      continue;
    }
    const isLibrary=name==='Fondren Library';
    const measuredRoof = measuredRoofs[index];
    const h = measuredRoof?.wall ?? (isLibrary ? landmarks.libraryBase : height);
    const center = mappedOutline.reduce(([x,z],[a,b])=>
      [x+a/mappedOutline.length,z+b/mappedOutline.length],[0,0]);
    const roof = roofByBuilding.get(index);
    const mcmurtryCommons = isMcMurtryCommons(name, p);
    const duncanCommons = name === 'Duncan College'
      && Math.max(...p.map(q => q[0])) - Math.min(...p.map(q => q[0])) < 35;
    const modelName = mcmurtryCommons ? 'McMurtry Commons' : duncanCommons ? 'Duncan Commons' : name;
    const hall = detailedHalls.get(name);
    if (hall) hall(scene, p, h, box, surface, brick[2]);
    if (hall || addResidentialCollege(scene, modelName, p, h, box, surface, roof, holes)
      || addEastQuadBuilding(scene, name, p, h, box, surface, roof)
      || addSouthQuadBuilding(scene, name, p, h, box, surface, roof)) {
      if (measuredRoof) {
        // Retain the authored facade and roof details at the surveyed roof height.
        const meshes = scene.children.slice(first);
        const bounds = new T.Box3();
        for (const mesh of meshes) bounds.expandByObject(mesh);
        const peak = Math.max(...measuredRoof.vertices.map(vertex => vertex[2]));
        if (bounds.max.y > 0) {
          const scale = peak / bounds.max.y;
          for (const mesh of meshes) {
            mesh.position.y *= scale;
            mesh.scale.y *= scale;
          }
        }
      }
      const grade = name === 'Sewall Hall' ? sewallEntranceGrade(p)
        : name === 'Herzstein Hall' ? 14.38 - originMeters
        : elevation(...center);
      liftSince(scene, first, grade);
      keepDetailedBuilding(modelName, first);
      continue;
    }
    if (mcmurtryCommons) {
      addMcMurtryCommons(scene,p,box);
      capture?.("buildings", "McMurtry Commons", scene.children.slice(first));
      continue;
    }
    if (duncanCommons) {
      addDuncanCommons(scene,p,surface,box);
      liftSince(scene,first,elevation(...center));
      capture?.("buildings", "Duncan Commons", scene.children.slice(first));
      continue;
    }
    const dorm = /college|hanszen|dorm|residence/i.test(name);
    const modern = /^(Lovett College|Chao College|Sid Richardson College)$/.test(name);
    const village = district === 'village';
    const storefrontFinish = Math.abs(Math.floor(center[0] + center[1])) % villageWalls.length;
    const wall = village?villageWalls[storefrontFinish]:modern?buffBrick:dorm?warmBrick:brick[2];
    if (jonesServery) addJonesCentralSouth(scene, jonesServery, box, surface);
    if (wiessServery) addWiessDiningHall(scene, wiessServery, box, surface);
    surface(scene,p,isLibrary?libraryBrick:wall,h+3,-3,holes);
    if (!measuredRoof) surface(scene,p,trim,.32,h,holes);
    if (measuredRoof) {
      const positions = measuredRoof.vertices.flatMap(([x,z,y]) => [x,y,z]);
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3));
      // Survey triangles are wound in the horizontal x/z plane.
      const indices = measuredRoof.indices.slice();
      for (let i=0; i<indices.length; i+=3) {
        const a=measuredRoof.vertices[indices[i]], b=measuredRoof.vertices[indices[i+1]], c=measuredRoof.vertices[indices[i+2]];
        if ((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0])) {
          [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
        }
      }
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      scene.add(new T.Mesh(geometry,(roof || name === 'McNair Hall' || name === 'Humanities Building') ? tile : granite));
    } else if(roof){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(roof.points.flat(),3));
      const faces=[];
      for(let i=0;i<roof.indices.length;i+=3){
        const [a,b,c]=roof.indices.slice(i,i+3);
        const [u,,v]=roof.points[a],[m,,n]=roof.points[b],[q,,r]=roof.points[c];
        if((n-v)*(q-u)-(m-u)*(r-v)>0)faces.push(a,b,c);
        else faces.push(a,c,b);
      }
      geometry.setIndex(faces);geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,tile);mesh.position.y=h+.33;scene.add(mesh);
    }
    const minX=Math.min(...p.map(q=>q[0])), maxX=Math.max(...p.map(q=>q[0]));
    const minZ=Math.min(...p.map(q=>q[1])), maxZ=Math.max(...p.map(q=>q[1]));
    if(isLibrary) {
      for(const [rise,outline] of landmarks.libraryTiers)
        surface(scene,outline,libraryBrick,2,h+rise-2);
      // The east arcade follows the angled Quad frontage, with the tall reading-room windows behind.
      for(let i=0;i<12;i++){
        const z=-43+i*4.65, x=204.4+.08*z;
        box(scene,x+1.25,3.05,z,1.9,6.1,4.65,libraryArcadeShadow);
        box(scene,x-.16,2.15,z,.15,3.46,3.15,glass);
        for (const offset of [-1.02,0,1.02])box(scene,x-.26,2.15,z+offset,.12,3.46,.07,dark);
        arcade(scene,x-1.8,z,0,4.65,1,3.45,.85,libraryStone);
        box(scene,x-1.38,1.73,z-2.325,.92,3.46,.77,libraryStone);
        box(scene,x-1.41,.19,z-2.325,.99,.38,.86,archStone);
        box(scene,x-1.37,5.99,z,1.08,.47,4.76,libraryStone);
        box(scene,x-1.93,5.81,z,.12,.10,4.76,archStone);
      }
      // The two brick flanks step down from the central reading-room bay.
      // Their frontage and openings are estimated from the Quad-side photo.
      for(const [left,right,top,windows] of [
        [-45,-21,10.9,[-41.4,-37.4,-33.4,-29.4,-25.4]],
        [-11,8.5,12.75,[-7.4,-3.6,.2,4]]
      ]){
        const tallerFlank = top>12;
        const width=right-left, mid=(left+right)/2, face=207.35;
        box(scene,face+3.5,(top+6.08)/2,mid,7,top-6.08,width,libraryBrick);
        box(scene,face+3.45,top,mid,7.16,.19,width+.12,libraryStone);
        const bottom=6.42, head=top-(tallerFlank?3:.88);
        for(const z of windows){
          const y=(head+bottom)/2, height=head-bottom;
          box(scene,face-.12,y,z,.25,height+.22,1.4,libraryStone);
          box(scene,face-.28,y,z,.13,height,1.06,glass);
          for(let bar=bottom+.67;bar<head;bar+=.82)
            box(scene,face-.37,bar,z,.09,.07,1.1,archStone);
          if(tallerFlank){
            box(scene,face-.12,11.57,z,.24,.86,.92,libraryStone);
            box(scene,face-.28,11.57,z,.14,.65,.7,glass);
          }
        }
      }
      box(scene,206.4,10.7,-16,4.7,9.4,10,libraryBrick);
      box(scene,206.4,15.48,-16,4.9,.25,10.3,limestone);
      box(scene,203.3,2.27,-12.8,.21,4.5,5.2,dark);
      for (const z of [-14.63,-13.42,-12.21,-11]) {
        box(scene,203.16,2.01,z,.16,3.93,1.02,glass);
        box(scene,203.04,1.17,z,.1,.06,.6,limestone);
      }
      for(let i=-1;i<=1;i++){
        const z=-16+i*1.85;
        box(scene,204.05,10.7,z,1.3,8.4,1.43,limestone);
        box(scene,203.32,10.7,z,.16,8.02,1.14,glass);
        for(const y of [8.4,10.7,13])box(scene,203.19,y,z,.12,.1,1.18,trim);
      }
    }
    if(!isLibrary) {
      const facadeGlass = dorm ? residentialGlass : glass;
      for(const ring of [p,...holes])for(let i=0;i<ring.length;i++){
        if (ring === p && i === serverySeam) continue;
        const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];
        const length=Math.hypot(c-a,d-b), bays=Math.floor(length/(dorm?4.1:5.8));
        const angle=-Math.atan2(d-b,c-a);
        const side = village && inside((a+c)/2+Math.sin(angle)*.3,(b+d)/2+Math.cos(angle)*.3,p) ? -1 : 1;
        for(let bay=0;bay<bays;bay++){
          const t=(bay+.5)/bays;
          for(let y=2.3;y<h-.7;y+=3.6){
            const x=a+(c-a)*t,z=b+(d-b)*t;
            const lit=dorm&&Math.cos(x*71.39+y*23.17+z*19.1)>.82;
            box(scene,x,y,z,modern?2.45:dorm?1.5:2.2,modern?2.05:1.65,.26,lit?litWindow:facadeGlass).rotation.y=angle;
            if(village && ring === p && y === 2.3) {
              const dx = Math.sin(angle) * side, dz = Math.cos(angle) * side;
              box(scene,x+dx*.16,1.65,z+dz*.16,3.45,2.8,.19,facadeGlass).rotation.y=angle;
              box(scene,x+dx*.48,3.22,z+dz*.48,3.85,.19,.96,villageAwnings[storefrontFinish]).rotation.y=angle;
            }
            if(dorm)box(scene,x,y-(modern?1.05:.85),z,modern?2.72:1.82,.12,.46,trim).rotation.y=angle;
          }
        }
      }
    }
    addCollegeArchitecture(scene,name,p,h,box);
    if (jonesServery) addMartelStairTower(scene, name, mappedOutline, h, box);
    liftSince(scene,first,elevation(...center));
    if (measuredRoof && releasedQuad) {
      const meshes = scene.children.slice(first);
      capture?.("buildings", name, meshes);
      detailedBuildings.add(...meshes);
    } else if (jonesServery || wiessServery) keepDetailedBuilding(name, first);
    else capture?.("buildings", name, scene.children.slice(first));
  }
  if (releasedQuad) {
    fallbackBuildings.add(...scene.children.slice(buildingStart));
    batchWorld(fallbackBuildings);
    batchWorld(detailedBuildings);
  }
  // Lovett Hall belongs to the persistent scene, so the full-map swap cannot remove it.
  const lovettStart = scene.children.length;
  facade(scene);
  liftSince(scene,lovettStart,elevation(0,0));
  for(const z of [-23,21])box(scene,0,elevation(0,z)-.4,z,15.1,1.5,36,brick[1]);
  capture?.("buildings", "Lovett Hall", scene.children.slice(lovettStart));
  const treeStart = scene.children.length;
  let seed=3427;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const crowns=releasedCrowns ?? [...landmarks.crowns];
  if (!releasedCrowns) {
    for(const [x,z] of campus.trees){
      if((x>-65&&x<270&&Math.abs(z)<70)||withinStadiumBowl(x,z))continue;
      crowns.push([x,z,8+random()*3,3.8,4.2]);
    }
    // OSM maps the alignment of a row. Individual crown spacing is estimated.
    for(const row of campus.treeRows){
      let next=4;
      for(let i=1;i<row.length;i++){
        const [ax,az]=row[i-1],[bx,bz]=row[i];
        const length=Math.hypot(bx-ax,bz-az);
        while(next<length){
          const x=ax+(bx-ax)*next/length,z=az+(bz-az)*next/length;
          if(!withinStadiumBowl(x,z)&&!blocked(x,z)&&!crowns.some(c=>Math.hypot(x-c[0],z-c[1])<5))
            crowns.push([x,z,7+random()*3,3.4+random(),3.5+random()]);
          next+=10;
        }
        next-=length;
      }
    }
    // Stylized shade trees along walks outside the lidar canopy survey.
    for(const [kind,points] of campus.paths){
      if(kind!=='footway')continue;
      for(let i=1;i<points.length;i++){
        const [ax,az]=points[i-1],[bx,bz]=points[i],length=Math.hypot(bx-ax,bz-az);
        for(let t=12;t<length;t+=24){
          const side=random()>.5?5:-5, x=ax+((bx-ax)*t-(bz-az)*side)/length;
          const z=az+((bz-az)*t+(bx-ax)*side)/length;
          if((x>-70&&x<275&&Math.abs(z)<80)||withinStadiumBowl(x,z)||blocked(x,z)||grounds(x,z)?.[2]==='pitch')continue;
          if(crowns.some(c=>Math.hypot(x-c[0],z-c[1])<10))continue;
          crowns.push([x,z,6+random()*4,2.6+random(),3.1+random()]);
        }
      }
    }
    // The redesign's young trees and paired bald cypresses are visual estimates.
    for(const [x,z] of [[40,-21],[54,-24],[38,19],[48,20],[99,-34],[121,-32],[136,-24],[145,17],[169,25]])
      crowns.push([x,z,4.6,1.85,1.7]);
    for(const x of [17,22,27])for(const z of [-10,10])
      crowns.push([x,z,6.9,1.12,1.03]);
  }
  const branchGeometry=new T.CylinderGeometry(.65,1,1,8);
  const fallbackTrees = new Map();
  const liveOaks = routePaving ? [0,1,2].map(variant => {
    const tree = liveOakPrototype(variant);
    const bounds = new T.Box3().setFromObject(tree);
    tree.traverse(mesh => {
      if (mesh.isMesh) mesh.receiveShadow = mesh.castShadow = true;
    });
    return {tree,size:bounds.getSize(new T.Vector3()),top:bounds.max.y};
  }) : null;
  const routeOaks = new T.Group();
  routeOaks.name = 'Lovett and Fondren live oaks';
  for(const crown of crowns){
    const [x,z,height,rx,rz] = crown;
    if (liveOaks && isRouteOak(crown)) {
      const variant = Math.abs(Math.round(x*13+z*7)) % liveOaks.length;
      const {tree,size,top} = liveOaks[variant];
      const oak = tree.clone();
      oak.position.set(x,elevation(x,z),z);
      oak.rotation.y = variant*1.93;
      oak.scale.set(2*rx/size.x,height/top,2*rz/size.z);
      routeOaks.add(oak);
      continue;
    }
    let treeParent = scene;
    if (releasedCrowns) {
      const key = treeTileKey(x, z);
      if (!fallbackTrees.has(key)) {
        const group = new T.Group();
        group.name = 'Lightweight trees ' + key;
        fallbackTrees.set(key, group);
        parent.add(group);
      }
      treeParent = fallbackTrees.get(key);
    }
    const base=elevation(x,z), trunkHeight=height*.43;
    const trunk=new T.Mesh(branchGeometry,bark);
    trunk.position.set(x,base+trunkHeight*.5,z);
    trunk.scale.set(height*.025,trunkHeight,height*.025);treeParent.add(trunk);
    for(let n=0;n<8;n++){
      const angle=n*2.4+random()*.35;
      const lateral=n===0?0:.56+random()*.13;
      const dx=Math.cos(angle)*lateral*rx,dz=Math.sin(angle)*lateral*rz;
      const top=n===0?height:height*(.78+random()*.18);
      const depth=height*.22;
      const limb=new T.Vector3(dx,height*.29,dz);
      const branch=new T.Mesh(branchGeometry,bark);
      branch.position.set(x+dx*.5,base+height*.31+limb.y*.5,z+dz*.5);
      branch.scale.set(height*.012,limb.length(),height*.012);
      branch.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),limb.normalize());treeParent.add(branch);
      const crown=new T.Mesh(foliage,leaf[Math.floor(random()*leaf.length)]);
      crown.position.set(x+dx,base+top-depth,z+dz);
      crown.scale.set(rx*.53,depth,rz*.53);crown.rotation.y=random()*.4;treeParent.add(crown);
    }
  }
  if (routeOaks.children.length) parent.add(routeOaks);
  for (const tile of fallbackTrees.values()) batchWorld(tile);
  capture?.("vegetation", "Trees", scene.children.slice(treeStart), crowns);
  if (capture) return;
  const tuftGeometry = new T.ConeGeometry(.19,.42,3);
  const tuftMaterial = material(0x8ca34f);
  const tufts = new T.InstancedMesh(tuftGeometry,tuftMaterial,1500);
  const dummy = new T.Object3D();
  const pathClearance = 2;
  const nearbyPaths = new Grid();
  // Index each segment's expanded bounds so a tuft only tests nearby paths.
  for (const [, points] of campus.paths) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1], [u, v] = points[i];
      const dx = u - a, dz = v - b;
      nearbyPaths.add([a, b, dx, dz, dx * dx + dz * dz || 1],
        Math.min(a, u) - pathClearance, Math.min(b, v) - pathClearance,
        Math.max(a, u) + pathClearance, Math.max(b, v) + pathClearance);
    }
  }
  let count = 0;
  for(let i=0;i<3600 && count<1500;i++){
    const x=-48+246*random(),z=-53+78*random();
    if(Math.abs(z)<7||blocked(x,z)||onQuadLandscape(x,z)||x<15&&x>-13)continue;
    if (nearbyPaths.at(x, z).some(([a, b, dx, dz, lengthSquared]) => {
      const t = T.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / lengthSquared, 0, 1);
      return Math.hypot(x - a - dx * t, z - b - dz * t) < pathClearance;
    })) continue;
    const size=.33+random()*.8;
    dummy.position.set(x,elevation(x,z)+.11*size,z);dummy.rotation.set(.25,random()*Math.PI*2,.15);
    dummy.scale.set(size,size,size);dummy.updateMatrix();
    tufts.setMatrixAt(count++,dummy.matrix);
  }
  tufts.count=count;tufts.receiveShadow=true;parent.add(tufts);
  for(const [x,z] of [[20,-6],[56,8],[100,-8],[187,4],[145,11]]) {
    const base=elevation(x,z);
    box(scene,x,base+.54,z,2.2,.17,.58,bark);
    for(const u of [-.8,.8])box(scene,x+u,base+.25,z,.17,.5,.47,dark);
  }
  const rackRail=new T.TorusGeometry(.41,.035,6,14,Math.PI);
  const steel=material(0x83949c);
  for(const [kind,x,z] of campus.fixtures){
    const base=elevation(x,z);
    if(kind==='bench'){
      box(scene,x,base+.49,z,1.7,.12,.46,bark);
      box(scene,x,base+.82,z+.2,1.7,.28,.08,bark);
      for(const side of [-.58,.58])box(scene,x+side,base+.23,z,.1,.46,.28,dark);
    }else{
      for(const offset of [-.7,0,.7]){
        const hoop=new T.Mesh(rackRail,steel);
        hoop.position.set(x,base+.32,z+offset);scene.add(hoop);
        for(const side of [-.41,.41])box(scene,x+side,base+.16,z+offset,.07,.32,.07,steel);
      }
    }
  }
  collegeSigns(scene);
  const updateLamps = pathLamps(scene,parent);
  batchWorld(scene);
  const topPath=polygonIndex(pathSurfaces.sort((a,b)=>b[2]-a[2]));
  const groundHeight=(x,z)=>elevation(x,z)+(topPath(x,z)?.[2]??0);
  return {updateLamps,groundHeight,fallbackTrees,detailedBuildingNames, fallbackLayers: [terrain, fallbackPaving, fallbackBuildings]};
}
export function scooter() {
  const vehicle=new T.Group();
  const rubber=material(0x202a30), metal=material(0xbacbcf), grip=material(0x354249);
  const reflector=material(0xf1b85e), lamp=new T.MeshBasicMaterial({color:0xf8edc8});
  const wheelRadius=.16;
  const tire=new T.TorusGeometry(.125,.035,10,24);
  const hub=new T.CylinderGeometry(.083,.083,.083,16);
  hub.rotateX(Math.PI/2);
  const wheels=[];
  for(const x of [-.56,.61]) {
    const wheel=new T.Group();
    wheel.position.set(x,wheelRadius,0);vehicle.add(wheel);wheels.push(wheel);
    wheel.add(new T.Mesh(tire,rubber),new T.Mesh(hub,metal));
    box(wheel,0,.058,.047,.074,.028,.012,reflector);
  }
  box(vehicle,-.065,.18,0,.91,.085,.25,blue);
  box(vehicle,-.065,.231,0,.89,.032,.22,grip);
  box(vehicle,.52,.64,0,.072,1.01,.077,blue).rotation.z=.16;
  box(vehicle,.435,1.14,0,.075,.06,.56,metal);
  for(const z of [-.235,.235])box(vehicle,.435,1.14,z,.085,.073,.13,rubber);
  box(vehicle,.494,1.075,0,.06,.068,.12,lamp);
  box(vehicle,-.55,.28,0,.14,.062,.15,grip);
  box(vehicle,-.625,.27,0,.028,.04,.075,material(0xe34b3d));
  vehicle.userData.wheels=wheels;
  vehicle.userData.wheelRadius=wheelRadius;
  return vehicle;
}
