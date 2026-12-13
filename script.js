const $ = id => document.getElementById(id);
let refs = [], n = 3, steps = [], pos = 0, timer = null;

// The FIFO algorithm: a queue remembers the order in which pages arrived.
function fifo(pages, size) {
  const frames = Array(size).fill(null), queue = [], result = [];
  let faults = 0;
  for (const page of pages) {
    const step = { page, hit: frames.includes(page), evicted: null };
    if (step.hit) {
      step.slot = frames.indexOf(page);       // hit: the queue does NOT change
    } else {
      faults++;
      step.slot = frames.indexOf(null);       // use an empty frame if there is one
      if (step.slot === -1) {
        step.evicted = queue.shift();         // remove the oldest page
        step.slot = frames.indexOf(step.evicted);
      }
      frames[step.slot] = page;
      queue.push(page);                       // newest goes to the back
    }
    step.frames = [...frames];
    step.queue = [...queue];
    step.faults = faults;
    result.push(step);
  }
  return result;
}

function load() {
  stop();
  const parts = $('refs').value.trim().split(/[\s,]+/);
  const size = Number($('count').value);
  let msg = '';
  if (!parts.every(p => /^\d{1,2}$/.test(p))) msg = 'Enter whole numbers from 0 to 99, separated by spaces or commas.';
  else if (parts.length > 40) msg = 'Use 40 pages or fewer.';
  else if (!Number.isInteger(size) || size < 1 || size > 7) msg = 'Frames must be a whole number from 1 to 7.';
  $('error').textContent = msg;
  if (msg) return false;
  refs = parts.map(Number); n = size; steps = fifo(refs, n); pos = 0;
  render(); chart();
  return true;
}

function render(animate) {
  document.querySelectorAll('.fly').forEach(e => e.remove());
  const s = steps[pos - 1];
  $('tape').innerHTML = refs.map((p, i) =>
    `<div class="tick ${i < pos ? (steps[i].hit ? 'hit' : 'fault') : ''} ${i === pos - 1 ? 'now' : ''}">${p}</div>`).join('');
  const now = $('tape').children[Math.max(pos - 1, 0)];
  $('tape').scrollLeft = now.offsetLeft - $('tape').offsetLeft - $('tape').clientWidth / 2;

  const full = s && s.queue.length === n;
  $('frames').innerHTML = Array.from({ length: n }, (_, i) => {
    const v = s ? s.frames[i] : null;
    const oldest = full && s.queue[0] === v;
    const cls = s && s.slot === i ? (s.hit ? 'hit' : 'fault') : '';
    return `<div class="frame ${cls} ${oldest ? 'next' : ''}">${v === null ? '' : `<div class="chip">${v}</div>`}<small>${oldest ? 'Next out' : 'Frame ' + (i + 1)}</small></div>`;
  }).join('');

  $('queue').innerHTML = s ? 'Oldest' + s.queue.map(p => `<div class="q">${p}</div>`).join('') + 'Newest' : 'The arrival queue is empty';

  let text = 'Press <b>Play</b> or <b>Step forward</b> to begin.';
  if (s) {
    text = s.hit ? `Step ${pos}: <b>Hit!</b> Page ${s.page} is already in memory.`
      : s.evicted === null ? `Step ${pos}: <b>Page fault.</b> Page ${s.page} goes into an empty frame.`
      : `Step ${pos}: <b>Page fault.</b> Page ${s.evicted} is the oldest, so page ${s.page} replaces it.`;
    if (pos === refs.length) text += `<br>Finished: ${s.faults} faults and ${pos - s.faults} hits.`;
  }
  $('banner').innerHTML = `<div>${text}</div>`;

  const f = s ? s.faults : 0;
  setNum('sFault', f); setNum('sHit', pos - f);
  setNum('sRatio', (pos ? (100 * (pos - f) / pos).toFixed(1) : 0) + '%');
  setNum('sMiss', (pos ? (100 * f / pos).toFixed(1) : 0) + '%');

  const done = steps.slice(0, pos);
  let html = '<tr><th>Page</th>' + done.map(x => `<td>${x.page}</td>`).join('') + '</tr>';
  for (let i = 0; i < n; i++)
    html += `<tr><th>Frame ${i + 1}</th>` + done.map(x => `<td class="${x.slot === i ? (x.hit ? 'h' : 'f') : ''}">${x.frames[i] ?? '-'}</td>`).join('') + '</tr>';
  $('table').innerHTML = html + '<tr><th>Result</th>' + done.map(x => `<td>${x.hit ? 'Hit' : 'Fault'}</td>`).join('') + '</tr>';

  $('log').innerHTML = done.map(x => `<li>Page ${x.page}: ${x.hit ? 'hit' : x.evicted === null ? 'fault, loaded into frame ' + (x.slot + 1) : 'fault, replaced page ' + x.evicted + ' in frame ' + (x.slot + 1)}</li>`).join('');
  $('log').scrollTop = $('log').scrollHeight;

  $('bar').style.width = (100 * pos / refs.length) + '%';
  $('back').disabled = pos === 0;
  $('next').disabled = pos === refs.length;
  if (animate && s) effects(s);
}

