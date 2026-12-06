# Simple Library Management System (Folio Desk)

A zero-dependency Library Management System separated into standalone `backend/` and `frontend/` folders, running on `localhost` with an in-memory store (no database required).

## Project Structure

```text
Sample/
├── package.json             # Root helper scripts
├── README.md                # Run instructions and overview
├── backend/
│   ├── package.json         # Backend scripts (port 5173)
│   ├── src/
│   │   ├── config.js        # Host, port, and CORS config
│   │   ├── store.js         # In-memory Books, Members, and Loans store
│   │   └── server.js        # Pure REST API server with CORS headers
│   └── test/
│       └── server.test.js   # Backend API & CORS tests
└── frontend/
    ├── package.json         # Frontend scripts (port 3000)
    ├── server.js            # Static file server for UI assets
    └── public/
        ├── index.html       # App layout, views, and modals
        ├── styles.css       # Editorial warm-paper UI/UX styles
        └── app.js           # Client UI logic calling http://127.0.0.1:5173
```

## Run on Localhost

No `npm install` is needed. Start both the backend and frontend at once from the root folder:

```powershell
npm start
```

- Frontend UI: `http://127.0.0.1:3000`
- Backend API: `http://127.0.0.1:5173`

For auto-reload during development:

```powershell
npm run dev
```

Or run them separately:
```powershell
npm run start:backend
npm run start:frontend
```

## Run Tests

```powershell
npm test
```
