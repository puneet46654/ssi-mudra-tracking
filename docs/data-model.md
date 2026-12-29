# Data model: DynamoDB table `ssi-mudra-tracking`

One table, on demand. Only the backend uses it. For local use the same rows are in the browser's IndexedDB.

| Setting | Value |
| --- | --- |
| Keys | `PK`, `SK` (strings) |
| Indexes | `GSI1` (`GSI1PK`, `GSI1SK`), `GSI2` (`GSI2PK`, `GSI2SK`), all attributes |
| TTL | `ttl` (epoch seconds) |
| Protection | deletion protection, 35 days of point-in-time recovery |

Key builders: `backend/src/db/keys.js`. Keep this file in step with it.

| Item | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK |
| --- | --- | --- | --- | --- |
| Employee, manager, administrator | `USER#<username>` | `META` | `USERS` / `<username>` | |
| Order | `ORDER#<no>` | `META` | `ORDERS` / `<no, 8 digits>` | |
| Instrument on the line | `INST#<code>` | `META` | `LINE` / `<step>#<state>#<since>#<code>` | `ORDER#<no>` / `<added>#<code>` |
| Instrument in store | `INST#<code>` | `META` | `DONE` / `<time>#<code>` | same |
| Ticket (one visit to one step) | `INST#<code>` | `TICKET#<step>#<arrived>` | when completed: `TICKETS#<yyyy-mm>` / `<time>#<code>#<step>` | |
| Defect | `DEFECT#<id>` | `META` | `DEFECTS` / `<found>#<id>` | |
| Instrument type, instrument name | `CATALOG` | `TYPE#<id>`, `ITEM#<id>` | | |
| Defect type | `DEFECTTYPES` | `TYPE#<id>` | | |
| Audit entry | `AUDIT#<yyyy-mm-dd>` | `<time>#<id>` | | |
| Failed log in (TTL) | `LOGINFAIL#<username>` | `<time>#<id>` | | |
| Next order number | `COUNTER#<name>` | `META` | | |
| Settings | `SETTINGS` | `GLOBAL` | | |
| Change counter for live screens | `REALTIME` | `GLOBAL` | | |

`<code>` is the code without spaces (`SPDM271020268792`). `<step>` has two digits. Days and months are Indian time.

## Rules the table keeps

Every change is one all-or-nothing write: the instrument, its ticket, the order totals, the audit entry and the change counter together.

- A code exists once: the instrument is written only if its key is free.
- An instrument is at one step, with one person: a change needs the state it was read in. If two people press at once, the second gets a message.
- An order never holds more codes than its quantity.
