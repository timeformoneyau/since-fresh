import React, { useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  PanResponder,
} from 'react-native';
import { SinceItem, ItemStatus } from '../types';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { computeItemStatus } from '../utils/statusUtils';
import { intervalProgress, chipLabel, daysAheadText, ringText } from '../domain/items/display';
import { isDateItem } from '../domain/items/due';
import { formatDisplay, formatShort, parseDate } from '../utils/dateUtils';
import {
  colours,
  palette,
  statusColour,
  statusStyle,
  fonts,
  type,
  radius,
  space,
  TAP,
} from '../theme/tokens';
import DaysRing from './DaysRing';
import { isShared, LOOK_AFTER_COPY } from '../domain/household/rules';
import { snoozeNote } from '../domain/snooze/rules';

interface Props {
  item: SinceItem;
  onMarkDone: (item: SinceItem) => void;
  onEdit: (item: SinceItem) => void;
  /** Absent when this person can't delete it (someone else's shared item). */
  onDelete?: (item: SinceItem) => void;
  /** Opens the item screen. */
  onPress?: (item: SinceItem) => void;
  /** The day this phone's snooze ends, while snoozed. */
  snoozedUntil?: string | null;
  /** Who looks after it, as shown ("You" or a name); absent for Anyone. */
  lookedAfter?: string | null;
  /** First and last in its group: the group's rows share one card. */
  first?: boolean;
  last?: boolean;
}

/** Beside the status: when it's due, or when a record dates from. */
function whenText(item: SinceItem, { daysSince, daysUntilDue, nextDueDate }: ItemStatus): string {
  // A date item ("until it's due") always shows its date
  if (isDateItem(item) && nextDueDate !== null) return `due ${formatDisplay(nextDueDate)}`;
  if (nextDueDate === null || daysUntilDue === null) {
    return daysSince <= 0 ? 'Done today' : formatDisplay(parseDate(item.lastDoneDate));
  }
  if (daysSince <= 0) return `Done today, next ${daysAheadText(daysUntilDue)}`;
  return daysUntilDue < 0 ? `due ${formatShort(nextDueDate)}` : daysUntilDue === 0 ? 'due today' : daysAheadText(daysUntilDue);
}

export default function ItemCard({ item, onMarkDone, onEdit, onDelete, onPress, snoozedUntil, lookedAfter, first = true, last = true }: Props) {
  const status = computeItemStatus(item);
  const snoozed = snoozeNote(snoozedUntil, new Date());
  const { label, daysSince, daysUntilDue } = status;
  const ring = ringText(daysSince, isDateItem(item) ? daysUntilDue : null);

  const translateX = useRef(new Animated.Value(0)).current;
  const SWIPE_THRESHOLD = 80;
  const REVEAL_WIDTH = 130;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dy) < 20,
      onPanResponderMove: (_, g) => {
        if (g.dx < 0) {
          translateX.setValue(Math.max(g.dx, -REVEAL_WIDTH));
        }
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx < -SWIPE_THRESHOLD) {
          Animated.spring(translateX, {
            toValue: -REVEAL_WIDTH,
            useNativeDriver: true,
          }).start();
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
    }),
  ).current;

  function closeSwipe() {
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
  }

  function handleDelete() {
    // No confirm dialog: the list offers Undo right after
    closeSwipe();
    onDelete?.(item);
  }

  const progress = intervalProgress(status);
  const once = label === null;

  return (
    <View style={[styles.container, first && styles.first, last && styles.last]} testID={`item-${item.name}`}>
      {/* Swipe actions */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.editBtn]}
          onPress={() => { closeSwipe(); onEdit(item); }}
          testID={`item-${item.name}-edit`}
          accessibilityLabel={`Edit ${item.name}`}
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>Edit</Text>
        </TouchableOpacity>
        {onDelete && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={handleDelete}
            testID={`item-${item.name}-delete`}
            accessibilityLabel={`Delete ${item.name}`}
            accessibilityRole="button"
          >
            <Text style={styles.actionText}>Delete</Text>
          </TouchableOpacity>
        )}
      </View>

      <Animated.View
        style={[styles.card, !first && styles.divider, { transform: [{ translateX }] }]}
        testID={`item-${item.name}-row`}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          style={styles.titleArea}
          onPress={() => onPress?.(item)}
          disabled={!onPress}
          testID={`item-${item.name}-history`}
          accessibilityLabel={`Open ${item.name}. ${ring.label}. ${chipLabel(label)}, ${whenText(item, status)}`}
          accessibilityRole="button"
        >
          <DaysRing
            value={ring.value}
            unit={ring.unit}
            progress={progress}
            colour={statusColour(label)}
            testID={`item-${item.name}-ring`}
            fillTestID={`item-${item.name}-bar`}
          />
          <View style={styles.titleText}>
            <Text style={type.cardTitle}>{item.name}</Text>
            <View style={styles.metaRow}>
              <Text style={[styles.status, { color: statusStyle(label).chipText }]}>{chipLabel(label)}</Text>
              <Text style={type.secondary}>·</Text>
              <Text style={type.secondary} testID={`item-${item.name}-meta`}>{whenText(item, status)}</Text>
            </View>
            {isShared(item) && (
              <View style={styles.metaRow}>
                <Text style={type.secondary} testID={`item-${item.name}-household-tag`}>Household</Text>
                {lookedAfter && <Text style={type.secondary}>·</Text>}
                {lookedAfter && (
                  <Text
                    style={type.secondary}
                    testID={`item-${item.name}-looked-after-tag`}
                    accessibilityLabel={
                      lookedAfter === LOOK_AFTER_COPY.you
                        ? LOOK_AFTER_COPY.youLookAfter
                        : LOOK_AFTER_COPY.theyLookAfter(lookedAfter)
                    }
                  >
                    {lookedAfter}
                  </Text>
                )}
              </View>
            )}
            {snoozed && <Text style={type.secondary} testID={`item-${item.name}-snoozed`}>{snoozed}</Text>}
          </View>
        </TouchableOpacity>
        {!once && (
          <TouchableOpacity
            style={styles.done}
            onPress={() => onMarkDone(item)}
            testID={`item-${item.name}-done`}
            accessibilityLabel={`Mark ${item.name} done`}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="check" size={22} color={palette.navy} />
          </TouchableOpacity>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The rows of a group join into one card; the ends are rounded
  container: { marginHorizontal: space.screen, overflow: 'hidden' },
  first: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  actionsRow: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionBtn: {
    width: 65,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtn: {
    backgroundColor: palette.navy,
  },
  deleteBtn: {
    backgroundColor: colours.destructive,
  },
  actionText: {
    color: '#fff',
    fontSize: 13,
    fontFamily: fonts.semibold,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 78,
  },
  divider: { borderTopWidth: 1, borderTopColor: palette.ground },
  titleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TAP,
    marginRight: 8,
  },
  titleText: { flex: 1, marginLeft: 14 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 4 },
  status: { fontFamily: fonts.semibold, fontSize: 13.5 },
  done: {
    width: TAP,
    height: TAP,
    borderRadius: TAP / 2,
    backgroundColor: palette.doneBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
