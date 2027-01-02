import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { DerivedItem } from '../domain/items/types';
import { summarySentence } from '../domain/items/display';
import { fonts } from '../theme/tokens';

/** The one-sentence summary in the list's header band. */
export default function SystemStatus({ items }: { items: DerivedItem[] }) {
  if (items.length === 0) return null;
  return (
    <Text style={styles.sentence} testID="summary-card" accessibilityRole="header">
      {summarySentence(items.map((i) => i.status.label))}
    </Text>
  );
}

const styles = StyleSheet.create({
  sentence: { fontFamily: fonts.serif, fontSize: 27, lineHeight: 32, color: '#FFFFFF', marginTop: 12 },
});
