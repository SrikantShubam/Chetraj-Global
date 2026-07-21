import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import vm from 'node:vm';

const [loader, hero, heroBackground, productStripCard, latestTransmission, footer] = await Promise.all([
  readFile(new URL('../src/components/Loader.astro', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/Hero.astro', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/HeroBackground.astro', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/ProductStripCard.astro', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/LatestTransmission.astro', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/Footer.astro', import.meta.url), 'utf8'),
]);

assert.match(loader, /<animateMotion[\s\S]*?<mpath href="#loaderLogoTrack"/);
assert.doesNotMatch(loader, /animateLoaderLogo|loaderFrame|getPointAtLength/);
assert.match(hero, /if \(!desktop\.matches\) return;/);
assert.match(heroBackground, /if \(desktop\.matches\) \{[\s\S]*?window\.addEventListener\('scroll', syncScrollLock/);

const loaderScriptMatch = loader.match(/<script is:inline>([\s\S]*?)<\/script>/);
assert.ok(loaderScriptMatch, 'Loader inline script should exist.');
const heroBackgroundScriptMatch = heroBackground.match(/<script is:inline>([\s\S]*?)<\/script>/);
assert.ok(heroBackgroundScriptMatch, 'HeroBackground inline script should exist.');

const createClassList = () => {
  const tokens = new Set();
  return {
    add: (...names) => names.forEach((name) => tokens.add(name)),
    contains: (name) => tokens.has(name),
  };
};

const runLoaderScript = (scriptSource) => {
  const timers = [];
  const listeners = new Map();
  let nextTimerId = 1;
  let now = 0;

  const window = {
    setTimeout(callback, delay = 0) {
      const timer = { id: nextTimerId++, at: now + delay, callback };
      timers.push(timer);
      return timer.id;
    },
    addEventListener(type, callback, options = {}) {
      const handlers = listeners.get(type) ?? [];
      handlers.push({ callback, once: Boolean(options?.once) });
      listeners.set(type, handlers);
    },
    dispatchEvent(event) {
      const handlers = listeners.get(event.type) ?? [];
      for (const handler of [...handlers]) {
        handler.callback(event);
        if (handler.once) {
          const current = listeners.get(event.type) ?? [];
          listeners.set(
            event.type,
            current.filter((candidate) => candidate !== handler),
          );
        }
      }
      return true;
    },
  };

  const loaderNode = { classList: createClassList() };
  const eventLog = [];
  const document = {
    body: { classList: createClassList() },
    querySelector(selector) {
      return selector === '#siteLoader' ? loaderNode : null;
    },
  };

  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const context = vm.createContext({
    window,
    document,
    CustomEvent,
  });

  const nativeDispatch = window.dispatchEvent.bind(window);
  window.dispatchEvent = (event) => {
    if (event.type === 'orbit:loader-hidden') eventLog.push(event.type);
    return nativeDispatch(event);
  };

  const advanceTime = (ms) => {
    const endTime = now + ms;
    while (true) {
      let nextIndex = -1;
      for (let index = 0; index < timers.length; index += 1) {
        if (timers[index].at <= endTime) {
          if (nextIndex === -1 || timers[index].at < timers[nextIndex].at) {
            nextIndex = index;
          }
        }
      }
      if (nextIndex === -1) break;
      const [timer] = timers.splice(nextIndex, 1);
      now = timer.at;
      timer.callback();
    }
    now = endTime;
  };

  vm.runInContext(scriptSource, context);

  return {
    advanceTime,
    document,
    eventLog,
    loaderNode,
    listeners,
    window,
  };
};

const loaderRuntime = runLoaderScript(loaderScriptMatch[1]);

assert.ok(loaderRuntime.listeners.has('DOMContentLoaded'), 'Loader should wait for DOMContentLoaded.');
assert.equal(loaderRuntime.listeners.has('load'), false, 'Loader should not use the prior load event trigger.');

loaderRuntime.window.dispatchEvent({ type: 'load' });
loaderRuntime.advanceTime(650);
assert.equal(loaderRuntime.loaderNode.classList.contains('off'), false, 'Loader should not hide from load + 650ms.');
assert.deepEqual(loaderRuntime.eventLog, [], 'Loader should not emit orbit:loader-hidden before DOMContentLoaded.');

loaderRuntime.window.dispatchEvent({ type: 'DOMContentLoaded' });
loaderRuntime.advanceTime(199);
assert.equal(loaderRuntime.loaderNode.classList.contains('off'), false, 'Loader should stay visible for at least 850ms.');

loaderRuntime.advanceTime(1);
assert.equal(loaderRuntime.loaderNode.classList.contains('off'), true, 'Loader should hide once DOMContentLoaded has satisfied the minimum duration.');
assert.equal(loaderRuntime.document.body.classList.contains('loaded'), true, 'Loader hide should mark the body as loaded.');
assert.deepEqual(loaderRuntime.eventLog, ['orbit:loader-hidden'], 'Loader should emit orbit:loader-hidden exactly once when hidden.');

loaderRuntime.window.dispatchEvent({ type: 'DOMContentLoaded' });
loaderRuntime.advanceTime(2800);
assert.deepEqual(loaderRuntime.eventLog, ['orbit:loader-hidden'], 'Loader hide should stay idempotent even when triggered again or by fallback.');

const createToggleClassList = () => ({
  toggle() {},
});

const createHeroBackgroundRuntime = (scriptSource) => {
  const listeners = new Map();
  const calls = [];
  const orbitSvgs = [
    {
      pauseAnimations: () => calls.push('orbit-0:pause'),
      unpauseAnimations: () => calls.push('orbit-0:unpause'),
    },
    {
      pauseAnimations: () => calls.push('orbit-1:pause'),
      unpauseAnimations: () => calls.push('orbit-1:unpause'),
    },
    {
      pauseAnimations: undefined,
      unpauseAnimations: undefined,
    },
  ];
  const nonOrbitAnimatedNodes = [
    {
      pauseAnimations: () => calls.push('loader:pause'),
      unpauseAnimations: () => calls.push('loader:unpause'),
    },
    {
      pauseAnimations: () => calls.push('twinkle:pause'),
      unpauseAnimations: () => calls.push('twinkle:unpause'),
    },
  ];
  const slides = [{ classList: createToggleClassList() }];
  const dots = [
    {
      classList: createToggleClassList(),
      getAttribute: () => '0',
      addEventListener() {},
      setAttribute() {},
    },
  ];

  const window = {
    addEventListener(type, callback, options = {}) {
      const handlers = listeners.get(type) ?? [];
      handlers.push({ callback, once: Boolean(options?.once) });
      listeners.set(type, handlers);
    },
    clearInterval() {},
    dispatchEvent(event) {
      const handlers = listeners.get(event.type) ?? [];
      for (const handler of [...handlers]) {
        handler.callback(event);
        if (handler.once) {
          const current = listeners.get(event.type) ?? [];
          listeners.set(
            event.type,
            current.filter((candidate) => candidate !== handler),
          );
        }
      }
      return true;
    },
    setInterval: () => 1,
  };
  const document = {
    querySelector(selector) {
      const copyMatch = selector.match(/^\[data-hero-copy="(subheading|body|transmission)"\]$/);
      if (copyMatch) return { textContent: '' };
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.orbSvg') return orbitSvgs;
      if (selector === '[data-hero-slide]') return slides;
      if (selector === '[data-hero-dot]') return dots;
      if (selector === 'svg, .tw, .modelHero, #siteLoader') return [...orbitSvgs, ...nonOrbitAnimatedNodes, ...slides];
      return [];
    },
  };
  const context = vm.createContext({
    document,
    matchMedia: () => ({ matches: false }),
    window,
  });

  vm.runInContext(scriptSource, context);

  return {
    calls,
    listeners,
    nonOrbitAnimatedNodes,
    window,
  };
};

const heroBackgroundRuntime = createHeroBackgroundRuntime(heroBackgroundScriptMatch[1]);
assert.ok(heroBackgroundRuntime.listeners.has('DOMContentLoaded'), 'HeroBackground should wait for DOMContentLoaded.');

heroBackgroundRuntime.window.dispatchEvent({ type: 'DOMContentLoaded' });
assert.deepEqual(
  heroBackgroundRuntime.calls,
  ['orbit-0:pause', 'orbit-1:pause'],
  'HeroBackground should pause only orbit SVG animations exactly once during setup.',
);
assert.equal(
  heroBackgroundRuntime.listeners.get('orbit:loader-hidden')?.length,
  1,
  'HeroBackground should register one loader-hidden listener.',
);
assert.equal(
  heroBackgroundRuntime.listeners.get('orbit:loader-hidden')?.[0]?.once,
  true,
  'HeroBackground should unpause orbit SVG animations with a once listener.',
);

heroBackgroundRuntime.window.dispatchEvent({ type: 'orbit:loader-hidden' });
assert.deepEqual(
  heroBackgroundRuntime.calls,
  ['orbit-0:pause', 'orbit-1:pause', 'orbit-0:unpause', 'orbit-1:unpause'],
  'HeroBackground should unpause only orbit SVG animations when the loader hidden event fires.',
);

heroBackgroundRuntime.window.dispatchEvent({ type: 'orbit:loader-hidden' });
assert.deepEqual(
  heroBackgroundRuntime.calls,
  ['orbit-0:pause', 'orbit-1:pause', 'orbit-0:unpause', 'orbit-1:unpause'],
  'HeroBackground should not unpause orbit SVG animations more than once.',
);

assert.match(productStripCard, /RESPONSIVE_WIDTHS = \[220, 320, 430\]/);
assert.match(productStripCard, /RESPONSIVE_IMAGE_SIZES = '\(max-width: 900px\) 42vw, 215px'/);
assert.match(productStripCard, /srcset=\{responsiveImage \? responsiveImage\.srcset : undefined\}/);
assert.match(productStripCard, /sizes=\{responsiveImage \? RESPONSIVE_IMAGE_SIZES : undefined\}/);
assert.match(productStripCard, /decoding=\{responsiveImage \? 'async' : undefined\}/);
assert.match(productStripCard, /loading=\{eager \? 'eager' : 'lazy'\}/);
assert.match(heroBackground, /HERO_RESPONSIVE_WIDTHS = \[360, 480\]/);
assert.match(heroBackground, /MOON_RESPONSIVE_WIDTHS = \[380, 520, 760\]/);
assert.match(heroBackground, /HERO_RESPONSIVE_IMAGE_SIZES = '\(max-width: 900px\) 360px, 480px'/);
assert.match(heroBackground, /MOON_RESPONSIVE_IMAGE_SIZES = '\(max-width: 560px\) 380px, \(max-width: 900px\) 430px, 46vw'/);
assert.match(heroBackground, /srcset=\{moonImage\?\.srcset\}/);
assert.match(heroBackground, /sizes=\{MOON_RESPONSIVE_IMAGE_SIZES\}/);
assert.match(heroBackground, /srcset=\{slide\.responsiveImage \? slide\.responsiveImage\.srcset : undefined\}/);
assert.match(heroBackground, /sizes=\{slide\.responsiveImage \? HERO_RESPONSIVE_IMAGE_SIZES : undefined\}/);
assert.match(latestTransmission, /\/assets\/reference-extract\/latest-transmission\/01-cosmic-raglan-card\.jpg/);
assert.match(latestTransmission, /\/assets\/reference-extract\/latest-transmission\/06-gridfall-denim-hover\.jpg/);
assert.match(latestTransmission, /LATEST_RESPONSIVE_WIDTHS = \[320, 480, 640\]/);
assert.match(latestTransmission, /srcset=\{imageSources\?\.srcset\}/);
assert.match(latestTransmission, /srcset=\{hoverSources\?\.srcset\}/);
assert.match(latestTransmission, /sizes=\{LATEST_RESPONSIVE_IMAGE_SIZES\}/);
assert.match(hero, /\.dot\s*\{[\s\S]*?width: 24px;[\s\S]*?height: 24px;/);
assert.match(hero, /\.dot::before\s*\{[\s\S]*?width: 10px;[\s\S]*?height: 10px;/);
assert.match(footer, /<p class="footLabel"><b>\{column\.index\}<\/b>\{column\.title\}<\/p>/);
assert.doesNotMatch(footer, /<h4>/);

await Promise.all([
  '../public/assets/transition-models/model-stellar-full-01-430w.webp',
  '../public/assets/transition-models/model-raglan-full-01-430w.webp',
  '../public/hero-moon-texture-380w.webp',
  '../public/hero-moon-texture-520w.webp',
  '../public/hero-moon-texture-760w.webp',
].map((assetPath) => access(new URL(assetPath, import.meta.url))));

console.log('Performance smoke checks passed.');