function setNum(id, value) {
  const el = $(id);
  if (el.textContent === String(value)) return;
  el.textContent = value;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}

function effects(s) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const frame = $('frames').children[s.slot];
  const box = frame.getBoundingClientRect();
  if (s.hit) { burst(box); return; }
  const chip = frame.querySelector('.chip');
  const from = $('tape').children[pos - 1].getBoundingClientRect();
  const to = chip.getBoundingClientRect();
  chip.style.visibility = 'hidden';

  // New page flies from the reference string into its frame
  const fly = ghost(s.page, from.left - 12, from.top - 16);
  fly.animate([
    { transform: 'translate(0,0) scale(.5) rotate(-200deg)' },
    { transform: `translate(${to.left - from.left + 12}px,${to.top - from.top + 16}px)` }
  ], { duration: duration() * .5, easing: 'cubic-bezier(.3,1.4,.6,1)', fill: 'forwards' })
    .onfinish = () => { fly.remove(); chip.style.visibility = ''; };

  // Old page tumbles out
  if (s.evicted !== null) {
    ghost(s.evicted, to.left, to.top).animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-90px,220px) rotate(-140deg)', opacity: 0 }
    ], { duration: duration() * .7, easing: 'cubic-bezier(.5,-.4,.9,.6)', fill: 'forwards' })
      .onfinish = e => e.target.effect.target.remove();
  }
  $('stage').classList.remove('shake'); void $('stage').offsetWidth; $('stage').classList.add('shake');
}

function ghost(value, x, y) {
  const d = document.createElement('div');
  d.className = 'chip fly'; d.textContent = value;
  d.style.left = x + 'px'; d.style.top = y + 'px';
  document.body.appendChild(d);
  return d;
}

function burst(box, count = 18) {
  const colors = ['#ffd23f', '#3ee6a8', '#ff5d73', '#fff8ea'];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div'), a = i / count * Math.PI * 2, r = 60 + Math.random() * 60;
    p.className = 'spark'; p.style.background = colors[i % 4];
    p.style.left = box.left + box.width / 2 + 'px'; p.style.top = box.top + box.height / 2 + 'px';
    document.body.appendChild(p);
    p.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(300deg)`, opacity: 0 }],
      { duration: 800, easing: 'ease-out', fill: 'forwards' }).onfinish = () => p.remove();
  }
}

function chart() {
  const counts = [1, 2, 3, 4, 5, 6, 7].map(k => fifo(refs, k).at(-1).faults);
  const max = Math.max(...counts);
  const bad = counts.map((c, i) => i > 0 && c > counts[i - 1]);
  if (!$('bars').children.length) {
    $('bars').innerHTML = counts.map(() => '<div class="bar"><span></span></div>').join('');
    $('barlabels').innerHTML = counts.map((_, i) => `<div>${i + 1}</div>`).join('');
  }
  counts.forEach((c, i) => {
    const b = $('bars').children[i];
    b.className = 'bar' + (bad[i] ? ' bad' : '') + (i + 1 === n ? ' sel' : '');
    b.firstChild.textContent = c;
    requestAnimationFrame(() => b.style.height = (c / max * 160) + 'px');
  });
  const i = bad.indexOf(true);
  $('verdict').textContent = i > 0
    ? `Belady's anomaly found: going from ${i} to ${i + 1} frames raises faults from ${counts[i - 1]} to ${counts[i]}.`
    : 'No anomaly for this string. Try "Load Belady\'s example".';
}

const duration = () => [1900, 1400, 1000, 700, 450][$('speed').value - 1];

function stop() { clearTimeout(timer); timer = null; $('play').textContent = 'Play'; }

function forward() {
  if (pos >= refs.length) return;
  pos++; render(true);
  if (pos === refs.length) { stop(); burst($('stage').getBoundingClientRect(), 40); }
}

function tick() { forward(); if (timer !== null) timer = setTimeout(tick, duration()); }

function play() {
  if (timer !== null) return stop();
  if (pos === refs.length) pos = 0;
  $('play').textContent = 'Pause'; timer = 0; tick();
}

$('play').onclick = play;
$('next').onclick = () => { stop(); forward(); };
$('back').onclick = () => { stop(); pos--; render(); };
$('restart').onclick = () => { stop(); pos = 0; render(); };
$('run').onclick = () => { if (load()) { $('tape').scrollIntoView(); play(); } };
$('random').onclick = () => { $('refs').value = Array.from({ length: 14 }, () => Math.floor(Math.random() * 8)).join(' '); load(); };
$('belady').onclick = () => { $('refs').value = '1 2 3 4 1 2 5 1 2 3 4 5'; $('count').value = 3; load(); };
$('refs').oninput = $('count').oninput = () => { stop(); $('error').textContent = 'Inputs changed. Press Run simulation to apply them.'; };

