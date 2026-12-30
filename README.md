# Card games

Six-card golf, Idiot, Pyramid, Crazy Eights, President, Hearts, Spades, Go Fish, Cheat, Rummy,
Blackjack, Old Maid, War, Solitaire, Euchre, Gin Rummy, Cribbage, Snap and Kings in the Corner.

`index.html` holds all nineteen games. `server.js` lets friends join a table with just a link.

Run it: `npm start`. It prints the address to open. The first time, it picks a random free port and saves it in `port.txt`.

Put it online: use any host that runs Node 18 or later as one always-on process.
There is nothing to build or install, no database and no secrets.
The start command is `npm start`, and the port comes from the `PORT` variable. `/health` answers `ok`.
Run a single instance: tables live in its memory. If it restarts, open pages reconnect by themselves.

Anyone who has a table's link can join while the table is open.

## Run it on your own computer

1. Install Node.js (the LTS version) from https://nodejs.org.
2. Download this folder: on GitHub, choose **Code**, then **Download ZIP**, and unzip it.
3. Windows: double-click `Start server.bat`. Mac or Linux: open a terminal in the folder and run `node server.js`.
4. The control page opens in your browser. It shows the addresses to use, who's playing, and a button to close a stuck table.
   It only works on the computer running the server.

The server picks a random port the first time and keeps it in `port.txt`. To choose your own, edit that file. For a new
random one, delete it. To let people join over the internet, forward that TCP port on your router to this computer, as you
would port 25565 for Minecraft. They then open `http://your-public-ip:port`. Close the window to stop the server.
