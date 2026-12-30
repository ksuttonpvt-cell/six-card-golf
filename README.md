# Card games: Six-card golf, Idiot, Pyramid, Crazy Eights and President

`index.html` holds all five games. `server.js` lets friends join a table with just a link.

Run it: `npm start`, then open http://localhost:3000

Put it online: use any host that runs Node 18 or later as one always-on process.
There is nothing to build or install, no database and no secrets.
The start command is `npm start`, and the port comes from the `PORT` variable. `/health` answers `ok`.
Run a single instance: tables live in its memory. If it restarts, open pages reconnect by themselves.

Anyone who has a table's link can join while the table is open.

## Run it on your own computer

1. Install Node.js (the LTS version) from https://nodejs.org.
2. Download this folder: on GitHub, choose **Code**, then **Download ZIP**, and unzip it.
3. Windows: double-click `Start server.bat`. Mac or Linux: open a terminal in the folder and run `node server.js`.
4. Open http://localhost:3000. The window also lists the address for other devices on your Wi-Fi.

To let people join over the internet, forward TCP port 3000 on your router to this computer, as you would
port 25565 for Minecraft. They then open `http://your-public-ip:3000`. Close the window to stop the server.
