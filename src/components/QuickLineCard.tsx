import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette, fonts, type, radius, space, TAP } from '../theme/tokens';

/**
 * "Say or type it in one line", at the top of Add: fills in the form below to
 * check and save (domain/quick/parse.ts). Speaking uses the keyboard's own
 * microphone, so the app needs no permission for it.
 */
export default function QuickLineCard({
  line,
  onLine,
  onFillIn,
  filled,
}: {
  line: string;
  onLine: (line: string) => void;
  /** False when there was nothing to go on. */
  onFillIn: () => boolean;
  filled: boolean;
}) {
  const [open, setOpen] = useState(filled);
  const [unclear, setUnclear] = useState(false);

  if (!open) {
    return (
      <TouchableOpacity style={styles.link} onPress={() => setOpen(true)} testID="add-quick-open" accessibilityRole="button">
        <MaterialCommunityIcons name="microphone-outline" size={20} color={palette.navy} />
        <Text style={styles.linkText}>Say or type it in one line</Text>
      </TouchableOpacity>
    );
  }

  const fillIn = () => setUnclear(!onFillIn());

  return (
    <View style={styles.card}>
      <TextInput
        style={styles.input}
        value={line}
        onChangeText={(t) => { onLine(t); setUnclear(false); }}
        placeholder="Dentist every 6 months, last went 3 March"
        placeholderTextColor={palette.muted}
        autoFocus={!filled}
        returnKeyType="done"
        onSubmitEditing={fillIn}
        maxLength={300}
        testID="add-quick-input"
        accessibilityLabel="Say or type it in one line"
      />
      <View style={styles.row}>
        <Text style={[type.secondary, styles.help]} testID="add-quick-help" accessibilityLiveRegion="polite">
          {unclear
            ? 'Start with what it is, like "Dentist every 6 months".'
            : filled
              ? 'Filled in below. Check it, then save.'
              : "To speak, tap the microphone on your keyboard."}
        </Text>
        <TouchableOpacity style={styles.button} onPress={fillIn} testID="add-quick-fill" accessibilityRole="button">
          <Text style={styles.buttonText}>Fill in</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: TAP },
  linkText: { fontFamily: fonts.semibold, fontSize: 15, color: palette.navy },
  card: { backgroundColor: palette.card, borderRadius: radius.card, padding: space.cardPadding },
  input: { ...type.body, minHeight: 52, borderRadius: 14, backgroundColor: palette.inputBg, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  help: { flex: 1 },
  button: {
    minHeight: TAP,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: palette.navy,
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.semibold, fontSize: 15, color: '#FFFFFF' },
});
