// The texts of the morning notification and of its section of Réglages (RG-135, mockups of
// 2026-12-19). The numbers of an edition come from features/edition/texts, as its head writes them.

export const notificationTexts = {
  readyTitle: 'Ton édition est prête',
  awaitedTitle: "L'édition du matin",
  awaitedBody: 'Ouvre Hippo pour la recevoir.',
};

export const notificationSettingsTexts = {
  title: 'Notification du matin',
  switchLabel: "Prévenir quand l'édition est prête",
  hour: 'Heure',
  hourSheetTitle: 'Heure de la notification',
  note:
    "Une notification par jour, à cette heure, si l'édition n'est pas encore terminée. Elle donne " +
    "le nombre d'événements et la durée de lecture, jamais leurs titres. iOS ne garantit pas que " +
    "l'iPhone ait reçu l'édition avant : le texte le dit alors.",
  refused: "Les notifications de Hippo sont coupées dans les Réglages de l'iPhone.",
  openSettings: "Autoriser dans les Réglages d'iOS",
  openSettingsHint: "Ouvre la page de Hippo dans les Réglages d'iOS.",
};
