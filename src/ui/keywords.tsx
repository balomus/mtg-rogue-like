// Icons for the keywords a creature has right now, from content/keyword-icons.json.
import content from "../../content/keyword-icons.json";

const icons = Object.entries(content.keywords);

/** The engine's keywords may carry a value, as in "Ward:2". Ones without an icon are left out. */
export const shownKeywords = (keywords: string[]) =>
  icons.filter(([name]) => keywords.some((k) => plain(k.split(":")[0]!) === plain(name)));

/** Counters may be named without the space, as in "FIRSTSTRIKE". */
const plain = (name: string) => name.toLowerCase().replace(/[ _]/g, "");

export function KeywordIcons({ keywords }: { keywords: ReturnType<typeof shownKeywords> }) {
  return keywords.map(([name, icon]) => (
    <svg key={name} viewBox={icon.viewBox} aria-label={name}>
      <path d={icon.path} />
    </svg>
  ));
}
