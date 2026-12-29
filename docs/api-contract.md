# API

JSON over `/api`. Answers are `{ "success": true, ... }` or `{ "success": false, "message": "..." }`; the message can be
shown to people. The login is an HttpOnly cookie (`ssi_mudra_session`, 12 hours). Five wrong passwords lock the login for 15 minutes.
The exact fields: `backend/src/routes/`, and `views.js` in it for instruments, tickets and defects. All routes: `backend/src/app.js`.

**Who:** A administrator, M manager (reads only), E step employee (own steps only).

| Request | Who | What |
| --- | --- | --- |
| `GET /api/health` | all | Release and database state |
| `GET /api/realtime` | all | A number that grows with every change |
| `POST /api/login` `{username, password}`, `POST /api/logout`, `GET /api/session` | all | Log in, log out, who am I (with the settings) |
| `POST /api/password` `{current, next}` | all | Own password; other devices are logged out |
| `GET /api/settings` | A M | Settings and the next order number |
| `PATCH /api/settings` `{waitLimitMinutes, workHours, breaks, codesAtStep1, nextOrderNo}` | A | Change them |
| `GET /api/dashboard` | A M | All steps and all instruments on the line |
| `GET /api/orders`, `GET /api/orders/:no` | A M | Orders; one order with its instruments |
| `POST /api/orders`, `PATCH /api/orders/:no` `{quantity, dueDate}` | A | New order, change order |
| `DELETE /api/orders/:no` | A | Only without codes |
| `POST /api/orders/:no/codes` `{typeId, instrumentId, code}` | A | Adds an instrument; it waits at Step 1 |
| `GET /api/instruments?q=`, `GET /api/instruments/:code` | A M | Search; history over the 16 steps |
| `DELETE /api/instruments/:code` | A | Only before Step 1 has started |
| `POST /api/instruments/:code/correct` `{step, reason}` | A | Sends it back to an earlier step |
| `GET /api/steps/:step` | E | Waiting, my open tickets, held |
| `POST /api/steps/:step/arrive`, `/complete` `{code}` | E | Opens the ticket; closes it and moves the instrument on |
| `POST /api/steps/:step/defective` `{code, defectTypeId, description}` | E | Holds the instrument |
| `GET`, `POST /api/steps/1/codes` `{orderNo, typeId, instrumentId, code}` | E | Add a code at Step 1 and start on it; only when the settings allow it |
| `GET /api/my-work?day` | E | Own completed steps of one day |
| `GET /api/defects?from&to`, `GET /api/defects/:id` | A M | Defects by the day found |
| `POST /api/defects/:id/close` `{solution}` | A | Back to the step where it was held |
| `GET /api/performance?from&to&step&department` | A M | Figures per employee |
| `GET /api/performance/:username?from&to` | A M | Every step one employee completed |
| `GET /api/reports?from&to` | A M | Output, times, first-pass rate |
| `GET /api/audit?day` | A M | Every action of one day |
| `GET`, `POST /api/employees`, `PATCH /api/employees/:username` | A | A new employee's password is in the answer once |
| `POST /api/employees/:username/password` | A | New password, shown once |
| `GET /api/catalog`, `GET /api/defect-types` | A M | Lists |
| `POST /api/catalog/types`, `PATCH /api/catalog/types/:id`, `POST /api/catalog/instruments`, `PATCH /api/catalog/instruments/:id` | A | Change the lists |
| `POST /api/defect-types`, `PATCH /api/defect-types/:id` | A | Change the defect list |

Dates are `yyyy-mm-dd` in Indian time.
