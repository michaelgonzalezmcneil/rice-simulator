import { addBakerCollege } from './baker-college.js';
import { addBrownCollege } from './brown-college.js';
import { addChaoCollege } from './chao-college.js';
import { addDuncanCollege } from './duncan-college.js';
import { addHanszenCollege } from './hanszen-college.js';
import { addJonesCollege } from './jones-college.js';
import { addLovettCollege } from './lovett-college.js';
import { addMartelCollege } from './martel-college.js';
import { addMcMurtryCollege } from './mcmurtry-college.js';
import { addSidRichardsonCollege } from './sid-richardson-college.js';
import { addWiessCollege } from './wiess-college.js';
import { addWillRiceCollege } from './will-rice-college.js';

const collegeModels = [
  addBakerCollege, addBrownCollege, addChaoCollege, addDuncanCollege,
  addHanszenCollege, addJonesCollege, addLovettCollege, addMartelCollege,
  addMcMurtryCollege, addSidRichardsonCollege, addWiessCollege, addWillRiceCollege
];

export function addResidentialCollege(scene, name, outline, height, box, surface, roof, holes) {
  return collegeModels.some(model => model(scene, name, outline, height, box, surface, roof, holes));
}
