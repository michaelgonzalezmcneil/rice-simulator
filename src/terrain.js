import * as T from 'three';
import data from './terrain.json';

const {x,z,step,columns,rows,centimeters} = data;
const height = (i,j) => centimeters[j*columns+i]*.01;

export function elevation(worldX,worldZ) {
  const u=T.MathUtils.clamp((worldX-x)/step,0,columns-1);
  const v=T.MathUtils.clamp((worldZ-z)/step,0,rows-1);
  const i=Math.min(Math.floor(u),columns-2), j=Math.min(Math.floor(v),rows-2);
  const a=u-i,b=v-j;
  // Match the diagonal used by PlaneGeometry so feet and paths follow the rendered surface.
  if(a+b<=1)return height(i,j)*(1-a-b)+height(i+1,j)*a+height(i,j+1)*b;
  return height(i+1,j+1)*(a+b-1)+height(i+1,j)*(1-b)+height(i,j+1)*(1-a);
}

export function terrainMesh(shadeAt) {
  const width=(columns-1)*step, depth=(rows-1)*step;
  const geometry=new T.PlaneGeometry(width,depth,columns-1,rows-1);
  geometry.rotateX(-Math.PI/2);
  geometry.translate(x+width/2,0,z+depth/2);
  const positions=geometry.attributes.position;
  const colors=[];
  for(let k=0;k<positions.count;k++){
    const worldX=positions.getX(k),worldZ=positions.getZ(k);
    positions.setY(k,centimeters[k]*.01);
    const tint=shadeAt(worldX,worldZ);
    colors.push(tint.r,tint.g,tint.b);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
}
