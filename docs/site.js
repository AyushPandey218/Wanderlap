const byId = id => document.getElementById(id);
const menu = byId('menu'), nav = byId('links');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('open', open);
}
menu.onclick = () => toggleMenu(!nav.classList.contains('open'));
nav.onclick = () => toggleMenu(false);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});

const steps = document.querySelectorAll('.steps button');
let manualScroll = null;
steps.forEach(button => {
  button.onclick = event => {
    if (event.isTrusted) manualScroll = scrollY;
    steps.forEach(step => step.setAttribute('aria-pressed', String(step === button)));
    byId('shot').src = 'assets/screen-' + button.dataset.screen + '.png';
    byId('shot').alt = button.firstChild.textContent;
  };
});

// Decorative contour lines, drawn once at each layout size.
const canvas = byId('terrain');
function terrain() {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio,2);
  canvas.width = w*dpr;
  canvas.height = h*dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr,dpr);
  ctx.strokeStyle = 'rgba(125,186,255,.20)';
  ctx.lineWidth = .85;
  for(let i=-38;i<39;i++) {
    const y = i*15;
    ctx.beginPath();
    for(let x=0;x<=w;x+=3) {
      const u=x/w;
      const v=h*.48+y+92*Math.sin(u*8+y*.004)+54*Math.sin(u*15+y*.006)+15*Math.cos(u*31-y*.005);
      ctx.lineTo(x,v);
    }
    ctx.stroke();
  }
}
new ResizeObserver(terrain).observe(canvas);

const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const motionButton = byId('motion');
let paused = false;
try { paused = localStorage.getItem('wanderlap.motionPaused') === 'yes'; } catch {}
function syncMotion() {
  document.documentElement.classList.toggle('paused', paused);
  motionButton.hidden = !motion.matches;
  const label = paused ? 'Resume animations' : 'Pause animations';
  motionButton.title = label;
  motionButton.setAttribute('aria-label', label);
  motionButton.querySelector('path').setAttribute('d', paused ? 'M5 3L17 10L5 17Z' : 'M5 3h3v14H5zm7 0h3v14h-3z');
}
syncMotion();
motionButton.onclick = () => {
  paused = !paused;
  syncMotion();
  if (paused) transition?.cancel();
  try { localStorage.setItem('wanderlap.motionPaused', paused ? 'yes' : 'no'); } catch {}
};
motion.addEventListener?.('change', syncMotion);

if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const item of entries) {
      if (!item.isIntersecting) continue;
      reveal.unobserve(item.target);
      if (!paused && motion.matches && item.boundingClientRect.top > 0) item.target.classList.add('revealed');
    }
  }, {threshold:0.08});
  document.querySelectorAll('.facts dl, #tour .copy, #tour .show, #video, #faq > div').forEach(el => reveal.observe(el));
}
const shot = byId('shot');
let transition;
shot.addEventListener('load', () => {
  if (paused || !motion.matches || !shot.animate || shot.closest('.show').getBoundingClientRect().top > innerHeight) return;
  transition?.cancel();
  transition = shot.animate([
    {opacity:0.45, transform:'scale(.975)'},
    {opacity:1, transform:'scale(1)'}
  ], {duration:320, easing:'ease-out'});
});
motion.addEventListener?.('change', () => transition?.cancel());

// Release filenames include the version. Resolve the current asset before navigating.
const repository = 'AyushPandey218/Wanderlap';
const releaseAPI = 'https://api.github.com/repos/' + repository + '/releases';
const assetPrefix = 'https://github.com/' + repository + '/releases/download/';
const downloads = document.querySelectorAll('[data-apk]');
const formatCount = new Intl.NumberFormat('en-US');
function updateText(selector, value) {
  document.querySelectorAll(selector).forEach(node => { node.textContent = value; });
}
async function releaseJSON(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(releaseAPI + path, {signal: controller.signal, credentials:'omit'});
    if (!response.ok) throw Error('Release information unavailable');
    return await response.json();
  } finally { clearTimeout(timer); }
}
async function totalDownloads() {
  let total = 0;
  for (let page = 1; ; page++) {
    const items = await releaseJSON('?per_page=100&page=' + page);
    if (!Array.isArray(items)) throw Error('Invalid release list');
    for (const release of items) {
      if (release.draft) continue;
      for (const asset of release.assets) {
        if (/\.apk$/i.test(asset.name)) total += asset.download_count;
      }
    }
    if (items.length < 100) break;
  }
  if (!Number.isSafeInteger(total)) throw Error('Invalid count');
  const label = formatCount.format(total) + (total === 1 ? ' total download' : ' total downloads');
  updateText('[data-downloads]', label);
  try { localStorage.setItem('wanderlap.apkCount', label); } catch {}
}
totalDownloads().catch(() => {
  let label = 'Download count unavailable';
  try {
    const previous = localStorage.getItem('wanderlap.apkCount');
    if (previous) label = previous + ' (last checked)';
  } catch {}
  updateText('[data-downloads]', label);
});
let pendingDownload = false;
function waitForRelease(event) {
  event.preventDefault();
  pendingDownload = true;
  updateText('[data-version]', 'Finding latest APK…');
}
downloads.forEach(link => {
  link.setAttribute('aria-busy', 'true');
  link.addEventListener('click', waitForRelease);
});
async function resolveAPK() {
  try {
    const release = await releaseJSON('/latest');
    const asset = release.assets.find(a => a.name === 'Wanderlap-' + release.tag_name.replace(/^v/, '') + '.apk')
      || release.assets.find(a => /\.apk$/i.test(a.name) && !/debug|test/i.test(a.name));
    if (!asset || !asset.browser_download_url.startsWith(assetPrefix) ||
        !/\.apk$/i.test(asset.browser_download_url)) throw Error('No release APK');
    downloads.forEach(link => {
      link.href = asset.browser_download_url;
      link.setAttribute('download', asset.name);
    });
    updateText('[data-version]', release.tag_name + ' · ' + (asset.size / 1e6).toFixed(1) + ' MB');
    updateQR(asset.browser_download_url, release.tag_name);
    if (pendingDownload) window.location.assign(asset.browser_download_url);
  } catch {
    downloads.forEach(link => { link.textContent = 'View releases ↗'; });
    updateText('[data-version]', 'Direct download unavailable');
  } finally {
    downloads.forEach(link => {
      link.removeEventListener('click', waitForRelease);
      link.removeAttribute('aria-busy');
    });
  }
}


