import { registerRootComponent } from 'expo';

import App from './App';
import { hydrate } from './src/platform/mirror';
import { initSecure } from './src/platform/secure';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// In the Claude viewer, restore saved data before the app reads it.
hydrate()
  .then(initSecure)
  .catch(() => {})
  .finally(() => registerRootComponent(App));
