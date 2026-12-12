# Project guidance

## Working agreements

- Keep `README.md` minimal and clean, focused on the project objective and structure.
- Keep useful project knowledge, decisions, and development guidance in this file.
- Ask the user before committing or pushing. Do not commit or push without their approval.
- Follow SOLID principles, using abstractions where they clarify responsibilities
  rather than adding speculative complexity.
- Every concrete game example supplied by the user belongs in
  `game_rules/user-examples.test.js`: record the starting position (FEN), both
  submitted moves, and the expected outcome or selection rejection. Preserve
  these scenarios when rules change. Update expectations explicitly when a new
  user rule intentionally supersedes an old result; do not remove an example
  just to make a failing test pass.

## Objective and sequence

- Build the rules and UI for a custom chess variant with simultaneous turns.
- The first playable goal is player-versus-player over two different laptops.
- Afterwards, build a bot that plays the variant and explore optimizing it.

## Three main modules

- `game_rules/`: Own game state, move validation, and simultaneous-turn resolution.
  Keep the rules independent of the UI, networking, and bot implementation.
- `ui/`: Own the player interface and network-play integration. Keep rendering,
  player input, and transport responsibilities separate within this module.
  Use the shared rules implementation instead of duplicating game logic.
- `bot/`: Own bot move selection and later optimization. Depend on the rules
  interfaces, not on the UI. Do not implement the bot ahead of the playable game
  unless requested.

Both human players and future bots must use the same rule definitions. Keep
authoritative game-state transitions in the rules module so network play and bot
work can reuse them.

## Current rules: BEF/AFT

These replace all earlier special crossing, king-safety, and reciprocal-capture
rules. There is no reciprocal-capture option in the current implementation.

- BEF: shared starting board. AFT: board projected after the opponent's EXE move.
- CLA: classical chess movement, except kings may enter check. Castling also
  ignores check. FRE: piece cannot move. UNK: possible opponent moves; UNK CLA
  restricts these to classical moves. PATH excludes the target. EXE executes.
- Selection requires the selected move itself to be CLA-valid on at least one
  AFT board produced by an opponent CLA move. A merely clear PATH is insufficient.
  Selection must never depend on the opponent's hidden submitted move.
- Additional king selection rule: its destination must not be attacked on the
  unchanged BEF board. This also applies to the castling destination. Do not
  add AFT safety or start/transit castling checks; only the destination is covered.
  Existing BEF pieces, including the king on its original square, block rays.
  Frozen pieces block rays but cannot currently attack. CLA/UNK CLA retain the
  defined check-ignoring semantics; this is a separate actual-selection filter.
- EXE requires PATH clear AFT only; a clear BEF path is insufficient. A forward pawn additionally requires its
  target empty AFT. Only executing opponent moves contribute to AFT.
- Evaluate both moves separately. A failed move freezes its piece for the next
  complete round. If the target occupant BEF equals AFT, use classical target
  rules. Otherwise use AFT occupancy: capture an enemy there or move into an
  empty square. A diagonal pawn follows its original departing target without
  capturing; an unchanged empty diagonal fails and freezes.
- Opposing forward pawns competing for one empty destination both cancel/freeze,
  as explicitly clarified by the user. Do not assign arbitrary color initiative.
- There is no checkmate or automatic material/repetition/fifty-move draw. King
  capture wins; simultaneous capture of both kings draws.

Execution dependencies are evaluated by checking the possible execution outcomes
against these rules, not by provisionally allowing moves. Use the compatible
outcome with the most executing moves; this executes the user's legal four-pawn
swap. If only conflicting single-move outcomes remain, cancel/freeze both under
the user's collision clarification. Captures merge by stable piece identity.

Notable regression cases and intentional changes:

- White d4/e4 vs Black d5/e5: diagonal CLA capture witnesses allow selection of
  d4-d5 and d5-d4; both execute, swapping without captures.
- White d4 vs Black d6, both targeting d5: cancel/freeze both.
- Rooks targeting the same square: both capture each other through AFT occupancy.
- A2/A6 rooks: a sideways A6 departure clears A2's route. With A2-A7 and A6-A8,
  both cancel/freeze under AFT-only PATH: arriving A7 blocks A6-A8; without that
  departure A6 blocks A2-A7. Preserve this fixture with its updated expectation.
- Same-round e5xd6 en passant versus d7-d5 now cancels/freezes both: arriving d6
  blocks the double-step PATH AFT, and without that step en passant cannot execute.
- The screenshot's Qf3-f8 remains unselectable while f7 has no diagonal CLA escape.
  Its exact board is preserved in the user-example tests.
