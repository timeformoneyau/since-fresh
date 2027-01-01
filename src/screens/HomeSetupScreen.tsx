import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RootStackParamList } from '../types';
import { createItems, getDerivedItems } from '../domain/items/service';
import { repeatText } from '../domain/items/display';
import {
  DEFAULT_CHOICE, ROUGH_TIMES, isReady, jobsToOffer, toInput, type HomeJob, type JobChoice,
} from '../domain/setup/jobs';
import { needsReminderExplanation } from '../notifications/permissionFlow';
import { formatDisplay, parseDate, todayString } from '../utils/dateUtils';
import DatePickerModal from '../components/DatePickerModal';
import { useToast } from '../components/Toast';
import { palette, colours, fonts, type, radius, space, TAP } from '../theme/tokens';

type Nav = NativeStackNavigationProp<RootStackParamList, 'HomeSetup'>;

/**
 * Tick common jobs, give a rough last time ("Not sure" is a fine answer), and
 * add them all at once. Nothing is saved until the button at the bottom.
 */
export default function HomeSetupScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const [jobs, setJobs] = useState<HomeJob[] | null>(null);
  const [chosen, setChosen] = useState<Record<string, JobChoice>>({});
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDerivedItems()
      .then((items) => setJobs(jobsToOffer(items.map((i) => i.name))))
      .catch(() => setJobs(jobsToOffer([])));
  }, []);

  if (!jobs) return null;

  const picked = jobs.filter((j) => chosen[j.name]);
  const missing = picked.filter((j) => !isReady(j, chosen[j.name]));
  const categories = [...new Set(jobs.map((j) => j.category))];

  function toggle(job: HomeJob) {
    setChosen(({ [job.name]: was, ...rest }) => (was ? rest : { ...rest, [job.name]: DEFAULT_CHOICE }));
  }
  function change(name: string, next: Partial<JobChoice>) {
    setChosen((c) => ({ ...c, [name]: { ...c[name], ...next } }));
  }

  async function handleAdd() {
    setSaving(true);
    try {
      const now = new Date();
      await createItems(picked.map((j) => toInput(j, chosen[j.name], now)));
    } catch {
      setSaving(false);
      showToast({ message: "Couldn't save those. Please try again." });
      return;
    }
    showToast({ message: picked.length === 1 ? 'Added 1 thing' : `Added ${picked.length} things` });
    if (await needsReminderExplanation(true).catch(() => false)) {
      navigation.replace('RemindersPermission');
      return;
    }
    navigation.goBack();
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} testID="home-setup-screen">
        <Text style={type.screenTitle} accessibilityRole="header">Set up my home</Text>
        <Text style={[type.secondary, styles.intro]}>
          Tick what applies. A rough last time is fine, and everything can be changed later. The gaps are common ones, not advice.
        </Text>
        {jobs.length === 0 && (
          <Text style={type.body} testID="home-setup-empty">You already have everything on this list.</Text>
        )}
        {categories.map((category) => (
          <View key={category}>
            <Text style={styles.heading} accessibilityRole="header">{category}</Text>
            {jobs.filter((j) => j.category === category).map((job) => {
              const choice = chosen[job.name];
              return (
                <View key={job.name} style={[styles.card, choice && styles.cardOn]}>
                  <TouchableOpacity
                    style={styles.row}
                    onPress={() => toggle(job)}
                    testID={`setup-${job.name}`}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: !!choice }}
                    accessibilityLabel={`${job.name}, ${caption(job)}`}
                  >
                    <MaterialCommunityIcons
                      name={choice ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={26}
                      color={choice ? palette.navy : palette.muted}
                    />
                    <View style={styles.shrink}>
                      <Text style={type.body}>{job.name}</Text>
                      <Text style={type.secondary}>{caption(job)}</Text>
                    </View>
                  </TouchableOpacity>
                  {choice && !job.until && (
                    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Last done">
                      <Text style={[type.secondary, styles.full]}>Last done</Text>
                      {ROUGH_TIMES.map((t) => (
                        <TouchableOpacity
                          key={t.key}
                          style={[styles.chip, choice.when === t.key && styles.chipOn]}
                          onPress={() => change(job.name, { when: t.key })}
                          testID={`setup-${job.name}-${t.key}`}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: choice.when === t.key }}
                        >
                          <Text style={[styles.chipText, choice.when === t.key && styles.chipTextOn]}>{t.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                  {choice && job.until && (
                    <View style={styles.choices}>
                      <TouchableOpacity
                        style={styles.chip}
                        onPress={() => setPickingFor(job.name)}
                        testID={`setup-${job.name}-due`}
                        accessibilityRole="button"
                      >
                        <Text style={styles.chipText}>
                          {choice.dueDate ? `Due ${formatDisplay(parseDate(choice.dueDate))}` : 'Choose its due date'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
        {missing.length > 0 && (
          <Text style={[type.secondary, styles.hint]} testID="setup-hint">
            {missing.length === 1 ? `${missing[0].name} needs a due date.` : 'Some of these need a due date.'}
          </Text>
        )}
        <TouchableOpacity
          style={[styles.addBtn, (picked.length === 0 || missing.length > 0 || saving) && styles.disabled]}
          onPress={handleAdd}
          disabled={picked.length === 0 || missing.length > 0 || saving}
          testID="setup-add-button"
          accessibilityRole="button"
        >
          <Text style={styles.addText}>
            {picked.length === 0 ? 'Tick something to add' : picked.length === 1 ? 'Add 1 thing' : `Add ${picked.length} things`}
          </Text>
        </TouchableOpacity>
      </View>
      {pickingFor && (
        <DatePickerModal
          value={chosen[pickingFor]?.dueDate ?? todayString()}
          title="Due"
          futureYears={10}
          onConfirm={(d) => { change(pickingFor, { dueDate: d }); setPickingFor(null); }}
          onCancel={() => setPickingFor(null)}
        />
      )}
    </View>
  );
}

function caption(job: HomeJob): string {
  if (!job.until) return repeatText(job.repeatValue, job.repeatUnit);
  return job.repeatValue === null ? 'Once, by its due date' : 'Every year, from its due date';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  content: { paddingHorizontal: space.screen, paddingBottom: 24 },
  intro: { marginTop: 8, lineHeight: 20 },
  heading: { ...type.sectionHeading, marginTop: 24, marginBottom: 10 },
  card: {
    backgroundColor: palette.card,
    borderRadius: radius.tile,
    borderWidth: 1.5,
    borderColor: palette.card,
    marginBottom: 8,
  },
  cardOn: { borderColor: palette.navy },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: TAP + 12 },
  shrink: { flex: 1 },
  full: { width: '100%' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  chip: {
    minHeight: TAP,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: palette.border,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: palette.navy, borderColor: palette.navy },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: palette.ink },
  chipTextOn: { color: '#FFFFFF' },
  bar: {
    paddingHorizontal: space.screen,
    paddingTop: 12,
    backgroundColor: palette.ground,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  hint: { marginBottom: 8 },
  addBtn: {
    backgroundColor: palette.navy,
    borderRadius: radius.button,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  addText: { ...type.button, color: '#FFFFFF' },
});
