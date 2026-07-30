const DEFAULT_EMPTY_TOTE_INVENTORY = 5;
const DEFAULT_VAULT_CAPACITY = 5;
const COMPLETE_STATUS_INDEX = 3;
const HISTORY_LIMIT = 30;

import { syntheticShelfFixtures } from './synthetic-fixture-registry.mjs?v=resident-flow-12-20260729';

export const STATE_VERSION = 1;
export const STATE_STORAGE_KEY = 'boxClosetResidentStateV1';
export const STATE_LOCK_NAME = 'box-closet-resident-state';

const LEGACY_KEYS = {
  profile: 'boxClosetProfileV1',
  history: 'boxClosetHistoryV1',
  appearance: 'boxClosetAppearanceV1',
  totes: 'boxClosetTotesV2',
  requests: 'boxClosetServiceRequestsV2',
  registrationDraft: 'boxClosetRegistrationDraftV1',
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function arrayOr(value, fallback = []) {
  return Array.isArray(value) ? value : fallback;
}

function objectOr(value, fallback = {}) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
}

function readLegacyJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function copyOptionalStrings(target, source, fields) {
  for (const field of fields) {
    if (typeof source[field] === 'string') target[field] = source[field];
  }
  return target;
}

const PROFILE_FIELDS = [
  'firstName', 'lastName', 'email', 'phone', 'location', 'profilePicture', 'createdAt', 'updatedAt',
];
const HISTORY_FIELDS = ['id', 'title', 'detail', 'at'];
const TOTE_REQUIRED_FIELDS = ['id', 'name', 'description', 'status', 'location', 'photo'];
const TOTE_OPTIONAL_STRING_FIELDS = ['assetTag', 'registeredAt', 'billingStartedAt', 'billingStoppedAt', 'retrievedAt'];
const TOTE_INVENTORY_FIELDS = ['inventoryRevision', 'inventoryCheckIn', 'inventoryPickupReview', 'inventoryRevisions'];
const TOTE_OPTIONAL_FIELDS = [...TOTE_OPTIONAL_STRING_FIELDS, ...TOTE_INVENTORY_FIELDS];
const INVENTORY_SNAPSHOT_REQUIRED_FIELDS = ['photos', 'notes', 'reviewedSuggestions', 'createdAt'];
const INVENTORY_SNAPSHOT_OPTIONAL_FIELDS = ['typedNotes', 'dictatedNotes', 'suggestions'];
const INVENTORY_SUGGESTION_FIELDS = ['id', 'label', 'confidence', 'provenance', 'status', 'correctedLabel'];
const INVENTORY_REVISION_FIELDS = [
  'revision', 'phase', 'photoCount', 'notes', 'typedNotes', 'dictatedNotes', 'reviewedSuggestions', 'suggestions', 'createdAt',
];
const MAX_INVENTORY_PHOTOS = 4;
const MAX_INVENTORY_PHOTO_BYTES = 500_000;
const MAX_INVENTORY_NOTES = 2_000;
const REQUEST_REQUIRED_FIELDS = [
  'id', 'kind', 'toteIds', 'location', 'timing', 'specificWindow', 'serviceMode', 'status', 'statusIndex', 'createdAt',
];
const REQUEST_OPTIONAL_FIELDS = ['updatedAt', 'billingStartedAt', 'billingStoppedAt', 'completedAt'];
const STATE_FIELDS = [
  'profile', 'history', 'appearance', 'totes', 'requests', 'registrationDraft', 'emptyToteInventory',
];
const TOTE_STATUSES = new Set(['stored', 'at_home', 'pickup_requested', 'return_requested', 'in_transit', 'vault_ready']);
const REQUEST_STATUSES = ['submitted', 'progress', 'arriving', 'complete'];
const MAX_REGISTRATION_DRAFTS = DEFAULT_EMPTY_TOTE_INVENTORY;

function hasExactKeys(record, allowed, required = allowed) {
  if (!objectOr(record, null)) return false;
  const allowedSet = new Set(allowed);
  return Object.keys(record).every((key) => allowedSet.has(key))
    && required.every((key) => Object.hasOwn(record, key));
}

function normalizeProfile(value) {
  return copyOptionalStrings({}, objectOr(value), PROFILE_FIELDS);
}

function isPersistablePrivatePhoto(value) {
  return typeof value === 'string'
    && value.length <= MAX_INVENTORY_PHOTO_BYTES
    && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value);
}

function normalizeInventorySuggestion(value) {
  const source = objectOr(value, null);
  if (!source) return null;
  const status = ['pending', 'accepted', 'rejected', 'corrected'].includes(source.status)
    ? source.status
    : 'pending';
  const suggestion = {
    id: typeof source.id === 'string' ? source.id : '',
    label: typeof source.label === 'string' ? source.label.slice(0, 120) : '',
    confidence: Number.isFinite(source.confidence) ? Math.max(0, Math.min(1, source.confidence)) : 0,
    provenance: typeof source.provenance === 'string' ? source.provenance.slice(0, 120) : '',
    status,
    correctedLabel: typeof source.correctedLabel === 'string' ? source.correctedLabel.slice(0, 120) : '',
  };
  return suggestion.id && suggestion.label && suggestion.provenance ? suggestion : null;
}