// Change this line to put your own name on the home page.
const MY_NAME = '';
if (MY_NAME) {
  $('hello').textContent = "Hi, I'm " + MY_NAME;
  $('avatar').textContent = MY_NAME.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

function showPage() {
  const id = ['home', 'subject', 'how', 'sim'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  stop();
  document.querySelectorAll('.page').forEach(p => p.hidden = p.id !== 'p-' + id);
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  scrollTo(0, 0);
  if (id === 'sim' && steps.length) render();
}
addEventListener('hashchange', showPage);

function setTheme(mode) {
  document.documentElement.dataset.theme = mode;
  $('theme').textContent = mode === 'dark' ? 'Light mode' : 'Dark mode';
  try { localStorage.setItem('theme', mode); } catch (e) {}
}
$('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
let saved = null;
try { saved = localStorage.getItem('theme'); } catch (e) {}
setTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

// Light up the flowchart one box at a time
let lit = 0;
setInterval(() => {
  const nodes = document.querySelectorAll('.node');
  nodes.forEach((node, i) => node.classList.toggle('on', i === lit % nodes.length));
  lit++;
}, 1100);

load();
showPage();

// ---------- Visual effects ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Floating page tiles in the background
for (let i = 0; i < (calm ? 0 : 16); i++) {
  const tile = document.createElement('i'), size = 34 + Math.random() * 30;
  tile.textContent = Math.floor(Math.random() * 10);
  tile.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${14 + Math.random() * 16}s;animation-delay:-${Math.random() * 30}s`;
  $('sky').appendChild(tile);
}

// Live demo on the home page: a 3-frame pipe using the same fifo() function
const demoSteps = fifo([4, 7, 1, 4, 9, 2, 7, 1, 1, 5], 3);
const chips = new Map();
let d = 0;
function demo() {
  if (d === demoSteps.length) { d = 0; chips.clear(); $('demo').innerHTML = ''; }
  const s = demoSteps[d++];
  if (s.evicted !== null) {
    const old = chips.get(s.evicted);
    chips.delete(s.evicted);
    old.style.opacity = 0;
    old.style.transform = 'translate(290px, 40px) rotate(80deg)';
    setTimeout(() => old.remove(), 700);
  }
  if (!s.hit) {
    const chip = document.createElement('div');
    chip.className = 'chip'; chip.textContent = s.page;
    chip.style.transform = 'translate(0, -50px) scale(.3)';
    $('demo').appendChild(chip);
    chips.set(s.page, chip);
    void chip.offsetWidth;
  }
  // newest sits on the left, oldest on the right
  [...s.queue].reverse().forEach((page, i) => chips.get(page).style.transform = `translate(${i * 90 + 8}px, 0)`);
  if (s.hit) chips.get(s.page).animate([{ filter: 'none' }, { filter: 'drop-shadow(0 0 18px #3ee6a8) brightness(1.1)' }, { filter: 'none' }], 900);
  $('demoText').textContent = s.hit ? `Page ${s.page} requested: hit, so nothing moves.`
    : s.evicted === null ? `Page ${s.page} requested: fault, loaded into an empty frame.`
    : `Page ${s.page} requested: fault, so oldest page ${s.evicted} leaves.`;
}
demo();
setInterval(() => { if (!$('p-home').hidden && !document.hidden) demo(); }, 1600);

// Cards tilt towards the pointer
document.querySelectorAll('.cards .panel').forEach(card => {
  card.onpointermove = e => {
    if (calm) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    card.style.transform = `perspective(600px) rotateY(${x * 14}deg) rotateX(${-y * 14}deg) scale(1.03)`;
  };
  card.onpointerleave = () => card.style.transform = '';
});

// Panels slide in as you scroll to them
if (!calm && 'IntersectionObserver' in window) {
  const watcher = new IntersectionObserver(list => list.forEach(x => {
    if (x.isIntersecting) { x.target.classList.add('seen'); watcher.unobserve(x.target); }
  }));
  document.querySelectorAll('#p-subject > section, #p-how > section').forEach(el => { el.classList.add('reveal'); watcher.observe(el); });
}

// The new theme spreads out in a circle from the button
$('theme').onclick = e => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  if (!document.startViewTransition || calm) return setTheme(next);
  const x = e.clientX, y = e.clientY;
  document.startViewTransition(() => setTheme(next)).ready.then(() =>
    document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(150% at ${x}px ${y}px)`] },
      { duration: 700, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }));
};
