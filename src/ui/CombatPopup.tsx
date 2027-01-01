// Combat laid out over the board: each attacker in a column of its own, joined by lines to what blocks it.
import type { CardDto } from "@manabrew/protocol";
import type { CSSProperties, ReactNode } from "react";
import { Card } from "./Card";
import { through } from "./forecast";

interface Props {
  title: ReactNode;
  attackers: CardDto[];
  blockersOf(attackerId: string): CardDto[];
  /** Attackers that were blocked, whether or not their blockers are still there. */
  blocked: ReadonlySet<string>;
  /** The player has something they could cast or use before damage. */
  canRespond: boolean;
  /** The player's creatures that could block and have not been told to. */
  waiting: CardDto[];
  /** The player is the one attacking. Their own cards are always at the bottom. */
  mine: boolean;
  /** Whom an attacker is after, when it is not the defending player. */
  aimedAt(attacker: CardDto): string | undefined;
  defender: { name: string; life: number };
  click(id: string): (() => void) | undefined;
  selected: Set<string>;
  badges: Map<string, string>;
  help?: ReactNode;
  action?: ReactNode;
  onHide(): void;
}

export function CombatPopup({ title, attackers, blockersOf, blocked, canRespond, waiting, mine, aimedAt, defender, click, selected, badges, help, action, onHide }: Props) {
  const card = (c: CardDto, badge?: string) => <Card key={c.id} card={c} onClick={click(c.id)} selected={selected.has(c.id)} badge={badge} />;
  const columns = attackers.map((attacker) => {
    const blockers = blockersOf(attacker.id);
    const aim = aimedAt(attacker);
    const stopped = blockers.length > 0 || blocked.has(attacker.id);
    return { attacker, blockers, stopped, aim, damage: through(attacker, blockers, stopped) };
  });
  // Blocked attackers first, and those getting through set apart.
  columns.sort((a, b) => Number(!a.stopped) - Number(!b.stopped));
  // Infect gives poison, so it costs no life.
  const taken = columns.reduce((sum, c) => sum + (c.aim || c.attacker.keywords.includes("Infect") ? 0 : c.damage), 0);
  const life = (
    <p className="combat-life">
      {defender.name} {defender.life}
      {taken > 0 && <b> → {defender.life - taken}</b>}
    </p>
  );
  // As many card widths as the widest layout needs.
  const across = Math.max(waiting.length, columns.reduce((sum, c) => sum + Math.max(1, c.blockers.length), 0));
  return (
    <div className="combat" style={{ "--across": across, "--down": waiting.length ? 3 : 2 } as CSSProperties} role="dialog" aria-label="Combat">
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={onHide}>
          {canRespond ? "Hide to respond" : "Hide to see the board"}
        </button>
      </header>
      {!mine && help}
      {canRespond && <p>You can still respond: hide this to cast or use an ability.</p>}
      {mine && life}
      <div className={`combat-columns ${mine ? "mine" : "theirs"}`}>
        {columns.map(({ attacker, blockers, stopped, aim, damage }) => (
          <div key={attacker.id} className={`combat-column ${blockers.length ? "blocked" : stopped ? "spent" : "open"}`}>
            <div className="attacker">
              {card(attacker, badges.get(attacker.id))}
              {(damage > 0 || aim || !stopped) && (
                <b className="hit">
                  {damage} damage{aim && ` to ${aim}`}
                </b>
              )}
            </div>
            <div className="blockers">
              {blockers.map((b) => (
                <div key={b.id}>{card(b)}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {waiting.length > 0 && <div className="combat-waiting">{waiting.map((c) => card(c))}</div>}
      {!mine && life}
      {action && <div className="confirm">{action}</div>}
    </div>
  );
}
