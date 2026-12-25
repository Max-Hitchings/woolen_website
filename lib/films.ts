/**
 * The films of the opening. Each is there twice: a quick one, small enough to
 * arrive within a second, and a sharp one that takes over where the reader is.
 * Names carry a hash of the content, so a cached page never meets a film it
 * cannot read. Built by render/scripts/shrink.py.
 */
export type Format = {
  /** Opening film, then the return, which starts on the opening's last frame. */
  quick: [string, string];
  sharp: [string, string];
  /** Number of the last frame in each full-size film. */
  last: [number, number];
  /** Shape of the picture, and the most pixels across worth drawing. */
  aspect: number;
  across: number;
};

export const FORMATS: { phone: Format; wide: Format } = {
  phone: {
    quick: ["/hero/iphone-quick-f5a9c409.film", "/hero/return-iphone-quick-7683c134.film"],
    sharp: ["/hero/iphone-sharp-65289b88.film", "/hero/return-iphone-sharp-922ed7d3.film"],
    last: [178, 96],
    aspect: 1206 / 2622,
    across: 960,
  },
  wide: {
    quick: ["/hero/desktop-quick-35d346b2.film", "/hero/return-desktop-quick-7b70b8ab.film"],
    sharp: ["/hero/desktop-sharp-bfa1bc3d.film", "/hero/return-desktop-sharp-6fcf7fef.film"],
    last: [140, 68],
    aspect: 16 / 9,
    across: 1920,
  },
};

/** Touch screens held upright, where one swipe moves one stop. Some Samsung phones claim they can hover, so that is not asked. */
export const SWIPES = "(pointer: coarse) and (max-aspect-ratio: 1/1)";

/** Wide screens get their own films; everything portrait gets the phone ones. */
export const WIDE = "(min-aspect-ratio: 1/1)";

export const canPlayFilm = () =>
  typeof window !== "undefined" &&
  "VideoDecoder" in window &&
  "Worker" in window &&
  "DecompressionStream" in window &&
  "ReadableStream" in window &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/** Runs while the page is still being read, so the first quick film is on its way before React is. */
export const EARLY = `(function(w){if(!("VideoDecoder"in w)||matchMedia("(prefers-reduced-motion: reduce)").matches||(navigator.connection||{}).saveData)return;var f=w.__films={};var u=(${JSON.stringify(
  { phone: FORMATS.phone.quick[0], wide: FORMATS.wide.quick[0] },
)})[matchMedia("${WIDE}").matches?"wide":"phone"];f[u]=fetch(u,{priority:"high"});f[u].catch(function(){});if(scrollY<9&&!location.hash&&(performance.getEntriesByType("navigation")[0]||{}).type==="navigate"&&matchMedia("${SWIPES}").matches)document.documentElement.setAttribute("data-beats","")})(window)`;

declare global {
  interface Window {
    __films?: Record<string, Promise<Response>>;
  }
}
