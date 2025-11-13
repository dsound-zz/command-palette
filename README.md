# 12 — Command Palette With Superpowers

This module explores how to ship a production-ready command palette that can anchor any modern product’s navigation, search, and productivity flows. It’s inspired by the command centers you see in high-performing SaaS apps — the kind of component you can proudly point to in a portfolio or pull into a real product without flinching.

## Highlights

- **Hotkey-first ergonomics** — global `⌘/Ctrl + K` toggle with graceful fallbacks and focus trapping.
- **Fuzzy filtering + scoring** — multi-field token matching with pin/recent boosts and deterministic ordering.
- **AI-style streaming** — asynchronous suggestions hydrate as you type, with loading, empty, and create states.
- **Stateful insights** — recents persisted in `localStorage`, pinned actions, command metadata, and custom footer telemetry.
- **Composable API** — theming via CSS variables, `onQueryChange`, async hooks, and an ergonomic `useCommandPalette` helper.

## Files

- `Child.tsx` — the reusable `CommandPalette` component with hotkey wiring, scoring, accessibility, and UI primitives.
- `Parent.tsx` — a showcase page that demonstrates integration, AI suggestions, telemetry, and theming controls.
- `styles.module.css` — shared styles for the component, parent view, and all supporting visual treatments.

## Usage

```tsx
import { CommandPalette, useCommandPalette } from "./Child";

const { isOpen, setOpen, open } = useCommandPalette();

return (
  <>
    <button onClick={open}>Launch Command Center</button>
    <CommandPalette
      commands={commands}
      isOpen={isOpen}
      onOpenChange={setOpen}
      hotkey="meta+k"
      accentColor="hsl(265, 80%, 60%)"
      onQueryChange={handleQueryChange}
      recentStorageKey="your-app-command-palette"
      pinnedCommandIds={["nav-dashboard", "workflow-escalate"]}
      renderFooter={<Footer />}
      allowCreate
      createLabel={(query) => `Create flow “${query}”`}
      onCreate={handleCreate}
    />
  </>
);
```

## Implementation Notes

- **Scoring** — the palette scores matches across `label`, `subtitle`, `tags`, and `keywords` to produce a weighted relevance score. Pinned and recent commands get additional boosts when the query is empty.
- **Highlighting** — matched tokens are wrapped in accessible `<mark>` elements with subtle styling.
- **Hotkeys** — hotkey detection respects platform differences (Meta vs Ctrl) and ignores text inputs by default.
- **Focus management** — focus is trapped inside the modal while open, with arrow-key navigation and ARIA roles for screen readers.
- **Create mode** — optional “create on the fly” row allows consumers to provide custom builders for commands that don’t exist yet.

## Extending

- Plug in remote search by debouncing `onQueryChange` and replacing the `commands` array as results return.
- Swap the footer for product-specific hints or user presence indicators.
- Use the exported helpers: `useCommandPalette` for state, `attachHotkeyHelper()` for describing shortcuts, and `getCommandById()` for retrieving command metadata.

## Developer Experience

1. `npm install && npm run dev` from the repo root (`component-study/`).
2. Navigate to `http://localhost:5173/12-command-palette`.
3. Smash `⌘/Ctrl + K` or use the “Launch Command Center” button.
4. Type a few letters, watch AI suggestions hydrate, and hit enter to see telemetry update.

This isn’t just a tutorial snippet — it’s a cinematic, battle-ready component you can drop into any modern product or show off on GitHub with pride. Enjoy. 🎛️

# command-palette
