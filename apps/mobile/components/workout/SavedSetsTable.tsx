import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, Pressable } from 'react-native';
import { PreviousSession, SetDisplay } from '../../../api/server/models/set';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Colors, Fonts, RirColors, rirLabel, rirTint } from '@/constants/theme';
import { parseApiDate } from '@/lib/dates';

type SavedSetsTableProps = {
  sets: SetDisplay[];
  onLongPressSet: (set: SetDisplay) => void;
  onPressSet?: (set: SetDisplay) => void;
  onPressNotes?: (set: SetDisplay) => void;
  selectedSetId: number | null;
  // The latest earlier session on this machine. When it has sets, a LAST column
  // replaces NOTE and the sets you have not reached yet show as dashed rows.
  previousSession?: PreviousSession | null;
};

// Column widths shared by the header and the rows so they line up. The last column takes the rest.
const SET_WIDTH = 34;
const KG_WIDTH = 44;
const REPS_WIDTH = 44;
const RIR_WIDTH = 36;
// The narrower widths that leave room for the LAST column.
const SET_WIDTH_WITH_LAST = 30;
const REPS_WIDTH_WITH_LAST = 40;
const RIR_WIDTH_WITH_LAST = 34;

// The API returns RIR as a float (2.0). Round it so legacy half-step values
// (e.g. 1.5) still map to a valid color and label.
function toRir(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

export function SavedSetsTable(props: SavedSetsTableProps) {
  const previous =
    props.previousSession && props.previousSession.sets.length > 0
      ? props.previousSession
      : null;
  const showLast = previous !== null;

  const setWidth = showLast ? SET_WIDTH_WITH_LAST : SET_WIDTH;
  const repsWidth = showLast ? REPS_WIDTH_WITH_LAST : REPS_WIDTH;
  const rirWidth = showLast ? RIR_WIDTH_WITH_LAST : RIR_WIDTH;

  const lastSetNumber = Math.max(0, ...props.sets.map((set) => set.setNumber));
  const upcomingSets =
    previous?.sets.filter((set) => set.setNumber > lastSetNumber) ?? [];
  const lastDate = previous
    ? parseApiDate(previous.performedOn).toLocaleDateString('en-NZ', {
        day: 'numeric',
        month: 'short',
      })
    : '';

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <AppText variant="label" style={[styles.headerLabel, { width: setWidth }]}>
          Set
        </AppText>
        <AppText variant="label" style={[styles.headerLabel, { width: KG_WIDTH }]}>
          Kg
        </AppText>
        <AppText variant="label" style={[styles.headerLabel, { width: repsWidth }]}>
          Reps
        </AppText>
        <AppText variant="label" style={[styles.headerLabel, { width: rirWidth }]}>
          RIR
        </AppText>
        <AppText variant="label" style={[styles.headerLabel, styles.lastColumn]}>
          {showLast ? `Last · ${lastDate}` : 'Note'}
        </AppText>
      </View>

      {props.sets.map((set) => {
        const isSelected = set.id === props.selectedSetId;
        const rir = toRir(set.rir);
        const previousSet = previous?.sets.find(
          (candidate) => candidate.setNumber === set.setNumber,
        );

        const noteContent = (
          <AppText
            variant="caption"
            color={set.note ? 'noteText' : 'placeholder'}
            numberOfLines={1}
            style={styles.noteText}
          >
            {set.note ? set.note : '—'}
          </AppText>
        );

        return (
          <Pressable
            key={set.id}
            onLongPress={() => props.onLongPressSet(set)}
            onPress={() =>
              props.onPressSet ? props.onPressSet(set) : props.onPressNotes?.(set)
            }
            style={[
              styles.row,
              {
                backgroundColor:
                  rir === null ? Colors.surfaceMuted : rirTint(rir),
                borderColor: isSelected ? Colors.text : 'transparent',
              },
            ]}
          >
            <AppText variant="cell" color="mutedText" style={{ width: setWidth }}>
              {set.setNumber}
            </AppText>
            <AppText variant="cell" style={{ width: KG_WIDTH }}>
              {set.load === null ? '—' : set.load}
            </AppText>
            <AppText variant="cell" style={{ width: repsWidth }}>
              {set.reps}
            </AppText>
            <View style={{ width: rirWidth }}>
              {rir === null ? (
                <AppText variant="cell" color="mutedText">
                  —
                </AppText>
              ) : (
                <View style={[styles.rirBadge, { backgroundColor: RirColors[Math.min(rir, 4)] }]}>
                  <AppText style={styles.rirBadgeText} color="onAccent">
                    {rirLabel(rir)}
                  </AppText>
                </View>
              )}
            </View>
            {showLast ? (
              <View style={[styles.lastColumn, styles.lastCell]}>
                <LastValue set={previousSet} />
                {/* Notes are not shown in this layout, so mark the sets that have one.
                    Tapping the row still opens it. */}
                {set.note ? (
                  <Ionicons
                    name="document-text-outline"
                    size={14}
                    color={Colors.mutedText}
                    accessibilityLabel="This set has a note"
                    style={styles.noteIcon}
                  />
                ) : null}
              </View>
            ) : props.onPressNotes ? (
              <Pressable
                onPress={() => props.onPressNotes?.(set)}
                accessibilityLabel={`Edit note for set ${set.setNumber}`}
                style={styles.lastColumn}
              >
                {noteContent}
              </Pressable>
            ) : (
              <View style={styles.lastColumn}>{noteContent}</View>
            )}
          </Pressable>
        );
      })}

      {upcomingSets.map((previousSet, index) => (
        <View
          key={`upcoming-${previousSet.setNumber}`}
          accessibilityLabel={`Set ${previousSet.setNumber} not logged yet. Last time: ${previousSet.load ?? 'no'} kilos, ${previousSet.reps} reps`}
          style={[
            styles.row,
            styles.upcomingRow,
            // The next set to log gets the brighter outline.
            { borderColor: index === 0 ? Colors.mutedText : Colors.border },
          ]}
        >
          <AppText variant="cell" color="mutedText" style={{ width: setWidth }}>
            {previousSet.setNumber}
          </AppText>
          <AppText variant="cell" color="mutedText" style={{ width: KG_WIDTH }}>
            ·
          </AppText>
          <AppText variant="cell" color="mutedText" style={{ width: repsWidth }}>
            ·
          </AppText>
          <AppText variant="cell" color="mutedText" style={{ width: rirWidth }}>
            ·
          </AppText>
          <View style={[styles.lastColumn, styles.lastCell]}>
            <LastValue set={previousSet} />
          </View>
        </View>
      ))}
    </Card>
  );
}

