# Research notes

Research used the user's already-authenticated Chrome session with read-only navigation. The existing profile/editor/discovery UI, Messages empty state and Safety Toolkit were inspected through Chrome DevTools. REA initially failed HTTP discovery, then succeeded through Chrome's existing browser WebSocket; see [repair evidence](RESEARCH/rea-repair.md).

No likes, passes, enhanced interest, messages, purchases, profile saves, unmatches or account actions were executed on Tinder. No cookies, passwords, session tokens, private API payloads or proprietary source were extracted. Personal profile screenshots are not retained.

[Product map](RESEARCH/tinder-product-map.md), [navigation](RESEARCH/tinder-navigation-map.md), [features](RESEARCH/tinder-feature-inventory.md), [screens](RESEARCH/tinder-screen-inventory.md), [flows](RESEARCH/tinder-interaction-flows.md), [visual observations](RESEARCH/tinder-design-observations.md), [functional specification](RESEARCH/tinder-functional-specification.md), [unknowns](RESEARCH/tinder-unknowns.md) and [evidence](RESEARCH/tinder-research-evidence.md) distinguish observed UI from independent engineering requirements.

Official development references inspected: [GitHub Replica](https://github.com/github/replica), its repository setup guide and minimal starter/Vite configuration; [REA](https://github.com/morluto/rea) and [REA setup](https://rea.tools/). Replica supplies a prototyping workflow, not a matchmaking backend. Pairly adapts its minimal React/Vite approach with MIT attribution under `vendor/`; optional Copilot canvas/Hub is not configured in this Codex session.

Unknowns include Tinder's ranking, private backend, rate limits, actual billing lifecycle, populated chat behavior, mobile measurements and match transition implementation. Pairly makes independent choices rather than presenting these unknowns as discoveries.
