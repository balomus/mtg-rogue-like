// When to stop and ask the player, and when to pass for them. Modelled on MTG Arena.
import type { GameViewDto, Prompt } from "@manabrew/protocol";

export interface Settings {
  /** Stop everywhere. */
  fullControl: boolean;
  /** The turn the player asked to end. */
  endTurn?: number;
}

export interface Pace {
  stop: boolean;
  /** The opponent's spell or ability the player is being asked about. */
  respondTo?: string;
}

type ActionInput = Extract<Prompt["input"], { type: "chooseAction" }>;

export function createPacer() {
  /** Stack entries in the order they appeared, so the newest is known. */
  const arrived = new Map<string, number>();

  /** Call for every board the engine sends. */
  function see(view: GameViewDto) {
    for (const entry of view.stack) if (!arrived.has(entry.id)) arrived.set(entry.id, arrived.size);
  }

  function pace(input: ActionInput, view: GameViewDto, settings: Settings): Pace {
    see(view);
    const me = view.players.find((p) => p.isHuman)!.id;
    const newest = [...view.stack].sort((a, b) => arrived.get(b.id)! - arrived.get(a.id)!)[0];
    const theirs = newest !== undefined && newest.controllerId !== me;
    const ask: Pace = { stop: true, respondTo: theirs ? newest.id : undefined };
    if (settings.fullControl) return ask;

    const pass: Pace = { stop: false };
    const mine = view.activePlayerId === me;
    // Their blocks are laid out before damage, even with nothing to respond with.
    if (mine && !newest && view.step === "combatDeclareBlockers" && view.combatAssignments.length && settings.endTurn !== view.turn) return ask;
    const real = input.actions.some((a) => a.type === "cast" || (a.type === "activateAbility" && !a.isManaAbility));
    if (!real) return pass;
    if (newest) return theirs ? ask : pass;
    if (settings.endTurn === view.turn) return pass;

    const stop =
      view.step === "combatDeclareAttackers" ||
      view.step === "combatDeclareBlockers" ||
      view.step === "combatFirstStrikeDamage" ||
      (mine ? view.step === "main1" || view.step === "main2" : view.step === "endOfTurn");
    return stop ? ask : pass;
  }

  return { see, pace };
}
