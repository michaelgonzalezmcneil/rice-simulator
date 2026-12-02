export const treeTileSize = 160;

export function treeTileKey(x, z) {
  return Math.floor(x / treeTileSize) + '_' + Math.floor(z / treeTileSize);
}
