import { hatAt } from "./return-path";
import { clamp, lerp, put, ramp } from "./scroll";
import type { Format } from "./films";

/** The parts and sizes of a stage: found once, measured again only when it changes size. */
export function gather(stage: HTMLElement, format: Format) {
  const part = (name: string) => stage.querySelector<HTMLElement>(`[data-part="${name}"]`);
  const [intro, heat] = [part("intro"), part("heat")];
  return {
    stage,
    wide: format.aspect > 1,
    aspect: format.aspect,
    w: stage.clientWidth,
    h: stage.clientHeight,
    pictures: [...stage.querySelectorAll<HTMLElement>("img, canvas")],
    introFloor: intro?.querySelector<HTMLElement>("[data-part=floor]"),
    heat,
    heatFloor: heat?.querySelector<HTMLElement>("[data-part=floor]"),
    /** Top of the words about heat, which the hat hangs above on phones. */
    foot: heat?.offsetTop ?? 0,
  };
}
export type Stage = ReturnType<typeof gather>;

/** Sets the picture and the floors under the words for shot time `u`, 0 to 2. Returns how dark the floor is. */
export function dress(s: Stage, u: number) {
  const { w, h, wide, aspect } = s;
  const v = clamp(u - 1);
  /** Height of the whole picture, which covers the stage. */
  const ih = Math.max(w / aspect, h);
  const { crown: crownAt, rest } = hatAt(v, wide);

  // The picture slides within the stage: on phones to keep the hat in the clear part of the screen,
  // on very wide screens to keep the brim above the words.
  // Folding phones have the least height, so there the hat starts lower in it and can rise without leaving it.
  const py0 = w / h <= 0.625 ? 82 : w < 760 ? 34 : 60;
  const py1 = wide ? 50 : Math.min(50, ((rest.crown * ih - 100) / Math.max(ih - h, 1)) * 100);
  const py = wide
    ? lerp(50, 100, ramp(u, 0.74, 0.9) * (1 - ramp(v, 0.02, 0.4)))
    : lerp(lerp(py0, py0 > 60 ? 100 : 78, ramp(u, 0.3, 0.45)), py1, ramp(v, 0.08, 0.5));

  // The hat ends as large as the room beside or above the words allows.
  const crown = ((h - ih) * py) / 100 + crownAt * ih;
  const tall = (rest.brim - rest.crown) * ih;
  const room = s.foot - 64;
  const zoom = wide ? 1.24 : clamp((room - 40) / tall, 0.8, 1.42);
  const pw = ih * aspect;
  const hatX = wide ? (w - pw) * 0.62 + pw * 0.664 : w / 2;
  const grow = ramp(v, 0.34, 0.8);
  const goal = wide ? (h - tall * zoom) * 0.36 : 64 + (room - tall * zoom) * 0.5;
  const end = ((h - ih) * py1) / 100 + rest.crown * ih;
  const scale = 1 + (zoom - 1) * grow;
  // Never so far down that the picture's top edge comes into view.
  const dy = Math.min(clamp(goal - end, -end, Math.max(0, end * (zoom - 1))) * grow, Math.max(0, crown * (scale - 1)));
  // The first screen frames the hat in CSS. That framing is let go as the hat lifts off the bench.
  put(s.stage, "--py", String(py0 / 100));
  const open = (1 - ramp(u, 0, 0.3)).toFixed(4);
  for (const el of s.pictures) {
    put(el, "--open", open);
    put(el, "object-position", `${wide ? 62 : 50}% calc(${py.toFixed(2)}% + var(--slide, 0px))`);
    put(el, "transform-origin", grow || wide ? `${hatX.toFixed(1)}px ${crown.toFixed(1)}px` : "");
    put(el, "transform", grow ? `translateY(${dy.toFixed(1)}px) scale(${scale.toFixed(4)})` : "none");
  }

  if (s.heat && wide) {
    // Two lines across the room: one at the brim, one where the bench meets the wall.
    const top = end + Math.min(clamp(goal - end, -end, Math.max(0, end * (zoom - 1))), end * (zoom - 1));
    const lineAt = (y: number) => `${(top + (y - rest.crown) * ih * zoom).toFixed(1)}px`;
    put(s.heat, "--brim", lineAt(rest.brim));
    put(s.heat, "--bench", lineAt(0.725));
    put(s.heat, "--reach", `${(hatX - pw * 0.092 * zoom).toFixed(1)}px`);
  }

  const opening = 1 - ramp(u, 0.05, 0.2);
  const room2 = ramp(v, 0.42, 0.62) * (1 - ramp(v, 0.88, 0.96));
  if (s.introFloor) put(s.introFloor, "opacity", opening.toFixed(3));
  if (s.heatFloor) put(s.heatFloor, "opacity", room2.toFixed(3));
  return wide ? 0 : Math.max(opening, room2);
}
