import { Grid } from './vendor/campus-toolkit/grid.js';
import campus from './campus.json';
import { destinations } from './campus-places.js';
import { stadiumBowlFootprint, stadiumBlocked, withinStadiumBowl } from './stadium-layout.js';

export function inside(x,z,ring) {
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}

// Query just the polygons sharing a 40-meter cell with this point.
export function polygonIndex(features) {
  const grid = new Grid(40);
  for (const feature of features) {
    const [ring] = feature;
    const xs = ring.map(([x]) => x);
    const zs = ring.map(([, z]) => z);
    grid.add(feature, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
  }
  return (x,z)=>grid.at(x,z).find(
    ([ring,holes])=>inside(x,z,ring)&&!holes.some(h=>inside(x,z,h))
  );
}

const obstacle=polygonIndex(campus.buildings.filter(([name,,ring])=>name!=='Lovett Hall'&&!stadiumBowlFootprint(name,ring))
  .map(([,,ring,holes])=>[ring,holes]));

export function withinCampus(x,z){
  return inside(x,z,campus.boundary);
}

export function blocked(x,z){
  if(!withinCampus(x,z))return true;
  if(x>-10.8&&x<9.3&&((z>-44.5&&z<-3.2)||(z>3.2&&z<42.5)))return true;
  return stadiumBlocked(x,z)||Boolean(obstacle(x,z));
}

export function placeName(x,z){
  if(withinStadiumBowl(x,z))return 'Rice Stadium';
  const nearest=destinations.reduce((a,b)=>
    Math.hypot(x-a[2],z-a[3])<=Math.hypot(x-b[2],z-b[3])?a:b);
  if(Math.hypot(x-nearest[2],z-nearest[3])<55)return nearest[0];
  if(Math.abs(z)<58&&x>-65&&x<24)return 'Sallyport';
  if(Math.abs(z)<58&&x>=24&&x<200)return x>170?'Fondren Library':'Academic Quad';
  return 'Rice University';
}
