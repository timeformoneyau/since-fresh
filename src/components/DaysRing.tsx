import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { palette, fonts } from '../theme/tokens';

interface Props {
  /** The number (or "Today") in the middle, and the small word under it. */
  value: string;
  unit: string;
  /** How much of the ring is filled, 0 to 1; null for an empty ring (once off). */
  progress: number | null;
  colour: string;
  size?: number;
  testID?: string;
  /** Set on the filled part, which is there only when there's progress to show. */
  fillTestID?: string;
}

const STROKE = 4;

/** How far to turn each half of the ring, in degrees, for a fill of 0 to 1. Pure. */
export function ringTurns(progress: number): { right: number; left: number } {
  const angle = Math.min(1, Math.max(0, progress)) * 360;
  return { right: Math.min(angle, 180), left: Math.max(0, angle - 180) };
}

/**
 * Days inside a ring that fills clockwise as the time runs out. Plain views,
 * like LogoMark: an SVG library is native code and would need a new install.
 * Each half clips a half-circle that turns into view.
 */
export default function DaysRing({ value, unit, progress, colour, size = 58, testID, fillTestID }: Props) {
  const circle = { width: size, height: size, borderRadius: size / 2, borderWidth: STROKE };
  const half = { width: size / 2, height: size };
  const turns = progress === null ? null : ringTurns(progress);
  const fontSize = value.length > 4 ? 16 : value.length > 3 ? 19 : 23;

  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <View style={[StyleSheet.absoluteFill, circle, { borderColor: palette.barTrack }]} />
      {turns && (
        <View style={StyleSheet.absoluteFill} testID={fillTestID}>
          <View style={[styles.half, half, { left: size / 2 }]}>
            <View style={[styles.arc, circle, { left: -size / 2, borderTopColor: colour, borderRightColor: colour, transform: [{ rotate: `${turns.right - 135}deg` }] }]} />
          </View>
          {turns.left > 0 && (
            <View style={[styles.half, half, { left: 0 }]}>
              <View style={[styles.arc, circle, { left: 0, borderTopColor: colour, borderRightColor: colour, transform: [{ rotate: `${turns.left + 45}deg` }] }]} />
            </View>
          )}
        </View>
      )}
      <View style={[StyleSheet.absoluteFill, styles.middle]}>
        {/* The ring can't grow, so neither does the text in it; the label beside it does */}
        <Text style={[styles.value, { fontSize, lineHeight: fontSize }]} allowFontScaling={false}>{value}</Text>
        {unit !== '' && <Text style={styles.unit} allowFontScaling={false}>{unit}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { position: 'absolute', top: 0, overflow: 'hidden' },
  arc: { position: 'absolute', top: 0, borderColor: 'transparent' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  value: { fontFamily: fonts.serif, color: palette.ink, includeFontPadding: false },
  unit: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 13, color: palette.muted, includeFontPadding: false },
});
