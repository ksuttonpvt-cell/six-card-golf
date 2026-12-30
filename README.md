# Card games: Six-card golf, Idiot and Pyramid

`index.html` holds all three games. `server.js` lets friends join a table with just a link.

Run it: `npm start`, then open http://localhost:3000

Put it online: use any host that runs Node 18 or later as one always-on process.
There is nothing to build or install, no database and no secrets.
The start command is `npm start`, and the port comes from the `PORT` variable. `/health` answers `ok`.
Run a single instance: tables live in its memory. If it restarts, open pages reconnect by themselves.

Anyone who has a table's link can join while the table is open.
