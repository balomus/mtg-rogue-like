// A simple player that answers every prompt, so a real game can play itself.
// Play lands, cast the dearest spell, attack with everything, block one for one.
import type { GameViewDto, MatchPlayer, Prompt, PromptOutput } from "../src/engine";

export function createBot(): MatchPlayer {
  let tried = new Map<string, number>();
  let turnKey = "";
  let lastPayment = "";

  function decide({ input }: Prompt, view: GameViewDto): PromptOutput {
    const me = view.players.find((p) => p.isHuman)!.id;
    const cards = new Map(
      view.zones.flatMap((zone) => zone.cards.flatMap((c) => (c.visibility === "visible" ? [[c.id, c] as const] : []))),
    );
    switch (input.type) {
      case "mulligan":
        return { type: input.type, output: { type: "mulliganDecision", keep: true } };
      case "mulliganPutBack":
        return { type: input.type, output: { type: "mulliganPutBackDecision", cardIds: input.handCardIds.slice(0, input.count) } };
      case "chooseAction": {
        const key = `${view.turn}:${view.step}`;
        if (key !== turnKey) {
          turnKey = key;
          tried = new Map();
        }
        const casts = input.actions.filter((a) => a.type === "cast" && (tried.get(a.id) ?? 0) < 2);
        const best =
          casts.find((a) => a.type === "cast" && cards.get(a.cardId)?.types?.includes("Land")) ??
          casts.sort((a, b) => cmc(b) - cmc(a))[0];
        if (!best) return { type: input.type, output: { type: "pass", exhaustStack: false } };
        tried.set(best.id, (tried.get(best.id) ?? 0) + 1);
        return { type: input.type, output: { type: "act", actionId: best.id } };

        function cmc(a: (typeof casts)[number]) {
          return a.type === "cast" ? (cards.get(a.cardId)?.cmc ?? 0) : 0;
        }
      }
      case "payManaCost": {
        // Auto-pay taps the lands, then the engine asks again to confirm.
        if (input.canConfirmFromPool) {
          lastPayment = "";
          return { type: input.type, output: { type: "pay", auto: false } };
        }
        const key = `${input.cardId}:${view.turn}:${view.step}:${input.manaCost}`;
        const stuck = key === lastPayment;
        lastPayment = key;
        return { type: input.type, output: stuck ? { type: "cancel" } : { type: "pay", auto: true } };
      }
      case "chooseAttackers": {
        const player = input.attackTargets.find((t) => t.kind === "player") ?? input.attackTargets[0];
        const assignments = input.attackers.map((a) => ({
          attackerId: a.attackerId,
          targetId: player && a.validTargetIds.includes(player.id) ? player.id : a.validTargetIds[0]!,
        }));
        return { type: input.type, output: { type: "declareAttackers", assignments } };
      }
      case "chooseBlockers": {
        // No blocks after the engine rejects a set.
        const used = new Set<string>();
        const assignments: { blockerId: string; attackerId: string }[] = [];
        for (const attacker of input.error ? [] : input.attackers) {
          const need = Math.max(1, attacker.minBlockers);
          const free = attacker.validBlockerIds.filter((id) => !used.has(id)).slice(0, need);
          if (free.length < need) continue;
          for (const blockerId of free) {
            used.add(blockerId);
            assignments.push({ blockerId, attackerId: attacker.attackerId });
          }
        }
        return { type: input.type, output: { type: "declareBlockers", assignments } };
      }
      case "chooseBoardTargets": {
        const isMine = (t: (typeof input.candidates)[number]) =>
          Number(t.kind === "player" ? t.id === me : cards.get(t.id)?.controllerId === me);
        const sorted = [...input.candidates].sort((a, b) => (input.hostile ? isMine(a) - isMine(b) : isMine(b) - isMine(a)));
        const count = Math.min(sorted.length, Math.max(input.minTargets, Math.min(1, input.maxTargets)));
        return { type: input.type, output: { type: "boardTargets", chosen: sorted.slice(0, count) } };
      }
      case "chooseBoolean":
        return { type: input.type, output: { type: "decision", value: false } };
      case "chooseCards": {
        const count = Math.min(input.cards.length, Math.max(input.min, Math.min(1, input.max)));
        return { type: input.type, output: { type: "chooseCardsDecision", chosenCardIds: input.cards.slice(0, count).map((c) => c.id) } };
      }
      case "chooseFromSelection": {
        const chosenIndices: number[] = [];
        let total = 0;
        const wanted = Math.max(input.minTotal, Math.min(1, input.maxTotal));
        for (const [i, option] of input.options.entries()) {
          if (total >= wanted) break;
          do {
            chosenIndices.push(i);
            total += option.weight || 1;
          } while (option.canRepeat && total < wanted);
        }
        return { type: input.type, output: { type: "selectionDecision", chosenIndices } };
      }
      case "chooseColor": {
        const chosenColors: Record<string, number> = {};
        for (let i = 0; i < input.amount; i++) {
          const color = input.validColors[input.repeatAllowed ? 0 : i]!;
          chosenColors[color] = (chosenColors[color] ?? 0) + 1;
        }
        return { type: input.type, output: { type: "colorDecision", chosenColors } };
      }
      case "chooseNumber":
        return { type: input.type, output: { type: "numberDecision", chosenNumber: input.max > input.min ? input.min + 1 : input.min } };
      case "chooseDamageAssignmentOrder":
        return { type: input.type, output: { type: "damageAssignmentOrderDecision", orderedBlockerIds: input.blockerIds } };
      case "chooseCombatDamageAssignment": {
        const assignments = input.blockerIds.map((assigneeId, i) => ({ assigneeId, damage: i === 0 ? input.totalDamage : 0 }));
        return { type: input.type, output: { type: "combatDamageAssignmentDecision", assignments } };
      }
      case "reorder":
        return { type: input.type, output: { type: "reorderDecision", orderedIds: input.items.map((i) => i.id) } };
      case "scry":
        return {
          type: input.type,
          output: { type: "scryDecision", zoneCardIds: input.zones.map((_, i) => (i === 0 ? input.cards.map((c) => c.id) : [])) },
        };
      case "chooseStartingPlayer":
        return { type: input.type, output: { type: "chooseStartingPlayerDecision", playerId: me } };
      case "revealCards":
        return { type: input.type, output: { type: "revealCardsAcknowledged" } };
      case "diceRolled":
        return { type: input.type, output: { type: "diceRolledAcknowledged" } };
      default:
        throw new Error(`No answer for prompt type ${input.type}`);
    }
  }

  return { decide };
}
