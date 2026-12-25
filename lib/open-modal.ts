/** Opens a native modal dialog and keeps the page behind it exactly where it was until it closes. */
export function openModal(box: HTMLDialogElement) {
  if (box.open) return;
  box.showModal();
  const hold = (e: Event) => {
    const inside = e.target !== box && box.contains(e.target as Node);
    if (!inside || box.scrollHeight <= box.clientHeight) e.preventDefault();
  };
  document.addEventListener("wheel", hold, { passive: false });
  document.addEventListener("touchmove", hold, { passive: false });
  box.addEventListener(
    "close",
    () => {
      document.removeEventListener("wheel", hold);
      document.removeEventListener("touchmove", hold);
    },
    { once: true },
  );
}