function normalizeInventorySnapshot(value) {
  const source = objectOr(value, null);
  if (!source) return null;
  const snapshot = {
    photos: arrayOr(source.photos).filter(isPersistablePrivatePhoto).slice(0, MAX_INVENTORY_PHOTOS),
    notes: typeof source.notes === 'string' ? source.notes.slice(0, MAX_INVENTORY_NOTES) : '',
    reviewedSuggestions: arrayOr(source.reviewedSuggestions)
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim().slice(0, 120)),
    createdAt: typeof source.createdAt === 'string' ? source.createdAt : '',
  };
  if (typeof source.typedNotes === 'string') snapshot.typedNotes = source.typedNotes.slice(0, MAX_INVENTORY_NOTES);
  if (typeof source.dictatedNotes === 'string') snapshot.dictatedNotes = source.dictatedNotes.slice(0, MAX_INVENTORY_NOTES);
  if (Array.isArray(source.suggestions)) {
    snapshot.suggestions = source.suggestions.map(normalizeInventorySuggestion).filter(Boolean).slice(0, 20);
  }
  return snapshot;
}

function isInventorySuggestion(value) {
  return hasExactKeys(value, INVENTORY_SUGGESTION_FIELDS)
    && typeof value.id === 'string' && value.id.length > 0
    && typeof value.label === 'string' && value.label.length > 0 && value.label.length <= 120
    && typeof value.confidence === 'number' && value.confidence >= 0 && value.confidence <= 1
    && typeof value.provenance === 'string' && value.provenance.length > 0 && value.provenance.length <= 120
    && ['pending', 'accepted', 'rejected', 'corrected'].includes(value.status)
    && typeof value.correctedLabel === 'string' && value.correctedLabel.length <= 120
    && (value.status !== 'corrected' || value.correctedLabel.trim().length > 0);
}

function isInventorySnapshot(value) {
  if (!hasExactKeys(
    value,
    [...INVENTORY_SNAPSHOT_REQUIRED_FIELDS, ...INVENTORY_SNAPSHOT_OPTIONAL_FIELDS],
    INVENTORY_SNAPSHOT_REQUIRED_FIELDS,
  )) return false;
  if (!Array.isArray(value.photos)
    || value.photos.length < 1
    || value.photos.length > MAX_INVENTORY_PHOTOS
    || !value.photos.every(isPersistablePrivatePhoto)) return false;
  if (typeof value.notes !== 'string' || value.notes.length > MAX_INVENTORY_NOTES) return false;
  if (!Array.isArray(value.reviewedSuggestions)
    || !value.reviewedSuggestions.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= 120)) return false;
  if (typeof value.createdAt !== 'string' || !value.createdAt) return false;
  if (value.typedNotes !== undefined && (typeof value.typedNotes !== 'string' || value.typedNotes.length > MAX_INVENTORY_NOTES)) return false;
  if (value.dictatedNotes !== undefined && (typeof value.dictatedNotes !== 'string' || value.dictatedNotes.length > MAX_INVENTORY_NOTES)) return false;
  return value.suggestions === undefined
    || (Array.isArray(value.suggestions) && value.suggestions.every(isInventorySuggestion));
}

function inventoryRevisionFromSnapshot(snapshot, { revision, phase }) {
  return {
    revision,
    phase,
    photoCount: snapshot.photos.length,
    notes: snapshot.notes,
    typedNotes: snapshot.typedNotes || '',
    dictatedNotes: snapshot.dictatedNotes || '',
    reviewedSuggestions: [...snapshot.reviewedSuggestions],
    suggestions: clone(snapshot.suggestions || []),
    createdAt: snapshot.createdAt,
  };
}

function normalizeInventoryRevision(value) {
  const source = objectOr(value, null);
  if (!source) return null;
  const revision = Number.isInteger(source.revision) ? source.revision : 0;
  const phase = source.phase === 'pickup_review' ? 'pickup_review' : 'check_in';
  const legacySnapshot = normalizeInventorySnapshot(source.snapshot);
  if (legacySnapshot) return inventoryRevisionFromSnapshot(legacySnapshot, { revision, phase });
  return {
    revision,
    phase,
    photoCount: Number.isInteger(source.photoCount) ? source.photoCount : 0,
    notes: typeof source.notes === 'string' ? source.notes.slice(0, MAX_INVENTORY_NOTES) : '',
    typedNotes: typeof source.typedNotes === 'string' ? source.typedNotes.slice(0, MAX_INVENTORY_NOTES) : '',
    dictatedNotes: typeof source.dictatedNotes === 'string' ? source.dictatedNotes.slice(0, MAX_INVENTORY_NOTES) : '',
    reviewedSuggestions: arrayOr(source.reviewedSuggestions)
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim().slice(0, 120)),
    suggestions: arrayOr(source.suggestions).map(normalizeInventorySuggestion).filter(Boolean).slice(0, 20),
    createdAt: typeof source.createdAt === 'string' ? source.createdAt : '',
  };
}

