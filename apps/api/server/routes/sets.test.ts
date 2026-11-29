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

describe('GET /sets/previous', () => {
  // Inserts a finished session: one workout with these sets on one machine.
  async function addSession(
    performedOn: string,
    variantId: number,
    sets: Array<{ reps: number; load: number | null; rir: number | null }>,
  ) {
    const [{ id: workoutId }] = await connection('workouts')
      .insert({ gym_id: await gymId(), performed_on: performedOn })
      .returning('id');
    for (const [index, set] of sets.entries()) {
      await connection('sets').insert({
        workout_id: workoutId,
        exercise_id: validSet.exerciseId,
        exercise_variant_id: variantId,
        set_number: index + 1,
        reps: set.reps,
        load: set.load,
        rir: set.rir,
      });
    }
    return workoutId as number;
  }

  async function gymId() {
    return (await connection('gyms').first()).id as number;
  }

  const variantId = () => validSet.exerciseVariantId as number;
  const currentWorkoutId = () => validSet.workoutId as number;

  it('returns null when the machine has no earlier session', async () => {
    const res = await request(app)
      .get('/sets/previous')
      .query({ exerciseVariantId: variantId(), workoutId: currentWorkoutId() });

    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it('returns the sets of the latest earlier session, by set number', async () => {
    // The fixture workout from beforeEach has the lowest id, so the "current"
    // workout is a newer one made last.
    const older = await addSession('2026-11-20', variantId(), [
      { reps: 10, load: 70, rir: 3 },
    ]);
    const latest = await addSession('2026-11-26', variantId(), [
      { reps: 8, load: 77.5, rir: 3 },
      { reps: 7, load: 77.5, rir: 1 },
      { reps: 6, load: null, rir: null },
    ]);
    const [{ id: current }] = await connection('workouts')
      .insert({ gym_id: await gymId() })
      .returning('id');

    const res = await request(app)
      .get('/sets/previous')
      .query({ exerciseVariantId: variantId(), workoutId: current });

    expect(res.status).toBe(200);
    expect(res.body.workoutId).toBe(latest);
    expect(res.body.workoutId).not.toBe(older);
    expect(res.body.performedOn).toContain('2026-11-26');
    expect(res.body.sets).toEqual([
      { setNumber: 1, reps: 8, load: 77.5, rir: 3 },
      { setNumber: 2, reps: 7, load: 77.5, rir: 1 },
      { setNumber: 3, reps: 6, load: null, rir: null },
    ]);
  });

  it('ignores sets on other machines', async () => {
    const [{ id: otherVariant }] = await connection('exercise_variants')
      .insert({
        exercise_id: validSet.exerciseId,
        gym_id: await gymId(),
        label: 'Other bench',
      })
      .returning('id');
    await addSession('2026-11-26', otherVariant, [{ reps: 5, load: 100, rir: 0 }]);
    const [{ id: current }] = await connection('workouts')
      .insert({ gym_id: await gymId() })
      .returning('id');

    const res = await request(app)
      .get('/sets/previous')
      .query({ exerciseVariantId: variantId(), workoutId: current });

    expect(res.body).toBeNull();
  });

  it('ignores the current workout and later ones', async () => {
    await addSession('2026-12-05', variantId(), [{ reps: 9, load: 80, rir: 2 }]);

    const res = await request(app)
      .get('/sets/previous')
      .query({ exerciseVariantId: variantId(), workoutId: currentWorkoutId() });

    expect(res.body).toBeNull();
  });

  it.each([
    [{}],
    [{ exerciseVariantId: 1 }],
    [{ workoutId: 1 }],
    [{ exerciseVariantId: 'abc', workoutId: 1 }],
    [{ exerciseVariantId: 1, workoutId: 0 }],
    [{ exerciseVariantId: 1.5, workoutId: 1 }],
  ])('answers 400 for query %j', async (query) => {
    const res = await request(app).get('/sets/previous').query(query);

    expect(res.status).toBe(400);
  });
});
