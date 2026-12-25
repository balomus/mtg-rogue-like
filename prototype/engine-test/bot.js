// Throwaway. Answers every prompt for the "human" seat so that whole games play
// themselves, and records how long the engine takes between our answers.
// Used by both the Node runner and the test page.

/** Small seeded random generator (mulberry32), so a test deck can be rebuilt. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
}

const BASICS = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest" };

/** A rough 40-card two-color deck from one set: 23 spells and 17 basic lands. */
export function buildDeck(pools, code, rng) {
  const colors = [..."WUBRG"].sort(() => rng() - 0.5).slice(0, 2);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const names = [];
  for (let i = 0; i < 23; i++) {
    const pool = pools[code][colors[i % 2]];
    names.push(pick(i < 15 ? pool.creature : pool.other));
  }
  const cards = names.map((name) => ({ identity: { name: name.split(" // ")[0] }, count: 1 }));
  cards.push({ identity: { name: BASICS[colors[0]] }, count: 9 });
  cards.push({ identity: { name: BASICS[colors[1]] }, count: 8 });
  return { name: `${code} ${colors.join("")}`, cards };
}

export function createBot() {
  let view = null;
  let answeredAt = null;
  let lastMessageAt = null;
  let tried = new Map();
  let turnKey = "";
  let lastPayment = "";
  const seen = {};
  const stats = {
    prompts: {},
    errors: [],
    waits: [], // ms from our answer to the next prompt
    gaps: [], // ms of silence between engine messages while we were not deciding
    states: 0,
    largestStateBytes: 0,
    turns: 0,
    winner: null,
    life: {},
    over: false,
    unsupported: [],
    paymentsCancelled: 0,
    spellsOnBoard: {},
  };

  function gap() {
    const now = performance.now();
    if (lastMessageAt !== null) stats.gaps.push(now - lastMessageAt);
    lastMessageAt = now;
  }

  const cards = () => {
    const map = new Map();
    for (const zone of view?.zones ?? []) for (const card of zone.cards) map.set(card.id, card);
    return map;
  };
  const me = () => view?.players.find((p) => p.isHuman)?.id;

  function onState(state) {
    gap();
    view = state.gameView;
    stats.states++;
    stats.largestStateBytes = Math.max(stats.largestStateBytes, JSON.stringify(state).length);
    stats.turns = Math.max(stats.turns, view.turn);
    for (const p of view.players) stats.life[p.name] = p.life;
    for (const zone of view.zones) {
      // Proof that both sides really cast things: nonland cards they got onto the table.
      if (zone.zone === "battlefield") {
        for (const card of zone.cards) {
          if (!card.types || card.types.includes("Land")) continue;
          const who = card.controllerId === me() ? "bot" : "ai";
          (seen[who] ??= new Set()).add(card.id);
          stats.spellsOnBoard[who] = seen[who].size;
        }
      }
      for (const card of zone.cards) {
        if (/not supported by Forge/i.test(card.text ?? "") && !stats.unsupported.includes(card.identity.name)) {
          stats.unsupported.push(card.identity.name);
        }
      }
    }
    if (view.gameOver) finish(view.winnerId);
  }

  function finish(winnerId) {
    if (stats.over) return;
    stats.over = true;
    stats.winner = view?.players.find((p) => p.id === winnerId)?.name ?? winnerId;
  }

  function chooseAction(input) {
    const key = `${view.turn}:${view.step}`;
    if (key !== turnKey) {
      turnKey = key;
      tried = new Map();
    }
    const known = cards();
    const casts = input.actions.filter((a) => a.type === "cast" && (tried.get(a.id) ?? 0) < 2);
    const isLand = (a) => known.get(a.cardId)?.types?.includes("Land");
    const best =
      casts.find(isLand) ??
      casts.sort((a, b) => (known.get(b.cardId)?.cmc ?? 0) - (known.get(a.cardId)?.cmc ?? 0))[0];
    if (!best) return { type: "pass", exhaustStack: false };
    tried.set(best.id, (tried.get(best.id) ?? 0) + 1);
    return { type: "act", actionId: best.id };
  }

  function outputFor(input) {
    switch (input.type) {
      case "mulligan":
        return { type: "mulliganDecision", keep: true };
      case "mulliganPutBack":
        return { type: "mulliganPutBackDecision", cardIds: input.handCardIds.slice(0, input.count) };
      case "chooseAction":
        return chooseAction(input);
      case "payManaCost": {
        // Auto-pay taps the lands, then the engine asks again to confirm.
        if (input.canConfirmFromPool) {
          lastPayment = "";
          return { type: "pay", auto: false };
        }
        const key = `${input.cardId}:${view.turn}:${view.step}:${input.manaCost}`;
        const stuck = key === lastPayment;
        lastPayment = key;
        if (stuck) stats.paymentsCancelled++;
        return stuck ? { type: "cancel" } : { type: "pay", auto: true };
      }
      case "chooseAttackers": {
        const player = input.attackTargets.find((t) => t.kind === "player") ?? input.attackTargets[0];
        const assignments = input.attackers.map((a) => ({
          attackerId: a.attackerId,
          targetId: a.validTargetIds.includes(player?.id) ? player.id : a.validTargetIds[0],
        }));
        return { type: "declareAttackers", assignments };
      }
      case "chooseBlockers": {
        // One blocker each while they last; no blocks after the engine rejects a set.
        const used = new Set();
        const assignments = [];
        if (!input.error) {
          for (const attacker of input.attackers) {
            const need = Math.max(1, attacker.minBlockers);
            const free = attacker.validBlockerIds.filter((id) => !used.has(id)).slice(0, need);
            if (free.length < need) continue;
            for (const blockerId of free) {
              used.add(blockerId);
              assignments.push({ blockerId, attackerId: attacker.attackerId });
            }
          }
        }
        return { type: "declareBlockers", assignments };
      }
      case "chooseBoardTargets": {
        const mine = me();
        const known = cards();
        const isMine = (t) => (t.kind === "player" ? t.id === mine : known.get(t.id)?.controllerId === mine);
        const sorted = [...input.candidates].sort((a, b) =>
          input.hostile ? isMine(a) - isMine(b) : isMine(b) - isMine(a),
        );
        const count = Math.min(sorted.length, Math.max(input.minTargets, Math.min(1, input.maxTargets)));
        return { type: "boardTargets", chosen: sorted.slice(0, count) };
      }
      case "chooseBoolean":
        return { type: "decision", value: false };
      case "chooseCards": {
        const count = Math.min(input.cards.length, Math.max(input.min, Math.min(1, input.max)));
        return { type: "chooseCardsDecision", chosenCardIds: input.cards.slice(0, count).map((c) => c.id) };
      }
      case "chooseFromSelection": {
        const chosen = [];
        let total = 0;
        const wanted = Math.max(input.minTotal, Math.min(1, input.maxTotal));
        for (let i = 0; i < input.options.length && total < wanted; i++) {
          do {
            chosen.push(i);
            total += input.options[i].weight || 1;
          } while (input.options[i].canRepeat && total < wanted);
        }
        return { type: "selectionDecision", chosenIndices: chosen };
      }
      case "chooseColor": {
        const chosenColors = {};
        for (let i = 0; i < input.amount; i++) {
          const color = input.validColors[input.repeatAllowed ? 0 : i];
          chosenColors[color] = (chosenColors[color] ?? 0) + 1;
        }
        return { type: "colorDecision", chosenColors };
      }
      case "chooseNumber":
        return { type: "numberDecision", chosenNumber: input.max > input.min ? input.min + 1 : input.min };
      case "chooseDamageAssignmentOrder":
        return { type: "damageAssignmentOrderDecision", orderedBlockerIds: input.blockerIds };
      case "chooseCombatDamageAssignment": {
        const assignments = input.blockerIds.map((assigneeId, i) => ({
          assigneeId,
          damage: i === 0 ? input.totalDamage : 0,
        }));
        return { type: "combatDamageAssignmentDecision", assignments };
      }
      case "reorder":
        return { type: "reorderDecision", orderedIds: input.items.map((i) => i.id) };
      case "scry":
        return {
          type: "scryDecision",
          zoneCardIds: input.zones.map((_, i) => (i === 0 ? input.cards.map((c) => c.id) : [])),
        };
      case "chooseStartingPlayer":
        return { type: "chooseStartingPlayerDecision", playerId: me() ?? input.decidingPlayerId };
      case "revealCards":
        return { type: "revealCardsAcknowledged" };
      case "diceRolled":
        return { type: "diceRolledAcknowledged" };
      default:
        throw new Error(`No answer for prompt type ${input.type}`);
    }
  }

  /** Returns the response to send, or null when the prompt needs none. */
  function onPrompt(prompt) {
    const input = prompt.input ?? prompt;
    // 0.3.0 can deliver the previous game's "game over" at the start of the next one.
    if (input.type === "gameOver" && !view) return null;
    gap();
    stats.prompts[input.type] = (stats.prompts[input.type] ?? 0) + 1;
    if (answeredAt !== null) stats.waits.push(performance.now() - answeredAt);
    if (input.type === "gameOver") {
      finish(view?.winnerId);
      return null;
    }
    return { type: input.type, output: outputFor(input) };
  }

  function answered() {
    answeredAt = performance.now();
    lastMessageAt = answeredAt;
  }

  return { stats, onState, onPrompt, answered, onError: (e) => stats.errors.push(e.message ?? String(e)) };
}

