import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { DEFAULT_VARIANT_LABEL } from 'workout-log-shared';
import { Exercise } from '../../../api/server/models/exercise';
import { SetDisplay } from '../../../api/server/models/set';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { SavedSetsTable } from '@/components/workout/SavedSetsTable';
import { SetForm } from '@/components/workout/SetForm';
import { Chip } from '@/components/workout/MesocycleCard';
import { SetNotesModal } from '@/components/workout/SetNotesModal';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Spacing, rirLabel } from '@/constants/theme';
import { useCurrentMesocycle } from '@/hooks/useCurrentMesocycle';
import { usePreviousSession } from '@/hooks/usePreviousSession';
import { useSetNotes } from '@/hooks/useSetNotes';
import { ApiError } from '@/lib/api/client';
import { getExercises } from '@/lib/api/exercises';
import {
  createExerciseVariant,
  getExerciseVariants,
} from '@/lib/api/exerciseVariants';
import { createSet, deleteSet, getSets, updateSet } from '@/lib/api/sets';
import { getWorkout } from '@/lib/api/workouts';

interface Workout {
  id: number;
  performedOn: string;
  createdAt: string;
  gymId: number;
  gymName: string;
}

interface ExerciseVariant {
  id: number;
  exerciseId: number;
  gymId: number;
  label: string;
}

