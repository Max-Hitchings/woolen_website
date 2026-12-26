import { openModal } from "./open-modal";

/**
 * Taps that come before React does, seconds later on a slow connection: opens and closes the dialogs,
 * and keeps an address that is sent too early. JoinDialog announces React with "react-ready", and from
 * then on none of this is listening. The components carry their own handlers and work without it.
 * It is written into the page as text (app/layout.tsx), so it can use nothing from outside itself.
 */
function beforeReact(open: typeof openModal) {
  const early = new AbortController();
  const { signal } = early;
  window.addEventListener("react-ready", () => early.abort(), { signal });

  window.addEventListener(
    "click",
    (e) => {
      const at = e.target as Element;
      const box = at.closest("dialog");
      // A tap beside a dialog lands on the dialog itself.
      const hit = at === box ? box : at.closest("a, button");
      if (hit?.matches("dialog a, [data-closes]")) return box?.close();
      const opens = document.getElementById(hit?.getAttribute("data-opens") ?? "") as HTMLDialogElement | null;
      if (!opens) return;
      open(opens);
      opens.querySelector("input")?.focus({ preventScroll: true });
      // An iPhone reports a tap beside the dialog only if the dialog itself listens for one, as React's does.
      opens.onclick = () => {};
    },
    { capture: true, signal },
  );

  // The form reads the mark and sends the address as it starts. But if React has still not started long
  // after everything has loaded, it never will: then the form reloads the page, as it does without this.
  let lost = false;
  window.addEventListener(
    "submit",
    (e) => {
      if (lost) return;
      const form = e.target as HTMLFormElement;
      form.dataset.held = form.querySelector("input")!.value;
      e.preventDefault();
      // React can already be listening while it starts, and would send it a second time.
      e.stopPropagation();
    },
    { capture: true, signal },
  );
  const giveUp = () => {
    lost = true;
    if (!signal.aborted) document.querySelector<HTMLFormElement>("form[data-held]")?.submit();
  };
  window.addEventListener("load", () => setTimeout(giveUp, 10000), { signal });
}

export const BEFORE_REACT = `try{(${beforeReact})(${openModal})}catch{}`;
