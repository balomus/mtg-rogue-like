// Icons for the keywords a creature has right now, from content/keyword-icons.json.
import content from "../../content/keyword-icons.json";

const icons = Object.entries(content.keywords);

/** The engine's keywords may carry a value, as in "Ward:2". Ones without an icon are left out. */
export const shownKeywords = (keywords: string[]) =>
  icons.filter(([name]) => keywords.some((k) => k.split(":")[0]!.toLowerCase() === name.toLowerCase()));

export function KeywordIcons({ keywords }: { keywords: ReturnType<typeof shownKeywords> }) {
  return keywords.map(([name, icon]) => (
    <svg key={name} viewBox={icon.viewBox} aria-label={name}>
      <path d={icon.path} />
    </svg>
  ));
}
