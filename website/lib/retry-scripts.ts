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
      const tries = Number(lost.dataset.tries ?? 0);
      // Four minutes of asking: the script is gone, not the connection.
      if (tries > 60) return;
      // Next.js would give up on the page here.
      e.stopPropagation();
      setTimeout(() => {
        const again = document.createElement("script");
        again.async = true;
        again.dataset.tries = String(tries + 1);
        // Safari never asks again for a preload it has lost, unless the request differs.
        again.crossOrigin = "anonymous";
        again.src = lost.getAttribute("src")!;
        document.head.append(again);
      }, Math.min(500 * 2 ** tries, 4000));
    },
    true,
  );
}

export const RETRY_SCRIPTS = `(${retryScripts})()`;