function isInventoryRevision(value) {
  return hasExactKeys(value, INVENTORY_REVISION_FIELDS)
    && Number.isInteger(value.revision) && value.revision > 0
    && (value.phase === 'check_in' || value.phase === 'pickup_review')
    && Number.isInteger(value.photoCount) && value.photoCount > 0 && value.photoCount <= MAX_INVENTORY_PHOTOS
    && typeof value.notes === 'string' && value.notes.length <= MAX_INVENTORY_NOTES
    && typeof value.typedNotes === 'string' && value.typedNotes.length <= MAX_INVENTORY_NOTES
    && typeof value.dictatedNotes === 'string' && value.dictatedNotes.length <= MAX_INVENTORY_NOTES
    && Array.isArray(value.reviewedSuggestions)
    && value.reviewedSuggestions.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= 120)
    && Array.isArray(value.suggestions) && value.suggestions.every(isInventorySuggestion)
    && typeof value.createdAt === 'string' && value.createdAt.length > 0;
}

function inventoryRevisionMatchesSnapshot(revision, snapshot, phase) {
  if (!isInventoryRevision(revision) || !isInventorySnapshot(snapshot) || revision.phase !== phase) return false;
  const expected = inventoryRevisionFromSnapshot(snapshot, { revision: revision.revision, phase });
  return INVENTORY_REVISION_FIELDS.every((field) => JSON.stringify(revision[field]) === JSON.stringify(expected[field]));
}

function normalizeHistory(value) {
  return arrayOr(value).filter((event) => objectOr(event, null)).map((event, index) => ({
    id: typeof event.id === 'string' && event.id ? event.id : `legacy-history-${index}`,
    title: typeof event.title === 'string' ? event.title : 'Legacy event',
    detail: typeof event.detail === 'string' ? event.detail : '',
    at: typeof event.at === 'string' ? event.at : '',
  }));
}

function normalizeTotes(value) {
  return arrayOr(value).filter((tote) => objectOr(tote, null)).map((tote, index) => {
    const status = TOTE_STATUSES.has(tote.status) ? tote.status : 'at_home';
    const normalized = {
      id: typeof tote.id === 'string' && tote.id ? tote.id : `legacy-tote-${index}`,
      name: typeof tote.name === 'string' ? tote.name : 'Tote',
      description: typeof tote.description === 'string' ? tote.description : '',
      status,
      location: typeof tote.location === 'string' ? tote.location : status === 'stored' ? 'Storage' : 'At home',
      photo: typeof tote.photo === 'string' ? tote.photo : '',
    };
    copyOptionalStrings(normalized, tote, TOTE_OPTIONAL_STRING_FIELDS);
    const checkIn = normalizeInventorySnapshot(tote.inventoryCheckIn);
    const pickupReview = normalizeInventorySnapshot(tote.inventoryPickupReview);
    const revisions = arrayOr(tote.inventoryRevisions).map(normalizeInventoryRevision).filter(Boolean);
    if (checkIn) normalized.inventoryCheckIn = checkIn;
    if (pickupReview) normalized.inventoryPickupReview = pickupReview;
    if (Number.isInteger(tote.inventoryRevision) && tote.inventoryRevision > 0) normalized.inventoryRevision = tote.inventoryRevision;
    if (revisions.length) normalized.inventoryRevisions = revisions;
    return normalized;
  });
}

function normalizeRequests(value) {
  return arrayOr(value).filter((request) => objectOr(request, null)).map((request, index) => {
    const toteIds = arrayOr(request.toteIds).filter((id) => typeof id === 'string' && id.length > 0);
    if (!toteIds.length) return null;
    const statusIndex = Number.isInteger(request.statusIndex)
      ? Math.max(0, Math.min(COMPLETE_STATUS_INDEX, request.statusIndex))
      : 0;
    const normalized = {
      id: typeof request.id === 'string' && request.id ? request.id : `legacy-request-${index}`,
      kind: request.kind === 'return' ? 'return' : 'pickup',
      toteIds,
      location: request.location === 'unit' ? 'unit' : 'drop_zone',
      timing: typeof request.timing === 'string' ? request.timing : 'legacy',
      specificWindow: typeof request.specificWindow === 'string' ? request.specificWindow : '',
      serviceMode: request.serviceMode === 'autonomous' ? 'autonomous' : 'scheduled',
      status: REQUEST_STATUSES[statusIndex],
      statusIndex,
      createdAt: typeof request.createdAt === 'string' ? request.createdAt : '',
    };
    return copyOptionalStrings(normalized, request, REQUEST_OPTIONAL_FIELDS);
  }).filter(Boolean);
}