export default function LogSetScreen() {
  const params = useLocalSearchParams<{
    workoutId: string;
    exerciseId: string;
    exerciseVariantId?: string;
  }>();
  const router = useRouter();
  const workoutId = params.workoutId;
  const exerciseId = params.exerciseId;
  const initialExerciseVariantId =
    params.exerciseVariantId === undefined
      ? null
      : Number(params.exerciseVariantId);

  const [sets, setSets] = useState<SetDisplay[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [exerciseVariants, setExerciseVariants] = useState<ExerciseVariant[]>(
    [],
  );
  const [selectedExerciseVariantId, setSelectedExerciseVariantId] = useState<
    number | null
  >(null);
  const [newVariantLabel, setNewVariantLabel] = useState('');
  const [isAddingVariant, setIsAddingVariant] = useState(false);
  const [isVariantDropdownOpen, setIsVariantDropdownOpen] = useState(false);
  // isLoading is only for the first load of the screen; isSaving is for save/update/delete.
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // They start as a string because React Native inputs give text
  const [reps, setReps] = useState('');
  const [load, setLoad] = useState('');
  // RIR comes from the slider, so it is already a number (null = not recorded).
  const [rir, setRir] = useState<number | null>(null);
  // The note for the next set. The modal edits a separate draft so Close can throw it away.
  const [pendingNote, setPendingNote] = useState('');
  const [pendingNoteDraft, setPendingNoteDraft] = useState('');
  const [isPendingNoteModalVisible, setIsPendingNoteModalVisible] =
    useState(false);
  const [selectedSetId, setSelectedSetId] = useState<number | null>(null);

  // The mesocycle target is display-only; it only shows while a block is running.
  const { status: mesocycleStatus } = useCurrentMesocycle();
  const activeMesocycle =
    mesocycleStatus?.phase === 'training' || mesocycleStatus?.phase === 'deload'
      ? mesocycleStatus
      : null;

  function changeNumberValue(
    value: string,
    // This is the state setter function. For reps, it would be setReps. For load, setLoad.
    // This lets the helper update whichever input you pass in.
    setValue: (newValue: string) => void,
    amount: number,
    maxValue?: number,
  ) {
    const currentValue = value === '' ? 0 : Number(value);
    // Round to 2 decimals: floating point makes 2.2 - 1 = 1.2000000000000002.
    const increasedValue = Math.round((currentValue + amount) * 100) / 100;
    const valueNotBelowZero = Math.max(0, increasedValue);
    const nextValue =
      maxValue === undefined
        ? valueNotBelowZero
        : Math.min(maxValue, valueNotBelowZero);

    // State setter changes back the number into string and add that value to it.
    setValue(String(nextValue));
  }

  const loadWorkout = useCallback(async () => {
    const data: Workout = await getWorkout(Number(workoutId));
    setWorkout(data);
    return data;
  }, [workoutId]);

  const loadExerciseVariants = useCallback(
    async (gymId: number) => {
      const filter = { exerciseId: Number(exerciseId), gymId };
      let data: ExerciseVariant[] = await getExerciseVariants(filter);

      // An exercise with no variants here gets the default one, so logging a
      // set never needs a variant to be set up by hand first.
      if (data.length === 0) {
        try {
          data = [
            await createExerciseVariant({
              ...filter,
              label: DEFAULT_VARIANT_LABEL,
            }),
          ];
        } catch (caughtError) {
          // 409: another request just created it. Load what exists instead.
          if (!(caughtError instanceof ApiError) || caughtError.status !== 409) {
            throw caughtError;
          }
          data = await getExerciseVariants(filter);
        }
      }

      setExerciseVariants(data);
      const routeVariant = data.find(
        (variant) => variant.id === initialExerciseVariantId,
      );
      setSelectedExerciseVariantId((currentValue) => {
        if (currentValue !== null) {
          return currentValue;
        }

        return routeVariant?.id ?? data[0]?.id ?? null;
      });
    },
    [exerciseId, initialExerciseVariantId],
  );

  async function handleAddExerciseVariant() {
    if (workout === null) {
      setError('Could not find workout gym');
      return;
    }

    if (newVariantLabel.trim() === '') {
      setError('Variant label is required');
      return;
    }

    try {
      const variant: ExerciseVariant = await createExerciseVariant({
        exerciseId: Number(exerciseId),
        gymId: workout.gymId,
        label: newVariantLabel,
      });
      setExerciseVariants((currentVariants) => [...currentVariants, variant]);
      setSelectedExerciseVariantId(variant.id);
      setNewVariantLabel('');
      setIsAddingVariant(false);
      setIsVariantDropdownOpen(false);
    } catch {
      setError('Could not add variant');
    }
  }

  function handleSelectExerciseVariant(variantId: number) {
    if (selectedExerciseVariantId !== variantId) {
      handleCancelEdit();
      setSelectedExerciseVariantId(variantId);
    }

    setIsVariantDropdownOpen(false);
  }

  // Save set function
  async function handleSaveSet() {
    setError(null);
    setIsSaving(true);

    if (selectedExerciseVariantId === null) {
      setError('Choose or add a variant before saving');
      setIsSaving(false);
      return;
    }

    const setsForSelectedVariant = sets.filter(
      (set) => set.exerciseVariantId === selectedExerciseVariantId,
    );
    const nextSetNumber = setsForSelectedVariant.length + 1;

    const requestBody = {
      workoutId: Number(workoutId),
      exerciseId: Number(exerciseId),
      exerciseVariantId: selectedExerciseVariantId,
      setNumber: nextSetNumber,
      reps: Number(reps),
      load: load === '' ? null : Number(load),
      rir,
      note: pendingNote === '' ? null : pendingNote,
    };

    try {
      await createSet(requestBody);

      // Only clear the note once it's saved, so a failed save keeps it.
      setPendingNote('');
      await loadSets();
      // later: navigate somewhere or clear the form
    } catch {
      setError('Could not save set');
    } finally {
      setIsSaving(false);
    }
  }

  // Update set function
  async function handleUpdateSet() {
    // Prevent action when no set is selected
    if (selectedSetId === null) {
      return;
    }

    // Find the selected set
    const selectedSet = sets.find((set) => set.id === selectedSetId);

    // Prevent action when selectedSetId is not present on sets list
    if (selectedSet === undefined) {
      setError('Could not find selected set');
      return;
    }

    setError(null);
    setIsSaving(true);

    const requestBody = {
      workoutId: Number(workoutId),
      exerciseId: Number(exerciseId),
      exerciseVariantId: selectedSet.exerciseVariantId,
      setNumber: selectedSet.setNumber,
      reps: Number(reps),
      load: load === '' ? null : Number(load),
      rir,
      // Read the note from the set as it is now: it may have been changed
      // through the note cell after edit mode started.
      note: selectedSet.note ?? null,
    };

    try {
      await updateSet(selectedSetId, requestBody);

      await loadSets();
      // Turn off editing mode and clear the form
      handleCancelEdit();
    } catch {
      setError('Could not update set');
    } finally {
      setIsSaving(false);
    }
  }

  // Delete set function
  async function handleDeleteSet() {
    // Prevent action when no set is selected
    if (selectedSetId === null) {
      return;
    }

    // Find the selected set
    const selectedSet = sets.find((set) => set.id === selectedSetId);

    // Prevent action when selectedSetId is not present on sets list
    if (selectedSet === undefined) {
      setError('Could not find selected set');
      return;
    }

    setError(null);
    setIsSaving(true);

    try {
      await deleteSet(selectedSetId);

      await loadSets();
      handleCancelEdit();
    } catch {
      setError('Could not delete set');
    } finally {
      setIsSaving(false);
    }
  }

  // Load sets function
  const loadSets = useCallback(async () => {
    try {
      const data = await getSets({
        workoutId: Number(workoutId),
        exerciseId: Number(exerciseId),
      });
      setSets(data);
    } catch {
      setError('Could not load sets');
    }
  }, [exerciseId, workoutId]);

  const {
    notesModalSetId,
    notesDraft,
    isSavingNote,
    setNotesDraft,
    openNotes,
    closeNotes,
    clearNotes,
    saveNotes,
  } = useSetNotes({
    sets,
    onSaved: loadSets,
    onError: setError,
  });

  // Selecting sets and populate the set data into the text fields (ready for update)
  function handleLongPressSet(selectedSet: SetDisplay) {
    selectSetForEditing(selectedSet);
    // Add light vibration to long press
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  // Reset input fields and cancel edit mode
  function handleCancelEdit() {
    setSelectedSetId(null);
    setReps('');
    setLoad('');
    setRir(null);
  }

  function selectSetForEditing(selectedSet: SetDisplay) {
    setSelectedSetId(selectedSet.id);
    setReps(String(selectedSet.reps));
    setLoad(selectedSet.load === null ? '' : String(selectedSet.load));
    // The slider only has 0-4+, so older values above 4 load as 4 (and save back as 4).
    setRir(
      selectedSet.rir === null ? null : Math.min(4, Math.round(selectedSet.rir)),
    );
    setSelectedExerciseVariantId(selectedSet.exerciseVariantId);
  }

  function handlePressSet(selectedSet: SetDisplay) {
    // Outside edit mode, tapping a row opens its note
    if (selectedSetId === null) {
      openNotes(selectedSet);
      return;
    }

    // If selected set is equal the one tapped, deselect it and return
    if (selectedSetId === selectedSet.id) {
      handleCancelEdit();
      return;
    }

    // If there's a selected which is not the one tapped, selected this one
    selectSetForEditing(selectedSet);
  }

  function openPendingNote() {
    setPendingNoteDraft(pendingNote);
    setIsPendingNoteModalVisible(true);
  }

  // Saving only stores the note on the screen; it's sent with the next set.
  function savePendingNote() {
    setPendingNote(pendingNoteDraft.trim());
    setIsPendingNoteModalVisible(false);
  }

  useEffect(() => {
    async function loadExercises() {
      const data = await getExercises();
      setExercises(data);
    }

    async function loadScreen() {
      setError(null);
      setIsLoading(true);

      try {
        const workoutData = await loadWorkout();
        await Promise.all([
          loadExercises(),
          loadExerciseVariants(workoutData.gymId),
          loadSets(),
        ]);
      } catch {
        setError('Could not load workout data');
      } finally {
        setIsLoading(false);
      }
    }

    loadScreen();
  }, [loadExerciseVariants, loadSets, loadWorkout]);

  const chosenExercise = exercises.find(
    (exercise) => exercise.id.toString() === exerciseId,
  );
  const setsForSelectedVariant = sets.filter(
    (set) => set.exerciseVariantId === selectedExerciseVariantId,
  );
  const selectedExerciseVariant = exerciseVariants.find(
    (variant) => variant.id === selectedExerciseVariantId,
  );
  const nextSetNumber = setsForSelectedVariant.length + 1;
  const editingSetNumber =
    sets.find((set) => set.id === selectedSetId)?.setNumber ?? null;
  // Last time on this variant, shown beside today's sets.
  const previousSession = usePreviousSession(
    Number(workoutId),
    selectedExerciseVariantId,
  );

  const backButton = (
    <IconButton accessibilityLabel="Go back" onPress={() => router.back()}>
      <Ionicons name="chevron-back" size={22} color={Colors.text} />
    </IconButton>
  );

  // The stack header is hidden on every state, so loading and error keep a back button.
  if (isLoading) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Screen contentStyle={styles.content}>
          {backButton}
          <AppText color="mutedText">Loading exercises...</AppText>
        </Screen>
      </>
    );
  }

  if (error) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Screen contentStyle={styles.content}>
          {backButton}
          <AppText color="destructive">{error}</AppText>
        </Screen>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Screen scroll contentStyle={styles.content}>
        <View style={styles.headerRow}>
          {backButton}
          <View style={styles.setPill}>
            <AppText variant="label" color="accent" style={styles.setPillText}>
              {editingSetNumber === null
                ? `Set ${nextSetNumber}`
                : `Editing set ${editingSetNumber}`}
            </AppText>
          </View>
        </View>

        <View style={styles.titleBlock}>
          <AppText variant="title">{chosenExercise?.name}</AppText>
          {/* Tapping the variant name opens the variant picker below. */}
          <AppText variant="caption" color="mutedText">
            {chosenExercise?.muscleGroup} · {workout?.gymName} ·{' '}
            <AppText
              variant="caption"
              color="accent"
              accessibilityRole="button"
              accessibilityLabel="Choose variant"
              onPress={() =>
                setIsVariantDropdownOpen((currentValue) => !currentValue)
              }
            >
              {selectedExerciseVariant?.label ?? 'Choose variant'}{' '}
              {isVariantDropdownOpen ? '▴' : '▾'}
            </AppText>
          </AppText>
          {activeMesocycle && (
            <View style={styles.mesocycleChips}>
              <Chip
                text={`WEEK ${activeMesocycle.week} · ${activeMesocycle.phase === 'deload' ? 'DELOAD' : 'TRAINING'}`}
                accessibilityLabel={`Week ${activeMesocycle.week}, ${activeMesocycle.phase}`}
              />
              <Chip
                text={`TARGET RIR ${rirLabel(activeMesocycle.targetRir)}`}
                accessibilityLabel={`Target RIR ${activeMesocycle.targetRir >= 4 ? '4 plus' : activeMesocycle.targetRir}`}
                rir={activeMesocycle.targetRir}
              />
            </View>
          )}
        </View>

        {isVariantDropdownOpen && (
          <View style={styles.variantPanel}>
            <AppText
              variant="caption"
              color="mutedText"
              style={styles.variantPanelRow}
            >
              A gym might have different variants of the same exercise and it
              can change the movement, load feel, and effort, so tracking the
              exact variant keeps your history accurate.
            </AppText>

            {exerciseVariants.map((variant) => {
              const isSelected = variant.id === selectedExerciseVariantId;

              return (
                <Pressable
                  key={variant.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  style={[
                    styles.variantPanelRow,
                    styles.variantOption,
                    isSelected && styles.variantOptionSelected,
                  ]}
                  onPress={() => handleSelectExerciseVariant(variant.id)}
                >
                  <AppText variant="body">{variant.label}</AppText>
                </Pressable>
              );
            })}

            <View style={[styles.variantPanelRow, styles.variantOption]}>
              {isAddingVariant ? (
                <View style={styles.addVariant}>
                  <TextInput
                    style={styles.variantInput}
                    placeholder="Variant label"
                    placeholderTextColor={Colors.placeholder}
                    value={newVariantLabel}
                    onChangeText={setNewVariantLabel}
                  />
                  <View style={styles.addVariantActions}>
                    <Pressable onPress={() => setIsAddingVariant(false)}>
                      <AppText color="mutedText">Cancel</AppText>
                    </Pressable>
                    <Pressable onPress={handleAddExerciseVariant}>
                      <AppText color="accent">Add</AppText>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable onPress={() => setIsAddingVariant(true)}>
                  <AppText color="accent">+ Add variant</AppText>
                </Pressable>
              )}
            </View>
          </View>
        )}

        <SetForm
          reps={reps}
          load={load}
          rir={rir}
          onChangeReps={setReps}
          onChangeLoad={setLoad}
          onChangeRir={setRir}
          onDecreaseReps={() => changeNumberValue(reps, setReps, -1)}
          onIncreaseReps={() => changeNumberValue(reps, setReps, 1)}
          onDecreaseLoad={() => changeNumberValue(load, setLoad, -1)}
          onIncreaseLoad={() => changeNumberValue(load, setLoad, 1)}
          onSave={handleSaveSet}
          onUpdate={handleUpdateSet}
          onDelete={handleDeleteSet}
          onCancel={handleCancelEdit}
          onPressNote={openPendingNote}
          pendingNote={pendingNote}
          isSaving={isSaving}
          // If selectedSetId is different than null, this becomes true, which means edit mode is active
          isEditing={selectedSetId !== null}
          nextSetNumber={nextSetNumber}
          editingSetNumber={editingSetNumber}
          targetRir={activeMesocycle?.targetRir}
          targetHint={
            activeMesocycle
              ? activeMesocycle.phase === 'deload'
                ? '• = deload target'
                : `• = week ${activeMesocycle.week} target`
              : undefined
          }
        />

        <SavedSetsTable
          sets={setsForSelectedVariant}
          previousSession={previousSession}
          onLongPressSet={handleLongPressSet}
          onPressSet={handlePressSet}
          selectedSetId={selectedSetId}
          onPressNotes={openNotes}
        />
      </Screen>

      <SetNotesModal
        visible={notesModalSetId !== null}
        note={notesDraft}
        isSaving={isSavingNote}
        onChangeNote={setNotesDraft}
        onClose={closeNotes}
        onSave={saveNotes}
        onDelete={clearNotes}
      />

      {/* A second modal for the next set's note. It never calls the API. */}
      <SetNotesModal
        visible={isPendingNoteModalVisible}
        note={pendingNoteDraft}
        isSaving={false}
        onChangeNote={setPendingNoteDraft}
        onClose={() => setIsPendingNoteModalVisible(false)}
        onSave={savePendingNote}
        onDelete={() => setPendingNoteDraft('')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  setPill: {
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  setPillText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  titleBlock: {
    gap: Spacing.xs,
  },
  mesocycleChips: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  variantPanel: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  variantPanelRow: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  variantOption: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  variantOptionSelected: {
    backgroundColor: Colors.surfaceMuted,
  },
  addVariant: {
    gap: Spacing.sm,
  },
  addVariantActions: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  variantInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    color: Colors.text,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
});
