import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../types';
import { getDerivedItemById, updateItem } from '../domain/items/service';
import { DETAILS_COPY } from '../domain/items/details';
import { LIMITS } from '../domain/sync/limits';
import { palette, colours, type, radius, space } from '../theme/tokens';
import { useToast } from '../components/Toast';
import KeyboardSafeView from '../components/KeyboardSafeView';

type Nav = NativeStackNavigationProp<RootStackParamList, 'EditDetails'>;
type Route = RouteProp<RootStackParamList, 'EditDetails'>;

/** Write or change an item's details. */
export default function EditDetailsScreen() {
  const navigation = useNavigation<Nav>();
  const { itemId } = useRoute<Route>().params;
  const insets = useSafeAreaInsets();
  const showToast = useToast();
  const [name, setName] = useState<string | null>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    (async () => {
      const item = await getDerivedItemById(itemId);
      if (!item) { navigation.goBack(); return; }
      setName(item.name);
      setText(item.details ?? '');
    })();
  }, [itemId, navigation]);

  async function handleSave() {
    try {
      await updateItem(itemId, { details: text });
      navigation.goBack();
    } catch {
      showToast({ message: "Couldn't save that. Please try again." });
    }
  }

  if (name === null) return null;

  return (
    <KeyboardSafeView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 40 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={type.screenTitle} accessibilityRole="header">{DETAILS_COPY.heading}</Text>
        <Text style={[type.secondary, styles.subtitle]}>{name}</Text>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={DETAILS_COPY.hint}
          placeholderTextColor={palette.muted}
          multiline
          textAlignVertical="top"
          maxLength={LIMITS.details}
          autoFocus
          testID="details-input"
          accessibilityLabel={DETAILS_COPY.heading}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={handleSave} testID="details-save-button" accessibilityRole="button">
          <Text style={styles.primaryBtnText}>Save</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardSafeView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  content: { padding: space.screen, paddingTop: 8 },
  subtitle: { marginTop: 2, marginBottom: 16 },
  input: {
    ...type.body,
    minHeight: 140,
    maxHeight: 260,
    borderRadius: 14,
    backgroundColor: palette.card,
    padding: 14,
  },
  primaryBtn: {
    minHeight: 54,
    borderRadius: radius.button,
    backgroundColor: palette.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  primaryBtnText: { ...type.button, color: '#FFFFFF' },
});
