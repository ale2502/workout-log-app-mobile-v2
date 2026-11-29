import { z } from 'zod';

// Building blocks shared by the request schemas.

// A database id, a set number, a rep count: a whole number above 0.
export const positiveInt = z.number().int().positive();

// Required text. Trimmed, so "  Bench  " is stored as "Bench" and a
// whitespace-only string counts as empty.
export const nonEmptyText = z.string().trim().min(1);
