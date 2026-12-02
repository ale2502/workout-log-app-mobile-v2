import { useEffect, useState } from 'react';
import type { PreviousSession } from '../../api/server/models/set';
import { getPreviousSession } from '@/lib/api/sets';

// The latest earlier session on the chosen variant, for the "last time" column.
// Returns null while loading, when the variant has no earlier session, or if the
// request fails: the column is a nicety and must never block logging a set.
export function usePreviousSession(
  workoutId: number,
  exerciseVariantId: number | null,
): PreviousSession | null {
  const [result, setResult] = useState<{
    key: string;
    session: PreviousSession | null;
  } | null>(null);

  const key =
    exerciseVariantId === null ? null : `${workoutId}:${exerciseVariantId}`;

  useEffect(() => {
    if (key === null || exerciseVariantId === null) {
      return;
    }

    let isCancelled = false;

    getPreviousSession({ workoutId, exerciseVariantId })
      .then((session) => {
        if (!isCancelled) setResult({ key, session });
      })
      .catch(() => {
        if (!isCancelled) setResult({ key, session: null });
      });

    return () => {
      isCancelled = true;
    };
  }, [key, workoutId, exerciseVariantId]);

  // A result only counts for the variant it was fetched for, so switching
  // variants never shows the old variant's numbers.
  return result !== null && result.key === key ? result.session : null;
}
