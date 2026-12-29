import { config } from '../config.js';
import { keys } from '../db/keys.js';
import { db } from '../db/store.js';
import { ok } from '../http.js';

/** GET /api/health — release and database status, checked after each deployment. */
export const health = async () => ok({ service: 'ssi-mudra-api', release: config().release, database: await db.status() });

/** GET /api/realtime — a number that grows with every change; screens reload their data when it moves. */
export const realtime = async () => ok({ revision: (await db.get(keys.realtime()))?.revision ?? 0 });
