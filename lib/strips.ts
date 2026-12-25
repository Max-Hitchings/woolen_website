type Side = "top" | "bottom";

/**
 * Safari on iPhone colours the areas behind the Dynamic Island and the toolbar
 * from the fixed element at each edge of the screen, but reads each element only
 * once. A new strip per colour step keeps those areas in step with the film.
 */
export class Strips {
  private now: Partial<Record<Side, { el: HTMLElement; c: number[] }>> = {};

  set(side: Side, c?: number[]) {
    const was = this.now[side];
    if (c && was && was.c.every((v, i) => Math.abs(v - c[i]) < 2)) return;
    if (!c && !was) return;
    delete this.now[side];
    if (c) {
      const el = document.createElement("div");
      el.className = "hero-strip";
      el.style[side] = "0";
      el.style.backgroundColor = `rgb(${c.map(Math.round).join(" ")})`;
      document.body.append(el);
      this.now[side] = { el, c };
    }
    was?.el.remove();
  }

  clear() {
    this.set("top");
    this.set("bottom");
  }
}
