import { registerRootComponent } from 'expo';

import App from './App';
import { defineBackgroundWork } from './src/background';
import { registerWidget } from './src/widget/update';

// Android can start Since without showing it, so these come first
defineBackgroundWork();
registerWidget();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
