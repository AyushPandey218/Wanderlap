# Contributing

Use Node 22.12+ and `npm ci`. Run `npm test` and `npm run build` before opening a pull request. Keep changes focused and describe observable behaviour plus testing.

Hardware changes need an FTMS bike check: connect, receive metrics, pause/resume, disconnect/reconnect, finish, save and reload. Pure parser/tracking changes need fixtures with actual field flags and units. Never include identifiable device addresses or private credentials in fixtures.

Route contributions should include a permitted data source/licence, validated coordinates, distance and an indoor-use label. Do not describe hand-drawn traces as turn-by-turn cycling navigation.

Never commit `.keys`, `.env.local`, Android keystores, personal Firebase settings or generated APKs. Releases, signing and in-app updates are described in [`docs/RELEASING.md`](docs/RELEASING.md). The publisher controls signing keys; contributors do not need them to run the app or tests.