function normalizeLegacyCollections(source) {
  const seenHistoryIds = new Set();
  const history = normalizeHistory(source.history).map((event, index) => {
    if (!seenHistoryIds.has(event.id)) {
      seenHistoryIds.add(event.id);
      return event;
    }
    let id = `legacy-history-${index}`;
    while (seenHistoryIds.has(id)) id = `${id}-duplicate`;
    seenHistoryIds.add(id);
    return { ...event, id };
  });

  const seenToteIds = new Set();
  const totes = normalizeTotes(source.totes).filter((tote) => {
    if (seenToteIds.has(tote.id)) return false;
    seenToteIds.add(tote.id);
    return true;
  });

  const seenRequestIds = new Set();
  const activeToteIds = new Set();
  const requests = [];
  for (const candidate of normalizeRequests(source.requests)) {
    if (seenRequestIds.has(candidate.id)) continue;
    const toteIds = [...new Set(candidate.toteIds)].filter((id) => seenToteIds.has(id));
    if (toteIds.length === 0) continue;
    if (candidate.statusIndex < COMPLETE_STATUS_INDEX && toteIds.some((id) => activeToteIds.has(id))) continue;
    seenRequestIds.add(candidate.id);
    if (candidate.statusIndex < COMPLETE_STATUS_INDEX) toteIds.forEach((id) => activeToteIds.add(id));
    requests.push({ ...candidate, toteIds });
  }

  return { history, totes, requests };
}

function normalizeDraft(value) {
  const draft = objectOr(value);
  const count = Number(draft.count);
  return {
    count: Number.isFinite(count) ? Math.max(0, Math.min(MAX_REGISTRATION_DRAFTS, Math.floor(count))) : 0,
    source: typeof draft.source === 'string' ? draft.source : 'vault_sensor_demo',
    updatedAt: typeof draft.updatedAt === 'string' ? draft.updatedAt : '',
  };
}

