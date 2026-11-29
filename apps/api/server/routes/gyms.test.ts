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
  await connection('exercise_variants').del();
  await connection('gyms').del();
});

describe('POST /gyms', () => {
  it('creates a gym and stores the trimmed name', async () => {
    const res = await request(app).post('/gyms').send({ name: '  Home gym ' });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Home gym');
  });

  it.each([{}, { name: '' }, { name: '   ' }, { name: 5 }])('rejects %j', async (body) => {
    expectValidationError(await request(app).post('/gyms').send(body), 'name');
    expect(await connection('gyms').count({ n: '*' }).first()).toEqual({ n: 0 });
  });

  it('answers 409 for a duplicate name', async () => {
    await request(app).post('/gyms').send({ name: 'Home gym' });
    const res = await request(app).post('/gyms').send({ name: 'Home gym' });

    expect(res.status).toBe(409);
  });
});

describe('PATCH /gyms/:id', () => {
  it('renames a gym', async () => {
    const { body: gym } = await request(app).post('/gyms').send({ name: 'Old' });
    const res = await request(app).patch(`/gyms/${gym.id}`).send({ name: 'New' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: gym.id, name: 'New' });
  });

  it('rejects an empty name and keeps the old one', async () => {
    const { body: gym } = await request(app).post('/gyms').send({ name: 'Old' });
    const res = await request(app).patch(`/gyms/${gym.id}`).send({ name: ' ' });

    expectValidationError(res, 'name');
    expect((await connection('gyms').where('id', gym.id).first()).name).toBe('Old');
  });

  it('answers 404 for a gym that does not exist', async () => {
    const res = await request(app).patch('/gyms/9999').send({ name: 'New' });

    expect(res.status).toBe(404);
  });
});
