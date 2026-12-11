export const foundersWalk = [[-33.04,-52.39],[-32.01,-41.09],[-30.46,-14.34],[-30.28,-12.45],[-29.38,1.36]];
export const foundersWalkWidth = 3.2;

export function onFoundersWalk(x,z,padding) {
  return foundersWalk.slice(1).some(([bx,bz],i) => {
    const [ax,az] = foundersWalk[i];
    const dx = bx-ax, dz = bz-az;
    const t = Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-ax-dx*t,z-az-dz*t) < padding;
  });
}
