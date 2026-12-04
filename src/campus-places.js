import campus from './campus.json';
import guide from './field-guide.json';
import { stadiumArrival, stadiumViews } from './stadium-layout.js';

export const collegeNotes = new Map(guide.colleges.map(college => [college.name, college]));

export const destinations = campus.destinations.map(destination => {
  const [name, kind] = destination;
  if (name === stadiumArrival[0]) return stadiumArrival;
  const college = collegeNotes.get(name);
  if (!college) return destination;
  const [x, z] = college.position;
  const [tx, tz] = college.target;
  return [name, kind, x, z, Math.atan2(tz - z, tx - x)];
}).concat([
  ['Sewall Hall', 'landmark', 9, 51, 0],
  ['Herzstein Hall', 'landmark', 48, -21, -Math.PI / 2],
  // Approach from the north to keep the pavilion clear of the west walk oak.
  ['Brochstein Pavilion', 'landmark', 302, -46, Math.atan2(24, 16)]
], stadiumViews);

// The OpenStreetMap extract labels both the servery and the round commons West Servery.
export function isMcMurtryCommons(name, outline) {
  return name === 'West Servery' && outline.every(([x,z]) => x > -100 && x < -68 && z > -210 && z < -179);
}
