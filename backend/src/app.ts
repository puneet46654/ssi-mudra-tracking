import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { error, HttpError, type Response } from './http';
import { Router } from './router';
import { changePassword, login, logout, session } from './routes/auth';
import { listDefects, postCloseDefect, viewDefect } from './routes/defects';
import { listEmployees, patchEmployee, postEmployee, resetPassword } from './routes/employees';
import { auditLog, dashboard, employeeWork, performance, reports } from './routes/insights';
import { findInstruments, postCorrection, traceInstrument } from './routes/instruments';
import { getCatalog, listDefectTypes, patchDefectType, patchInstrument, patchType, postDefectType, postInstrument, postType } from './routes/lists';
import { deleteCode, deleteOrder, listOrders, patchOrder, postCode, postOrder, viewOrder } from './routes/orders';
import { patchSettings, viewSettings } from './routes/settings';
import { myWork, postArrive, postComplete, postDefective, postRegistration, viewRegistration, viewStep } from './routes/steps';
import { health, realtime } from './routes/system';

// Every endpoint is registered here and documented in docs/api-contract.md.
const router = new Router()
  .get('/api/health', health)
  .get('/api/realtime', realtime)
  .post('/api/login', login)
  .post('/api/logout', logout)
  .get('/api/session', session)
  .post('/api/password', changePassword)
  .get('/api/settings', viewSettings)
  .patch('/api/settings', patchSettings)
  .get('/api/dashboard', dashboard)
  .get('/api/orders', listOrders)
  .post('/api/orders', postOrder)
  .get('/api/orders/:no', viewOrder)
  .patch('/api/orders/:no', patchOrder)
  .delete('/api/orders/:no', deleteOrder)
  .post('/api/orders/:no/codes', postCode)
  .get('/api/instruments', findInstruments)
  .get('/api/instruments/:code', traceInstrument)
  .delete('/api/instruments/:code', deleteCode)
  .post('/api/instruments/:code/correct', postCorrection)
  .get('/api/steps/:step', viewStep)
  .get('/api/steps/:step/codes', viewRegistration)
  .post('/api/steps/:step/codes', postRegistration)
  .post('/api/steps/:step/arrive', postArrive)
  .post('/api/steps/:step/complete', postComplete)
  .post('/api/steps/:step/defective', postDefective)
  .get('/api/my-work', myWork)
  .get('/api/defects', listDefects)
  .get('/api/defects/:id', viewDefect)
  .post('/api/defects/:id/close', postCloseDefect)
  .get('/api/performance', performance)
  .get('/api/performance/:username', employeeWork)
  .get('/api/reports', reports)
  .get('/api/audit', auditLog)
  .get('/api/employees', listEmployees)
  .post('/api/employees', postEmployee)
  .patch('/api/employees/:username', patchEmployee)
  .post('/api/employees/:username/password', resetPassword)
  .get('/api/catalog', getCatalog)
  .post('/api/catalog/types', postType)
  .patch('/api/catalog/types/:id', patchType)
  .post('/api/catalog/instruments', postInstrument)
  .patch('/api/catalog/instruments/:id', patchInstrument)
  .get('/api/defect-types', listDefectTypes)
  .post('/api/defect-types', postDefectType)
  .patch('/api/defect-types/:id', patchDefectType);

/** Answers one request. The same code runs on Lambda and, for local use, inside the browser. */
export async function handle(event: APIGatewayProxyEventV2): Promise<Response> {
  try {
    return await router.handle(event);
  } catch (err) {
    if (err instanceof HttpError) return error(err.statusCode, err.message);
    console.error('Unhandled error', { path: event.rawPath, method: event.requestContext.http.method, err });
    return error(500, 'Something went wrong. Please try again.');
  }
}