export function summarize(values) {
  if (!values.length) return { count: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);
  return { count: sorted.length, median: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
}

/**
 * Plays games one after another. With reuse, one engine serves them all, the way
 * a run would between matches. 0.2.0 cannot do that: it loads card scripts for
 * the first game's decks only, and later games get blank placeholder cards.
 */
export async function createRunner(createForgeEngine, { reuse = true, cards = null } = {}) {
  let game = null;
  let engine = null;
  const boot = async () => {
    const created = performance.now();
    engine = await createForgeEngine({
      onState: (state) => game?.onState(state),
      onPrompt: (prompt) => game?.onPrompt(prompt),
      onError: (error) => game?.onError(error),
      onEvent: (event, payload) => game?.onEvent(event, payload),
    });
    return Math.round(performance.now() - created);
  };
  const initMs = await boot();
  let games = 0;

  async function play({ deck, opponent, timeoutMs = 600000 }) {
    if (!reuse && games++ > 0) {
      engine.dispose();
      await boot();
    }
    const bot = createBot();
    const started = performance.now();
    let done;
    const finished = new Promise((resolve) => (done = resolve));
    let firstPromptMs = null;
    let promptCount = 0;
    let outcome = "completed";
    const logTail = [];
    const fail = (reason) => {
      outcome = reason;
      done();
    };

    game = {
      onState(state) {
        bot.onState(state);
      },
      onPrompt(prompt) {
        if (prompt.input?.type !== "gameOver") firstPromptMs ??= Math.round(performance.now() - started);
        if (++promptCount > 5000) return fail("stopped: too many prompts");
        try {
          const response = bot.onPrompt(prompt);
          if (!response) return;
          bot.answered();
          engine.respond(prompt.promptId ?? prompt.id, response);
        } catch (e) {
          fail(`bot error: ${e.message}`);
        }
      },
      onError(error) {
        bot.onError(error);
        if (bot.stats.errors.length > 20) fail("stopped: too many errors");
      },
      onEvent(event, payload) {
        if (event === "forge:log") {
          logTail.push(`${payload.level}: ${payload.text}`);
          if (logTail.length > 60) logTail.shift();
        }
        if (event === "game:over") done();
        if (event === "game:forced_end") fail(`engine crashed: ${payload.message}`);
      },
    };

    const timer = setTimeout(() => fail("stopped: timed out"), timeoutMs);
    try {
      // forgeAi: 0.3.0 gives the opponent a much simpler bot without it.
      // Raced, because a worker that has died never answers startGame.
      await Promise.race([
        engine.startGame({ deck, opponentDecks: [opponent], forgeAi: true, cards: cards?.select([deck, opponent]) }).then(() => finished),
        finished,
      ]);
    } catch (e) {
      outcome = `failed to start: ${e.message}`;
    } finally {
      clearTimeout(timer);
      game = null;
    }

    const { waits, gaps, ...rest } = bot.stats;
    return {
      waits,
      result: {
        ...rest,
        decks: [deck.name, opponent.name],
        outcome,
        firstPromptMs,
        totalMs: Math.round(performance.now() - started),
        wait: summarize(waits),
        gap: summarize(gaps),
        logTail: outcome === "completed" ? [] : logTail,
      },
    };
  }

  return { initMs, play, dispose: () => engine.dispose() };
}

/** Sets the given engine build can play; 0.2.0 predates the two newest. */
export function playableSets(pools, version) {
  return Object.keys(pools).filter((code) => version !== "0.2.0" || !["fra", "trk"].includes(code));
}
