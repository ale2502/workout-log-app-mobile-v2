import { describe, expect, it } from 'vitest';
import { SetDataSchema } from './set';

const validSet = {
  workoutId: 1,
  exerciseId: 2,
  exerciseVariantId: 3,
  setNumber: 1,
  reps: 8,
  load: 60,
  rir: 2,
  note: null,
};

describe('SetDataSchema', () => {
  it('accepts a complete set', () => {
    expect(SetDataSchema.safeParse(validSet).success).toBe(true);
  });

  it('accepts null load, rir and note', () => {
    const result = SetDataSchema.safeParse({
      ...validSet,
      load: null,
      rir: null,
      note: null,
    });
    expect(result.success).toBe(true);
  });

  it('accepts a decimal load', () => {
    expect(SetDataSchema.safeParse({ ...validSet, load: 42.5 }).success).toBe(true);
  });

  it.each(['workoutId', 'exerciseId', 'exerciseVariantId', 'setNumber', 'reps'])(
    'rejects a missing %s',
    (field) => {
      const { [field]: _removed, ...rest } = validSet as Record<string, unknown>;
      expect(SetDataSchema.safeParse(rest).success).toBe(false);
    },
  );

  it.each(['load', 'rir', 'note'])('rejects a missing %s (null is allowed, absent is not)', (field) => {
    const { [field]: _removed, ...rest } = validSet as Record<string, unknown>;
    expect(SetDataSchema.safeParse(rest).success).toBe(false);
  });

  it.each([
    ['reps is 0', { reps: 0 }],
    ['reps is a decimal', { reps: 8.5 }],
    ['reps is a string', { reps: '8' }],
    ['setNumber is negative', { setNumber: -1 }],
    ['workoutId is 0', { workoutId: 0 }],
    ['load is negative', { load: -5 }],
    ['rir is above 4', { rir: 5 }],
    ['rir is negative', { rir: -1 }],
    ['rir is a decimal', { rir: 1.5 }],
    ['note is a number', { note: 5 }],
  ])('rejects when %s', (_name, override) => {
    expect(SetDataSchema.safeParse({ ...validSet, ...override }).success).toBe(false);
  });

  it('rejects a body that is not an object', () => {
    expect(SetDataSchema.safeParse(undefined).success).toBe(false);
    expect(SetDataSchema.safeParse('set').success).toBe(false);
  });
});