function isCanonicalResidentState(state) {
  if (!hasExactKeys(state, STATE_FIELDS)) return false;
  if (!hasExactKeys(state.profile, PROFILE_FIELDS, [])) return false;
  if (!Object.values(state.profile).every((value) => typeof value === 'string')) return false;
  if (!Array.isArray(state.history) || !state.history.every((event) => (
    hasExactKeys(event, HISTORY_FIELDS)
    && HISTORY_FIELDS.every((field) => typeof event[field] === 'string')
    && event.id.length > 0
  ))) return false;
  if (new Set(state.history.map((event) => event.id)).size !== state.history.length) return false;
  if (state.appearance !== 'dark' && state.appearance !== 'bright') return false;
  if (!Array.isArray(state.totes) || !state.totes.every((tote) => (
    hasExactKeys(tote, [...TOTE_REQUIRED_FIELDS, ...TOTE_OPTIONAL_FIELDS], TOTE_REQUIRED_FIELDS)
    && TOTE_REQUIRED_FIELDS.every((field) => typeof tote[field] === 'string')
    && tote.id.length > 0
    && TOTE_STATUSES.has(tote.status)
    && TOTE_OPTIONAL_STRING_FIELDS.every((field) => tote[field] === undefined || typeof tote[field] === 'string')
    && (tote.inventoryRevision === undefined || (Number.isInteger(tote.inventoryRevision) && tote.inventoryRevision > 0))
    && (tote.inventoryCheckIn === undefined || isInventorySnapshot(tote.inventoryCheckIn))
    && (tote.inventoryPickupReview === undefined || isInventorySnapshot(tote.inventoryPickupReview))
    && (tote.inventoryRevisions === undefined || (
      Array.isArray(tote.inventoryRevisions)
      && tote.inventoryRevisions.every(isInventoryRevision)
      && tote.inventoryRevisions.every((revision, index) => revision.revision === index + 1)
    ))
    && ((tote.inventoryRevision === undefined
      && tote.inventoryCheckIn === undefined
      && tote.inventoryPickupReview === undefined
      && tote.inventoryRevisions === undefined)
      || (tote.inventoryCheckIn !== undefined
        && Array.isArray(tote.inventoryRevisions)
        && tote.inventoryRevision === tote.inventoryRevisions.length
        && tote.inventoryRevisions.length > 0
        && inventoryRevisionMatchesSnapshot(tote.inventoryRevisions[0], tote.inventoryCheckIn, 'check_in')
        && ((tote.inventoryPickupReview === undefined
          && tote.inventoryRevision === 1
          && tote.inventoryRevisions.length === 1)
          || (tote.inventoryPickupReview !== undefined
            && tote.inventoryRevision >= 2
            && inventoryRevisionMatchesSnapshot(
              tote.inventoryRevisions[tote.inventoryRevisions.length - 1],
              tote.inventoryPickupReview,
              'pickup_review',
            )))))
  ))) return false;
  if (!Array.isArray(state.requests) || !state.requests.every((request) => (
    hasExactKeys(request, [...REQUEST_REQUIRED_FIELDS, ...REQUEST_OPTIONAL_FIELDS], REQUEST_REQUIRED_FIELDS)
    && typeof request.id === 'string'
    && request.id.length > 0
    && (request.kind === 'pickup' || request.kind === 'return')
    && Array.isArray(request.toteIds)
    && request.toteIds.length > 0
    && request.toteIds.every((id) => typeof id === 'string' && id.length > 0)
    && (request.location === 'drop_zone' || request.location === 'unit')
    && typeof request.timing === 'string'
    && typeof request.specificWindow === 'string'
    && (request.serviceMode === 'scheduled' || request.serviceMode === 'autonomous')
    && request.status === REQUEST_STATUSES[request.statusIndex]
    && Number.isInteger(request.statusIndex)
    && request.statusIndex >= 0
    && request.statusIndex <= COMPLETE_STATUS_INDEX
    && typeof request.createdAt === 'string'
    && REQUEST_OPTIONAL_FIELDS.every((field) => request[field] === undefined || typeof request[field] === 'string')
  ))) return false;
  const toteIds = state.totes.map((tote) => tote.id);
  const toteIdSet = new Set(toteIds);
  if (toteIdSet.size !== toteIds.length) return false;
  const requestIds = state.requests.map((request) => request.id);
  if (new Set(requestIds).size !== requestIds.length) return false;
  const activeToteIds = new Set();
  for (const request of state.requests) {
    if (new Set(request.toteIds).size !== request.toteIds.length) return false;
    if (request.toteIds.some((id) => !toteIdSet.has(id))) return false;
    if (request.statusIndex >= COMPLETE_STATUS_INDEX) continue;
    for (const id of request.toteIds) {
      if (activeToteIds.has(id)) return false;
      activeToteIds.add(id);
    }
  }
  if (!hasExactKeys(state.registrationDraft, ['count', 'source', 'updatedAt'])) return false;
  if (!Number.isInteger(state.registrationDraft.count) || state.registrationDraft.count < 0 || state.registrationDraft.count > MAX_REGISTRATION_DRAFTS) return false;
  if (typeof state.registrationDraft.source !== 'string' || typeof state.registrationDraft.updatedAt !== 'string') return false;
  return Number.isInteger(state.emptyToteInventory)
    && state.emptyToteInventory >= 0
    && state.emptyToteInventory <= DEFAULT_EMPTY_TOTE_INVENTORY
    && state.emptyToteInventory + state.registrationDraft.count <= DEFAULT_EMPTY_TOTE_INVENTORY;
}

export function createResidentState(overrides = {}) {
  const source = objectOr(clone(overrides));
  const collections = normalizeLegacyCollections(source);
  const draft = normalizeDraft(source.registrationDraft);
  const requestedInventory = Number(source.emptyToteInventory);
  const inventory = Number.isFinite(requestedInventory)
    ? Math.max(0, Math.min(DEFAULT_EMPTY_TOTE_INVENTORY - draft.count, Math.floor(requestedInventory)))
    : DEFAULT_EMPTY_TOTE_INVENTORY - draft.count;
  return {
    profile: normalizeProfile(source.profile),
    history: collections.history,
    appearance: source.appearance === 'bright' ? 'bright' : 'dark',
    totes: collections.totes,
    requests: collections.requests,
    registrationDraft: draft,
    emptyToteInventory: inventory,
  };
}

export function readResidentState(storage, { defaultTotes = [] } = {}) {
  const raw = storage.getItem(STATE_STORAGE_KEY);
  if (raw !== null) {
    try {
      const envelope = JSON.parse(raw);
      if (!hasExactKeys(envelope, ['version', 'state'])
        || envelope.version !== STATE_VERSION
        || !isCanonicalResidentState(envelope.state)) {
        const error = new Error('Canonical resident state has an unsupported version or shape.');
        error.code = 'STATE_UNREADABLE';
        throw error;
      }
      return createResidentState(envelope.state);
    } catch (error) {
      if (error?.code === 'STATE_UNREADABLE') throw error;
      const unreadable = new Error('Canonical resident state could not be parsed.');
      unreadable.code = 'STATE_UNREADABLE';
      unreadable.cause = error;
      throw unreadable;
    }
  }

  const registrationDraft = normalizeDraft(
    readLegacyJSON(storage, LEGACY_KEYS.registrationDraft, { count: 0 }),
  );
  const rawAppearance = storage.getItem(LEGACY_KEYS.appearance);
  let appearance = rawAppearance || 'dark';
  try {
    appearance = JSON.parse(rawAppearance);
  } catch {
    // The legacy appearance value was stored as a plain string.
  }
  return createResidentState({
    profile: readLegacyJSON(storage, LEGACY_KEYS.profile, {}),
    history: readLegacyJSON(storage, LEGACY_KEYS.history, []),
    appearance,
    totes: readLegacyJSON(storage, LEGACY_KEYS.totes, defaultTotes),
    requests: readLegacyJSON(storage, LEGACY_KEYS.requests, []),
    registrationDraft,
    emptyToteInventory: Math.max(0, DEFAULT_EMPTY_TOTE_INVENTORY - registrationDraft.count),
  });
}