// "77.5 × 8" and the RIR in its effort color. An em dash when that set number
// did not exist last time.
function LastValue(props: { set: PreviousSession['sets'][number] | undefined }) {
  if (props.set === undefined) {
    return (
      <AppText variant="cell" color="mutedText" style={styles.lastText}>
        —
      </AppText>
    );
  }

  const rir = toRir(props.set.rir);

  return (
    <>
      <AppText variant="cell" color="noteText" style={styles.lastText}>
        {props.set.load === null ? '—' : props.set.load} × {props.set.reps}
      </AppText>
      {rir !== null && (
        <AppText
          variant="caption"
          style={[styles.lastRir, { color: RirColors[Math.min(rir, 4)] }]}
        >
          RIR {rirLabel(rir)}
        </AppText>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingTop: 6,
    paddingHorizontal: 6,
    paddingBottom: 8,
    gap: 0,
  },
  headerRow: {
    height: 30,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerLabel: {
    letterSpacing: 1.1,
  },
  row: {
    minHeight: 40,
    marginTop: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  upcomingRow: {
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  lastColumn: {
    flex: 1,
  },
  lastCell: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  lastText: {
    fontSize: 18,
  },
  lastRir: {
    fontSize: 12,
    fontWeight: '700',
  },
  noteIcon: {
    marginLeft: 'auto',
    alignSelf: 'center',
  },
  noteText: {
    fontSize: 13,
    paddingVertical: 8,
  },
  rirBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rirBadgeText: {
    fontFamily: Fonts.display,
    fontSize: 17,
    fontWeight: 'normal', // AppText's default body variant is weight 600; the display font has its own weights
  },
});
