/** For the iPhone before and after test only. This branch is never merged. */
function speedTest(name: string) {
  const born = performance.now();
  const gaps: { t: number; ms: number; y: number }[] = [];
  let [last, moved, y, film] = [0, 0, 0, 0];
  // How often the picture goes from the sharp film back to the soft one.
  let [soft, wide, wasSharp] = [0, 0, false];
  const gl = WebGL2RenderingContext.prototype;
  const [size, paint] = [gl.uniform2f, gl.drawArrays];
  gl.uniform2f = function (at, a, b) {
    if (b > 300) wide = a;
    size.call(this, at, a, b);
  };
  gl.drawArrays = function (mode, first, count) {
    pass = Math.max(pass, wide);
    paint.call(this, mode, first, count);
  };
  let pass = 0;
  const box = document.createElement("div");
  box.style.cssText =
    "position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 64px);z-index:99999;padding:8px 10px;background:#000c;color:#fff;font:12px/1.45 ui-monospace,Menlo,monospace;white-space:pre;border-radius:6px;pointer-events:none";
  const say = () => {
    const usual = gaps.map((g) => g.ms).sort((a, b) => a - b)[gaps.length >> 1] || 16.7;
    const load = gaps.filter((g) => g.t < 5000);
    const run = gaps.filter((g) => g.y);
    const late = run.filter((g) => g.ms > usual * 1.5);
    const shot = document.getElementById("closing");
    const end = shot ? run.filter((g) => g.y > shot.offsetTop - 2.5 * innerHeight) : [];
    const most = (l: typeof gaps) => (l.length ? Math.round(Math.max(...l.map((g) => g.ms))) + " ms" : "-");
    box.textContent = [
      name,
      "film appears   " + (film ? Math.round(film) + " ms" : "..."),
      "freeze, load   " + most(load),
      "scroll frames  " + run.length + ", late " + (run.length ? ((100 * late.length) / run.length).toFixed(1) + "%" : "-"),
      "freeze, scroll " + most(run),
      "freeze, end    " + most(end),
      "sharp to soft  " + soft,
    ].join("\n");
  };
  const tick = (now: number) => {
    if (last && now - last < 3000) gaps.push({ t: now - born, ms: now - last, y: now - moved < 250 ? y : 0 });
    last = now;
    if (pass) {
      const sharp = pass > 600;
      if (wasSharp && !sharp) soft++;
      wasSharp = sharp;
      pass = 0;
    }
    if (!film && document.querySelector("canvas")?.parentElement?.hasAttribute("data-on")) film = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener("visibilitychange", () => (last = 0));
  addEventListener("scroll", () => ((moved = performance.now()), (y = scrollY)), { passive: true });
  addEventListener("DOMContentLoaded", () => {
    // Beside the page rather than in it, so that React does not meet it.
    document.documentElement.append(box);
    setInterval(say, 500);
  });
}
export const SPEED_TEST = (name: string) => `(${speedTest})(${JSON.stringify(name)})`;
