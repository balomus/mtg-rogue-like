---
name: check-screen
description: Check a screen or a flow of this game in a real browser - screenshots, clicks, page errors. Use before calling any UI change done, to reproduce a UI bug, or to check the live site.
---

# Check a screen

Use `scripts/browser.mjs`. Do not write another driver: add to that one if something is missing.

1. Use the dev server at `http://localhost:5173` if it answers. A second one will not start. Otherwise run `npm run dev` in the background.
2. Write a short script in the scratchpad that imports `open` from the repo's `scripts/browser.mjs` by its full `file:///` path:

```js
const page = await open();
try {
  await page.go("http://localhost:5173/?dev");
  await page.until(`!!document.querySelector(".characters button")`);
  await page.js(`document.querySelector(".characters button").click()`);
  await page.click("Skip to the map");
  await page.until(`!!document.querySelector(".place.open")`);
  await page.shot("<scratchpad>/map.png");
} finally {
  console.log("errors", page.errors);
  await page.close();
}
```

3. Read the screenshots. A script that passes does not show that the screen looks right.

- `?dev` adds buttons to win or lose a match and add coins. The live site has none.
- `?test=combat`, `?test=search` and `?test=hand` go straight to a match.
- `open({ phone: true })` is a Pixel 8a held upright, with `page.tap(selector)`, `page.hold(selector)` and `page.resize(width, height)`. Sideways is 863x360.
- `page.dialogs()` answers `confirm` and `prompt`, which otherwise block the page.
- Run anything that may take over a minute, such as playing whole games, with `run_in_background`, and keep working.