export function commitStateEnvelope(storage, state) {
  if (!isCanonicalResidentState(state)) {
    const error = new Error('Canonical resident state has an unsupported shape.');
    error.code = 'STATE_UNREADABLE';
    throw error;
  }
  const serialized = JSON.stringify({
    version: STATE_VERSION,
    state,
  });
  storage.setItem(STATE_STORAGE_KEY, serialized);
  return state;
}

export async function transactResidentState({
  storage,
  locks,
  mutate,
  defaultTotes = [],
}) {
  if (!locks || typeof locks.request !== 'function') {
    return { ok: false, reason: 'locks_unavailable' };
  }
  try {
    return await locks.request(STATE_LOCK_NAME, { mode: 'exclusive' }, async () => {
      const current = readResidentState(storage, { defaultTotes });
      const working = clone(current);
      const mutation = await mutate(working, current);
      if (mutation?.ok === false) return mutation;
      const candidate = mutation?.state || mutation || working;
      if (!isCanonicalResidentState(candidate)) {
        const error = new Error('Canonical resident state mutation produced an unsupported shape.');
        error.code = 'STATE_UNREADABLE';
        throw error;
      }
      const next = createResidentState(candidate);
      commitStateEnvelope(storage, next);
      return { ok: true, state: next, result: mutation };
    });
  } catch (error) {
    return {
      ok: false,
      reason: error?.code === 'STATE_UNREADABLE'
        ? 'state_unreadable'
        : error?.name === 'QuotaExceededError'
          ? 'storage_quota'
          : 'transaction_failed',
      error,
    };
  }
}

export function mergeProfilePatch(state, profilePatch) {
  const current = createResidentState(state);
  return {
    ...current,
    profile: {
      ...current.profile,
      ...clone(objectOr(profilePatch)),
    },
  };
}

function historyEvent(title, detail, at) {
  return { id: createIdentity(), title, detail, at };
}

function withHistory(state, event) {
  return {
    ...state,
    history: [event, ...state.history].slice(0, HISTORY_LIMIT),
  };
}

export function appendHistoryEvent(state, { title, detail, now, id = createIdentity() }) {
  return withHistory(state, { id, title, detail, at: now });
}

export function createIdentity(randomUUID = globalThis.crypto?.randomUUID?.bind(globalThis.crypto)) {
  if (typeof randomUUID !== 'function') throw new Error('crypto.randomUUID is required');
  return randomUUID();
}

export function isActiveRequest(request) {
  return Number(request?.statusIndex || 0) < COMPLETE_STATUS_INDEX;
}

export function boundRequests(requests, completedLimit = 20) {
  const active = [];
  const completed = [];
  for (const request of arrayOr(requests)) {
    if (isActiveRequest(request)) active.push(request);
    else if (completed.length < completedLimit) completed.push(request);
  }
  return [...active, ...completed];
}

export function getVaultCapacity(state, capacity = DEFAULT_VAULT_CAPACITY) {
  const occupiedToteIds = new Set();
  for (const request of state.requests) {
    if (request.location !== 'drop_zone') continue;
    if (isActiveRequest(request)) {
      request.toteIds.forEach((id) => occupiedToteIds.add(id));
      continue;
    }
    if (request.kind === 'return') {
      request.toteIds.forEach((id) => {
        const tote = state.totes.find((candidate) => candidate.id === id);
        if (tote?.status === 'vault_ready') occupiedToteIds.add(id);
      });
    }
  }
  return Math.max(0, capacity - occupiedToteIds.size);
}

export function unlockEmptyTote(state, { now, method }) {
  const current = createResidentState(state);
  if (current.registrationDraft.count >= MAX_REGISTRATION_DRAFTS) {
    return { ok: false, reason: 'registration_draft_limit', state: current };
  }
  if (current.emptyToteInventory < 1) return { ok: false, reason: 'inventory_empty', state: current };
  const next = {
    ...current,
    emptyToteInventory: current.emptyToteInventory - 1,
    registrationDraft: {
      ...current.registrationDraft,
      count: current.registrationDraft.count + 1,
      updatedAt: now,
    },
  };
  return {
    ok: true,
    state: withHistory(
      next,
      historyEvent('Demo Vault approved', `${method} · synthetic registration draft created`, now),
    ),
  };
}

