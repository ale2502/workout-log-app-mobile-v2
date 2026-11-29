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
let validSet: Record<string, unknown>;

beforeAll(async () => {
  ({ default: app } = await import('../server.ts'));
  ({ default: connection } = await import('../db/connection.ts'));

  if (connection.client.config.connection.filename !== ':memory:') {
    throw new Error('API tests must use the in-memory SQLite database');
  }

  await connection.migrate.latest();
});

// Fresh parent rows for every test, so a set always points at real ones.
beforeEach(async () => {
  await connection('sets').del();
  await connection('workouts').del();
  await connection('exercise_variants').del();
  await connection('exercises').del();
  await connection('gyms').del();

  const [gym] = await connection('gyms').insert({ name: 'Test gym' }).returning('id');
  const [exercise] = await connection('exercises')
    .insert({ name: 'Bench press', muscle_group: 'Chest' })
    .returning('id');
  const [variant] = await connection('exercise_variants')
    .insert({ exercise_id: exercise.id, gym_id: gym.id, label: 'Flat bench' })
    .returning('id');
  const [workout] = await connection('workouts')
    .insert({ gym_id: gym.id })
    .returning('id');

  validSet = {
    workoutId: workout.id,
    exerciseId: exercise.id,
    exerciseVariantId: variant.id,
    setNumber: 1,
    reps: 8,
    load: 60,
    rir: 2,
    note: null,
  };
});

afterAll(async () => {
  await connection?.destroy();
});

async function expectValidationError(res: request.Response, path: string) {
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('VALIDATION_ERROR');
  expect(typeof res.body.error.message).toBe('string');
  expect(res.body.error.issues.map((i: { path: string }) => i.path)).toContain(path);
}

describe('POST /sets', () => {
  it('creates a set from a valid body', async () => {
    const res = await request(app).post('/sets').send(validSet);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ reps: 8, load: 60, rir: 2, note: null });
    expect(typeof res.body.id).toBe('number');
  });

  it('ignores keys that are not part of a set', async () => {
    const res = await request(app)
      .post('/sets')
      .send({ ...validSet, id: 999, admin: true });

    expect(res.status).toBe(201);
    expect(res.body.id).not.toBe(999);
    expect(res.body).not.toHaveProperty('admin');
  });

  it('rejects a missing required field', async () => {
    const { reps: _reps, ...withoutReps } = validSet;
    const res = await request(app).post('/sets').send(withoutReps);

    await expectValidationError(res, 'reps');
  });

  it('rejects reps that are not a whole number above 0', async () => {
    await expectValidationError(
      await request(app).post('/sets').send({ ...validSet, reps: 0 }),
      'reps',
    );
    await expectValidationError(
      await request(app).post('/sets').send({ ...validSet, reps: 8.5 }),
      'reps',
    );
    await expectValidationError(
      await request(app).post('/sets').send({ ...validSet, reps: '8' }),
      'reps',
    );
  });

  it('rejects an rir outside 0–4', async () => {
    const res = await request(app).post('/sets').send({ ...validSet, rir: 5 });

    await expectValidationError(res, 'rir');
  });

  it('rejects a negative load', async () => {
    const res = await request(app).post('/sets').send({ ...validSet, load: -1 });

    await expectValidationError(res, 'load');
  });

  it('rejects a request with no body', async () => {
    const res = await request(app).post('/sets');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('saves nothing when the body is invalid', async () => {
    await request(app).post('/sets').send({ ...validSet, reps: 0 });

    expect(await connection('sets').count({ n: '*' }).first()).toEqual({ n: 0 });
  });
});

describe('PATCH /sets/:id', () => {
  async function createSet() {
    const res = await request(app).post('/sets').send(validSet);
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  it('updates a set from a valid body', async () => {
    const { id } = await createSet();

    const res = await request(app)
      .patch(`/sets/${id}`)
      .send({ ...validSet, reps: 10, load: 62.5, rir: 1, note: 'felt strong' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      reps: 10,
      load: 62.5,
      rir: 1,
      note: 'felt strong',
    });
  });

  it('rejects a partial body, because PATCH overwrites every column', async () => {
    const { id } = await createSet();

    const res = await request(app).patch(`/sets/${id}`).send({ reps: 10 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects an invalid value and leaves the stored set unchanged', async () => {
    const { id } = await createSet();

    const res = await request(app)
      .patch(`/sets/${id}`)
      .send({ ...validSet, reps: -3 });

    await expectValidationError(res, 'reps');
    const stored = await connection('sets').where('id', id).first();
    expect(stored.reps).toBe(8);
  });

  it('still rejects a non-numeric id', async () => {
    const res = await request(app).patch('/sets/abc').send(validSet);

    expect(res.status).toBe(400);
  });
});
