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
  await connection('exercise_variants').del();
  await connection('exercises').del();
});

describe('POST /exercises', () => {
  it('creates an exercise', async () => {
    const res = await request(app)
      .post('/exercises')
      .send({ name: ' Bench press ', muscleGroup: 'Chest' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Bench press', muscleGroup: 'Chest' });
  });

  it.each([
    [{ muscleGroup: 'Chest' }, 'name'],
    [{ name: 'Bench press' }, 'muscleGroup'],
    [{ name: '  ', muscleGroup: 'Chest' }, 'name'],
    [{ name: 'Bench press', muscleGroup: 7 }, 'muscleGroup'],
  ])('rejects %j', async (body, path) => {
    expectValidationError(await request(app).post('/exercises').send(body), path);
    expect(await connection('exercises').count({ n: '*' }).first()).toEqual({ n: 0 });
  });
});
