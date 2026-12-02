import guide from './field-guide.json';
import { collegeNotes, destinations } from './campus-places.js';

const landmarkNotes = new Map(guide.landmarks.map(entry => {
  const location = destinations.find(([name]) => name === entry.name)?.slice(2,4) ?? entry.position;
  return [entry.name, { ...entry, position: location }];
}));
import sallyport from './photos/sallyport.jpg';
import lovettHall from './photos/lovett-hall.jpg';
import fondren from './photos/fondren.jpg';

const photos = { 'sallyport.jpg': sallyport, 'lovett-hall.jpg': lovettHall, 'fondren.jpg': fondren };
const $ = id => document.getElementById(id);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, url) {
  const anchor = element('a', text);
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function appendRecords(parent, references) {
  const list = element('ul', null, 'source-records');
  for (const { source: key, viewpoint, use } of references) {
    const source = guide.sources[key];
    const row = element('li');
    const category = element('p', source.category, 'source-category');
    const info = element('p', `${source.creator} · ${source.date}`, 'source-meta');
    const rights = element('p', source.rights, 'source-meta');
    if (source.licenseUrl) rights.append(' ', link('License', source.licenseUrl));
    row.append(category, link(source.title, source.url), info, element('p', `${viewpoint}. ${use}.`), rights);
    list.append(row);
  }
  parent.append(list);
}

function addDetails(parent, label) {
  const details = element('details');
  details.append(element('summary', label));
  parent.append(details);
  return details;
}

export function installFieldGuide(goToViewpoint, focusScene, orientToward) {
  const walk = $('walk-panel');
  const arrival = $('college-arrival');
  const dialog = $('source-dialog');
  const content = $('source-content');
  const openButton = $('walk-open');
  const prev = $('walk-prev'), next = $('walk-next');
  const status = $('walk-status'), distance = $('walk-distance');
  let index = 0, currentPlace, photoView;

  function showSources(entry) {
    const title = entry?.title ?? entry?.name ?? 'Sources & credits';
    $('source-title').textContent = title;
    content.replaceChildren();
    if (entry) {
      content.append(element('p', entry.note));
      if (entry.photo) {
        const { source: key, file, alt, caption } = entry.photo;
        const source = guide.sources[key];
        const figure = element('figure', null, 'reference-photo');
        const img = element('img');
        img.src = photos[file];
        img.alt = alt;
        const credit = element('figcaption', caption + ' ');
        credit.append(link(source.creator, source.url), ' · ', source.rights);
        if (source.licenseUrl) credit.append(' ', link('License', source.licenseUrl));
        figure.append(img, credit);
        content.append(figure);
      }
      appendRecords(content, entry.references);
    } else {
      content.append(element('p', 'Rice Simulator uses OpenStreetMap and USGS survey data, with authored exterior details informed by reference photographs.'));
      const dataset = link('Download the public Rice Open Campus Map on Hugging Face',
        'https://huggingface.co/datasets/michaelmcneil/rice-open-campus-map-public');
      dataset.className = 'source-dataset';
      content.append(dataset);
      const base = addDetails(content, 'Map data and elevation');
      base.open = true;
      appendRecords(base, guide.baseReferences);
      const quad = addDetails(content, 'Academic Quad viewpoints');
      for (const stop of guide.quad) appendRecords(addDetails(quad, stop.title), stop.references);
      const landmarks = addDetails(content, 'Landmark references');
      for (const entry of landmarkNotes.values()) appendRecords(addDetails(landmarks, entry.name), entry.references);
      const colleges = addDetails(content, 'Residential college arrivals');
      for (const college of guide.colleges) appendRecords(addDetails(colleges, college.name), college.references);
      const software = addDetails(content, 'Fonts and rendering');
      const credits = element('ul');
      for (const [name, url] of [
        ['Inter · SIL Open Font License', 'https://github.com/rsms/inter'],
        ['Source Serif 4 · SIL Open Font License', 'https://github.com/adobe-fonts/source-serif'],
        ['Three.js · MIT License', 'https://github.com/mrdoob/three.js']
      ]) {
        const row = element('li');
        row.append(link(name, url));
        credits.append(row);
      }
      software.append(credits);
    }
    dialog.showModal();
    content.scrollTop = 0;
  }

  function showStop() {
    const stop = guide.quad[index];
    $('walk-count').textContent = `Stop ${index + 1} of ${guide.quad.length}`;
    $('walk-title').textContent = stop.title;
    $('walk-note').textContent = stop.note;
    prev.disabled = index === 0;
    next.textContent = index === guide.quad.length - 1 ? 'Finish walk' : 'Next stop →';
  }

  function selectStop(newIndex) {
    index = newIndex;
    photoView = undefined;
    showStop();
    orientToward(guide.quad[index].position);
  }

  function viewStop() {
    photoView = guide.quad[index];
    goToViewpoint(photoView);
  }

  function closeWalk() {
    walk.hidden = true;
    photoView = undefined;
    openButton.setAttribute('aria-expanded', 'false');
  }

  function showArrival(name) {
    currentPlace = landmarkNotes.get(name) ?? collegeNotes.get(name);
    arrival.hidden = !currentPlace;
    if (!currentPlace) return;
    $('arrival-title').textContent = currentPlace.name;
    $('arrival-note').textContent = currentPlace.note;
  }

  openButton.onclick = () => {
    if (!walk.hidden) {
      closeWalk();
      return;
    }
    showArrival();
    index = 0;
    walk.hidden = false;
    openButton.setAttribute('aria-expanded', 'true');
    showStop();
    viewStop();
  };
  $('walk-close').onclick = () => {
    closeWalk();
    openButton.focus();
  };
  $('walk-view').onclick = viewStop;
  prev.onclick = () => {
    selectStop(index - 1);
    if (prev.disabled) next.focus();
  };
  next.onclick = () => {
    if (index === guide.quad.length - 1) {
      closeWalk();
      focusScene();
      return;
    }
    selectStop(index + 1);
  };
  $('walk-reference').onclick = () => showSources(guide.quad[index]);
  $('arrival-reference').onclick = () => showSources(currentPlace);
  $('arrival-close').onclick = () => {
    showArrival();
    focusScene();
  };
  for (const id of ['source-open','title-credits']) $(id).onclick = () => showSources();

  return {
    get stop() { return walk.hidden ? undefined : guide.quad[index]; },
    get photoView() { return photoView; },
    get sourcesOpen() { return dialog.open; },
    exitPhotoView() { photoView = undefined; },
    closeWalk,
    showArrival,
    update(x, z) {
      if (currentPlace && Math.hypot(x - currentPlace.position[0], z - currentPlace.position[1]) > (landmarkNotes.has(currentPlace.name) ? 100 : 55)) {
        if (arrival.contains(document.activeElement)) focusScene();
        showArrival();
      }
      if (walk.hidden) return;
      const [tx, tz] = guide.quad[index].position;
      const metres = Math.round(Math.hypot(x - tx, z - tz));
      const label = metres <= 4 ? 'At the viewpoint' : 'Walk to the marker';
      if (status.textContent !== label) status.textContent = label;
      const detail = metres <= 4 ? '' : `${metres} m`;
      if (distance.textContent !== detail) distance.textContent = detail;
    }
  };
}
