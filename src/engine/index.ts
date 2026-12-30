// The adapter's public face. Nothing outside this folder imports forge-wasm.
export { createCardIndex, type CardIndex } from "./cards";
export { runMatch, type Deck, type MatchOptions, type MatchPlayer, type MatchResult, type MatchRecord } from "./match";
// Prompts and board state are passed through as the engine sends them.
export type { GameViewDto, Prompt, PromptOutput, ProtocolError } from "@manabrew/protocol";
