/** One scroll listener and one animation frame for everything that follows the page. */
type Follower = (y: number) => void;

const followers = new Set<Follower>();
let queued = 0;

const run = () => {
  queued = 0;
  const y = window.scrollY;
  followers.forEach((f) => f(y));
};
const ask = () => {
  queued ||= requestAnimationFrame(run);
};

export function onScroll(f: Follower) {
  if (!followers.size) window.addEventListener("scroll", ask, { passive: true });
  followers.add(f);
  return () => {
    followers.delete(f);
    if (!followers.size) window.removeEventListener("scroll", ask);
  };
}

/**
 * Touch screens other than Apple's. Chrome on Android ends a swipe with a snap that is
 * fastest at its first moment and nearly over after a quarter of a second, where Safari
 * eases into its own. A picture that keeps up with that snap lurches, so it moves by its own softer pace.
 */
export const isAndroid = () => matchMedia("(pointer: coarse)").matches && !CSS.supports("-webkit-touch-callout", "none");

/** How the picture follows a swipe there: seconds it trails, and seconds it takes to get up to speed. */
export const SOFT = { lag: 0.28, rise: 0.07 };

/** Writes a style or custom property only when it changes. */
const written = new WeakMap<HTMLElement, Record<string, string>>();
export function put(el: HTMLElement, key: string, value: string) {
  let was = written.get(el);
  if (!was) written.set(el, (was = {}));
  if (was[key] === value) return;
  was[key] = value;
  el.style.setProperty(key, value);
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * (3 - 2 * t);
export const ramp = (x: number, a: number, b: number) => ease(clamp((x - a) / (b - a)));
