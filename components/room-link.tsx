"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { isAndroid } from "@/lib/scroll";
import { openJoinDialog } from "./join-dialog";
import s from "./pick-up.module.css";

type Way = "apple" | "android" | "none";

/** Which camera view this device has, if any. */
const way = (): Way => {
  // Other iPhone browsers have Apple's viewer too, but do not say so.
  const apple =
    document.createElement("a").relList.supports?.("ar") ||
    (/iPhone|iPad/.test(navigator.userAgent) && /CriOS|FxiOS|EdgiOS|GSA|DuckDuckGo/.test(navigator.userAgent));
  if (apple) return "apple";
  return isAndroid() && /Android/.test(navigator.userAgent) ? "android" : "none";
};

/** Life size only: the hat cannot be pinched larger or smaller. */
const APPLE = "/hat/woolen-sauna-hat.usdz#allowsContentScaling=0";
const CARD = "&checkoutTitle=The%20Sauna%20Hat&checkoutSubtitle=100%25%20merino%20wool&price=%C2%A345&callToAction=Join%20the%20waitlist";

const scene = () => {
  const { origin, href } = window.location;
  const model = encodeURIComponent(`${origin}/hat/woolen-sauna-hat.glb`);
  const back = encodeURIComponent(href.split("#")[0] + "#pick-up");
  return (
    `intent://arvr.google.com/scene-viewer/1.0?file=${model}&mode=ar_preferred&resizable=false&title=The%20Sauna%20Hat` +
    `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${back};end;`
  );
};

const never = () => () => {};

/** Puts the hat in the reader's own room at its real size, through the phone's camera. */
export default function RoomLink() {
  const kind = useSyncExternalStore<Way | undefined>(never, way, () => undefined);
  const link = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const a = link.current;
    if (!a || kind !== "apple") return;
    // Only Safari tells the page when the button inside the camera view is tapped, so only Safari gets one.
    if (!a.relList.supports?.("ar")) return;
    a.href = APPLE + CARD;
    const tapped = (e: Event) => (e as MessageEvent).data === "_apple_ar_quicklook_button_tapped" && openJoinDialog();
    a.addEventListener("message", tapped);
    return () => a.removeEventListener("message", tapped);
  }, [kind]);

  if (kind === undefined) return <div className={s.room} />;
  if (kind === "none")
    return (
      <div className={s.room}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hat/code.svg" alt="Code that opens wearwoolen.com on a phone" width={96} height={96} loading="lazy" />
        <p>Point your phone’s camera here to see it in your room, at its real size.</p>
      </div>
    );
  return (
    <div className={s.room}>
      {kind === "apple" ? (
        <>
          <button type="button" className={s.open} onClick={() => link.current!.click()}>
            See it in your room
          </button>
          {/* Apple opens its camera view only from a link that holds a picture and nothing else. */}
          <a ref={link} rel="ar" href={APPLE} hidden aria-hidden="true" tabIndex={-1}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" />
          </a>
        </>
      ) : (
        <a href={scene()} className={s.open}>
          See it in your room
        </a>
      )}
      <p>At its real size, through your camera.</p>
    </div>
  );
}
