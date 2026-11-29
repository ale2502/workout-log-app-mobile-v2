import { z } from 'zod';
import { nonEmptyText, positiveInt } from './fields';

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
