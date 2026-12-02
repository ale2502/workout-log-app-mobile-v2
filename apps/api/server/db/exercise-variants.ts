import db from './connection.ts';
import {
  ExerciseVariant,
  ExerciseVariantData,
  ExerciseVariantDisplay,
} from '../models/exercise-variant.ts';

const columns = [
  'id',
  'exercise_id as exerciseId',
  'gym_id as gymId',
  'label',
];

const displayColumns = [
  'exercise_variants.id as id',
  'exercise_variants.exercise_id as exerciseId',
  'exercise_variants.gym_id as gymId',
  'exercise_variants.label as label',
  'exercises.name as exerciseName',
];

export async function getExerciseVariants(
  exerciseId: number,
  gymId: number,
): Promise<ExerciseVariant[]> {
  return db('exercise_variants')
    .where('exercise_id', exerciseId)
    .where('gym_id', gymId)
    .orderBy('label', 'asc')
    .select(columns);
}

export async function addExerciseVariant(
  newVariant: ExerciseVariantData,
): Promise<ExerciseVariant> {
  const [variant] = await db('exercise_variants')
    .insert({
      exercise_id: newVariant.exerciseId,
      gym_id: newVariant.gymId,
      label: newVariant.label.trim(),
    })
    .returning(columns);

  return variant;
}

export async function getExerciseVariantsByGymId(
  gymId: number,
): Promise<ExerciseVariantDisplay[]> {
  return db('exercise_variants')
    .join('exercises', 'exercise_variants.exercise_id', 'exercises.id')
    .where('exercise_variants.gym_id', gymId)
    .orderBy('exercises.name', 'asc')
    .orderBy('exercise_variants.label', 'asc')
    .select(displayColumns);
}

export async function updateExerciseVariantById(
  id: number,
  label: string,
): Promise<ExerciseVariant | undefined> {
  const [variant] = await db('exercise_variants')
    .where('id', id)
    .update({ label: label.trim() })
    .returning(columns);

  return variant;
}

// Deletes a variant together with every set logged on it. sets.exercise_variant_id
// references the variant (no cascade), so the sets must go first. Both deletes run
// in one transaction: if either fails, neither is applied, so we can never end up
// with the sets gone but the variant still there (or the other way round).
export async function deleteExerciseVariantById(id: number): Promise<number> {
  return db.transaction(async (trx) => {
    await trx('sets').where('exercise_variant_id', id).delete();
    const deletedCount: number = await trx('exercise_variants').where('id', id).delete();
    return deletedCount;
  });
}
