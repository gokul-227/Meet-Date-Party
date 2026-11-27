# REA repair and verification — 2026-11-27

Two different installations existed: global CLI 6.10.1 and registered MCP 6.8.0. The global CLI rejected system Node 26.5.0. The registered installation is healthy under Node 24.22.3 and already serves this session.

Downloaded official Node 24.22.3 Darwin arm64 into ignored .data/tools and compared SHA-256 with nodejs.org SHASUMS256.txt: ff6e17d4874b76d272212b908cc020d6e815fba5a6c7eaaa06add725840307fd. scripts/rea invokes this runtime with the existing registered package. `scripts/rea doctor --client codex --json` returned healthy=true, node=true, registration:codex=true. Optional native engines are not required for web research.

Chrome's loopback HTTP /json/version returns 404. Its existing DevToolsActivePort supplies a browser WebSocket endpoint accepted by REA. No new profile, account sign-in, configuration rewrite or browser restart was needed.

Verified actual REA MCP calls:
- list_browser_targets, exact origin https://tinder.com: observed one authenticated page target. Evidence ev_de1b3f92faf78ee6dfa16fb5f98c8d199526f1aa52ede388c008ad3152d29be9.
- inspect_web_page, selected existing Tinder target, observation_ms=0, script sources/text/storage keys/fingerprints/body shapes disabled: succeeded. Evidence ev_81109152eb37577faa38667263ba8610537154588d19bda823fd4e496ed042ad.

Capture is attach-limited and policy-filtered; it does not establish backend behavior. Raw personal DOM, credentials and browser socket identifiers are not retained in project documentation.