// Generate the code locally so scanning does not depend on a QR service.
const qrDialog = byId('download-qr');
const scan = document.querySelector('.scan');
function updateQR(url, version) {
  try {
    const qr = new WanderQR(-1, 0);
    qr.addData(url);
    qr.make();
    const canvas = byId('qr-code'), size = qr.getModuleCount(), cell = 10;
    canvas.width = canvas.height = (size + 8) * cell;
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#061122';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (qr.isDark(y,x)) context.fillRect((x+4)*cell,(y+4)*cell,cell,cell);
      }
    }
    byId('qr-link').href = url;
    if (version) byId('qr-note').textContent = 'Scan with your Android camera to download Wanderlap ' + version + ' directly.';
    scan.hidden = false;
  } catch { scan.hidden = true; }
}
scan.onclick = () => qrDialog.showModal();
qrDialog.onclick = e => { if (e.target === qrDialog) qrDialog.close(); };
updateQR(downloads[0].href);
resolveAPK();

// Count once on entry. Screen readers always get the final values.
const facts = document.querySelector('.facts');
const counters = [...facts.querySelectorAll('dt')].map(el => {
  const value = Number(el.textContent);
  el.setAttribute('aria-label', String(value));
  const visible = document.createElement('span');
  visible.setAttribute('aria-hidden','true');
  visible.textContent = value;
  el.replaceChildren(visible);
  return {visible,value};
});
const canMove = () => motion.matches && !paused;
if ('IntersectionObserver' in window) {
  const countObserver = new IntersectionObserver(entries => {
    if (!entries[0].isIntersecting) return;
    countObserver.disconnect();
    if (!canMove()) return;
    const start = performance.now();
    function tick(now) {
      const t = canMove() ? Math.min(1, Math.max(0,(now-start)/1350)) : 1;
      for (const {visible,value} of counters) visible.textContent = Math.round(value*(1-(1-t)**3));
      if (t<1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }, {threshold:.25});
  countObserver.observe(facts);
}

// Keep scrolling native. A manual selection stays until the next deliberate scroll.
const hero = document.querySelector('.hero');
const tour = byId('tour');
const stage = tour.querySelector('.tour-stage');
const tall = matchMedia('(min-width: 900px) and (min-height: 760px)');
const fine = matchMedia('(pointer: fine) and (hover: hover)');
const clamp = x => Math.min(1, Math.max(0,x));
let queued = false;
function renderScroll() {
  queued = false;
  if (!canMove()) return;
  const rect = tour.getBoundingClientRect();
  const phone = shot.closest('.phone');
  const heroProgress = clamp(-hero.getBoundingClientRect().top / hero.offsetHeight);
  hero.style.setProperty('--tilt', (7-heroProgress*13)+'deg');
  hero.style.setProperty('--lift', (heroProgress*60)+'px');
  if (tall.matches) {
    const progress = clamp(-rect.top / Math.max(1, rect.height - stage.offsetHeight));
    phone.style.setProperty('--turn', (progress-.5)*12+'deg');
    if (manualScroll !== null && Math.abs(scrollY - manualScroll)<80) return;
    manualScroll = null;
    const selected = steps[Math.round(progress*(steps.length-1))];
    if (rect.top <= 0 && rect.bottom >= stage.offsetHeight && selected.getAttribute('aria-pressed') !== 'true') selected.click();
  } else {
    const pos = phone.parentElement.getBoundingClientRect();
    const progress = clamp((innerHeight-pos.top)/(innerHeight+pos.height));
    phone.style.setProperty('--turn', (progress-.5)*17+'deg');
  }
}
function onScroll() {
  if (canMove() && !queued) {
    queued = true;
    requestAnimationFrame(renderScroll);
  }
}
window.addEventListener('scroll',onScroll,{passive:true});
window.addEventListener('resize',onScroll);
motion.addEventListener?.('change',onScroll);
motionButton.addEventListener('click',onScroll);
onScroll();
function setPointer(x,y) {
  hero.style.setProperty('--mx',x+'px');
  hero.style.setProperty('--my',y+'px');
}
hero.addEventListener('pointermove',event=>{
  if (!canMove() || !fine.matches || event.pointerType !== 'mouse') return;
  const box=hero.getBoundingClientRect();
  setPointer(28*((event.clientX-box.left)/box.width-.5),22*((event.clientY-box.top)/box.height-.5));
});
hero.addEventListener('pointerleave',()=>setPointer(0,0));
