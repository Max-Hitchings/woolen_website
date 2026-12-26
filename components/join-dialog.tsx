"use client";

import { useRef } from "react";
import { openModal } from "@/lib/open-modal";
import { useJoined } from "@/lib/use-waitlist";
import HomeWaitlistForm from "./home-waitlist-form";
import s from "./site.module.css";

const ID = "join-dialog";

/** Focus moves inside the tap itself, or an iPhone will not bring up its keyboard. */
export function openJoinDialog() {
  const box = document.getElementById(ID) as HTMLDialogElement | null;
  if (!box) return;
  openModal(box);
  box.querySelector<HTMLElement>("input, [tabindex]")?.focus({ preventScroll: true });
}

/** The waitlist form in a native dialog. Mounted once, in the root layout. */
export default function JoinDialog() {
  const box = useRef<HTMLDialogElement>(null);
  const joined = useJoined();

  return (
    <dialog
      ref={box}
      id={ID}
      className={s.dialog}
      aria-labelledby="join-title"
      onClick={(e) => e.target === box.current && box.current.close()}
    >
      <div>
        <h2 id="join-title">{joined ? "You’re on the list." : "Join the waitlist"}</h2>
        {!joined && <p>The Sauna Hat, £45.</p>}
        <HomeWaitlistForm id="join-email" inline={false} />
        <button type="button" className={s.close} aria-label="Close" onClick={() => box.current!.close()} />
      </div>
    </dialog>
  );
}
