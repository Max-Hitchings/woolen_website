/** Opens a native modal dialog and keeps the page behind it exactly where it was until it closes. */
export function openModal(box: HTMLDialogElement) {
  if (box.open) return;
  box.showModal();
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
}
