import proj4 from 'proj4';

// Center of the modeled Academic Quad lawn in simulator coordinates.
export const quadOrigin = [110, -5];
const projection = proj4('EPSG:4326', '+proj=utm +zone=15 +datum=WGS84 +units=m +no_defs');
const determinant = 0.88 ** 2 + 0.475 ** 2;

function geographic(x, z) {
  return [
    -95.39783 + (-0.88 * x + 0.475 * z) / (96600 * determinant),
    29.71902 + (-0.475 * x - 0.88 * z) / (111000 * determinant)
  ];
}

const [longitude, latitude] = geographic(...quadOrigin);
const [easting, northing] = projection.forward([longitude, latitude]);

export function mapXZ(x, z) {
  const [east, north] = projection.forward(geographic(x, z));
  return [east - easting, northing - north];
}

export function mapLonLat(x, z) {
  return projection.inverse([easting + x, northing - z]);
}

export function simulatorXZ(x, z) {
  const [lon, lat] = mapLonLat(x, z);
  const east = (lon + 95.39783) * 96600;
  const north = (lat - 29.71902) * 111000;
  return [-0.88 * east - 0.475 * north, 0.475 * east - 0.88 * north];
}

export function frameMetadata(simulatorDemOrigin, quadLocalHeight) {
  return {
    units: 'metres',
    axes: { x: 'UTM grid east', y: 'up', z: 'UTM grid south' },
    horizontalCrs: 'EPSG:32615 (WGS 84 / UTM zone 15N)',
    verticalCrs: 'EPSG:5703 (NAVD88 height)',
    origin: {
      description: 'Center of the modeled Rice University Academic Quad lawn at terrain level',
      longitude, latitude, easting, northing,
      elevation: simulatorDemOrigin + quadLocalHeight,
      simulatorXZ: quadOrigin
    },
    forward: ['x = E - origin.easting', 'y = H - origin.elevation', 'z = origin.northing - N'],
    inverse: ['E = x + origin.easting', 'H = y + origin.elevation', 'N = origin.northing - z'],
    blender: { x: 'UTM grid east', y: 'UTM grid north', z: 'up' },
    note: 'Axes follow the UTM grid. Origin height is interpolated from the simulator’s 4 m terrain grid.'
  };
}
