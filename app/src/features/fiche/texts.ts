// Every text of the fiche screen and its accessibility labels (design D10 to D13, « Texts »),
// as the mockups E1 to G6 give them. Pure: no React.
import {
  originalPortions,
  readServings,
  servingsText,
  type Servings,
} from '@/features/recipe/servings';
import { formatFullDay, formatNextMonthStart } from '@/ui/dates';

/** Between « and », and before %, never on two lines. */
export const NO_BREAK_SPACE = ' ';

export const noticeTexts = {
  private: "Privé · jamais envoyé à l'IA",
  partial: 'Contenu partiel',
  partialHint: "Ouvre l'original pour la suite.",
  /** After `partialHint`: a post of Reddit is never opened (RG-154, `redditSourceOf`). */
  redditHint: {
    address: `Hippo ne lit pas Reddit${NO_BREAK_SPACE}: partage une capture d'écran de la publication pour une fiche plus complète.`,
    preview: `Hippo n'a que l'aperçu de cette publication${NO_BREAK_SPACE}: partage une capture d'écran pour une fiche plus complète.`,
  },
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
  linkOnly: 'Pas de fiche',
  linkOnlyHint:
    "Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés.",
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

/** The reason of a failure in a list (Réglages, « Échecs »): « Analyse en échec » without one. */
export function failureReasonOf(lastError: string | null): string {
  return lastError !== null && Object.hasOwn(failureReasons, lastError)
    ? failureReasons[lastError as keyof typeof failureReasons]
    : analysisTexts.failed;
}

export const menuTexts = {
  pin: 'Épingler',
  unpin: 'Ne plus épingler',
  annotate: 'Annoter',
  note: 'Ma note',
  /** The same for a note item, whose text it is. */
  noteText: 'Le texte de la note',
  markRead: 'Marquer comme lu',
  markUnread: 'Marquer comme non lu',
  stopResuming: 'Ne plus reprendre',
  title: 'Modifier le titre',
  passage: 'Modifier un passage',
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

/** An item the copy does not hold: unknown, or removed while shown (RG-79, RG-97). */
export { ITEM_GONE as GONE } from '@/ui/itemGone';

export const headerTexts = {
  /** An item without category, as its card says (RG-13, G3). */
  unsorted: 'À trier',
  /** An item without type; what VoiceOver reads before the categories and before the type. */
  chooseType: 'Choisir un type',
  file: 'Ranger',
  type: 'Type',
  pinned: 'Épinglé',
  private: 'Privé',
} as const;

/** A passage lifted from the fiche, then written (item-title design D6, fiche-passages D10). */
export const passageTexts = {
  write: 'Modifier',
  annotate: 'Annoter',
  add: 'Ajouter',
  remove: 'Retirer',
  /** Of what is read under « Noté par toi ». */
  delete: 'Supprimer',
  /** What VoiceOver calls the page around it. */
  close: 'Fermer',
  cancel: 'Annuler',
  keep: "C'est bon",
  putBack: 'Remettre',
  /** What says that its words are those of the user, and what is read behind a touch on it. */
  byYou: 'Modifié par toi',
  byYouHint: 'Montre ce que Hippo avait écrit',
  addedByYou: 'Ajouté par toi',
  hippoWrote: 'Hippo avait écrit',
  /** The names of the fields. */
  field: 'Passage',
  quantity: 'Quantité',
  ingredient: 'Ingrédient',
  annotation: 'Annotation',
  /** What an empty card asks for. */
  toAnnotate: 'Écris ce que tu en penses',
  toAdd: 'Écris ce que tu ajoutes',
  /** The line a removed one leaves, said by VoiceOver once it is done, as what follows. */
  removed: 'Passage retiré',
  kept: 'Passage gardé',
  hippoBack: 'Texte de Hippo remis',
  restored: 'Passage remis',
  annotated: 'Annotation gardée',
  added: 'Passage ajouté',
} as const;

/** What an annotation is about, or what the words of a former fiche took the place of (RG-165). */
export const quoteOf = (change: 'annotated' | 'changed', quoted: string): string =>
  `${change === 'annotated' ? 'À propos de' : 'À la place de'}${NO_BREAK_SPACE}: ${quoted}`;

/** What a passage that is added comes right after (RG-164). */
export const afterOf = (line: string): string => `Après${NO_BREAK_SPACE}: ${line}`;

/** The message once words that nothing keeps were taken away, « Annuler » beside it (RG-164). */
export const goneTexts = {
  annotation: 'Annotation retirée.',
  passage: 'Ajout retiré.',
  left: 'Passage supprimé.',
} as const;

/** The title of the item and its two authors (RG-163): « Hippo », since it may come from the page. */
export const titleTexts = {
  field: 'Titre',
  /** Said by VoiceOver once it is done. */
  kept: (title: string) => `Titre gardé : ${title}`,
  back: (title: string) => `Titre de Hippo remis : ${title}`,
} as const;

/** « Hors ligne · N modifications en attente » (G1), the singular a session text. */
export function pendingLine(count: number): string {
  return count === 1
    ? 'Hors ligne · 1 modification en attente'
    : `Hors ligne · ${count} modifications en attente`;
}

/** The headings and labels of the templates (E1 to E5, H1 to I3: the export's labels). */
export const templateTexts = {
  tldr: 'TL;DR',
  keyChanges: 'Ce qui change',
  pitfalls: 'Pièges',
  links: 'Liens',
  goal: 'Objectif',
  prerequisites: 'Prérequis',
  steps: 'Étapes',
  expectedResult: 'Résultat attendu',
  troubleshooting: 'Dépannage',
  keyPoints: 'Points clés',
  /** Session text: a link of a fiche that does not open. */
  linkFailed: "Impossible d'ouvrir le lien.",
  // tip (H1)
  tip: 'Astuce',
  materials: 'Matériel',
  warnings: 'Précautions',
  // recipe (H2, H3)
  servings: 'Portions',
  prepTime: 'Préparation',
  cookTime: 'Cuisson',
  ingredients: 'Ingrédients',
  otherIngredients: 'Autres ingrédients',
  tips: 'Conseils',
  // place (I1)
  place: 'Lieu',
  placeKind: 'Type de lieu',
  city: 'Ville',
  address: 'Adresse',
  openInMaps: 'Ouvrir dans Plans',
  whatToDo: 'À faire',
  practicalInfo: 'Infos pratiques',
  bestTime: 'Meilleur moment',
  website: 'Site',
  // resource (I2)
  name: 'Nom',
  link: 'Lien',
  pricing: 'Prix ou licence',
  whatItIs: "C'est quoi",
  useCases: "Cas d'usage",
  whenToUse: "Quand l'utiliser",
  alternatives: 'Alternatives',
  // note (I3)
  idea: "L'idée",
  leads: 'Pistes',
} as const;

/** « N min » (H2): a time of a recipe, its unit never alone on a line. */
export function minutesText(minutes: number): string {
  return `${minutes}${NO_BREAK_SPACE}min`;
}

/** The portions of a recipe and what follows them (mockups of `recipe-portions`). */
export const portionsTexts = {
  unknown: 'Portions non précisées',
  /** The accessibility labels of « − » and « + ». */
  less: 'Moins de portions',
  more: 'Plus de portions',
  /** An ingredient, once the portions are changed. */
  kept: "Quantité d'origine, non recalculée",
  missing: 'Quantité non précisée',
  /** Its note holds a number, which is not recalculated. */
  note: "Note écrite pour les quantités d'origine",
} as const;

/** The portions shown: those the fiche gives, and those chosen (recipe-portions design D3). */
export type Portions = {
  /** As the fiche writes them; null when it does not. */
  written: string | null;
  /** The same as one number; null when they are not, and the quantities are multiplied. */
  servings: Servings | null;
  /** A number of portions, or what the quantities are multiplied by. */
  chosen: number;
};

export function portionsCaption({ written, servings }: Portions): string {
  if (servings !== null) {
    return templateTexts.servings;
  }
  return isShown(written)
    ? `${templateTexts.servings}${NO_BREAK_SPACE}: ${written}`
    : portionsTexts.unknown;
}

/** « 6 personnes », as written until it is changed, or « Quantités × 2 ». */
export function portionsValue({ written, servings, chosen }: Portions): string {
  if (servings === null) {
    return `Quantités ×${NO_BREAK_SPACE}${chosen === 0.5 ? '½' : chosen}`;
  }
  return chosen === servings.count && written !== null ? written : servingsText(servings, chosen);
}

/** « Recette d'origine : 4 personnes. », once changed; null when it was not one number. */
export function originText({ servings }: Portions): string | null {
  return servings === null
    ? null
    : `Recette d'origine${NO_BREAK_SPACE}: ${sentence(servingsText(servings, servings.count))}`;
}

export function backToOriginText({ servings }: Portions): string {
  return servings === null
    ? "Quantités d'origine"
    : `Revenir à${NO_BREAK_SPACE}${originalPortions(servings)}`;
}

/** Above the steps once the portions are changed: what is missed must not pass for recalculated. */
export function stepsPortionsText({ servings }: Portions): string {
  const origin =
    servings === null ? "les quantités d'origine" : servingsText(servings, servings.count);
  return `En couleur${NO_BREAK_SPACE}: recalculé. Le reste est écrit pour ${sentence(origin)}`;
}

/** A recalculated quantity of a step as VoiceOver reads it, which does not tell its colour. */
export function recalculatedLabel(text: string): string {
  return `${text} (recalculé)`;
}

/** « Pour 2 personnes », over the field of a quantity: it holds the one written, not the one shown. */
export function writtenForText({ servings }: Portions): string {
  return servings === null
    ? "Quantités d'origine"
    : `Pour ${servingsText(servings, servings.count)}`;
}

/** « Pour 6 personnes », on a step of Pas à pas; null when there is nothing to say. */
export function stepPortionsText(portions: Portions): string | null {
  const { servings, chosen } = portions;
  if (servings !== null) {
    return `Pour ${servingsText(servings, chosen)}`;
  }
  return chosen === originalPortions(servings) ? null : portionsValue(portions);
}

/**
 * How big a recipe is, « 4 personnes · 12 ingrédients · 8 étapes », what it does not say left out:
 * « Pour 4 » for a number alone, and portions that are not one number as they are written. Empty
 * when it says nothing.
 */
export function recipeSizeText(recipe: {
  servings: string;
  ingredients: number;
  steps: number;
}): string {
  const servings = readServings(recipe.servings);
  const portions =
    servings === null
      ? recipe.servings.trim()
      : `${servings.unit === '' ? `Pour${NO_BREAK_SPACE}` : ''}${servingsText(servings, servings.count)}`;
  return [portions, countText(recipe.ingredients, 'ingrédient'), countText(recipe.steps, 'étape')]
    .filter((part) => part !== '')
    .join(' · ');
}

/** « 12 ingrédients », « 1 étape »; empty for none. */
function countText(count: number, word: string): string {
  return count === 0 ? '' : `${count}${NO_BREAK_SPACE}${word}${count < 2 ? '' : 's'}`;
}

/** Ended by one sign: « 4 pers. » has its own point, and a text that was cut its « … ». */
function sentence(text: string): string {
  return /[.…?!]$/.test(text) ? text : `${text}.`;
}

/** An optional text of a fiche worth showing: neither absent, null, empty nor blank (as the export). */
export function isShown(text: string | null | undefined): text is string {
  return typeof text === 'string' && text.trim() !== '';
}

/** « Nom : note » of an alternative (I2): what follows its name, the colon kept with it. */
export function alternativeNote(note: string): string {
  return `${NO_BREAK_SPACE}: ${note}`;
}

/** Pas à pas (RG-150, H4). */
export const stepModeTexts = {
  open: 'Pas à pas',
  /** Session texts: the accessibility labels of the « Pas à pas » beside « Étapes ». */
  recipeLabel: 'Suivre la recette pas à pas',
  tutorialLabel: 'Suivre le tutoriel pas à pas',
  close: 'Fermer',
  previous: 'Précédente',
  next: 'Suivante',
  done: 'Terminé',
  awake: "L'écran reste allumé",
  /** The ingredients a step names, and what their quantities are: not those of the step. */
  inThisStep: 'Dans cette étape',
  wholeRecipe: 'Quantités pour toute la recette',
} as const;

/** « Étape N sur M », the title of a page of Pas à pas. */
export function stepPageTitle(step: number, steps: number): string {
  return `Étape ${step} sur ${steps}`;
}

/** « Étape N », above the text of a step in Pas à pas (H4). */
export function stepLabel(step: number): string {
  return `Étape ${step}`;
}

/** What opens Pas à pas, once closed at a step. */
export function resumeStepText(step: number): string {
  return `Reprendre à l'étape ${step}`;
}

export const codeTexts = {
  copy: 'Copier',
  copied: 'Copié',
  /** The accessibility label of « Copier ». */
  copyLabel: 'Copier le code',
} as const;

export const noteTexts = {
  capture: 'Note de capture',
  note: 'Texte de la note',
  /** Session texts: the accessibility labels of « Modifier ». */
  editCapture: 'Modifier la note de capture',
  editNote: 'Modifier le texte de la note',
  /** The sheet, and its field. */
  sheet: 'Ma note',
} as const;

/** What the sheet « Ma note » says of a note no analysis is offered for (`noteOutlookOf`). */
export const noteOutlookTexts = {
  next: 'Ta note comptera à la prochaine analyse.',
  missed: "L'analyse de cette nuit est partie avec l'ancienne note.",
  home: "Un élément privé n'est jamais envoyé à l'IA, sa note non plus.",
} as const;

/** Asked once a changed note is kept (RG-63): its button says the price, its text what is lost. */
export const newAnalysisQuestion = {
  title: "Relancer l'analyse avec cette note ?",
  message: 'La fiche sera remplacée et la lecture reprendra au début.',
  tonight: 'Cette nuit',
  now: 'Maintenant, plein tarif',
  later: 'Plus tard',
} as const;

export const imageTexts = {
  unavailable: 'Image disponible avec le réseau',
  /** Session texts: the accessibility label of the image, the close button of the viewer. */
  enlarge: "Agrandir l'image",
  close: 'Fermer',
} as const;

export const readingTexts = {
  read: 'Lu ✓',
  /** Its accessibility label: the check mark is not read. */
  readLabel: 'Lu',
  /** Session text: the accessibility label of the ✕ of the offer. */
  dismissResume: 'Fermer la reprise',
} as const;

/** The end of a fiche (RG-162): the button of its bar, and the block after all there is to read. */
export const endTexts = {
  read: "J'ai lu",
  heading: 'Et maintenant ?',
  keep: 'Garder à lire',
  /** Above the title of the next fiche, before its minutes. */
  next: 'À lire ensuite',
} as const;

/** « À lire ensuite · 4 min », above the title of the next fiche; its reading time may be unknown. */
export function nextText(minutes: number | null): string {
  return minutes === null ? endTexts.next : `${endTexts.next} · ${minutesText(minutes)}`;
}

/** The next fiche, read as one button. */
export function nextLabel(title: string, minutes: number | null): string {
  return [endTexts.next, title, ...(minutes === null ? [] : [`${minutes} min`])].join(', ');
}

/** What « Lu », « Épingler », their opposite and « Ne plus reprendre » say they did (item-gestures). */
export const itemDoneTexts = {
  read: 'Lu.',
  unread: 'Non lu.',
  pinned: 'Épinglé.',
  unpinned: 'Plus épinglé.',
  stopped: 'Plus à reprendre.',
  deleted: 'Supprimé.',
} as const;

/** « Reprendre à N % » (E3): the drawn text, its percent sign never alone on a line. */
export function resumeText(percent: number): string {
  return `Reprendre à ${percent}${NO_BREAK_SPACE}%`;
}

/** The same, read by VoiceOver, with plain spaces. */
export function resumeLabel(percent: number): string {
  return `Reprendre à ${percent} %`;
}

/** The « Sommaire » of a fiche (RG-149). */
export const contentsTexts = {
  title: 'Sommaire',
  top: 'Début de la fiche',
  here: 'Tu es ici',
} as const;

/** The place of a section among them, as the reading bar says it: « 2 sur 5 ». */
export function placeText(section: number, of: number): string {
  return `${section} sur ${of}`;
}

/** « Sommaire, 6 sections, lu à 42 % »: the reading bar, whatever it shows. */
export function contentsButtonLabel(sections: number, percent: number): string {
  return `${contentsTexts.title}, ${sections} sections, ${readLabel(percent)}`;
}

/** What VoiceOver reads of a line: « Pièges, section 4 sur 6, tu es ici ». */
export function contentsLineLabel(
  title: string,
  { rank, here }: { rank?: { section: number; of: number }; here: boolean },
): string {
  return [
    title,
    ...(rank === undefined ? [] : [`section ${rank.section} sur ${rank.of}`]),
    ...(here ? ['tu es ici'] : []),
  ].join(', ');
}

/** « Revenir à N % »: the place read before going to a section. */
export function backText(percent: number): string {
  return `Revenir à ${percent}${NO_BREAK_SPACE}%`;
}

/** The same, read by VoiceOver, with plain spaces. */
export function backLabel(percent: number): string {
  return `Revenir à ${percent} %`;
}

/** F5: the immediate analysis, its price said before it is sent (RG-33, RG-63). */
export const analyzeConfirmation = {
  title: 'Réanalyser maintenant ?',
  message:
    "L'analyse part tout de suite, au plein tarif, environ deux fois le prix de la nuit. La fiche sera remplacée et la lecture reprendra au début. Tes corrections et annotations sont gardées.",
  verb: 'Réanalyser',
  /** Not a deletion: « Réanalyser » is not red. */
  destructive: false,
} as const;

/** The first analysis of an item, asked before the night (RG-33): there is no fiche to replace. */
export const firstAnalysisConfirmation = {
  title: 'Analyser maintenant ?',
  message: "L'analyse part tout de suite, au plein tarif, environ deux fois le prix de la nuit.",
  verb: 'Analyser',
  destructive: false,
} as const;

/** F6: the deletion (RG-79). */
export const deleteConfirmation = {
  title: 'Supprimer cet élément ?',
  message: 'La fiche, le contenu extrait et les images sont supprimés pour de bon.',
  verb: 'Supprimer',
} as const;

export const actionTexts = {
  /** While the immediate analysis waits (F5). */
  analyzing: 'Analyse en cours…',
  /** Under it, for a reel whose voice is listened to and screen read first (RG-106, RG-107). */
  listeningAndLooking: "Hippo écoute la voix et lit l'écran, c'est un peu plus long.",
  /** Its voice alone. */
  listening: "Hippo écoute aussi la voix, c'est un peu plus long.",
  /** Its screen alone. */
  looking: "Hippo lit aussi l'écran, c'est un peu plus long.",
  analysisBusy: 'Une analyse est déjà en cours, réessaie plus tard.',
  budgetExceeded: 'Budget du mois atteint.',
  analysisUnavailable: "Service d'analyse indisponible, rien n'a changé.",
  /** Session texts: an immediate analysis without answer. */
  analysisNoAnswer: 'Pas de réponse du serveur',
  analysisNoAnswerHint:
    "L'analyse a peut-être eu lieu : la fiche se mettra à jour à la prochaine synchronisation.",
  /** Another network action waits, that the screen does not show. */
  busy: 'Une autre action est en cours. Réessaie dans un instant.',
  deleteNoAnswer: 'Suppression impossible : serveur injoignable. Réessaie avec le réseau.',
} as const;

export const annotationTexts = {
  heading: 'Mes annotations',
  /** Session text: the accessibility label of « Modifier ». */
  editLabel: 'Modifier les annotations',
  add: '＋ Ajouter une annotation',
  addLabel: 'Ajouter une annotation',
  /** The sheet (F4). */
  title: 'Annotations',
  help: "Cherchables et incluses dans l'export. Une réanalyse n'y touche jamais. Vider le texte efface les annotations.",
} as const;

/** Beside the annotations and the capture note. */
export const EDIT = 'Modifier';

/** The sheets that change a text of an item (F4): annotations, « Ma note ». */
export const textSheetTexts = {
  save: 'Enregistrer',
  cancel: 'Annuler',
  discard: 'Abandonner les modifications ?',
  /** Session texts: the buttons of the discard question. */
  keep: 'Annuler',
  abandon: 'Abandonner',
} as const;

/** Said by VoiceOver after the meta line of a fiche in progress: how far it is read (plain spaces). */
export function readLabel(percent: number): string {
  return `lu à ${percent} %`;
}

/**
 * « Coût de l'analyse : 0,0014 $ » (RG-105), from millionths of a dollar: always four decimals, so
 * that two fiches compare, and never zero.
 */
export function analysisCostText(microUsd: number): string {
  const tenThousandths = Math.max(1, Math.round(microUsd / 100));
  const amount = (tenThousandths / 10_000).toFixed(4).replace('.', ',');
  return `Coût de l'analyse${NO_BREAK_SPACE}: ${amount}${NO_BREAK_SPACE}$`;
}

/** A drawn text as VoiceOver reads it. */
export function plainSpaces(text: string): string {
  return text.replaceAll(NO_BREAK_SPACE, ' ');
}

/** What the AI read to write a fiche (RG-145, `originOf`): after « Écrit par l'IA d'après ». */
export const originTexts = {
  note: 'ta note',
  image: 'ton image',
  article: "l'article",
  page: 'la page',
  /** The page could not be read (RG-23). */
  pagePreview: "l'aperçu de la page",
  /** Never opened (RG-154, `redditSourceOf`). */
  reddit: {
    address: "l'adresse de la publication Reddit",
    preview: "l'aperçu de la publication Reddit",
  },
  /** Its transcript is never read (RG-22). */
  video: 'la description de la vidéo',
  /** Instagram: with the parts read, its caption alone, or nothing of it. */
  reel: { whole: 'le reel', caption: 'la légende du reel', preview: "l'aperçu du reel" },
  post: {
    whole: 'la publication Instagram',
    caption: 'la légende de la publication',
    preview: "l'aperçu de la publication",
  },
} as const;

/** « le reel : légende, voix, écran ». */
export function originWithParts(origin: string, parts: readonly string[]): string {
  return `${origin}${NO_BREAK_SPACE}: ${parts.join(', ')}`;
}

/** « Écrit par l'IA d'après l'article » (RG-145). */
export function writtenByAi(origin: string, mine = 0): string {
  const yours = mine === 0 ? '' : ` · ${mine} ${mine === 1 ? 'passage' : 'passages'} de toi`;
  return `Écrit par l'IA d'après ${origin}${yours}`;
}

/** What a new analysis does to the passages of the user, after its question; empty without any (RG-165). */
export function goingDownText(mine: number): string {
  if (mine === 0) {
    return '';
  }
  const passages = mine === 1 ? 'Ton passage descend' : `Tes ${mine} passages descendent`;
  return ` ${passages} dans «${NO_BREAK_SPACE}${NOTED_BY_YOU}${NO_BREAK_SPACE}».`;
}

export const originalTexts = {
  /** Above what opens the original, or was read from it by a machine. */
  heading: "L'original",
  open: "Ouvrir l'original",
  /** Session text: what the line of the origin does, for VoiceOver. */
  hint: "Ouvre l'original",
  failed: "Impossible d'ouvrir l'original.",
} as const;

/** Above the annotations and the note: what the user wrote (RG-145). */
export const NOTED_BY_YOU = 'Noté par toi';

/** What starts the block of what the capture note adds (RG-155), at the top of the fiche. */
export const NOTE_ADDS = `${NOTED_BY_YOU}${NO_BREAK_SPACE}:`;

/** What of an item still holds what its fiche leaves out (RG-155, `keeperOf`). */
const keeperTexts = {
  transcript: 'La transcription garde tout.',
  image: 'Ton image garde tout.',
  original: "L'original garde tout.",
} as const;
export type Keeper = keyof typeof keeperTexts;

/** « Laissé de côté à ta demande : le bootcamp. La transcription garde tout. » (RG-155). */
export function leftOutText(subject: string, keeper: Keeper): string {
  return `Laissé de côté à ta demande${NO_BREAK_SPACE}: ${sentence(subject)} ${keeperTexts[keeper]}`;
}

/** What the fiche of a reel was written from (RG-106, RG-107, reel-voice design D15). */
export const sourceTexts = {
  caption: 'légende',
  voice: 'voix',
  screen: 'écran',
  /** A reel without video: its cover alone was read (reel-images design D13). */
  cover: 'couverture',
} as const;

/** « Sources : légende, voix ». */
export function sourcesLine(sources: string): string {
  return `Sources${NO_BREAK_SPACE}: ${sources}`;
}

/** « voix non écoutée (service indisponible) », or without a reason the app knows. */
export function voiceNotHeard(reason?: string): string {
  return reason === undefined ? 'voix non écoutée' : `voix non écoutée (${reason})`;
}

/** Why a reel has no voice, by `reel_sources.voice`. */
export const voiceMissingTexts = {
  no_speech: 'pas de voix dans ce reel',
  no_video: voiceNotHeard('vidéo non disponible'),
  too_long: voiceNotHeard(`plus de 5${NO_BREAK_SPACE}minutes`),
  too_large: voiceNotHeard('vidéo trop lourde'),
  unreadable: voiceNotHeard('son illisible'),
  unavailable: voiceNotHeard('service indisponible'),
  budget: voiceNotHeard('budget du mois atteint'),
} as const;

/** « écran non lu (service indisponible) », or without a reason the app knows. */
export function screenNotRead(reason?: string): string {
  return reason === undefined ? 'écran non lu' : `écran non lu (${reason})`;
}

/** Why the fiche of a reel has no screen, by `reel_sources.screen` (RG-107). */
export const screenMissingTexts = {
  blank: "rien à lire à l'écran",
  no_video: screenNotRead('vidéo non disponible'),
  too_long: screenNotRead(`plus de 5${NO_BREAK_SPACE}minutes`),
  too_large: screenNotRead('vidéo trop lourde'),
  unreadable: screenNotRead('vidéo illisible'),
  unavailable: screenNotRead('service indisponible'),
  budget: screenNotRead('budget du mois atteint'),
} as const;

/**
 * What a machine heard and read of a reel (RG-106, RG-107, reel-images design D13): the button of
 * the fiche, then the title and the warning of its sheet, with a transcript alone, a screen text
 * alone, or both; the titles of its parts.
 */
export const transcriptTexts = {
  open: 'Lire la transcription',
  openScreen: "Lire l'écran",
  openBoth: "Lire la transcription et l'écran",
  /** The sheet. */
  title: 'Transcription',
  titleScreen: "Lu à l'écran",
  titleBoth: 'Transcription et écran',
  warning: 'Transcription automatique, elle peut contenir des erreurs.',
  warningScreen: `Écrit par une machine, à partir des images${NO_BREAK_SPACE}: il peut contenir des erreurs.`,
  warningBoth: `Écrit par une machine, à partir du son et des images${NO_BREAK_SPACE}: il peut contenir des erreurs.`,
  /** Its parts, each only with its text. */
  voice: 'Voix',
  written: "Lu à l'écran",
  shown: 'Montré',
} as const;

/** What the AI added below the fiche is removed the same way, whatever it is (RG-143, RG-144). */
export const removalTexts = {
  remove: 'Retirer',
  noAnswer: 'Retrait impossible : serveur injoignable. Réessaie avec le réseau.',
} as const;

/** « Trouvé sur le web » (RG-143, RG-145, web-supplement design D13). */
export const webTexts = {
  heading: 'Trouvé sur le web',
  /** The accessibility label of « Retirer ». */
  removeLabel: 'Retirer ce qui a été trouvé sur le web',
  /** Session text: said by VoiceOver once it is. */
  removed: 'Ce qui a été trouvé sur le web est retiré',
} as const;

/**
 * « Recherché et écrit par l'IA le 22 décembre 2026 », under the heading (RG-145); without a date
 * that can be read, who wrote it is still said.
 */
export function webOriginText(searchedAt: string): string {
  const ms = Date.parse(searchedAt);
  const written = "Recherché et écrit par l'IA";
  return Number.isNaN(ms) ? written : `${written} le ${formatFullDay(ms)}`;
}

/** « Cherché à ta demande » (RG-145, RG-158, capture-note design D22). */
export const searchTexts = {
  heading: 'Cherché à ta demande',
  /** The accessibility label of « Retirer ». */
  removeLabel: 'Retirer la réponse à ta recherche',
} as const;

/** « Comparé à ta demande » (RG-145, RG-158, capture-note design D22). */
export const comparisonTexts = {
  heading: 'Comparé à ta demande',
  removeLabel: 'Retirer la comparaison',
  /** What heads the side of the fiche shown. */
  here: 'Ici',
  /** An empty side: its fiche says nothing of it. */
  silent: 'Ne le dit pas',
} as const;

/** Said by VoiceOver once an answer is removed. */
export const ANSWER_REMOVED = 'La réponse est retirée';

export const removeAnswerConfirmation = {
  title: 'Retirer cette réponse ?',
  message:
    'La fiche et ta note restent. Hippo ne refera pas cette demande tant que ta note la pose avec les mêmes mots.',
  verb: 'Retirer',
} as const;

/** « Écrit par l'IA d'après tes fiches, le 26 décembre 2026 », under « Comparé à ta demande » (RG-145). */
export function comparedOriginText(answeredAt: string): string {
  const ms = Date.parse(answeredAt);
  const written = "Écrit par l'IA d'après tes fiches";
  return Number.isNaN(ms) ? written : `${written}, le ${formatFullDay(ms)}`;
}

/** What a note asks: a question as it is, « Parlotte » for the words to compare with. */
export function askedText(kind: 'web' | 'compare', asked: string): string {
  return kind === 'web' ? asked : `«${NO_BREAK_SPACE}${asked}${NO_BREAK_SPACE}»`;
}

type StandingWords = {
  kind: 'web' | 'compare';
  asked: string;
  /** It has not waited for long. */
  soon: boolean;
  /** When its state began; null for a date that cannot be read. */
  since: number | null;
};

const verbs = {
  web: { does: 'cherche', willDo: 'cherchera' },
  compare: { does: 'compare', willDo: 'comparera' },
} as const;

/** Where a request without answer stands, by its state in the contract (RG-81, RG-158). */
export const standingTexts = {
  waiting: ({ kind, soon }: StandingWords) =>
    `Hippo ${verbs[kind].does}. ${
      soon ? "Réponse dans le quart d'heure." : 'La réponse arrivera dès que possible.'
    }`,
  postponed: ({ kind, since }: StandingWords) =>
    since === null
      ? 'Budget du mois atteint.'
      : `Budget du mois atteint. Hippo ${verbs[kind].willDo} le ${formatNextMonthStart(since)}.`,
  nothing: ({ since }: StandingWords) =>
    since === null ? 'Rien de sûr trouvé.' : `Rien de sûr trouvé le ${formatFullDay(since)}.`,
  no_fiche: ({ asked }: StandingWords) =>
    `Aucune de tes fiches publiques ne parle de ${askedText('compare', asked)}.`,
  not_sent: () => "Cette demande n'a pas pu partir. Tu peux l'écrire autrement dans ta note.",
} as const;

/** A row of a comparison as VoiceOver reads it: « Prix. Ici : 12 €. Dicto : ne le dit pas. ». */
export function comparedRowLabel(
  { aspect, here, other }: { aspect: string; here: string; other: string },
  title: string,
): string {
  const side = (text: string) => (isShown(text) ? text : 'ne le dit pas');
  return [aspect, `${comparisonTexts.here} : ${side(here)}`, `${title} : ${side(other)}`]
    .map(ended)
    .join(' ');
}

/** « Source : », or « Sources : » before several pages. */
export function pagesLead(pages: number): string {
  return `Source${pages === 1 ? '' : 's'}${NO_BREAK_SPACE}: `;
}

/**
 * A page a sentence cites: the name of its site as the server gives it, whole, and its rank when
 * the sentence cites several pages of the same site; null alone.
 */
type PageWords = { site: string; rank: { page: number; of: number } | null };

/** « orane.example », or « orane.example (2) » for the second page of one site. */
export function pageText({ site, rank }: PageWords): string {
  return rank === null ? site : `${site}${NO_BREAK_SPACE}(${rank.page})`;
}

/** « Source : orane.example, ouvre le navigateur », for VoiceOver; not said of what opens nothing. */
export function pageLabel({ site, rank }: PageWords, opens: boolean): string {
  return [
    `Source : ${site}`,
    ...(rank === null ? [] : [`page ${rank.page} sur ${rank.of}`]),
    ...(opens ? ['ouvre le navigateur'] : []),
  ].join(', ');
}

export const removeSupplementConfirmation = {
  title: 'Retirer ce qui a été trouvé sur le web ?',
  message:
    'La fiche reste. Hippo ne cherchera plus sur internet pour cet élément, même après une nouvelle analyse.',
  verb: 'Retirer',
} as const;

/** « Dans tes autres fiches » (RG-144, RG-145, related-items design D11). */
export const relatedTexts = {
  heading: 'Dans tes autres fiches',
  /** Said by VoiceOver once no link is left. */
  removed: 'Lien retiré',
} as const;

/** Under the heading: who found the links and wrote their sentences (RG-145). */
export function relatedOriginText(links: number): string {
  return links === 1
    ? "Lien trouvé et phrase écrite par l'IA"
    : "Liens trouvés et phrases écrites par l'IA";
}

/** « Voir les 2 autres », the links folded. */
export function seeOtherLinks(count: number): string {
  return count === 1 ? "Voir l'autre lien" : `Voir les ${count} autres`;
}

/** What is said of a link: `relation` reads from the fiche shown, `title` is the other's. */
type LinkWords = { relation: 'completed_by' | 'completes'; title: string; adds: string };

const relations = { completed_by: 'Complétée par', completes: 'Complète' } as const;

/** « Complétée par « Orane sur un NAS » » when the other fiche is newer, « Complète « … » » else. */
export function relatedText({ relation, title }: LinkWords): string {
  return `${relations[relation]} «${NO_BREAK_SPACE}${title}${NO_BREAK_SPACE}»`;
}

/** The whole link as VoiceOver reads it: the relation and the title, then the sentence. */
export function relatedLabel({ relation, title, adds }: LinkWords): string {
  return `${ended(`${relations[relation]} ${title}`)} ${adds}`;
}

/** With a full stop, unless it ends with a sign of its own: VoiceOver rests there. */
function ended(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

/** The accessibility label of « Retirer ». */
export function removeLinkLabel(title: string): string {
  return `Retirer le lien avec ${title}`;
}

export const removeLinkConfirmation = {
  title: 'Retirer ce lien ?',
  message: 'Les deux fiches restent. Hippo ne les reliera plus, même après une nouvelle analyse.',
  verb: 'Retirer',
} as const;
