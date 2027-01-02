import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { offerWidget } from '../widget/update';
import { colours, fonts, radius, TAP } from '../theme/tokens';
import { useToast } from './Toast';

/** Settings/Account: put the widget on the home screen. */
export default function WidgetSection() {
  const showToast = useToast();
  if (Platform.OS !== 'android') return null;

  async function add() {
    if (!(await offerWidget())) {
      showToast({ message: 'Press and hold your home screen, choose Widgets, then Since' });
    }
  }

  return (
    <View style={styles.section}>
      <Text style={styles.label}>Home screen</Text>
      <Text style={styles.body}>See what's next without opening Since.</Text>
      <TouchableOpacity style={styles.button} onPress={add} testID="settings-add-widget" accessibilityRole="button">
        <Text style={styles.buttonText}>Add the widget</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 28 },
  label: {
    fontSize: 11,
    fontFamily: fonts.semibold,
    color: colours.textMuted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colours.textSecondary, marginBottom: 10, lineHeight: 20 },
  button: {
    minHeight: TAP,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colours.border,
    backgroundColor: colours.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.medium, fontSize: 15, color: colours.textPrimary },
});
