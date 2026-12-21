# NRC project guidance

- NRC owns the versioned game rules, the headless engine, and the Python bot SDK.
- Keep orchestration in the engine and game legality in the rules. Rule behavior
  and fingerprints are part of the bot compatibility contract.
- Preserve user-supplied game examples in each relevant mode's
  `rules/<mode>/game_rules/user-examples.test.js`.
- Run `npm test` before publishing rule or engine changes. Ask before committing
  or pushing unless the owner has already authorized the action.
- This checkout's historical operational notes are in `.local/AGENTS.md` when present.
