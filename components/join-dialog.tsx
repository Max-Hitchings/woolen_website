"use client";

import { useJoined } from "@/lib/use-waitlist";
import HomeWaitlistForm from "./home-waitlist-form";
import s from "./site.module.css";

/** The waitlist form in a native dialog. Mounted once, in the root layout; lib/before-react.ts opens and closes it. */
export default function JoinDialog() {
  const joined = useJoined();

  return (
    <dialog id="join-dialog" className={s.dialog} aria-labelledby="join-title" data-closes suppressHydrationWarning>
      <div>
        <h2 id="join-title">{joined ? "You’re on the list." : "Join the waitlist"}</h2>
        {!joined && <p>The Sauna Hat, £45.</p>}
        <HomeWaitlistForm id="join-email" inline={false} />
        <button type="button" className={s.close} aria-label="Close" data-closes />
      </div>
    </dialog>
  );
}
