import { createContext } from 'react';

/**
 * Whether the tab a screen is in is the one shown. True outside the tabs (sheets), and for a tab
 * below a sheet: its content is still seen.
 */
export const TabFocusContext = createContext(true);
