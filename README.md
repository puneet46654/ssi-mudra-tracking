# SSI Mudra Tracking

Follows every SSI Mudra instrument by the code on its back through the 16 assembly steps, from RFID burn to store.
Same structure as `ssi-events`: a Next.js frontend, a Lambda backend and one DynamoDB table.

| Folder | What |
| --- | --- |
| `frontend/` | The pages (Next.js, port 3002) |
| `backend/` | The API: router, routes, rules in `src/lib`, storage in `src/db` |
| `infra/` | AWS scripts, not run yet: see `infra/README.md` |
| `docs/` | User guide (Word), data model, API contract |

## Local use

```
cd frontend
npm install
npm run dev        → http://localhost:3002
```

No server or AWS is needed. The backend code runs inside the browser and the browser's own storage (IndexedDB) is the
database, with the same keys as DynamoDB. The first start adds sample data. On the log in page:

- **Administrator**, **Manager** and **Step employee** fill in a sample login. Other sample logins: `backend/src/sample/sample-data.ts`.
- **Reset Sample** starts over with the sample data, **Start Empty** keeps only the administrator and the lists.

**Settings > Backup** saves all data to a file and restores it. The data belongs to that browser on that computer: other computers do not see it, and clearing the browser's site data
deletes it. Each tab has its own login, so an administrator and an employee can be open side by side.

To use a real API instead, with one table in memory: `npm run dev` in `backend/` and `npm run dev:api` in `frontend/`.

## On Vercel

The Vercel project has `frontend` as its root folder and builds with `frontend/vercel.json`, in the same browser mode as local
use: there is no shared database yet, so **every browser has its own data** and the sample logins work for anyone with the
link. It is for showing and trying the application, not for real work. Search engines are told not to list it.

New version: `vercel deploy --prod` in this folder.

## Checks

- `backend/`: `npm run typecheck`, `npm test`
- `frontend/`: `npm run typecheck`, `npm run lint`, `npm run build`
- Everything at once, as for a release: `bash infra/package.sh <name>`

## Settings that may change

| What | Where |
| --- | --- |
| "Waiting too long" limit (first 90 minutes), work hours, breaks (first 10:00 to 10:15, 12:30 to 13:20, 15:00 to 15:15), who adds codes, next order number | Settings page |
| Steps and departments | `backend/src/lib/steps.ts` |
| Code format: 3 letters, M + date, 4 digits | `backend/src/lib/code.ts` |
| Up to 500 instruments per order | `backend/src/lib/orders.ts` |
| First lists of types, instruments and defects | `backend/src/lib/starter-lists.ts` |
