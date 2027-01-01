import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Switch } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../types';
import { DerivedItem } from '../domain/items/types';
import { getDerivedItems, setMonthAhead } from '../domain/items/service';
import { dueLine } from '../domain/items/display';
import { lookedAfterName } from '../domain/household/service';
import { monthAhead } from '../notifications/monthAhead';
import { loadMonthAhead } from '../notifications/monthAheadStore';
import { formatDisplay } from '../utils/dateUtils';
import { useHousehold } from '../components/useHousehold';
import { useToast } from '../components/Toast';
import { palette, colours, type, radius, space, TAP } from '../theme/tokens';

type Nav = NativeStackNavigationProp<RootStackParamList, 'MonthAhead'>;

/** What's due now and in the next 30 days, and the monthly summary's switch. */
export default function MonthAheadScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const household = useHousehold();
  const [items, setItems] = useState<DerivedItem[] | null>(null);
  const [on, setOn] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getDerivedItems().then(setItems).catch(() => setItems([]));
      loadMonthAhead().then(setOn).catch(() => {});
    }, []),
  );

  async function toggle(next: boolean) {
    setOn(next);
    try {
      await setMonthAhead(next);
    } catch {
      setOn(!next);
      showToast({ message: "Couldn't change that. Please try again." });
    }
  }

  if (!items) return null;
  const { now, soon } = monthAhead(items, new Date());

  const section = (title: string, list: DerivedItem[], testID: string) =>
    list.length > 0 && (
      <View testID={testID}>
        <Text style={styles.heading} accessibilityRole="header">{title}</Text>
        {list.map((item) => {
          const who = lookedAfterName(item, household);
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.row}
              onPress={() => navigation.navigate('Detail', { itemId: item.id })}
              testID={`month-${item.name}`}
              accessibilityRole="button"
            >
              <Text style={type.body}>{item.name}</Text>
              <Text style={type.secondary}>
                {[dueLine(item.status.daysUntilDue!), formatDisplay(item.status.nextDueDate!), who].filter(Boolean).join(' · ')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}
      testID="month-ahead-screen"
    >
      <Text style={type.screenTitle} accessibilityRole="header">The month ahead</Text>
      {now.length + soon.length === 0 && (
        <Text style={[type.body, styles.empty]} testID="month-empty">Nothing due in the next 30 days.</Text>
      )}
      {section('Due now', now, 'month-now')}
      {section('Next 30 days', soon, 'month-soon')}
      <View style={[styles.row, styles.switchRow]}>
        <View style={styles.shrink}>
          <Text style={type.body}>Send me this each month</Text>
          <Text style={type.secondary}>One notification on the 1st, only if something's due.</Text>
        </View>
        <Switch
          value={on}
          onValueChange={toggle}
          testID="month-ahead-switch"
          accessibilityLabel="Send me this each month"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  content: { paddingHorizontal: space.screen },
  heading: { ...type.sectionHeading, marginTop: 24, marginBottom: 10 },
  empty: { marginTop: 16 },
  row: {
    backgroundColor: palette.card,
    borderRadius: radius.tile,
    padding: 14,
    minHeight: TAP + 12,
    marginBottom: 8,
    justifyContent: 'center',
    gap: 2,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24 },
  shrink: { flex: 1 },
});
