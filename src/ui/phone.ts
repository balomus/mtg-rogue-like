import { useSyncExternalStore } from "react";

/** A window too narrow for the desktop match screen, or a touch screen too short for it. */
const SMALL = "(max-width: 600px), (max-height: 500px) and (pointer: coarse)";

/** How a phone is being held, or nothing on a larger screen. */
export type Phone = "upright" | "sideways" | undefined;

const read = (): Phone => (!matchMedia(SMALL).matches ? undefined : innerWidth > innerHeight ? "sideways" : "upright");

function watch(changed: () => void) {
  addEventListener("resize", changed);
  return () => removeEventListener("resize", changed);
}

export const usePhone = () => useSyncExternalStore(watch, read);
