# NRC

A custom chess variant with simultaneous turns. Standard chess is the baseline;
additional rules define how simultaneous moves interact.

First, support player-versus-player games across two laptops. Later, develop and
optimize a bot for the variant.

## Structure

- `game_rules/` — Game state, move validation, and simultaneous-turn resolution.
- `ui/` — Player interface and network play between two laptops.
- `bot/` — Bot move selection and future optimization.

Currently: local play and two-player games on the same Wi-Fi/LAN.
The bot module is planned.

Run `./run.sh` on the host (Node.js 20+). Open [localhost:8000](http://localhost:8000)
and create a room. On the second computer, open the network URL printed by the
host and join with the room code. Keep the host running while playing.
