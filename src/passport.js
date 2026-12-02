import { destinations } from './campus-places.js';

const storageKey = 'rice-college-passport';
const visitRadius = 12;

export function installPassport(dialog, button, announcement, { beforeOpen, onWaypoint }) {
  const list = dialog.querySelector('ul');
  const summary = dialog.querySelector('#passport-progress');
  const colleges = destinations.filter(([, kind]) => kind === 'college').map(([name, , x, z]) => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    const stamp = document.createElement('span');
    label.textContent = name;
    stamp.className = 'passport-stamp';
    const waypoint = document.createElement('button');
    waypoint.type = 'button';
    waypoint.className = 'quiet-button passport-waypoint';
    waypoint.textContent = 'Set waypoint';
    waypoint.setAttribute('aria-label', `Set waypoint to ${name}`);
    waypoint.onclick = () => {
      dialog.close();
      onWaypoint({ name, position: [x, z] });
    };
    row.append(label, stamp, waypoint);
    list.append(row);
    return { name, x, z, stamp, waypoint };
  });

  function readStamps() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved)) return colleges.filter(({ name }) => saved.includes(name)).map(({ name }) => name);
    } catch {}
    return [];
  }

  const stamped = new Set(readStamps());
  function updatePassport() {
    for (const { name, stamp, waypoint } of colleges) {
      stamp.dataset.stamped = String(stamped.has(name));
      stamp.textContent = 'Stamped';
      stamp.hidden = !stamped.has(name);
      waypoint.hidden = stamped.has(name);
    }
    const count = stamped.size;
    button.textContent = `Passport ${count}/${colleges.length}`;
    summary.textContent = count === colleges.length
      ? `Passport complete · ${count} of ${colleges.length} colleges visited`
      : `${count} of ${colleges.length} colleges visited`;
  }
  updatePassport();

  button.onclick = () => {
    beforeOpen();
    dialog.showModal();
  };

  let hideTimer;
  function recordVisit(x, z) {
    const college = colleges.find(spot => Math.hypot(x - spot.x, z - spot.z) <= visitRadius);
    if (!college || stamped.has(college.name)) return;
    // Merge stamps saved by another tab before writing the new visit.
    for (const name of readStamps()) stamped.add(name);
    stamped.add(college.name);
    try { localStorage.setItem(storageKey, JSON.stringify([...stamped])); } catch {}
    updatePassport();
    announcement.textContent = `${college.name} stamp earned · ${stamped.size}/${colleges.length}`;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { announcement.textContent = ''; }, 4500);
  }
  return { recordVisit, stamped };
}
