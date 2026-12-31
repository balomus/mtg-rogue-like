// What is known about the opponent's deck before the match.
import type { Entry } from "../run/deck";
import { CURVE_TOP, summarize } from "../run/summary";

export function Scouting({ deck }: { deck: Entry[] }) {
  const { colors, creatures, others, curve } = summarize(deck);
  const most = Math.max(1, ...curve);
  return (
    <div className="scouting">
      <p>
        {colors.join(", ") || "Colorless"} · {creatures} creatures, {others} other spells
      </p>
      <div className="curve" role="img" aria-label={`Spells by mana value: ${curve.map((n, mv) => `${n} at ${mv}`).join(", ")}`}>
        {curve.map((n, mv) => (
          <div key={mv} title={`${n} spells of mana value ${mv}${mv === CURVE_TOP ? " or more" : ""}`}>
            <span>{n || ""}</span>
            <i style={{ height: `${(n / most) * 3}em` }} />
            <b>
              {mv}
              {mv === CURVE_TOP && "+"}
            </b>
          </div>
        ))}
      </div>
    </div>
  );
}
