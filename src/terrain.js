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
  const group=new T.Group();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  // Each tile can be culled separately as the player crosses the campus.
  const tileCells=32;
  for(let j=0;j<rows-1;j+=tileCells)for(let i=0;i<columns-1;i+=tileCells){
    const w=Math.min(tileCells,columns-1-i), h=Math.min(tileCells,rows-1-j);
    const geometry=new T.PlaneGeometry(w*step,h*step,w,h);
    geometry.rotateX(-Math.PI/2);
    geometry.translate(x+(i+w/2)*step,0,z+(j+h/2)*step);
    const positions=geometry.attributes.position;
    const colors=new Float32Array(positions.count*3);
    for(let k=0;k<positions.count;k++){
      const col=i+k%(w+1),row=j+Math.floor(k/(w+1));
      positions.setY(k,height(col,row));
      shadeAt(x+col*step,z+row*step).toArray(colors,k*3);
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const tile=new T.Mesh(geometry,material);
    tile.receiveShadow=true;group.add(tile);
  }
  return group;
}
