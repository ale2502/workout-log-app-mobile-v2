import { z } from 'zod';
import { positiveInt } from './fields';

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date as YYYY-MM-DD')
  .refine((value) => {
    // Rejects dates that match the pattern but do not exist, like 2026-02-31.
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Not a real calendar date');

// Request body for POST /workouts. Both fields are optional: the server
// uses today's date and the default gym for whatever is left out.
export const NewWorkoutSchema = z.object({
  performedOn: calendarDate.optional(),
  gymId: positiveInt.optional(),
});
