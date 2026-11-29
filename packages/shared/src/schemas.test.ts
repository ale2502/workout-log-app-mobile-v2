import { describe, expect, it } from 'vitest';
import {
  ExerciseDataSchema,
  GymDataSchema,
  NewExerciseVariantSchema,
  NewWorkoutSchema,
  UpdateExerciseVariantSchema,
} from './index';

describe('GymDataSchema', () => {
  it('accepts a name and trims it', () => {
    const result = GymDataSchema.safeParse({ name: '  Home gym ' });
    expect(result.success && result.data.name).toBe('Home gym');
  });

  it.each([{}, { name: '' }, { name: '   ' }, { name: 5 }, { name: null }])(
    'rejects %j',
    (body) => {
      expect(GymDataSchema.safeParse(body).success).toBe(false);
    },
  );
});

describe('ExerciseDataSchema', () => {
  it('accepts a name and a muscle group', () => {
    expect(
      ExerciseDataSchema.safeParse({ name: 'Bench press', muscleGroup: 'Chest' }).success,
    ).toBe(true);
  });

  it.each([
    { name: 'Bench press' },
    { muscleGroup: 'Chest' },
    { name: ' ', muscleGroup: 'Chest' },
    { name: 'Bench press', muscleGroup: '' },
    { name: 1, muscleGroup: 'Chest' },
  ])('rejects %j', (body) => {
    expect(ExerciseDataSchema.safeParse(body).success).toBe(false);
  });
});

describe('NewExerciseVariantSchema', () => {
  const valid = { exerciseId: 1, gymId: 2, label: 'Hammer Strength' };

  it('accepts a complete body', () => {
    expect(NewExerciseVariantSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    { ...valid, exerciseId: '1' },
    { ...valid, gymId: 0 },
    { ...valid, gymId: 1.5 },
    { ...valid, label: '  ' },
    { exerciseId: 1, gymId: 2 },
  ])('rejects %j', (body) => {
    expect(NewExerciseVariantSchema.safeParse(body).success).toBe(false);
  });
});

describe('UpdateExerciseVariantSchema', () => {
  it('accepts a label', () => {
    expect(UpdateExerciseVariantSchema.safeParse({ label: 'Cable' }).success).toBe(true);
  });

  it.each([{}, { label: '' }, { label: 3 }])('rejects %j', (body) => {
    expect(UpdateExerciseVariantSchema.safeParse(body).success).toBe(false);
  });
});

describe('NewWorkoutSchema', () => {
  it.each([{}, { gymId: 3 }, { performedOn: '2026-11-30' }, { gymId: 3, performedOn: '2026-02-28' }])(
    'accepts %j',
    (body) => {
      expect(NewWorkoutSchema.safeParse(body).success).toBe(true);
    },
  );

  it.each([
    { gymId: 0 },
    { gymId: '3' },
    { performedOn: '30/11/2026' },
    { performedOn: '2026-02-31' },
    { performedOn: '2026-13-01' },
    { performedOn: 20261130 },
  ])('rejects %j', (body) => {
    expect(NewWorkoutSchema.safeParse(body).success).toBe(false);
  });

  it('rejects a missing body', () => {
    expect(NewWorkoutSchema.safeParse(undefined).success).toBe(false);
  });
});
