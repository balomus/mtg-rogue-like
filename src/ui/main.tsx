import { createRoot } from "react-dom/client";
import testDecks from "../../content/test-decks.json";
import { App } from "./App";
import { Report } from "./Report";
import { Run } from "./Run";
import { startMatch, type Decks } from "./store";
import "./style.css";

/** `?test=name` in the address plays decks built to show one thing, from content/test-decks.json. */
const test = new URLSearchParams(location.search).get("test");
const decks = test ? (testDecks as Record<string, Decks>)[test] : undefined;

createRoot(document.getElementById("root")!).render(
  <>
    {decks ? <App onAgain={() => void startMatch(decks)} /> : <Run />}
    <Report />
  </>,
);
if (decks) void startMatch(decks);
