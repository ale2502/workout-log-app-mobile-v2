import { Router } from 'express';
import { GymDataSchema } from 'workout-log-shared';
import * as db from '../db/gyms.ts';
import * as exerciseVariantDb from '../db/exercise-variants.ts';
import { validateBody } from '../middleware/validate-body.ts';

const router = Router();

function isUniqueConstraintError(error: unknown) {
  return error instanceof Error && error.message.includes('SQLITE_CONSTRAINT');
}

router.get('/', async (req, res) => {
  try {
    const gyms = await db.getGyms();
    res.json(gyms);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.post('/', validateBody(GymDataSchema), async (req, res) => {
  try {
    const gym = await db.addGym({ name: req.body.name });
    res.status(201).json(gym);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Gym name already exists' });
      return;
    }

    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.patch('/:id', validateBody(GymDataSchema), async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'gym id must be a number' });
      return;
    }

    const gym = await db.updateGymById(id, { name: req.body.name });

    if (!gym) {
      res.status(404).json({ error: 'Gym not found' });
      return;
    }

    res.json(gym);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Gym name already exists' });
      return;
    }

    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.get('/:id/exercise-variants', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'gym id must be a number' });
      return;
    }

    const variants = await exerciseVariantDb.getExerciseVariantsByGymId(id);
    res.json(variants);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

export default router;
