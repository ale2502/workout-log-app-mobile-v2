import { Router } from 'express';
import { SetDataSchema } from 'workout-log-shared';
import * as db from '../db/sets';
import { validateBody } from '../middleware/validate-body';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const workoutIdString = req.query.workoutId;
    const exerciseIdString = req.query.exerciseId;

    if (workoutIdString === undefined || exerciseIdString === undefined) {
      res.status(400).json({ error: 'Could not find workoutId or exerciseId' });
      return;
    }

    const workoutId = Number(workoutIdString);
    const exerciseId = Number(exerciseIdString);

    // isNaN explanation: did workoutId fail to become a real number?
    if (Number.isNaN(workoutId) || Number.isNaN(exerciseId)) {
      res
        .status(400)
        .json({ error: 'workoutId and exerciseId must be numbers' });
      return;
    }

    const sets = await db.getSetsByWorkoutAndExercise(workoutId, exerciseId);
    console.log(sets);
    res.json(sets);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

// The latest earlier session on one machine, for the "last time" column.
// Always 200: "no earlier session" is a normal state, so the body is null.
router.get('/previous', async (req, res) => {
  try {
    const exerciseVariantId = Number(req.query.exerciseVariantId);
    const workoutId = Number(req.query.workoutId);

    if (
      !Number.isInteger(exerciseVariantId) ||
      exerciseVariantId <= 0 ||
      !Number.isInteger(workoutId) ||
      workoutId <= 0
    ) {
      res
        .status(400)
        .json({ error: 'exerciseVariantId and workoutId must be positive numbers' });
      return;
    }

    const session = await db.getPreviousSession(exerciseVariantId, workoutId);
    res.json(session);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.post('/', validateBody(SetDataSchema), async (req, res) => {
  try {
    const newSet = req.body;

    const set = await db.addSet(newSet);
    console.log(set);
    res.status(201).json(set);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.patch('/:id', validateBody(SetDataSchema), async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'set id must be a number' });
      return;
    }

    const updatedSet = req.body;
    const set = await db.updateSetById(id, updatedSet);

    res.json(set);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'set id must be a number' });
      return;
    }

    const deletedCount = await db.deleteSetById(id);

    if (deletedCount === 0) {
      res.status(404).json({ error: 'Set not found' });
      return;
    }

    res.sendStatus(204);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

export default router;
