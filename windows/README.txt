Scam Shield AI - Windows desktop shortcut
=========================================

ONE-TIME SETUP
1. Make sure the project works with "npm run dev" first (Node.js installed, .env file set up).
2. Double-click "Create Desktop Shortcut.bat" in this folder.
   A "Scam Shield AI" icon appears on your desktop.

EVERY DAY
- Double-click the "Scam Shield AI" icon on your desktop.
- The first start (or the first start after you changed the code) takes a little longer,
  because the app is being prepared.
- The app opens in its own window (Microsoft Edge or Google Chrome, without tabs).
- A small black window also opens (minimized in the taskbar). Keep it open while you use the app.
  Close it to stop Scam Shield.
- Sign-up codes: open http://localhost:3000/dev/outbox in your browser, or look in the black window.

IF SOMETHING GOES WRONG
- "Node.js is not installed": install the LTS version from https://nodejs.org
- "No .env file found": copy .env.example to .env in the project folder and set your database.
- "Port 3000 is already in use": Scam Shield is probably already running. Just open http://localhost:3000
- Could not connect to the database: start SQL Server, or set DB_CLIENT=sqlite in .env.
- You moved the project folder: run "Create Desktop Shortcut.bat" again.
- Windows SmartScreen warns about the .bat file: choose "More info" -> "Run anyway"
  (these files only start the app; you can open them in Notepad to read what they do).
