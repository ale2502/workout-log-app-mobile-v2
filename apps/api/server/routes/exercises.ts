import { Router } from 'express';
import { ExerciseDataSchema } from 'workout-log-shared';
import * as db from '../db/exercises';
import { validateBody } from '../middleware/validate-body';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const exercises = await db.getAllExercises();
    res.json(exercises);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.get('/muscle-groups', async (req, res) => {
  try {
    const muscleGroups = await db.getAllMuscleGroups();
    res.json(muscleGroups);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

// POST - Create new exercise
router.post('/', validateBody(ExerciseDataSchema), async (req, res) => {
  try {
    const exercise = await db.addNewExercise(req.body);
    res.status(201).json(exercise);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

export default router;
