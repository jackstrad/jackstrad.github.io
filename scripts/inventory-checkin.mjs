const PROVENANCE = 'synthetic_local_demo';
const MAX_PHOTOS = 4;

function codedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function cleanText(value, limit = 2_000) {
  return String(value || '').trim().slice(0, limit);
}

function suggestion(id, label, confidence) {
  return {
    id,
    label,
    confidence,
    provenance: PROVENANCE,
    status: 'pending',
    correctedLabel: '',
  };
}

export function createInventorySuggestions({ notes = '', photoCount = 0, languageTag = 'en' } = {}) {
  const normalizedLanguage = cleanText(languageTag, 35).toLowerCase().split('-')[0] || 'en';
  if (normalizedLanguage !== 'en') {
    return [suggestion('demo-suggestion-1', 'Resident description needed', 0)];
  }
  const normalized = cleanText(notes).toLowerCase();
  const candidates = [
    [/\b(?:coats?|jackets?|sweaters?|winter)\b/, 'Seasonal clothing', 0.86],
    [/\b(?:blankets?|linens?|bedding|sheets?|pillows?|pillos?|duvets?)\b/, 'Bedding', 0.79],
    [/\b(?:shoes?|boots?|sneakers?)\b/, 'Footwear', 0.78],
    [/\b(?:books?|magazines?|boks?|mags?)\b/, 'Books', 0.82],
    [/\b(?:holiday|christmas|ornaments?|decor)\b/, 'Holiday décor', 0.81],
    [/\b(?:kitchen|dishes?|glasses?|glases?|cookware|tagine)\b/, 'Kitchenware', 0.74],
    [/\b(?:sports?|balls?|helmets?|helmits?|rackets?|cricket\s+bats?)\b/, 'Sports gear', 0.72],
    [/\b(?:toys?|games?|puzzles?|puzles?|mahjong)\b/, 'Toys & games', 0.76],
  ];
  const matched = candidates
    .filter(([pattern]) => pattern.test(normalized))
    .map(([, label, confidence], index) => suggestion(`demo-suggestion-${index + 1}`, label, confidence));
  if (matched.length) return matched;
  return [suggestion('demo-suggestion-1', 'Resident description needed', 0)];
}

export function reviewInventorySuggestion(value, action, correctedLabel = '') {
  const current = { ...value };
  if (action === 'accept') return { ...current, status: 'accepted', correctedLabel: '' };
  if (action === 'reject') return { ...current, status: 'rejected', correctedLabel: '' };
  if (action === 'correct') {
    const correction = cleanText(correctedLabel, 120);
    if (!correction) throw codedError('correction_required', 'Enter the corrected item label.');
    return { ...current, status: 'corrected', correctedLabel: correction };
  }
  throw codedError('review_action_invalid', 'Choose accept, reject, or correct.');
}

export function buildInventorySnapshot({
  photos,
  typedNotes = '',
  dictatedNotes = '',
  suggestions = [],
  createdAt,
} = {}) {
  if (!Array.isArray(photos) || photos.length < 1) {
    throw codedError('photos_required', 'Add at least one private contents photo.');
  }
  if (photos.length > MAX_PHOTOS) {
    throw codedError('too_many_photos', `Add no more than ${MAX_PHOTOS} private photos.`);
  }
  if (suggestions.some((item) => item?.status === 'pending')) {
    throw codedError('suggestions_pending', 'Review every suggestion before saving.');
  }
  if (suggestions.some((item) => !['accepted', 'rejected', 'corrected'].includes(item?.status))) {
    throw codedError('suggestion_review_invalid', 'Suggestion review is incomplete.');
  }
  const typed = cleanText(typedNotes);
  const dictated = cleanText(dictatedNotes);
  const reviewedSuggestions = suggestions
    .filter((item) => item.status === 'accepted' || item.status === 'corrected')
    .map((item) => item.status === 'corrected' ? item.correctedLabel : item.label)
    .filter(Boolean);
  return {
    photos: [...photos],
    notes: [typed, dictated].filter(Boolean).join(' '),
    reviewedSuggestions: [...new Set(reviewedSuggestions)],
    createdAt: cleanText(createdAt, 80),
    typedNotes: typed,
    dictatedNotes: dictated,
    suggestions: suggestions.map((item) => ({ ...item })),
  };
}

export const inventoryCheckInLimits = Object.freeze({
  maxPhotos: MAX_PHOTOS,
  provenance: PROVENANCE,
  scoreKind: 'heuristic_demo_score',
});