export function registerTote(state, {
  id,
  assetTag = '',
  name,
  description = '',
  photo = '',
  inventorySnapshot,
  now,
}) {
  const current = createResidentState(state);
  if (current.registrationDraft.count < 1) {
    return { ok: false, reason: 'registration_draft_missing', state: current };
  }
  if (inventorySnapshot !== undefined && !isInventorySnapshot(inventorySnapshot)) {
    return { ok: false, reason: 'inventory_snapshot_invalid', state: current };
  }
  const savedSnapshot = inventorySnapshot === undefined ? null : clone(inventorySnapshot);
  const tote = {
    id,
    assetTag,
    name,
    description,
    photo,
    status: 'at_home',
    location: 'At home',
    registeredAt: now,
    ...(savedSnapshot ? {
      inventoryRevision: 1,
      inventoryCheckIn: savedSnapshot,
      inventoryRevisions: [inventoryRevisionFromSnapshot(savedSnapshot, { revision: 1, phase: 'check_in' })],
    } : {}),
  };
  const next = {
    ...current,
    totes: [...current.totes, tote],
    registrationDraft: {
      ...current.registrationDraft,
      count: current.registrationDraft.count - 1,
      updatedAt: now,
    },
  };
  return {
    ok: true,
    state: withHistory(
      next,
      savedSnapshot
        ? historyEvent(
          'Tote checked in',
          `${assetTag || id} · ${savedSnapshot.photos.length} private photos · ${savedSnapshot.reviewedSuggestions.length} reviewed suggestions`,
          now,
        )
        : historyEvent('Tote registered', `${assetTag || id} · ${name} · At home`, now),
    ),
    tote,
  };
}

function toteDisplayLabel(tote) {
  return tote.assetTag || tote.id;
}

export function reviseToteInventory(state, { toteId, snapshot, now }) {
  const current = createResidentState(state);
  const existing = current.totes.find((tote) => tote.id === toteId);
  if (!existing) return { ok: false, reason: 'tote_missing', state: current };
  if (!existing.inventoryCheckIn) return { ok: false, reason: 'check_in_missing', state: current };
  if (!isInventorySnapshot(snapshot)) return { ok: false, reason: 'inventory_snapshot_invalid', state: current };
  const savedSnapshot = clone(snapshot);
  const revision = Number(existing.inventoryRevision || 1) + 1;
  const revisedTote = {
    ...existing,
    inventoryRevision: revision,
    inventoryPickupReview: savedSnapshot,
    inventoryRevisions: [
      ...(existing.inventoryRevisions || [inventoryRevisionFromSnapshot(existing.inventoryCheckIn, {
        revision: 1,
        phase: 'check_in',
      })]),
      inventoryRevisionFromSnapshot(savedSnapshot, { revision, phase: 'pickup_review' }),
    ],
  };
  const next = {
    ...current,
    totes: current.totes.map((tote) => tote.id === toteId ? revisedTote : tote),
  };
  return {
    ok: true,
    state: withHistory(
      next,
      historyEvent(
        'Inventory review revised',
        `${toteDisplayLabel(existing)} · revision ${revision} · ${savedSnapshot.photos.length} private photos`,
        now,
      ),
    ),
    tote: revisedTote,
  };
}

export function compareToteInventory(tote) {
  const checkIn = tote?.inventoryCheckIn;
  const pickup = tote?.inventoryPickupReview;
  if (!isInventorySnapshot(checkIn) || !isInventorySnapshot(pickup)) return null;
  const original = new Set(checkIn.reviewedSuggestions);
  const reviewed = new Set(pickup.reviewedSuggestions);
  return {
    checkInPhotoCount: checkIn.photos.length,
    pickupPhotoCount: pickup.photos.length,
    photoCountDelta: pickup.photos.length - checkIn.photos.length,
    notesChanged: pickup.notes !== checkIn.notes,
    addedSuggestions: [...reviewed].filter((label) => !original.has(label)),
    removedSuggestions: [...original].filter((label) => !reviewed.has(label)),
  };
}

function eligibleToteIds(state, kind) {
  const activeIds = new Set(
    state.requests.filter(isActiveRequest).flatMap((request) => request.toteIds),
  );
  return new Set(state.totes
    .filter((tote) => !activeIds.has(tote.id))
    .filter((tote) => kind === 'pickup' ? tote.status === 'at_home' : tote.status === 'stored')
    .map((tote) => tote.id));
}

