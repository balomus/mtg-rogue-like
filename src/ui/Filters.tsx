// The filters over a collection of cards: by colour, by type and by words.
import { useState } from "react";
import { isLand } from "../run/deck";
import { TYPES, typeOf } from "../run/group";
import type { SetCard } from "../run/packs";

const COLORS = [["W", "White"], ["U", "Blue"], ["B", "Black"], ["R", "Red"], ["G", "Green"], ["C", "Colorless"]] as const;

/** The controls, whether they let a card through, and how many of them are in use. */
export function useFilters() {
  const [colors, setColors] = useState<string[]>([]);
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");

  /** Any of the colors picked, and the type, and the words. */
  const shown = (card: SetCard) =>
    (!colors.length || colors.some((color) => (color === "C" ? !card.colors && !isLand(card) : card.colors.includes(color)))) &&
    (!type || typeOf(card) === type) &&
    `${card.name} ${card.type}`.toLowerCase().includes(search.trim().toLowerCase());

  const filters = (
    <>
      {COLORS.map(([code, name]) => (
        <button key={code} type="button" aria-pressed={colors.includes(code)} onClick={() => setColors(colors.includes(code) ? colors.filter((c) => c !== code) : [...colors, code])}>
          {name}
        </button>
      ))}
      <select aria-label="Card type" value={type} onChange={(event) => setType(event.target.value)}>
        <option value="">All types</option>
        {TYPES.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <input type="search" placeholder="Search name or type" value={search} onChange={(event) => setSearch(event.target.value)} />
    </>
  );

  return { filters, shown, filtering: colors.length + (type ? 1 : 0) + (search.trim() ? 1 : 0) };
}
