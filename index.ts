import { registerRootComponent } from 'expo';

import App from './App';
import { hydrate } from './src/platform/mirror';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// In the Claude viewer, restore saved data before the app reads it.
hydrate().finally(() => registerRootComponent(App));
