import { z } from 'zod';

const positiveInt = z.number().int().positive();

// Request body for POST /sets and PATCH /sets/:id. PATCH overwrites every
// column, so both routes take the whole set, not a diff. `load`, `rir` and
// `note` must be present, but may be null ("not recorded").
export const SetDataSchema = z.object({
  workoutId: positiveInt,
  exerciseId: positiveInt,
  exerciseVariantId: positiveInt,
  setNumber: positiveInt,
  reps: positiveInt,
  load: z.number().nonnegative().nullable(),
  // Same scale as the RIR slider: 0–4, where 4 means "4+".
  rir: z.number().int().min(0).max(4).nullable(),
  note: z.string().nullable(),
});

export type SetInput = z.infer<typeof SetDataSchema>;