- Reciprocal rooks now swap into vacated targets without the old capture toggle.
- Friendly-square defense follows the same target-identity rules: for White Bf1,
  White Pc4, Black Pd5 with Bf1-c4 and d5xc4, only the bishop survives on c4.
  The black pawn captures the original white pawn; the bishop captures the black
  pawn. This is not a new rule or exception. AFT projection must not replace a
  friendly original occupant with its defender when comparing target identities.
- Other explicit user examples: d4/d6 both to d5 cancel/freeze; Bf1-b5 versus
  b6-b5 leaves bishop on b5 and frozen pawn on b6; b4-b5 versus c5xb4 moves both
  pawns without capture; Bf1xd3 versus Bd3xf1 swaps the bishops without capture.

Special moves: promotion is chosen when submitting and applies only to surviving
executed pawns. Castling moves both king and rook; a failed castle freezes both.
En passant uses AFT occupancy/eligibility, including a same-round opponent double
step. A side with no selectable move may pass to avoid a frozen-game deadlock;
if no opponent CLA move exists, the forced pass supplies the unchanged AFT board.

## Implementation

- Buildless JavaScript modules, HTML, CSS; Node.js 20+ server, no npm install.
- `game_rules/classical-moves.js`: movement shapes, PATH and CLA validity.
- `game_rules/bef-attacks.js`: unchanged-BEF attack map for king destinations;
  pawn diagonals, knight jumps, adjacent kings and blocked slider rays.
- `game_rules/rule-analysis.js`: hypothetical projections, selection witnesses,
  execution-outcome evaluation and merging. Its caches assume immutable positions.
- `variant-moves.js` exposes selection; `simultaneous-resolution.js` resolves a
  round; `simultaneous-chess.js` owns state, private submissions, undo and restart.
- Plain-data UI contract: `game_rules/game-rules.js`. Current version is
  `rulesVersion: 'bef-aft-v1'`. Snapshots never expose pending move coordinates.
- `standard-chess.js` retains the previous normal-chess engine and its tests.
  Only it imports vendored chess.js 1.4.0 (BSD license and source integrity kept).
- `ui/app.js` composes rules, controller and view. `game-controller.js` handles
  input and drafts; `chess-view.js` renders and handles keyboard/dialogs.
- Lock is optional. Off submits on destination choice, after choosing promotion.
  On permits editing a draft before confirmation. Preference is saved per tab.
- Local undo clears a draft, withdraws a submission or restores a whole round.
  New game resets the position. Arrows navigate; Enter/Space selects; Escape clears.
- `ui/server.js` serves the UI and authoritative per-room rules. Creator plays
  White, joiner Black; either submits first. No remote client executes rules.
- Eight-character rooms, two random seat tokens in Authorization headers,
  viewer-only move hints, and round numbers to reject stale/replayed submissions.
  Rooms expire after six idle hours and vanish on host restart.
- `remote-game.js` polls every 800 ms, pauses input on connection loss, restores
  the seat after refresh, and fetches state rather than retrying uncertain moves.
  Network undo/reset are disabled; use a new room for rematches.
- All networking is in `ui/`; all legality in `game_rules/`. `bot/` remains planned.

## Running and verification

- Start: `./run.sh` (or `npm start`). It uses Node on PATH or this machine's bundled
  Node and prints localhost/LAN URLs. Default port 8000, override via PORT.
- Same-Wi-Fi/LAN peer needs only the host's network URL and room code. Separate
  networks need a public host; no deployment/port forwarding is configured.
- Bundled Node on this machine:
  `/home/severino/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node`.
- Test: `node --test` or `npm test`. Network integration binds an ephemeral
  loopback port and requires socket access. Static serving excludes test/server
  files and project metadata. Python's static server cannot host multiplayer.
- Current verification: 64 tests pass, including AFT-only PATH execution,
  updated rook-following/same-round-en-passant expectations, user examples and BEF king
  destination regressions (AFT-only threats, defended targets, pawns, castling).
  The earlier separate port-8001 browser preview
  reproduced the d4/e4 vs d5/e5 example and completed the frontal pawn swap without
  captures or browser console errors.
- User examples are a dedicated regression suite. Other suites cover CLA,
  execution analysis, lifecycle/controller behavior, normal chess and networking.
- A deterministic 20-game simulation checked 746 rounds for completed paired
  resolution, unique occupied squares, and stable piece identities.

## Running sessions

Preserve active rooms and playing tabs during development unless the user asks
for a restart. The user explicitly requested killing all NRC sessions and then
rerunning: the previous port-8000/8001 hosts were stopped and their rooms cleared.
Port 8000 continues serving the games started after that reset. The subsequent
BEF king-destination rule is available on port 8001. The latest AFT-only PATH
rule is running separately on port 8002, preserving rooms on ports 8000/8001.
LAN access uses the corresponding URL printed by `./run.sh`.
