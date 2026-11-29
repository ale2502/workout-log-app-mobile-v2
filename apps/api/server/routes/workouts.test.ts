import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import type { Knex } from 'knex';

// Safety guard: these tests write to the database, so they must only ever run
// against the in-memory `test` database.
if (process.env.NODE_ENV !== 'test') {
  throw new Error(
    `Refusing to run API tests with NODE_ENV=${process.env.NODE_ENV}; expected "test"`,
  );
}

let app: Express;
let connection: Knex;

beforeAll(async () => {
  ({ default: app } = await import('../server.ts'));
  ({ default: connection } = await import('../db/connection.ts'));

  if (connection.client.config.connection.filename !== ':memory:') {
    throw new Error('API tests must use the in-memory SQLite database');
  }

  await connection.migrate.latest();
});

afterAll(async () => {
  await connection?.destroy();
});

function expectValidationError(res: request.Response, path: string) {
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('VALIDATION_ERROR');
  expect(res.body.error.issues.map((i: { path: string }) => i.path)).toContain(path);
}

beforeEach(async () => {
  await connection('sets').del();
  await connection('workouts').del();
  await connection('gyms').del();
});

describe('POST /workouts', () => {
  it('creates a workout at the default gym when the body is empty', async () => {
    const res = await request(app).post('/workouts').send({});

    expect(res.status).toBe(201);
    expect(typeof res.body.gymId).toBe('number');
  });

  it('creates a workout at a chosen gym and date', async () => {
    const [{ id: gymId }] = await connection('gyms').insert({ name: 'Test gym' }).returning('id');
    const res = await request(app)
      .post('/workouts')
      .send({ gymId, performedOn: '2026-11-30' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ gymId, performedOn: '2026-11-30' });
  });

  it.each([
    [{ gymId: '3' }, 'gymId'],
    [{ gymId: 0 }, 'gymId'],
    [{ performedOn: '30/11/2026' }, 'performedOn'],
    [{ performedOn: '2026-02-31' }, 'performedOn'],
  ])('rejects %j', async (body, path) => {
    expectValidationError(await request(app).post('/workouts').send(body), path);
    expect(await connection('workouts').count({ n: '*' }).first()).toEqual({ n: 0 });
  });
});
