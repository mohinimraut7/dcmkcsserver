# DCMKCS server

Node.js, Express and MongoDB. Needs Node.js 22 or newer and MongoDB 7 or newer.

## Run it

1. `npm install`
2. Check `.env`. `MONGO_URI` holds the MongoDB Atlas address and the database name `dcmkcs`. Never share this file or put it on GitHub.
3. In MongoDB Atlas, open Network Access and allow the address of the computer that runs this server.
4. `npm run seed` loads sample data. It changes nothing if the database already has data. Skip it for real use.
5. `npm run dev`

To use a MongoDB on your own computer instead, run `docker compose up -d` and set `MONGO_URI=mongodb://127.0.0.1:27017/dcmkcs`.
If you used the earlier version, copy its `uploads` folder here so the old PDF files keep opening.

The server runs on http://localhost:5020. Then start the UI project.

Sample logins (password `Demo@1234` for all):

| Role | User ID |
|---|---|
| Collector | `collector` |
| Committee Member | `member` |
| Superadmin | `superadmin` |

`npm run seed -- --reset` **erases the whole database** and loads the sample data again. It is refused unless the database is on this computer, so it cannot erase Atlas.
`npm test` runs the tests in a separate database on this computer.

## Real use

- Do not run the seed. Start with `npm run create-admin`, which prints the first superadmin password.
- Log in as superadmin, add the collector under Administration, and let the collector add committees and members.
- Use https and set `COOKIE_SECURE=true`. Set `APP_URL` to the real address, because WhatsApp messages link to it.
- Run `npm run build` in the UI project and copy its `dist` folder here as `public`. The server then serves both from one address. Start it with `npm start`.
- Back up the database and the `uploads` folder together.

## Optional services

**AI summary:** the AI Summary button beside each agenda and MOM file works without a key. The summary is then picked from the document's own text, in the browser. Marathi PDFs and scans are read as pictures, up to 10 pages. For a summary written by AI, in both Marathi and English, set `ANTHROPIC_API_KEY`. The files are then sent to the Claude API, so get the office's approval first.

**Automatic WhatsApp reminders:** set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` from Meta's WhatsApp Cloud API. Meta must approve a message template with four values in this order: committee, meeting title, date and time, link. Reminders go out within a week of the meeting and again on the day. Without these settings, reminders appear only inside the app, and "Share on WhatsApp" still works.

## Folders

| Folder | What is in it |
|---|---|
| `index.js` | Starts the server and connects the routes |
| `config` | Database connection, settings from `.env`, fixed lists |
| `controllers` | What each address does |
| `middlewares` | Login check, PDF upload, limits, errors |
| `models` | Database collections |
| `routes` | API addresses and who may use them |
| `utils` | Access rules, notifications, reminders, WhatsApp, AI |
| `uploads` | Uploaded PDF files |
| `seed` | Sample data. People in it are fictional |
