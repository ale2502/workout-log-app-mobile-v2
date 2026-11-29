export interface SetData {
  exerciseId: number;
  workoutId: number;
  exerciseVariantId: number;
  setNumber: number;
  reps: number;
  load: number | null;
  rir: number | null;
  note: string | null;
}

export interface Set extends SetData {
  id: number;
}

export interface SetDisplay {
  id: number;
  exerciseId: number;
  workoutId: number;
  exerciseVariantId: number;
  performedOn: string;
  gymId: number;
  gymName: string;
  exerciseName: string;
  exerciseVariantLabel: string;
  setNumber: number;
  reps: number;
  load: number | null;
  rir: number | null;
  note: string | null;
}

// One set from an earlier session, as shown in the "last time" column.
export interface PreviousSet {
  setNumber: number;
  reps: number;
  load: number | null;
  rir: number | null;
}

// The latest earlier session on one machine.
export interface PreviousSession {
  workoutId: number;
  performedOn: string;
  sets: PreviousSet[];
}
