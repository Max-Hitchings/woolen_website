/**
 * One script lost to a dropped connection would leave the page without React until it is reloaded, so
 * this fetches it again until it comes. It is written into the page as text, ahead of every other script
 * (app/layout.tsx), so it can use nothing from outside itself.
 */
function retryScripts() {
  window.addEventListener(
    "error",
    (e) => {
      const lost = e.target as HTMLScriptElement;
      if (!lost.matches?.('script[async][src^="/_next/"]')) return;
      // Next.js would give up on the page here.
      e.stopPropagation();
      const wait = Number(lost.dataset.wait ?? 500);
      setTimeout(() => {
        const again = document.createElement("script");
        again.async = true;
        again.dataset.wait = String(Math.min(wait * 2, 4000));
        // Safari never asks again for a preload it has lost, unless the request differs.
        again.crossOrigin = "anonymous";
        again.src = lost.getAttribute("src")!;
        document.head.append(again);
      }, wait);
    },
    true,
  );
}

export const RETRY_SCRIPTS = `(${retryScripts})()`;
