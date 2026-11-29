import { z } from 'zod';
import { nonEmptyText } from './fields';

// Request body for POST /exercises.
export const ExerciseDataSchema = z.object({
  name: nonEmptyText,
  muscleGroup: nonEmptyText,
});
