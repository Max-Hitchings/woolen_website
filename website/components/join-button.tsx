"use client";

import { openJoinDialog } from "./join-dialog";
import s from "./site.module.css";

/** Opens the waitlist form over the page, so nobody has to scroll to find it. */
export default function JoinButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      className={`${s.button} ${className}`}
      aria-haspopup="dialog"
      data-opens="join-dialog"
      onClick={openJoinDialog}
    >
      Join the waitlist
    </button>
  );
}
