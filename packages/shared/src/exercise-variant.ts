import { z } from 'zod';
import { nonEmptyText, positiveInt } from './fields';

// The variant Log Set creates on first use for exercises that have no variations
// (a barbell bench press is the same everywhere), so a set always has a variant.
export const DEFAULT_VARIANT_LABEL = 'Default variant';

// Request body for POST /exercise-variants.
export const NewExerciseVariantSchema = z.object({
  exerciseId: positiveInt,
  gymId: positiveInt,
  label: nonEmptyText,
});

// Request body for PATCH /exercise-variants/:id (only the label can change).
export const UpdateExerciseVariantSchema = z.object({
  label: nonEmptyText,
});
