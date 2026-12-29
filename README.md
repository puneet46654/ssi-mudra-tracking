# SSI Mudra Tracking

Follows every SSI Mudra instrument by the code on its back through the 16 assembly steps, from RFID burn to store.

**Live: https://ssi-mudra-tracking.vercel.app**

![Live dashboard with the 16 steps](docs/images/dashboard.png)

> The live version is for showing and trying. All names, orders and codes in it are made up, and **every browser keeps its
> own data**: what you change on one computer is not seen on another. There is no shared database yet.

## What it does

- Shows where every instrument is now, who is working on it, and for how long.
- Measures waiting time and working time at each step. Breaks do not count.
- Holds a defective instrument at its step until the defect is closed.
- Keeps the full history of every instrument: who did which step, and when.
- Makes reports as Excel and PDF files.

## Try it

1. Open the [live link](https://ssi-mudra-tracking.vercel.app).
2. Below the log in box, press **Administrator**, **Manager** or **Step employee**. This fills in a sample login.
3. Press **Log in**.

Each browser tab has its own login, so you can keep the administrator in one tab and an employee in another, and watch the
dashboard change while the employee works.

**Reset Sample** starts over with the sample data. **Start Empty** deletes everything except the sample administrator and
the lists.

![Log in page](docs/images/login.png)

## Log in roles

There are three roles. The role decides which page opens after log in and what the person can do.

| Role | Opens | In short |
| --- | --- | --- |
| **Administrator** | Dashboard | Sees everything and can change everything |
| **Manager** | Dashboard | Sees the work and the results, changes nothing |
| **Step employee** | Tablet screen of their own steps | Records the work on the instruments |

### Who can do what

| | Administrator | Manager | Step employee |
| --- | :---: | :---: | :---: |
| Dashboard, orders, instrument trace, defects | ✅ | ✅ view | – |
| Performance, reports, audit log, Excel and PDF | ✅ | ✅ | – |
| Create and change orders | ✅ | – | – |
| Add instrument codes to an order | ✅ | – | Step 1 only, if allowed in Settings |
| Mark an instrument Arrived, Completed or Defective | – | – | ✅ own steps |
| Close a defect | ✅ | – | – |
| Send an instrument back to an earlier step | ✅ | – | – |
| Add employees, choose their steps, reset passwords | ✅ | – | – |
| Change the lists of instruments and defect types | ✅ | – | – |
| Change settings (waiting limit, work hours, breaks) | ✅ | – | – |
| See own completed work | – | – | ✅ |
| Change own password | ✅ | ✅ | ✅ |

**Administrator.** Creates the order, adds the code of each instrument, gives employees their steps and closes defects.

**Manager.** Checks progress, slow steps, defects and employee performance, and downloads reports.

**Step employee.** Sees only the steps given by the administrator. For each instrument: scan the code and press
**Arrived**, do the work, then press **Completed**. If something is wrong, press **Defective** and describe it.

### Log in rules

- The administrator creates every login. A new password is shown only once.
- Forgot the password? The administrator sets a new one.
- Five wrong passwords lock the login for 15 minutes.
- A login ends after 12 hours, or at once when the password is changed or the employee is switched off.
- The backend checks the role on every request, not only the screen.

### Sample logins

| Login ID | Role | Department | Steps |
| --- | --- | --- | --- |
| `admin` | Administrator | – | all pages |
| `manager` | Manager | – | view only |
| `suresh.patil` | Step employee | Production | 1 |
| `ravi.menon` | Step employee | Production | 2, 3 |
| `neha.joshi` | Step employee | Quality | 4, 5 |
| `kiran.das` | Step employee | Production | 6, 8 |
| `divya.shah` | Step employee | Production | 7 |
| `imran.ali` | Step employee | Production | 9, 10 |
| `meera.nair` | Step employee | Quality | 11, 12 |
| `arjun.pillai` | Step employee | Production | 13, 14, 15 |
| `lata.verma` | Step employee | Store | 16 |
| `kavita.rao` | Step employee | Production | 2, 8, 9 |
| `rohan.desai` | Step employee | Quality | 4, 11 |

These people are made up. They all use the same sample password: `SAMPLE_PASSWORD` in
[`backend/src/sample/sample-data.ts`](backend/src/sample/sample-data.ts). Never use it for a real login.

## The 16 steps

| No. | Step | Department | No. | Step | Department |
| --- | --- | --- | --- | --- | --- |
| 1 | RFID burn | Production | 9 | Force check & documentation | Production |
| 2 | Assembly | Production | 10 | Handover to FQC | Production |
| 3 | Handover to IPQC | Production | 11 | FQC in progress | Quality |
| 4 | IPQC in progress | Quality | 12 | Handover to packing | Quality |
| 5 | IPQC done | Quality | 13 | Final packaging & DHR check | Production |
| 6 | Pretension - 1 | Production | 14 | ERP packing | Production |
| 7 | RFID & articulation | Production | 15 | Handover to store | Production |
| 8 | Pretension - 2 | Production | 16 | Receiving in store | Store |

A step can start only after the one before it is completed.

## How an instrument moves

```mermaid
flowchart LR
  O[Administrator creates the order] --> C[Adds the code on the back]
  C --> W[Waiting at the step]
  W -- Arrived --> P[Working on it]
  P -- Completed --> N{Step 16?}
  N -- No, next step --> W
  N -- Yes --> S[In store]
  P -- Defective --> H[Held]
  H -- Administrator closes the defect --> W
```

A code has 3 letters, the date and 4 numbers, for example `SPD M29122026 8798`. It can be typed or scanned. RFID and barcode
readers must work like a keyboard: they type the code and press Enter.

## Screens

| Tablet of a step employee | Trace of one instrument |
| --- | --- |
| ![Tablet screen](docs/images/tablet.png) | ![Instrument trace](docs/images/trace.png) |
| **Order with its codes** | **Reports** |
| ![Order](docs/images/order.png) | ![Reports](docs/images/reports.png) |

| Page | What it is for |
| --- | --- |
| Dashboard | All 16 steps with a mark for every instrument, who is working on what, and what needs attention |
| Orders | Orders with their due date and progress; add codes by choosing the type and the instrument |
| Instrument Trace | The history of one instrument, with waiting and working time per step |
| Defects | Held and closed defects, and closing them |
| Performance | Completed work and average time per employee and step |
| Reports | Output per day, slowest steps, share of instruments without a defect, downloads |
| Employees, Instruments, Defect Types, Settings | Set up by the administrator |
| Audit Log | Every action of a day |

Colours: blue = working, yellow ring = waiting, full yellow = waiting too long, red = held as defective, green = completed.

## Run it on your computer

You need [Node.js](https://nodejs.org) 24.

```bash
git clone https://github.com/puneet46654/ssi-mudra-tracking.git
cd ssi-mudra-tracking
npm ci --prefix backend
npm ci --prefix frontend
npm run dev --prefix frontend
```

Then open http://localhost:3002. No server or cloud account is needed: the backend code runs inside the browser and the
browser's own storage (IndexedDB) is the database.

Clearing the browser's site data deletes everything. **Settings > Backup** saves all data to a file and restores it.

To use a real API with one table in memory: `npm run dev` in `backend/` and `npm run dev:api` in `frontend/`.

## How it is built

| Folder | What |
| --- | --- |
| [`frontend/`](frontend) | The pages: Next.js 16, React 19, Tailwind CSS 4 |
| [`backend/`](backend) | The API in TypeScript: routes, rules in `src/lib`, storage in `src/db` |
| [`infra/`](infra) | AWS scripts, not run yet |
| [`docs/`](docs) | User guide (Word), [data model](docs/data-model.md), [API](docs/api-contract.md) |

The same backend code works with two kinds of storage: the browser (used now) and DynamoDB on AWS (written, but tested
only against an emulator).

### Checks

- `backend/`: `npm run typecheck`, `npm test`
- `frontend/`: `npm run typecheck`, `npm run lint`, `npm run build`
- Everything at once, as for a release: `bash infra/package.sh <name>`

### New version on Vercel

`vercel deploy --prod` in this folder. The Vercel project has `frontend` as its root folder and builds with
`frontend/vercel.json`. Search engines are told not to list the site.

### Where to change things

| What | Where |
| --- | --- |
| "Waiting too long" limit (first 90 minutes), work hours, breaks (first 10:00 to 10:15, 12:30 to 13:20, 15:00 to 15:15), who adds codes, next order number | Settings page |
| Steps and departments | `backend/src/lib/steps.ts` |
| Code format | `backend/src/lib/code.ts` |
| Up to 500 instruments per order | `backend/src/lib/orders.ts` |
| First lists of types, instruments and defects | `backend/src/lib/starter-lists.ts` |

## Before real use in the factory

- Choose and set up the shared database, so that all computers and tablets see the same data.
- Test with the real RFID reader.
- Create real employee logins. The sample logins are only for trying.
