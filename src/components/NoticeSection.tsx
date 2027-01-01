import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { noticeOptionsFor, noticeText, type WithNotice } from '../domain/notice/rules';
import { comingUpDays } from '../domain/items/due';
import { palette, fonts, type, radius, TAP } from '../theme/tokens';

/**
 * "First reminder" on the item screen: how far ahead this phone reminds
 * about the item. "Usual" follows the item's gap. Saved straight away.
 */
export default function NoticeSection({
  item,
  onChange,
}: {
  item: WithNotice;
  onChange: (days: number | null) => void | Promise<void>;
}) {
  const [choosing, setChoosing] = useState(false);
  const usual = comingUpDays({ ...item, noticeDays: undefined });
  const current = comingUpDays(item);
  if (usual === null || current === null) return null;

  function choose(days: number | null) {
    setChoosing(false);
    void onChange(days);
  }

  const options: { key: string; label: string; days: number | null }[] = [
    { key: 'usual', label: `Usual (${noticeText(usual)})`, days: null },
    ...noticeOptionsFor(item).map((o) => ({ key: String(o.days), label: o.label, days: o.days })),
  ];

  return (
    <View testID="detail-notice">
      <TouchableOpacity
        style={styles.row}
        onPress={() => setChoosing(!choosing)}
        testID="detail-notice-button"
        accessibilityRole="button"
        accessibilityState={{ expanded: choosing }}
        accessibilityLabel={`First reminder ${noticeText(current)}. Change`}
      >
        <View style={styles.shrink}>
          <Text style={styles.title}>First reminder</Text>
          <Text style={type.secondary} testID="detail-notice-value">{capital(noticeText(current))}</Text>
        </View>
        <Text style={styles.link}>{choosing ? 'Close' : 'Change'}</Text>
      </TouchableOpacity>
      {choosing && (
        <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="First reminder">
          {options.map((o) => {
            const on = (item.noticeDays ?? null) === o.days;
            return (
              <TouchableOpacity
                key={o.key}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => choose(o.days)}
                testID={`notice-${o.key}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TAP },
  shrink: { flex: 1 },
  title: { fontFamily: fonts.bold, fontSize: 15.5, color: palette.ink },
  link: { fontFamily: fonts.semibold, fontSize: 14.5, color: palette.navy },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: {
    minHeight: TAP,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: palette.border,
    backgroundColor: palette.card,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: palette.ink },
  chipTextOn: { color: '#FFFFFF' },
});
