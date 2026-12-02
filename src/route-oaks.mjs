// Crown measurements are shared by the runtime and the playable tree packer.
export function isRouteOak([x,z,height,rx,rz]) {
  return height >= 9 && rx >= 5 && rz >= 5 && Math.abs(z) < 49
    && ((x > -75 && x < 6) || (x > 148 && x < 208));
}
