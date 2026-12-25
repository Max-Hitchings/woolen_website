"use client";

import { useEffect, useRef, useState } from "react";
import type { Face } from "@/lib/face";
import type { HatView } from "@/lib/hat-view";
import { openModal } from "@/lib/open-modal";
import { openJoinDialog } from "./join-dialog";
import site from "./site.module.css";
import look from "./pick-up.module.css";
import s from "./try-on.module.css";

type State = "closed" | "waiting" | "looking" | "worn" | "taken" | "refused" | "missing" | "broken";

const SAYS: Partial<Record<State, string>> = {
  waiting: "Getting the mirror ready.",
  looking: "Bring your face into the middle.",
  refused: "The camera is switched off for this page. Allow it in your browser’s settings, then try again.",
  missing: "There is no camera to use here. Try this page in Safari or Chrome on your phone.",
  broken: "The mirror could not start. Please try again.",
};
const STUCK: State[] = ["refused", "missing", "broken"];

/** A mirror: the front camera's picture, with the hat on whoever looks into it. Nothing leaves the device. */
export default function TryOn() {
  const box = useRef<HTMLDialogElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>("closed");
  const [picture, setPicture] = useState<{ file: File; url: string }>();
  const stop = useRef<() => void>(() => {});
  const take = useRef<() => void>(() => {});

  const forget = () => {
    if (picture) URL.revokeObjectURL(picture.url);
    setPicture(undefined);
  };

  const start = async () => {
    stop.current();
    forget();
    setState("waiting");
    openModal(box.current!);
    if (!navigator.mediaDevices?.getUserMedia) return setState("missing");

    let over = false;
    let stream: MediaStream | undefined;
    let hat: HatView | undefined;
    let raf = 0;
    const video = document.createElement("video");
    const canvas = document.createElement("canvas");
    video.muted = video.playsInline = true;
    stop.current = () => {
      over = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      hat?.destroy();
      canvas.remove();
      stop.current = take.current = () => {};
    };

    // The camera is asked for inside the tap; the rest arrives meanwhile.
    const parts = Promise.all([import("@/lib/hat-view"), import("@/lib/face")]).then(async ([view, face]) => {
      const [ready, finder] = await Promise.all([view.fetchHat(), face.loadFace()]);
      return { view, face, ready, finder };
    });
    parts.catch(() => {});
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      if (over) return;
      stop.current();
      const name = e instanceof DOMException ? e.name : "";
      return setState(name === "NotAllowedError" ? "refused" : name === "NotFoundError" ? "missing" : "broken");
    }
    if (over) return stream.getTracks().forEach((t) => t.stop());

    try {
      video.srcObject = stream;
      await video.play();
      const { view, face, ready, finder } = await parts;
      if (over) return;
      const made = await view.HatView.start(canvas, ready);
      if (over) return made.destroy();
      hat = made;
      glass.current!.append(canvas);
      run(made, new face.Face(finder));
    } catch (e) {
      if (over) return;
      console.warn("The mirror could not start.", e);
      stop.current();
      setState("broken");
    }

    function run(view: HatView, face: Face) {
      let last = -1;
      let told: State = "waiting";
      const frame = () => {
        if (over) return;
        raf = requestAnimationFrame(frame);
        // The camera is slower than the screen, and is often asleep in a hidden page.
        if (video.currentTime === last || !video.videoWidth) return;
        last = video.currentTime;
        const { clientWidth: w, clientHeight: h } = glass.current!;
        const dots = Math.min(devicePixelRatio, Math.sqrt(1.6e6 / (w * h)));
        const size = [Math.round(w * dots), Math.round(h * dots)];
        if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
        const head = face.find(video);
        view.wear(video, head, face.light);
        const next = head ? "worn" : "looking";
        if (next !== told) setState((told = next));
      };
      raf = requestAnimationFrame(frame);
      canvas.addEventListener("webglcontextlost", () => {
        if (over) return;
        stop.current();
        setState("broken");
      });
      take.current = () => {
        const head = face.find(video);
        view.wear(video, head, face.light);
        canvas.toBlob(
          (blob) => {
            if (!blob || over) return;
            const file = new File([blob], "woolen-sauna-hat.jpg", { type: "image/jpeg" });
            stop.current();
            setPicture({ file, url: URL.createObjectURL(file) });
            setState("taken");
          },
          "image/jpeg",
          0.92,
        );
      };
    }
  };

  const close = () => {
    stop.current();
    forget();
    setState("closed");
  };

  const save = async () => {
    const { file, url } = picture!;
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] }))
      return navigator.share({ files: [file] }).catch(() => {});
    Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
  };

  // Leaving the page, or only putting the phone away, switches the camera off.
  useEffect(() => {
    const hidden = () => document.hidden && state !== "taken" && box.current?.close();
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [state]);
  useEffect(() => () => stop.current(), []);

  return (
    <div className={look.try}>
      <button type="button" className={look.open} aria-haspopup="dialog" onClick={start}>
        Try it on
      </button>
      <p>Uses your front camera. The picture never leaves your device.</p>

      <dialog ref={box} data-mirror className={s.mirror} aria-label="Try the hat on" onClose={close}>
        <div ref={glass} className={s.glass} data-state={state}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {picture && <img src={picture.url} alt="You, wearing the hat" />}
        </div>
        <p className={s.says} role="status">
          {SAYS[state]}
        </p>
        <div className={s.controls}>
          {state === "worn" && (
            <button type="button" className={s.take} aria-label="Take a picture" onClick={() => take.current()} />
          )}
          {state === "taken" && (
            <>
              <button type="button" className={`${site.button} ${s.light}`} onClick={save}>
                Save picture
              </button>
              <button type="button" className={`${site.button} ${s.clear}`} onClick={start}>
                Again
              </button>
              <button
                type="button"
                className={s.join}
                onClick={() => {
                  box.current!.close();
                  openJoinDialog();
                }}
              >
                Join the waitlist
              </button>
            </>
          )}
          {STUCK.includes(state) && state !== "missing" && (
            <button type="button" className={`${site.button} ${s.light}`} onClick={start}>
              Try again
            </button>
          )}
        </div>
        <button type="button" className={`${site.close} ${s.close}`} aria-label="Close" onClick={() => box.current!.close()} />
      </dialog>
    </div>
  );
}
