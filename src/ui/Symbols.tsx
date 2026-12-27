// Draws the codes in the engine's text, such as {T} or {W/U}, with the Mana font's symbols.
import "mana-font/css/mana.css";

/** The font's name for a code: "{W/U}" is "wu". */
const symbol = (code: string) => {
  const name = code.toLowerCase().replaceAll("/", "");
  return name === "t" ? "tap" : name === "q" ? "untap" : name;
};

export function Symbols({ text }: { text: string }) {
  // Splitting on a captured pattern puts the codes at the odd places.
  return text.split(/\{([^{}\s]{1,5})\}/).map((part, i) =>
    i % 2 ? <i key={i} className={`ms ms-cost ms-${symbol(part)}`} role="img" aria-label={`{${part}}`} /> : part,
  );
}
