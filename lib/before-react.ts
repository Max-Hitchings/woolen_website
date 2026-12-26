/**
 * What the page can do from its first paint, seconds before React on a slow connection: open and
 * close its dialogs, keep a form that is sent too early, and fetch a lost script again.
 * It is written into the page as text (app/layout.tsx), so it can use nothing from outside itself.
 * React blocks some events until it is ready, so all of this listens ahead of it. The dialogs and the
 * form carry suppressHydrationWarning, because they may have changed by the time React compares them.
 */
function beforeReact() {
  /** Opens a native modal dialog and keeps the page behind it exactly where it was until it closes. */
  const open = (box: HTMLDialogElement | null) => {
    if (!box || box.open) return;
    box.showModal();
    // Focus moves inside the tap itself, or an iPhone will not bring up its keyboard.
    box.querySelector<HTMLElement>("input, [tabindex]")?.focus({ preventScroll: true });
    // An iPhone reports a tap beside the dialog only if the dialog itself listens for one.
    box.onclick = () => {};
    const hold = (e: Event) => {
      // The page was left with the dialog still open, so it never closed.
      if (!box.isConnected) return release();
      const inside = e.target !== box && box.contains(e.target as Node);
      if (!inside || box.scrollHeight <= box.clientHeight) e.preventDefault();
    };
    const release = () => {
      document.removeEventListener("wheel", hold);
      document.removeEventListener("touchmove", hold);
    };
    document.addEventListener("wheel", hold, { passive: false });
    document.addEventListener("touchmove", hold, { passive: false });
    box.addEventListener(
      "close",
      () => {
        release();
        // The button that opened it can be gone by now, and the keyboard would start again from the top.
        const at = document.activeElement;
        if (at === document.body || box.contains(at))
          document.querySelector<HTMLElement>("header a")?.focus({ preventScroll: true });
      },
      { once: true },
    );
  };

  document.addEventListener(
    "click",
    (e) => {
      const at = e.target as Element;
      const opener = at.closest<HTMLElement>("[data-opens]");
      if (opener) return open(document.getElementById(opener.dataset.opens!) as HTMLDialogElement | null);
      const box = at.closest("dialog");
      // A tap beside a dialog lands on the dialog itself.
      const hit = at === box ? box : at.closest("a, button");
      if (hit?.matches("a, [data-closes]")) box?.close();
    },
    true,
  );

  // The form takes the address from the mark and sends it: at once, or as soon as React has started it.
  document.addEventListener(
    "submit",
    (e) => {
      e.preventDefault();
      const form = e.target as HTMLFormElement;
      form.dataset.held = form.querySelector("input")!.value;
    },
    true,
  );

  // One script lost to a dropped connection would leave the page without React until it is reloaded.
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

export const BEFORE_REACT = `(${beforeReact})()`;
