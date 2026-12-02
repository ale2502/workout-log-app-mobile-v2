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

let gymId: number;
let exerciseId: number;

beforeEach(async () => {
  await connection('sets').del();
  await connection('workouts').del();
  await connection('exercise_variants').del();
  await connection('exercises').del();
  await connection('gyms').del();

  [{ id: gymId }] = await connection('gyms').insert({ name: 'Test gym' }).returning('id');
  [{ id: exerciseId }] = await connection('exercises')
    .insert({ name: 'Bench press', muscle_group: 'Chest' })
    .returning('id');
});

describe('POST /exercise-variants', () => {
  it('creates a variant', async () => {
    const res = await request(app)
      .post('/exercise-variants')
      .send({ exerciseId, gymId, label: ' Flat bench ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ exerciseId, gymId, label: 'Flat bench' });
  });

  it('rejects ids sent as strings', async () => {
    const res = await request(app)
      .post('/exercise-variants')
      .send({ exerciseId: String(exerciseId), gymId, label: 'Flat bench' });

    expectValidationError(res, 'exerciseId');
  });

  it.each([
    [{ gymId: 1, label: 'x' }, 'exerciseId'],
    [{ exerciseId: 1, label: 'x' }, 'gymId'],
    [{ exerciseId: 1, gymId: 1, label: '  ' }, 'label'],
    [{ exerciseId: 0, gymId: 1, label: 'x' }, 'exerciseId'],
  ])('rejects %j', async (body, path) => {
    expectValidationError(await request(app).post('/exercise-variants').send(body), path);
  });

  it('answers 409 for a duplicate label at the same gym', async () => {
    const body = { exerciseId, gymId, label: 'Flat bench' };
    await request(app).post('/exercise-variants').send(body);
    const res = await request(app).post('/exercise-variants').send(body);

    expect(res.status).toBe(409);
  });
});

describe('PATCH /exercise-variants/:id', () => {
  async function createVariant() {
    const res = await request(app)
      .post('/exercise-variants')
      .send({ exerciseId, gymId, label: 'Old label' });
    return res.body as { id: number };
  }

  it('relabels a variant', async () => {
    const { id } = await createVariant();
    const res = await request(app).patch(`/exercise-variants/${id}`).send({ label: 'New label' });

    expect(res.status).toBe(200);
    expect(res.body.label).toBe('New label');
  });

  it('rejects an empty label and keeps the old one', async () => {
    const { id } = await createVariant();
    const res = await request(app).patch(`/exercise-variants/${id}`).send({ label: '' });

    expectValidationError(res, 'label');
    expect((await connection('exercise_variants').where('id', id).first()).label).toBe('Old label');
  });

  it('answers 404 for a variant that does not exist', async () => {
    const res = await request(app).patch('/exercise-variants/9999').send({ label: 'New' });

    expect(res.status).toBe(404);
  });
});

describe('DELETE /exercise-variants/:id', () => {
  let workoutId: number;

  beforeEach(async () => {
    [{ id: workoutId }] = await connection('workouts').insert({ gym_id: gymId }).returning('id');
  });

  async function createVariant(label: string) {
    const [{ id }] = await connection('exercise_variants')
      .insert({ exercise_id: exerciseId, gym_id: gymId, label })
      .returning('id');
    return id as number;
  }

  async function addSets(variantId: number, count: number) {
    for (let index = 0; index < count; index++) {
      await connection('sets').insert({
        workout_id: workoutId,
        exercise_id: exerciseId,
        exercise_variant_id: variantId,
        set_number: index + 1,
        reps: 8,
        load: 60,
        rir: 2,
      });
    }
  }

  const setsOf = (variantId: number) =>
    connection('sets').where('exercise_variant_id', variantId);

  it('deletes the variant and all of its sets', async () => {
    const variantId = await createVariant('Flat bench');
    await addSets(variantId, 3);

    const res = await request(app).delete(`/exercise-variants/${variantId}`);

    expect(res.status).toBe(204);
    expect(await connection('exercise_variants').where('id', variantId).first()).toBeUndefined();
    expect(await setsOf(variantId)).toHaveLength(0);
  });

  it('leaves the sets of other variants untouched', async () => {
    const deletedId = await createVariant('Flat bench');
    const keptId = await createVariant('Incline bench');
    await addSets(deletedId, 2);
    await addSets(keptId, 3);

    await request(app).delete(`/exercise-variants/${deletedId}`);

    expect(await connection('exercise_variants').where('id', keptId).first()).toBeDefined();
    expect(await setsOf(keptId)).toHaveLength(3);
  });

  it('deletes a variant that has no sets', async () => {
    const variantId = await createVariant('Flat bench');

    const res = await request(app).delete(`/exercise-variants/${variantId}`);

    expect(res.status).toBe(204);
    expect(await connection('exercise_variants').where('id', variantId).first()).toBeUndefined();
  });

  it('answers 404 for a variant that does not exist', async () => {
    const res = await request(app).delete('/exercise-variants/9999');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Variant not found' });
  });

  it('answers 400 for a non-numeric id', async () => {
    const res = await request(app).delete('/exercise-variants/abc');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'exercise variant id must be a number' });
  });
});