export function submitServiceRequest(state, {
  id,
  kind,
  toteIds,
  location,
  timing,
  specificWindow = '',
  serviceMode = 'scheduled',
  now,
}) {
  const current = createResidentState(state);
  const eligible = eligibleToteIds(current, kind);
  if (!toteIds.length || toteIds.some((toteId) => !eligible.has(toteId))) {
    return { ok: false, reason: 'tote_ineligible', state: current };
  }
  if (location === 'drop_zone' && toteIds.length > getVaultCapacity(current)) {
    return { ok: false, reason: 'vault_full', state: current };
  }
  const nextStatus = kind === 'pickup' ? 'pickup_requested' : 'return_requested';
  const request = {
    id,
    kind,
    toteIds: [...toteIds],
    location,
    timing,
    specificWindow,
    serviceMode,
    status: 'submitted',
    statusIndex: 0,
    createdAt: now,
  };
  const locationLabel = location === 'drop_zone' ? 'Vault drop zone' : 'Unit service';
  const next = {
    ...current,
    totes: current.totes.map((tote) => toteIds.includes(tote.id)
      ? { ...tote, status: nextStatus }
      : tote),
    requests: boundRequests([request, ...current.requests]),
  };
  return {
    ok: true,
    state: withHistory(
      next,
      historyEvent(
        `${kind === 'pickup' ? 'Pickup' : 'Return'} requested`,
        `${toteIds.join(', ')} · ${locationLabel} · ${timing}`,
        now,
      ),
    ),
    request,
  };
}

function transitionFor(request, statusIndex, now) {
  if (request.kind === 'pickup') return [
    null,
    { toteStatus: 'in_transit', location: 'In transit to storage', event: 'Courier pickup' },
    { toteStatus: 'stored', location: 'Facility intake', event: 'Facility acceptance', billingStartedAt: now },
    { toteStatus: 'stored', location: syntheticShelfFixtures.primary.label, event: 'Storage custody confirmed', completedAt: now },
  ][statusIndex];
  if (request.location === 'unit') return [
    null,
    { toteStatus: 'in_transit', location: 'In transit to unit', event: 'Storage scan-out for return', billingStoppedAt: now },
    { toteStatus: 'in_transit', location: 'Arriving at unit', event: 'Arriving at unit' },
    { toteStatus: 'at_home', location: 'At home', event: 'Return completed', completedAt: now },
  ][statusIndex];
  return [
    null,
    { toteStatus: 'in_transit', location: 'In transit to Vault', event: 'Storage scan-out for return', billingStoppedAt: now },
    { toteStatus: 'vault_ready', location: 'Vault return zone', event: 'Arriving at Vault' },
    { toteStatus: 'vault_ready', location: 'Vault return zone', event: 'Return ready for resident retrieval', completedAt: now },
  ][statusIndex];
}

export function advanceServiceRequest(state, { requestId, expectedStatusIndex, now }) {
  const current = createResidentState(state);
  const request = current.requests.find((item) => item.id === requestId);
  if (!request || !isActiveRequest(request)) {
    return { ok: false, reason: 'request_not_active', state: current };
  }
  if (!Number.isInteger(expectedStatusIndex) || request.statusIndex !== expectedStatusIndex) {
    return { ok: false, reason: 'request_status_changed', state: current };
  }
  const statusIndex = Number(request.statusIndex || 0) + 1;
  const transition = transitionFor(request, statusIndex, now);
  const nextRequest = {
    ...request,
    statusIndex,
    status: ['submitted', 'progress', 'arriving', 'complete'][statusIndex],
    updatedAt: now,
    ...(transition.billingStartedAt ? { billingStartedAt: transition.billingStartedAt } : {}),
    ...(transition.billingStoppedAt ? { billingStoppedAt: transition.billingStoppedAt } : {}),
    ...(transition.completedAt ? { completedAt: transition.completedAt } : {}),
  };
  const next = {
    ...current,
    requests: current.requests.map((item) => item.id === requestId ? nextRequest : item),
    totes: current.totes.map((tote) => request.toteIds.includes(tote.id) ? {
      ...tote,
      status: transition.toteStatus,
      location: transition.location,
      ...(transition.billingStartedAt ? { billingStartedAt: transition.billingStartedAt } : {}),
      ...(transition.billingStoppedAt ? { billingStoppedAt: transition.billingStoppedAt } : {}),
    } : tote),
  };
  return {
    ok: true,
    state: withHistory(
      next,
      historyEvent(transition.event, `${request.toteIds.join(', ')} · ${transition.location}`, now),
    ),
    request: nextRequest,
    transition,
  };
}

export function retrieveVaultTote(state, { toteId, now }) {
  const current = createResidentState(state);
  const tote = current.totes.find((item) => item.id === toteId);
  if (!tote || tote.status !== 'vault_ready') {
    return { ok: false, reason: 'tote_not_vault_ready', state: current };
  }
  const next = {
    ...current,
    totes: current.totes.map((item) => item.id === toteId
      ? { ...item, status: 'at_home', location: 'At home', retrievedAt: now }
      : item),
  };
  return {
    ok: true,
    state: withHistory(next, historyEvent('Resident retrieval confirmed', `${toteId} · At home`, now)),
  };
}
