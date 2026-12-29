import { config } from '../config';
import { keys } from '../db/keys';
import { db } from '../db/store';
import { ok } from '../http';
import type { Handler } from '../router';

/** GET /api/health — release and database status, checked after each deployment. */
export const health: Handler = async () => ok({ service: 'ssi-mudra-api', release: config().release, database: await db.status() });

/** GET /api/realtime — a number that grows with every change; screens reload their data when it moves. */
export const realtime: Handler = async () => ok({ revision: (await db.get(keys.realtime()))?.revision ?? 0 });
