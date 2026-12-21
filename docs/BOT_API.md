# Python bot contract, protocol 1

`NoDefenseBot.move(observation)` returns an `Attack` (or its JSON dictionary).
`DefenseBot.move(observation)` returns a `TurnPlan(attack, defense)`; `None`
means skip defense. Classes live in `sdk/python/nrc`. Bot instances have no
required model format. A worker creates an instance for each turn; persistent
learning belongs outside match inference.

The observation contains mode, exact rules fingerprint, public starting
position, color, round, completed history and legal attacks. It contains no
pending opponent plan. Use `observation.preview(attack)` in hosted workers for
`board` and `legal_defenses` computed by the same NRC engine on your projected
attack. Helpers only use your chosen attack and public starting position.
Never determine defense from an opponent's hidden submission.

Wire attacks use `{"from":"e2","to":"e4"}`, optional `promotion`, or
`{"pass":true}` only when no legal attack exists. Guards use `from`/`to`, or
`null` to skip. Defense plans use `{"attack":...,"defense":...}`. Metadata
returned with legal moves is advisory; the authoritative engine canonicalizes
all submitted actions before resolution.

`engine/runner.js` offers a headless, local JSON-lines protocol. Each request
has `id`, `op`, and operation arguments. `profiles`, `create(mode, fen?)`,
`state(session,color)`, `observation`, `preview(attack)`, `validate(plan)`,
`plan`, `attack(move)`, `defend(move)`, `withdraw`, `public`, `undo`, `restart`
and `close` are supported. Each line replies with matching id and result or
error. This local runner is trusted infrastructure, not an unauthenticated
public API. Hosts provide room authorization, quotas and bot isolation.

The two versioned rules directories preserve their original fingerprints.
Tests that require training policies or the previous HTTP server remain in
the original NRC-BOTS run snapshots; the extracted rule tests contain only
core rule assertions. Every concrete user rule example is retained under each
mode's `game_rules/user-examples.test.js`.
