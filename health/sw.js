// Offline support for /health/ only. The page and training.enc: newest when online (a few seconds' grace), the
// saved copy when not. Pictures, fonts, icons: saved once, then from the cache.
const CACHE = 'training-20261208082612';
const CORE = ['./', './training.enc', './manifest.webmanifest'];
const ASSETS = ["fonts/barlow-condensed-600.woff2", "fonts/barlow-condensed-700.woff2", "fonts/barlow-condensed-800.woff2", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "img/adductor-rockback-0.jpg", "img/adductor-rockback-1.jpg", "img/arm-circles-0.jpg", "img/arm-circles-1.jpg", "img/bodyweight-squat-0.jpg", "img/bodyweight-squat-1.jpg", "img/bulgarian-0.jpg", "img/bulgarian-1.jpg", "img/cat-cow-0.jpg", "img/cat-cow-1.jpg", "img/chest-supported-row-0.jpg", "img/chest-supported-row-1.jpg", "img/childs-pose-0.jpg", "img/childs-pose-1.jpg", "img/couch-stretch-0.jpg", "img/couch-stretch-1.jpg", "img/db-bench-0.jpg", "img/db-bench-1.jpg", "img/dead-bug-0.jpg", "img/dead-bug-1.jpg", "img/farmer-carry-0.jpg", "img/farmer-carry-1.jpg", "img/g-bench-0.gif", "img/g-benchbridge-0.gif", "img/g-benchsquat-0.gif", "img/g-bridgemarch-0.gif", "img/g-bss-0.gif", "img/g-closepushup-0.gif", "img/g-curl-0.gif", "img/g-curlup-0.gif", "img/g-curtsy-0.gif", "img/g-dbdeadlift-0.gif", "img/g-deadbug-0.gif", "img/g-farmer-0.gif", "img/g-floorbridge-0.gif", "img/g-frog-0.gif", "img/g-goblet-0.gif", "img/g-hammer-0.gif", "img/g-inchworm-0.gif", "img/g-inclinerow-0.gif", "img/g-latraise-0.gif", "img/g-legup-0.gif", "img/g-onearmpress-0.gif", "img/g-onearmrow-0.gif", "img/g-pallof-0.gif", "img/g-pushpress-0.gif", "img/g-pushup-0.gif", "img/g-quadstretch-0.gif", "img/g-rdl-0.gif", "img/g-reardelt-0.gif", "img/g-rearlunge-0.gif", "img/g-rearraise-0.gif", "img/g-shouldertap-0.gif", "img/g-sidebridge-0.gif", "img/g-sidelegraise-0.gif", "img/g-sideplanklift-0.gif", "img/g-slbridge-0.gif", "img/g-slrdl-0.gif", "img/g-stepup-0.gif", "img/g-sumopull-0.gif", "img/g-triext-0.gif", "img/g-wgs-0.gif", "img/glute-bridge-march-0.jpg", "img/glute-bridge-march-1.jpg", "img/goblet-squat-0.jpg", "img/goblet-squat-1.jpg", "img/half-kneeling-press-0.jpg", "img/half-kneeling-press-1.jpg", "img/hamstring-floss-0.jpg", "img/hamstring-floss-1.jpg", "img/hip-circles-0.jpg", "img/hip-circles-1.jpg", "img/hip-flexor-stretch-0.jpg", "img/hip-flexor-stretch-1.jpg", "img/inchworm-0.jpg", "img/inchworm-1.jpg", "img/meta-exdb.json", "img/one-arm-row-0.jpg", "img/one-arm-row-1.jpg", "img/pallof-0.jpg", "img/pallof-1.jpg", "img/plank-0.jpg", "img/plank-1.jpg", "img/rdl-0.jpg", "img/rdl-1.jpg", "img/shoulder-cars-0.jpg", "img/shoulder-cars-1.jpg", "img/side-plank-0.jpg", "img/side-plank-1.jpg", "img/single-leg-rdl-0.jpg", "img/single-leg-rdl-1.jpg", "img/suitcase-carry-0.jpg", "img/suitcase-carry-1.jpg", "img/superman-0.jpg", "img/superman-1.jpg", "img/worlds-greatest-0.jpg", "img/worlds-greatest-1.jpg", "img/y-9090-0.jpg", "img/y-9090-1.jpg", "img/y-9090-2.jpg", "img/y-adductor-0.jpg", "img/y-adductor-1.jpg", "img/y-adductor-2.jpg", "img/y-armcircle-0.jpg", "img/y-armcircle-1.jpg", "img/y-armcircle-2.jpg", "img/y-armcircle-3.jpg", "img/y-birddog-0.jpg", "img/y-birddog-1.jpg", "img/y-birddog-2.jpg", "img/y-bwsquat-0.jpg", "img/y-bwsquat-1.jpg", "img/y-cars-0.jpg", "img/y-cars-1.jpg", "img/y-cars-2.jpg", "img/y-couch-0.jpg", "img/y-couch-1.jpg", "img/y-couch-2.jpg", "img/y-floss-0.jpg", "img/y-floss-1.jpg", "img/y-hinge-0.jpg", "img/y-hinge-1.jpg", "img/y-hinge-2.jpg", "img/y-hinge-3.jpg", "img/y-hipcircle-0.jpg", "img/y-hipcircle-1.jpg", "img/y-hipcircle-2.jpg", "img/y-hipcircle-3.jpg", "img/y-hipthrust-0.jpg", "img/y-hipthrust-1.jpg", "img/y-hipthrust-2.jpg", "img/y-hkpress-0.jpg", "img/y-hkpress-1.jpg", "img/y-hollow-0.jpg", "img/y-kneeside-0.jpg", "img/y-kneeside-1.jpg", "img/y-legswing-0.jpg", "img/y-legswing-1.jpg", "img/y-legswing-2.jpg", "img/y-legswing-3.jpg", "img/y-openbook-0.jpg", "img/y-openbook-1.jpg", "img/y-pry-0.jpg", "img/y-pry-1.jpg", "img/y-pry-2.jpg", "img/y-suitcase-0.jpg", "img/y-suitcase-1.jpg", "img/y-suitcase-2.jpg", "img/y-suitcase-3.jpg", "img/y-thread-0.jpg", "img/y-thread-1.jpg", "img/y-thread-2.jpg", "img/y-wallslide-0.jpg", "img/y-wallslide-1.jpg", "img/y-wallslide-2.jpg", "img/y-ytw-0.jpg", "img/y-ytw-1.jpg", "img/y-ytw-2.jpg"];
const timeout = ms => new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), ms));
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll([...CORE.map(u => new Request(u, {cache: 'reload'})), ...ASSETS]))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('training-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = req.mode === 'navigate' || url.pathname.endsWith('/training.enc') || url.pathname.endsWith('/health/');
  if (fresh) {
    e.respondWith(Promise.race([fetch(req, {cache: 'no-cache'}), timeout(4000)])
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req, {ignoreSearch: true}).then(m => m || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(m => m || fetch(req)));
});
