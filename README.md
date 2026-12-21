# NRC

NRC is a simultaneous chess variant with **defense** and **no-defense** modes.
Both players submit privately and each round resolves together. Capturing the
opposing king wins. Threefold repetition ends the game in a draw.

With Node.js 20 or later, query the headless engine from the repository root:

```sh
printf '%s\n' '{"id":1,"op":"profiles"}' | ./run.sh
npm test
```

The runner reads one JSON request per line and returns one JSON response per
line. See the [bot API](docs/BOT_API.md) for the bot interfaces and wire protocol.

Python bots require Python 3.10 or later. [NRC-BOTS](https://github.com/SeverinoDaDalt/NRC-BOTS)
has starter bots and a local match runner. [Play NRC online](https://inmynd.duckdns.org/nrc/).
