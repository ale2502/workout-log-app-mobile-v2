import { z } from 'zod';
import { nonEmptyText } from './fields';

// Request body for POST /gyms and PATCH /gyms/:id.
export const GymDataSchema = z.object({
  name: nonEmptyText,
});
