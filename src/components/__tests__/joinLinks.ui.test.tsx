import React from 'react';
import { Linking } from 'react-native';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import JoinLinks, { resetJoinLinks } from '../JoinLinks';
import { ToastProvider } from '../Toast';
import HouseholdSetupScreen from '../../screens/HouseholdSetupScreen';
import { joinLink, joinMessage } from '../../domain/household/joinLink';
import { getSignedInUser } from '../../domain/auth/service';
import type { RootStackParamList } from '../../types';

jest.mock('../../lib/supabase', () => ({ isCloudSyncConfigured: () => true, getSupabase: () => null, requireSupabase: jest.fn() }));
jest.mock('../../domain/auth/service', () => ({ getSignedInUser: jest.fn() }));

const Stack = createNativeStackNavigator<RootStackParamList>();
const Blank = () => null;
const signedIn = getSignedInUser as jest.Mock;
// The navigation container listens for links too
const listeners: Array<(e: { url: string }) => void> = [];
const sendUrl = (e: { url: string }) => listeners.forEach((fn) => fn(e));

function Harness() {
  const navigation = useNavigationContainerRef<RootStackParamList>();
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <NavigationContainer ref={navigation}>
          <Stack.Navigator>
            <Stack.Screen name="Main" component={Blank} />
            <Stack.Screen name="SignIn" component={Blank} options={{ title: 'Sign in here' }} />
            <Stack.Screen name="Account" component={Blank} />
            <Stack.Screen name="HouseholdSetup" component={HouseholdSetupScreen} />
          </Stack.Navigator>
          <JoinLinks navigation={navigation} />
        </NavigationContainer>
      </ToastProvider>
    </SafeAreaProvider>
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  resetJoinLinks();
  listeners.length = 0;
  signedIn.mockResolvedValue({ email: 'a@example.com' });
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, fn: typeof sendUrl) => {
    listeners.push(fn);
    return { remove: () => {} };
  }) as never);
});

it('a link that opened the app fills in the code; nothing is joined by itself', async () => {
  (Linking.getInitialURL as jest.Mock).mockResolvedValue(joinLink('ABCD-EFG2'));
  render(<Harness />);
  expect((await screen.findByTestId('household-first-input')).props.value).toBe('ABCD-EFG2');
  expect(screen.getByTestId('household-submit-button')).toBeTruthy();
});

it('signed out, it asks for sign-in first and opens the join screen afterwards', async () => {
  signedIn.mockResolvedValue(null);
  (Linking.getInitialURL as jest.Mock).mockResolvedValue(joinLink('ABCD-EFG2'));
  const { unmount } = render(<Harness />);
  await screen.findByText(/Sign in first/);
  expect(screen.queryByTestId('household-first-input')).toBeNull();
  // Signing in replaces the screen tree (App.tsx); the same link is still reported
  unmount();
  signedIn.mockResolvedValue({ email: 'a@example.com' });
  render(<Harness />);
  expect((await screen.findByTestId('household-first-input')).props.value).toBe('ABCD-EFG2');
});

it('already in a household, it says so instead', async () => {
  await AsyncStorage.setItem('@since_household_v1', JSON.stringify({
    userId: 'me', household: { id: 'h', name: 'Home', members: [{ userId: 'me', displayName: 'A', role: 'owner' }] }, mutes: [],
  }));
  render(<Harness />);
  await waitFor(() => expect(Linking.addEventListener).toHaveBeenCalled());
  act(() => sendUrl({ url: joinLink('ABCD-EFG2') }));
  expect(await screen.findByText(/already in a household/)).toBeTruthy();
});

it('other links do nothing, and the whole message can be pasted into the box', async () => {
  render(<Harness />);
  await waitFor(() => expect(Linking.addEventListener).toHaveBeenCalled());
  act(() => sendUrl({ url: 'since://something-else?code=ABCD-EFG2' }));
  expect(screen.queryByTestId('household-first-input')).toBeNull();
  act(() => sendUrl({ url: joinLink('ABCD-EFG2') }));
  const box = await screen.findByTestId('household-first-input');
  fireEvent.changeText(box, joinMessage('WXYZ-2345'));
  expect(screen.getByTestId('household-first-input').props.value).toBe('WXYZ-2345');
});
