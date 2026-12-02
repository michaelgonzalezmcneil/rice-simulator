export function sampleElevation(data, worldX, worldZ) {
  const { x, z, step, columns, rows, centimeters } = data;
  const height = (i, j) => centimeters[j * columns + i] * .01;
  const u=Math.min(columns - 1, Math.max(0, (worldX - x) / step));
  const v=Math.min(rows - 1, Math.max(0, (worldZ - z) / step));
  const i=Math.min(Math.floor(u),columns-2), j=Math.min(Math.floor(v),rows-2);
  const a=u-i,b=v-j;
  // Match the diagonal used by PlaneGeometry so feet and paths follow the rendered surface.
  if(a+b<=1)return height(i,j)*(1-a-b)+height(i+1,j)*a+height(i,j+1)*b;
  return height(i+1,j+1)*(a+b-1)+height(i+1,j)*(1-b)+height(i,j+1)*(1-a);
}
