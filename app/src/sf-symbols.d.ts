// The names of symbols are those of iOS 16.4, the app's minimum: a name iOS does not know draws
// nothing (category-icons design D1). « 4.2 » is iOS 16.4 in the versions of SF Symbols.
export {};

declare module 'sf-symbols-typescript' {
  interface Overrides {
    SFSymbolsVersion: '4.2';
  }
}
