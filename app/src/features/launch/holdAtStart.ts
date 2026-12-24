// The first import of the app (index.ts): the launch screen is held, and its limit runs, before any
// other module is loaded. A call in index.ts would run after all its imports.
import { holdLaunchScreen } from './launchScreen';

holdLaunchScreen();
