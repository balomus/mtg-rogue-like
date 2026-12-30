// What each kind of counter is called and coloured, from content/counters.json.
import content from "../../content/counters.json";

/** A kind that is not listed, such as a keyword counter, goes by its own name. */
export function counterKind(kind: string): { name: string; color: string; icon?: string } {
  // The engine's spelling varies, as in "Shield" for SHIELD.
  const listed = content.counters as Record<string, { name: string; color: string; icon?: string }>;
  return listed[kind] ?? listed[kind.toUpperCase().replace(/[^A-Z0-9]/g, "")] ?? { name: kind.toLowerCase(), color: content.other };
}

/** Such as "3 charge counters". */
export const counterWords = (kind: string, count: number) => `${count} ${counterKind(kind).name} counter${count === 1 ? "" : "s"}`;

/** Black or white, whichever reads better on the colour. */
export function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return 0.299 * r! + 0.587 * g! + 0.114 * b! > 140 ? "#000" : "#fff";
}
