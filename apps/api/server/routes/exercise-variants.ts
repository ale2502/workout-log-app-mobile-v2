import { Router } from 'express';
import {
  NewExerciseVariantSchema,
  UpdateExerciseVariantSchema,
} from 'workout-log-shared';
import * as db from '../db/exercise-variants.ts';
import { validateBody } from '../middleware/validate-body.ts';

const router = Router();

function isUniqueConstraintError(error: unknown) {
  return error instanceof Error && error.message.includes('SQLITE_CONSTRAINT');
}

router.get('/', async (req, res) => {
  try {
    const exerciseId = Number(req.query.exerciseId);
    const gymId = Number(req.query.gymId);

    if (Number.isNaN(exerciseId) || Number.isNaN(gymId)) {
      res.status(400).json({ error: 'exerciseId and gymId must be numbers' });
      return;
    }

    const variants = await db.getExerciseVariants(exerciseId, gymId);
    res.json(variants);
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.post('/', validateBody(NewExerciseVariantSchema), async (req, res) => {
  try {
    const { exerciseId, gymId, label } = req.body;

    const variant = await db.addExerciseVariant({ exerciseId, gymId, label });
    res.status(201).json(variant);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Variant label already exists' });
      return;
    }

    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.patch('/:id', validateBody(UpdateExerciseVariantSchema), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { label } = req.body;

    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'exercise variant id must be a number' });
      return;
    }

    const variant = await db.updateExerciseVariantById(id, label);

    if (!variant) {
      res.status(404).json({ error: 'Variant not found' });
      return;
    }

    res.json(variant);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      res.status(409).json({ error: 'Variant label already exists' });
      return;
    }

    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'exercise variant id must be a number' });
      return;
    }

    const deletedCount = await db.deleteExerciseVariantById(id);

    if (deletedCount === 0) {
      res.status(404).json({ error: 'Variant not found' });
      return;
    }

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).send('Something went wrong');
  }
});

export default router;
