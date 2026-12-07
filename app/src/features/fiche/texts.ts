// Every text of the fiche screen and its accessibility labels (design D10 to D13, « Texts »),
// as the mockups E1 to G6 give them. Pure: no React.

/** Between « and », and before %, never on two lines. */
export const NO_BREAK_SPACE = ' ';

export const noticeTexts = {
  private: "Privé · jamais envoyé à l'IA",
  partial: 'Contenu partiel',
  partialHint: "Ouvre l'original pour la suite.",
  truncated: 'Contenu tronqué',
  truncatedHint: "La page était trop longue : sa fin n'a pas été lue.",
  reanalysis: 'Réanalyse prévue cette nuit',
  reanalysisHint: 'Cette fiche reste affichée jusque-là.',
} as const;

export const analysisTexts = {
  extracted: 'Fiche prévue cette nuit',
  extractedHint: 'Hippo analyse les éléments capturés pendant la nuit.',
  queued: 'Lecture de la page en cours…',
  submitted: 'Analyse en cours cette nuit',
  privateHint: "Cet élément n'aura pas de fiche : il reste lisible et cherchable.",
  failed: 'Analyse en échec',
  retry: 'Relancer cette nuit',
  analyze: 'Analyser maintenant · plein tarif',
} as const;

/** The reason of a failed analysis (G3), by `last_error`. */
export const failureReasons = {
  too_long: 'Fiche trop longue',
  invalid_response: "Réponse de l'IA refusée",
  request_errored: "Erreur du service d'analyse",
  storage_failed: 'Enregistrement impossible',
} as const;

export const menuTexts = {
  pin: 'Épingler',
  unpin: 'Ne plus épingler',
  annotate: 'Annoter',
  markRead: 'Marquer comme lu',
  markUnread: 'Marquer comme non lu',
  correct: 'Corriger…',
  retry: 'Réanalyser cette nuit',
  retrySubtitle: 'Tarif du batch',
  analyze: 'Réanalyser maintenant',
  analyzeSubtitle: 'Plein tarif',
  delete: 'Supprimer',
  /** The subtitle of an action that needs the network, offline. */
  needsNetwork: 'Disponible avec le réseau',
  /** The accessibility label of « ⋯ ». */
  more: "Plus d'actions",
} as const;
