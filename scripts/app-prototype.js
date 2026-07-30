import {
  STATE_STORAGE_KEY,
  STATE_LOCK_NAME,
  advanceServiceRequest,
  appendHistoryEvent,
  boundRequests,
  compareToteInventory,
  createIdentity,
  getVaultCapacity as calculateVaultCapacity,
  mergeProfilePatch,
  readResidentState,
  registerTote,
  retrieveVaultTote,
  reviseToteInventory,
  submitServiceRequest,
  transactResidentState,
  unlockEmptyTote,
} from './resident-state.mjs?v=resident-flow-12-20260729';
import {
  defaultSyntheticTotes,
  syntheticGeneratedToteFixture,
  syntheticResidenceOptions,
} from './synthetic-fixture-registry.mjs?v=resident-flow-12-20260729';
import { calculateSwipeGeometry } from './swipe-geometry.mjs?v=resident-flow-12-20260729';
import { processPrivateImage } from './private-image-processing.mjs?v=resident-flow-12-20260729';
import {
  buildInventorySnapshot,
  createInventorySuggestions,
  inventoryCheckInLimits,
  reviewInventorySuggestion,
} from './inventory-checkin.mjs?v=resident-flow-12-20260729';

// Box Closet resident lifecycle prototype: synthetic local-only state, no live credentials or operational data.
const screens = Array.from(document.querySelectorAll('[data-screen]'));
const tabs = Array.from(document.querySelectorAll('[data-tab]'));
const sheet = document.querySelector('[data-sheet]');
const sheetKicker = document.querySelector('[data-sheet-kicker]');
const sheetTitle = document.querySelector('[data-sheet-title]');
const sheetBody = document.querySelector('[data-sheet-body]');
const sheetOptions = document.querySelector('[data-sheet-options]');
const sheetConfirmation = document.querySelector('[data-sheet-confirmation]');
const statusCard = document.querySelector('[data-custody-proof]');
const vaultCameraInput = document.querySelector('[data-vault-camera]');
const toteCameraInput = document.querySelector('[data-tote-camera]');
const profileForm = document.querySelector('[data-profile-form]');
const profileCard = profileForm?.closest('.profile-card');
const profilePreview = document.querySelector('[data-profile-preview]');
const closetList = document.querySelector('[data-closet-list]');
const stateRecovery = document.querySelector('[data-state-recovery]');
const stateRecoveryTitle = document.querySelector('[data-state-recovery-title]');
const stateRecoveryBody = document.querySelector('[data-state-recovery-body]');
const stateRecoveryActions = document.querySelector('[data-state-recovery-actions]');
const stateRecoveryStatus = document.querySelector('[data-state-recovery-status]');

const profileStorageKey = 'boxClosetProfileV1';
const historyStorageKey = 'boxClosetHistoryV1';
const appearanceStorageKey = 'boxClosetAppearanceV1';
const totesStorageKey = 'boxClosetTotesV2';
const requestStorageKey = 'boxClosetServiceRequestsV2';
const registrationDraftStorageKey = 'boxClosetRegistrationDraftV1';
const localPrototypeStorageKeys = [
  STATE_STORAGE_KEY,
  profileStorageKey, historyStorageKey, appearanceStorageKey, totesStorageKey,
  requestStorageKey, registrationDraftStorageKey,
];

const residenceOptions = syntheticResidenceOptions;

const defaultTotes = defaultSyntheticTotes.map((fixture) => ({
  id: fixture.id,
  assetTag: fixture.assetTag,
  name: fixture.name,
  description: fixture.description,
  status: fixture.status,
  location: fixture.location,
  photo: '',
}));

const liveStatusSteps = [
  ['submitted', 'Order Submitted'],
  ['progress', 'In Progress'],
  ['arriving', 'Arriving'],
  ['complete', 'Picked Up / Delivered'],
];
const liveStatusSelectorContract = [
  'data-status-step="submitted"', 'data-status-step="progress"',
  'data-status-step="arriving"', 'data-status-step="complete"',
];
const unreadableStateDefaultMessage = 'This browser saved demo data that Box Closet can\'t read. Nothing was changed.';

let cachedLocalState = null;
let unreadableStateError = null;

function escapeHTML(value = '') {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character]);
}

function setProfileGateMode(mode = 'profile') {
  profileCard?.toggleAttribute('hidden', mode !== 'profile');
  stateRecovery?.toggleAttribute('hidden', mode !== 'recovery');
  document.body.classList.toggle('has-unreadable-state', mode === 'recovery');
}

function setRecoveryStatus(message) {
  if (stateRecoveryStatus) stateRecoveryStatus.textContent = message;
}

function renderUnreadableStateRecovery(statusMessage = 'Nothing was changed.') {
  unreadableStateError = unreadableStateError || new Error('Canonical resident state could not be parsed.');
  unreadableStateError.code = 'STATE_UNREADABLE';
  setProfileGateMode('recovery');
  if (stateRecoveryTitle) stateRecoveryTitle.textContent = 'Local data needs recovery.';
  if (stateRecoveryBody) stateRecoveryBody.textContent = unreadableStateDefaultMessage;
  if (stateRecoveryActions) {
    stateRecoveryActions.innerHTML = '<button class="profile-submit" type="button" data-action="open-unreadable-state-recovery-confirm">Clear local demo data</button><button class="recovery-secondary-button" type="button" data-action="cancel-unreadable-state-recovery">Keep local data</button>';
  }
  setRecoveryStatus(statusMessage);
}

function renderUnreadableStateRecoveryConfirm() {
  setProfileGateMode('recovery');
  if (stateRecoveryTitle) stateRecoveryTitle.textContent = 'Clear local demo data?';
  if (stateRecoveryBody) stateRecoveryBody.textContent = 'Clear only if you are ready to remove unreadable synthetic Box Closet demo data from this browser.';
  if (stateRecoveryActions) {
    stateRecoveryActions.innerHTML = '<button class="profile-submit recovery-danger-button" type="button" data-action="confirm-unreadable-state-recovery">Clear this device</button><button class="recovery-secondary-button" type="button" data-action="cancel-unreadable-state-recovery">Cancel</button>';
  }
  setRecoveryStatus('Nothing was cleared yet.');
}

function cancelUnreadableStateRecovery() {
  renderUnreadableStateRecovery('Local demo data is still on this device. Nothing was cleared.');
}

function getLocalState() {
  if (unreadableStateError) throw unreadableStateError;
  if (!cachedLocalState) cachedLocalState = readResidentState(localStorage, { defaultTotes });
  return cachedLocalState;
}

function showPersistenceFailure(reason) {
  const message = reason === 'state_unreadable'
    ? 'Local demo data needs recovery. Nothing was changed.'
    : reason === 'storage_quota'
    ? 'Local storage is full. Remove a photo or clear local demo data, then try again.'
    : reason === 'locks_unavailable'
      ? 'Unsupported browser: Box Closet requires browser Web Locks concurrency protection before changing local demo data. Nothing was changed.'
      : 'Local changes could not be saved. Try again.';
  if (reason === 'state_unreadable') renderUnreadableStateRecovery(message);
  if (sheetConfirmation) {
    sheetConfirmation.hidden = false;
    sheetConfirmation.textContent = message;
  }
  if (document.body.classList.contains('has-unreadable-state')) setRecoveryStatus(message);
}

async function commitLocalState(mutate) {
  const result = await transactResidentState({
    storage: localStorage,
    locks: navigator.locks,
    defaultTotes,
    mutate,
  });
  if (result.ok) {
    cachedLocalState = result.state;
    unreadableStateError = null;
  }
  if (!result.ok) showPersistenceFailure(result.reason);
  return result;
}

function initialsFor(profile = {}) {
  return `${profile.firstName?.[0] || ''}${profile.lastName?.[0] || ''}`.toUpperCase() || 'BC';
}

function safeProfilePicture(value = '') {
  const picture = String(value || '');
  return /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(picture) ? picture : '';
}

function renderProfileImage(container, value, alt, fallback = 'BC') {
  if (!container) return;
  const picture = safeProfilePicture(value);
  container.replaceChildren();
  container.classList.toggle('has-image', Boolean(picture));
  if (!picture) {
    container.textContent = fallback;
    return;
  }
  const image = document.createElement('img');
  image.src = picture;
  image.alt = String(alt || 'Profile');
  container.append(image);
}

function getProfile() {
  return getLocalState().profile;
}

async function saveProfile(profilePatch, history = null) {
  const result = await commitLocalState((state) => {
    const next = mergeProfilePatch(state, profilePatch);
    return history ? appendHistoryEvent(next, history) : next;
  });
  if (result.ok) applyProfile(result.state.profile);
  return result.ok;
}

function getHistory() {
  return getLocalState().history;
}

async function recordHistory(title, detail) {
  const result = await commitLocalState((state) => appendHistoryEvent(state, {
    title,
    detail,
    now: new Date().toISOString(),
  }));
  if (result.ok) renderActivityList();
  return result.ok;
}

function getTotes() {
  return getLocalState().totes;
}

function getRequests() {
  return getLocalState().requests;
}

async function saveRequests(requests) {
  const safeRequests = requests.map((request) => {
    const safeRequest = { ...request };
    delete safeRequest.accessCode;
    return safeRequest;
  });
  const result = await commitLocalState((state) => ({
    ...state,
    requests: boundRequests(safeRequests),
  }));
  if (result.ok) renderActivityList();
  return result.ok;
}

function getRegistrationDraft() {
  return getLocalState().registrationDraft;
}

function getDemoVaultInventory() {
  return getLocalState().emptyToteInventory;
}

function normalizeAppearance(mode) {
  return mode === 'bright' ? 'bright' : 'dark';
}

function getAppearance() {
  return normalizeAppearance(getLocalState().appearance);
}

function applyAppearance(mode = getAppearance()) {
  const appearance = normalizeAppearance(mode);
  document.body.dataset.appearance = appearance;
  document.documentElement.style.colorScheme = appearance === 'bright' ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', appearance === 'bright' ? '#f5f5f7' : '#000000');
  return appearance;
}

async function setAppearance(mode) {
  const appearance = normalizeAppearance(mode);
  const result = await commitLocalState((state) => ({ ...state, appearance }));
  if (!result.ok) return getAppearance();
  return applyAppearance(appearance);
}

function applyProfile(profile = {}) {
  document.body.classList.remove('has-unreadable-state');
  document.body.classList.add('has-profile');
  const avatar = document.querySelector('.avatar');
  if (avatar) {
    renderProfileImage(avatar, profile.profilePicture, profile.firstName || 'Profile', initialsFor(profile));
    avatar.setAttribute('aria-label', 'Open Settings');
  }
  const homeLabel = document.querySelector('.greeting-block .micro-label');
  if (homeLabel) homeLabel.textContent = profile.location || 'Home';
  requestAnimationFrame(syncMediaPlayback);
}

function loadProfile() {
  setProfileGateMode('profile');
  const stored = getProfile();
  if (stored.firstName && stored.lastName && stored.location) applyProfile(stored);
}

function setProfilePhotoStatus(message, state = 'idle') {
  document.querySelectorAll('[data-profile-photo-status]').forEach((node) => {
    node.textContent = message;
    node.dataset.state = state;
  });
  if (state === 'working' || state === 'error') {
    document.querySelector('[data-settings-inline-save-note]')?.remove();
  }
}

function profilePhotoErrorMessage(reason) {
  if (reason === 'source_too_large') return 'Choose a photo under 15 MB.';
  if (reason === 'unsupported_type') return 'Use JPEG, PNG, WebP, HEIC, or HEIF.';
  if (reason === 'image_dimensions_unsafe') return 'Choose a photo with smaller dimensions.';
  if (reason === 'decode_failed') return 'This photo format is not supported on this device.';
  return 'This photo could not be prepared. Try another.';
}

async function handleProfilePicture(file, onDone = async () => true) {
  if (!file) return false;
  setProfilePhotoStatus('Preparing photo…', 'working');
  try {
    const processed = await processPrivateImage(file, {
      maxDimension: 768,
      maxOutputBytes: 250_000,
    });
    const image = safeProfilePicture(processed.dataUrl);
    if (!image) throw Object.assign(new Error('Compressed profile image was invalid.'), { code: 'encode_failed' });
    if (profilePreview) {
      renderProfileImage(profilePreview, image, 'Selected profile picture preview', '+');
      profilePreview.dataset.picture = image;
    }
    const outcome = await onDone(image, processed);
    if (outcome === false) {
      setProfilePhotoStatus('Photo was not saved.', 'error');
      return false;
    }
    setProfilePhotoStatus(outcome === 'persisted' ? 'Stored only in this browser.' : 'Ready to save with profile.', 'ready');
    return true;
  } catch (error) {
    setProfilePhotoStatus(profilePhotoErrorMessage(error?.code), 'error');
    return false;
  }
}

async function handleProfileSubmit(event) {
  event.preventDefault();
  const formData = new FormData(profileForm);
  const profile = {
    firstName: String(formData.get('firstName') || '').trim(),
    lastName: String(formData.get('lastName') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    phone: String(formData.get('phone') || '').trim(),
    location: String(formData.get('location') || '').trim(),
    profilePicture: profilePreview?.dataset.picture || '',
    createdAt: new Date().toISOString(),
  };
  if (!profile.firstName || !profile.lastName || !profile.email || !profile.phone || !profile.location) return;
  await saveProfile(profile, {
    title: 'Profile created',
    detail: `${profile.firstName} ${profile.lastName} · ${profile.location}`,
    now: profile.createdAt,
  });
}

function shouldPlayVideo(video) {
  const pageVisible = document.visibilityState === 'visible';
  if (!pageVisible || !document.body.classList.contains('has-profile')) return false;
  const screen = video.closest('[data-screen]');
  const sheetHost = video.closest('[data-sheet]');
  if (sheet.classList.contains('is-open') && !sheetHost) return false;
  if (screen && !screen.classList.contains('is-active')) return false;
  if (sheetHost && !sheet.classList.contains('is-open')) return false;
  return true;
}

function syncMediaPlayback() {
  document.querySelectorAll('video').forEach((video) => {
    video.muted = true;
    video.playsInline = true;
    if (shouldPlayVideo(video)) video.play().catch(() => {});
    else video.pause();
  });
}

function clearTransientAccessCode(form = sheet?.querySelector('[data-service-request-form]')) {
  const targetForm = typeof form?.querySelector === 'function'
    ? form
    : sheet?.querySelector('[data-service-request-form]');
  const accessCode = targetForm?.querySelector('input[name="accessCode"]');
  if (accessCode) accessCode.value = '';
}

function switchScreen(name) {
  clearTransientAccessCode();
  screens.forEach((screen) => screen.classList.toggle('is-active', screen.dataset.screen === name));
  tabs.forEach((tab) => tab.classList.toggle('is-active', tab.dataset.tab === name));
  requestAnimationFrame(syncMediaPlayback);
}

function toteStatusLabel(status) {
  return ({
    at_home: 'At home', stored: 'In storage', pickup_requested: 'Pickup requested',
    return_requested: 'Return requested', in_transit: 'In transit', vault_ready: 'Ready at Vault',
  })[status] || 'At home';
}

function totePhotoMarkup(tote, className = 'tote-detail-photo') {
  const photo = safeProfilePicture(tote?.photo || tote?.inventoryCheckIn?.photos?.[0]);
  if (!photo) return '';
  return `<img class="${className}" src="${photo}" alt="${escapeHTML(tote.name || 'Tote')} photo" />`;
}

function toteDisplayId(tote) {
  return tote.assetTag || tote.id;
}

function toteCardMarkup(tote, featured = false) {
  const media = tote.photo
    ? totePhotoMarkup(tote, 'closet-media closet-media--photo')
    : featured
    ? `<video class="closet-media" data-closet-stack-video autoplay muted loop playsinline preload="metadata" poster="assets/provided/box-closet-tote-stack-poster.jpg" aria-label="Stacked Box Closet totes"><source src="assets/provided/box-closet-tote-stack-demo.mp4" type="video/mp4" /></video>`
    : `<span class="tote-monogram" aria-hidden="true">${escapeHTML(tote.name.slice(0, 1).toUpperCase())}</span>`;
  return `<article class="closet-item ${featured ? 'featured' : ''}" data-action="open-detail" data-tote-id="${escapeHTML(tote.id)}" tabindex="0" role="button">
    ${media}<div><h3>${escapeHTML(tote.name)}</h3><p>${escapeHTML(toteDisplayId(tote))} · ${escapeHTML(tote.location)}</p><span>${toteStatusLabel(tote.status)}</span></div>
  </article>`;
}

function renderCloset(filter = document.querySelector('[data-tote-filter].is-active')?.dataset.toteFilter || 'all') {
  if (!closetList) return;
  const totes = getTotes().filter((tote) => filter === 'all' || tote.status === filter);
  closetList.innerHTML = totes.length
    ? totes.map((tote, index) => toteCardMarkup(tote, index === 0 && tote.status === 'stored')).join('')
    : '<div class="empty-closet"><b>No totes here</b><span>Scan a QR to register one.</span></div>';
}

function updateResidentSummary() {
  const totes = getTotes();
  const stored = totes.filter((tote) => billingLabelForTote(tote).startsWith('$15')).length;
  const draft = getRegistrationDraft();
  document.querySelectorAll('[data-tote-count]').forEach((node) => { node.textContent = String(totes.length); });
  document.querySelectorAll('[data-alert-count]').forEach((node) => { node.textContent = String(draft.count); });
  document.querySelectorAll('[data-vault-capacity]').forEach((node) => { node.textContent = String(getVaultCapacity()); });
  const billing = document.querySelector('[data-billing-summary]');
  if (billing) billing.textContent = stored ? `${stored} tote${stored === 1 ? '' : 's'} · $${stored * 15}/mo` : '$0 · nothing stored';
}

function buildNotificationHistory() {
  const profile = getProfile();
  const defaults = [
    ['Demo Vault event', 'Synthetic approval · no live door connection'],
    ['Demo tote identity', `${defaultSyntheticTotes[0].assetTag} · local prototype custody state`],
    ['Return ready', `${defaultSyntheticTotes[0].name} · request anytime`],
    ['Residence connected', profile.location || residenceOptions[0]],
  ];
  return [...getHistory().map((event) => [event.title, event.detail]), ...defaults]
    .slice(0, 8)
    .map(([title, detail]) => `<article><i></i><div><b>${escapeHTML(title)}</b><span>${escapeHTML(detail)}</span></div></article>`)
    .join('');
}

function buildActiveRequestHistory() {
  return getRequests()
    .filter((request) => Number(request.statusIndex || 0) < liveStatusSteps.length - 1)
    .map((request) => {
      const activeIndex = Number(request.statusIndex || 0);
      const label = liveStatusSteps[activeIndex]?.[1] || 'Order Submitted';
      return `<article class="active-request-card"><i></i><div><b>${request.kind === 'pickup' ? 'Pickup' : 'Return'} · ${escapeHTML(label)}</b><span>${request.toteIds.map(escapeHTML).join(', ')}</span><button type="button" class="activity-advance-button" data-action="advance-custody" data-request-id="${escapeHTML(request.id)}" data-expected-status-index="${activeIndex}">Advance demo custody</button></div></article>`;
    }).join('');
}

function renderActivityList() {
  const list = document.querySelector('.timeline-list--compact');
  if (list) list.innerHTML = `${buildActiveRequestHistory()}${buildNotificationHistory()}`;
}

function resetSheetActionGuards() {
  if (!sheet) return;
  ['vaultUnlockRecorded', 'serviceRequestRecorded', 'toteRegistrationRecorded', 'inventoryReviewRecorded'].forEach((key) => { delete sheet.dataset[key]; });
}

async function runSheetActionOnce(key, callback) {
  if (!sheet) return false;
  if (sheet.dataset[key] === 'true') return false;
  sheet.dataset[key] = 'true';
  sheet.querySelectorAll('[data-action="approve-vault"], [data-action="confirm-option"], [data-unlock-slider], [data-service-request-form] button[type="submit"], [data-tote-registration-form] button[type="submit"], [data-inventory-review-form] button[type="submit"]').forEach((element) => {
    element.disabled = true;
    element.setAttribute('aria-disabled', 'true');
  });
  const result = await callback();
  if (result === false) {
    delete sheet.dataset[key];
    sheet.querySelectorAll('[data-action="approve-vault"], [data-action="confirm-option"], [data-unlock-slider], [data-service-request-form] button[type="submit"], [data-tote-registration-form] button[type="submit"], [data-inventory-review-form] button[type="submit"]').forEach((element) => {
      element.disabled = false;
      element.removeAttribute('aria-disabled');
    });
    return false;
  }
  return true;
}

async function runControlActionOnce(control, callback) {
  if (!control || control.dataset.actionPending === 'true') return false;
  control.dataset.actionPending = 'true';
  control.disabled = true;
  control.setAttribute('aria-disabled', 'true');
  const result = await callback();
  if (result === false) {
    delete control.dataset.actionPending;
    control.disabled = false;
    control.removeAttribute('aria-disabled');
  }
  return result;
}

function setSheet({ action, kicker, title, body }) {
  clearTransientAccessCode();
  resetSheetActionGuards();
  sheet.dataset.currentAction = action;
  sheet.classList.remove('is-settings', 'is-activity-history', 'is-service-request', 'is-registration');
  sheetKicker.textContent = kicker;
  sheetTitle.textContent = title;
  sheetBody.textContent = body;
  sheetConfirmation.hidden = false;
  sheetConfirmation.textContent = 'Ready.';
  sheetConfirmation.dataset.confirmed = 'false';
  statusCard.hidden = false;
  statusCard.innerHTML = '<b>Status</b><span>Ready.</span>';
  sheet.classList.add('is-open');
  sheet.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(syncMediaPlayback);
}

function renderSwipeControl({ label, inputAttr }) {
  return `<div class="slide-confirm swipe-control" data-swipe-control data-swipe-label="${escapeHTML(label)}" style="--swipe-progress: 0%; --thumb-x: 0px;">
    <span class="swipe-track" aria-hidden="true"><i class="swipe-fill" data-swipe-fill></i></span>
    <span class="swipe-label">${escapeHTML(label)}</span><span class="swipe-thumb" data-swipe-thumb aria-hidden="true">›</span>
    <input class="swipe-range" ${inputAttr} type="range" min="0" max="100" value="0" aria-label="${escapeHTML(label)}" />
  </div>`;
}

function renderVaultMedia(kind = 'unlock') {
  const media = kind === 'access'
    ? ['box-closet-access-granted-demo.mp4', 'box-closet-access-granted-poster.jpg', 'data-access-granted-video']
    : ['box-closet-vault-unlock-demo.mp4', 'box-closet-vault-unlock-poster.jpg', 'data-vault-video'];
  return `<div class="vault-sheet-media" data-vault-media-card><video class="vault-video" ${media[2]} autoplay muted loop playsinline preload="metadata" poster="assets/provided/${media[1]}"><source src="assets/provided/${media[0]}" type="video/mp4" /></video></div>`;
}

function renderVaultAccess() {
  const available = getDemoVaultInventory();
  setSheet({ action: 'open-vault', kicker: 'Vault access', title: 'Take what you need', body: 'No tote order. Open the Vault, take empty totes, and register them after you pack.' });
  sheetOptions.innerHTML = `${renderVaultMedia('access')}
    <div class="vault-availability"><b>Demo inventory: ${available} empty tote${available === 1 ? '' : 's'}</b><span>Synthetic prototype · no live access or sensor connection</span></div>
    <div class="vault-scan-panel">
      <button type="button" data-action="scan-vault">Open camera</button>
      <button type="button" data-action="approve-vault">Approve demo</button>
      ${renderSwipeControl({ label: 'Swipe open demo', inputAttr: 'data-unlock-slider' })}
    </div>`;
  statusCard.innerHTML = '<b>Demo access</b><span>Production requires authorization and independently verified door events.</span>';
}

function renderVaultScanPanel() {
  renderVaultAccess();
}

function openCameraScan() {
  renderVaultAccess();
  sheetConfirmation.textContent = 'Camera opening… scan the Vault barcode.';
  if (vaultCameraInput) vaultCameraInput.click();
}

async function unlockVault(method = 'Approve') {
  if (getDemoVaultInventory() < 1) {
    sheetConfirmation.textContent = 'Demo Vault is out of empty totes.';
    statusCard.innerHTML = '<b>Demo inventory empty</b><span>No empty totes remain in this Vault.</span>';
    return false;
  }
  return runSheetActionOnce('vaultUnlockRecorded', async () => {
    const result = await commitLocalState((state) => unlockEmptyTote(state, {
      now: new Date().toISOString(),
      method,
    }));
    if (!result.ok) {
      if (result.reason === 'inventory_empty') {
        sheetConfirmation.textContent = 'Demo Vault is out of empty totes.';
        statusCard.innerHTML = '<b>Demo inventory empty</b><span>No empty totes remain in this Vault.</span>';
      }
      return false;
    }
    sheetConfirmation.textContent = `Demo Vault approved · ${method} · 1 tote draft`;
    sheetConfirmation.dataset.confirmed = 'true';
    statusCard.innerHTML = '<b>Demo sensor match</b><span>1 tote to register · no billing started.</span>';
    renderActivityList();
    updateResidentSummary();
    return true;
  });
}

function renderRegisterToteFlow() {
  setSheet({ action: 'register-tote', kicker: 'Register tote', title: 'Scan the QR', body: 'Pack first. Then scan, name the tote, and add optional details.' });
  sheet.classList.add('is-registration');
  sheetOptions.innerHTML = `<div class="qr-scan-card"><span aria-hidden="true">⌁</span><b>QR on the tote lid</b><small>Registration connects the exact tote ID to your closet.</small></div>
    <button class="sheet-primary-button" type="button" data-action="scan-tote">Open camera</button>
    <button class="sheet-link-button" type="button" data-action="simulate-tote-scan">Use demo QR</button>`;
  statusCard.innerHTML = '<b>$0 at home</b><span>Pay only while stored. Registration does not start billing.</span>';
}

function nextSyntheticToteId() {
  const largest = getTotes().reduce((max, tote) => {
    const label = tote.assetTag || tote.id;
    return Math.max(max, Number(String(label).replace(/\D/g, '')) || 0);
  }, Number(String(syntheticGeneratedToteFixture.assetTag).replace(/\D/g, '')) - 1);
  return `synthetic-tote-${largest + 1}`;
}

function renderInventoryPhotoGrid(form) {
  const grid = form?.querySelector('[data-inventory-photo-grid]');
  if (!grid) return;
  const photos = Array.isArray(form.inventoryPhotoData) ? form.inventoryPhotoData : [];
  grid.innerHTML = photos.length
    ? photos.map((photo, index) => `<figure><img src="${photo}" alt="Private contents photo ${index + 1}" /><button type="button" data-remove-inventory-photo="${index}" aria-label="Remove photo ${index + 1}">×</button></figure>`).join('')
    : '<span>Add 1–4 clear views of the tote contents.</span>';
}

function renderInventorySuggestions(form) {
  const container = form?.querySelector('[data-inventory-suggestions]');
  if (!container) return;
  const suggestions = Array.isArray(form.inventorySuggestions) ? form.inventorySuggestions : [];
  container.innerHTML = suggestions.length
    ? suggestions.map((item, index) => `<article class="inventory-suggestion is-${item.status}" data-suggestion-index="${index}">
      <div><b>${escapeHTML(item.status === 'corrected' ? item.correctedLabel : item.label)}</b><small>Heuristic demo score ${Math.round(item.confidence * 100)}/100 · not calibrated · ${escapeHTML(item.provenance)}</small></div>
      <input data-suggestion-correction value="${escapeHTML(item.correctedLabel || item.label)}" aria-label="Correct ${escapeHTML(item.label)}" />
      <nav aria-label="Review ${escapeHTML(item.label)}"><button type="button" data-suggestion-action="accept">Keep</button><button type="button" data-suggestion-action="reject">Remove</button><button type="button" data-suggestion-action="correct">Correct</button></nav>
    </article>`).join('')
    : '<p>No suggestions yet. Add photos and notes, then choose Suggest items.</p>';
}

function initializeInventoryForm(form, { photos = [], typedNotes = '', dictatedNotes = '', suggestions = [] } = {}) {
  if (!form) return;
  form.inventoryPhotoData = [...photos];
  form.inventoryDictatedNotes = dictatedNotes;
  form.inventorySuggestions = suggestions.map((item) => ({ ...item }));
  const notes = form.querySelector('[data-inventory-notes]');
  if (notes) notes.value = typedNotes;
  const transcript = form.querySelector('[data-dictation-transcript]');
  if (transcript) transcript.textContent = dictatedNotes || 'No dictated text.';
  renderInventoryPhotoGrid(form);
  renderInventorySuggestions(form);
}

function inventoryCaptureMarkup({ submitLabel = 'Save check-in' } = {}) {
  return `<section class="inventory-capture" data-inventory-capture>
    <div class="inventory-section-heading"><div><b>Contents photos</b><small>Private · compressed on this device</small></div><span>Up to ${inventoryCheckInLimits.maxPhotos}</span></div>
    <label class="inventory-photo-picker">Add photos<input data-inventory-photos name="inventoryPhotos" type="file" accept="image/*" capture="environment" multiple /></label>
    <div class="inventory-photo-grid" data-inventory-photo-grid></div>
    <label class="inventory-notes-label"><span>Inventory notes</span><textarea data-inventory-notes rows="3" placeholder="Type what is inside…"></textarea></label>
    <div class="dictation-row"><button type="button" data-dictate-inventory>Dictate</button><small data-dictation-status>Optional · you can always type</small></div>
    <p class="dictation-transcript" data-dictation-transcript>No dictated text.</p>
    <button class="sheet-secondary-button" type="button" data-action="suggest-inventory">Suggest items</button>
    <div class="inventory-suggestions" data-inventory-suggestions></div>
    <small class="inventory-review-note">Suggestions are never saved as facts until you keep or correct them. Remove anything wrong.</small>
    <button class="sheet-primary-button" type="submit">${escapeHTML(submitLabel)}</button>
  </section>`;
}

function renderToteRegistrationForm(id = nextSyntheticToteId()) {
  sheet.dataset.scannedToteId = id;
  sheetTitle.textContent = 'Check in your tote';
  sheetBody.textContent = 'Add private contents photos, review suggestions, then save.';
  sheetOptions.innerHTML = `<form class="registration-form inventory-checkin-form" data-tote-registration-form>
    <div class="registration-id"><span>QR scanned</span><b>${escapeHTML(id)}</b></div>
    <label>Tote name<input data-tote-name name="toteName" autocomplete="off" required placeholder="Winter rotation" /></label>
    ${inventoryCaptureMarkup({ submitLabel: 'Save tote check-in' })}
  </form>`;
  initializeInventoryForm(sheetOptions.querySelector('[data-tote-registration-form]'));
  sheetConfirmation.textContent = 'Private photos stay in this synthetic browser session.';
  statusCard.innerHTML = '<b>At home · $0</b><span>Billing has not started. Production media uses resident-scoped private Storage.</span>';
}

async function handleInventoryPhotos(input) {
  const form = input.closest('[data-tote-registration-form], [data-inventory-review-form]');
  if (!form) return;
  const remaining = inventoryCheckInLimits.maxPhotos - (form.inventoryPhotoData?.length || 0);
  const files = Array.from(input.files || []).slice(0, Math.max(0, remaining));
  if (!files.length) {
    sheetConfirmation.textContent = remaining > 0 ? 'Choose one or more photos.' : 'Four photos are already added.';
    input.value = '';
    return;
  }
  sheetConfirmation.textContent = `Preparing ${files.length} private photo${files.length === 1 ? '' : 's'}…`;
  try {
    for (const file of files) {
      const processed = await processPrivateImage(file, {
        maxDimension: 1280,
        maxOutputBytes: 180_000,
      });
      form.inventoryPhotoData.push(processed.dataUrl);
    }
    renderInventoryPhotoGrid(form);
    sheetConfirmation.textContent = `${form.inventoryPhotoData.length} private photo${form.inventoryPhotoData.length === 1 ? '' : 's'} ready.`;
  } catch (error) {
    sheetConfirmation.textContent = profilePhotoErrorMessage(error?.code);
  } finally {
    input.value = '';
  }
}

function suggestInventoryItems(form) {
  if (!form) return;
  const notes = [
    form.querySelector('[data-inventory-notes]')?.value || '',
    form.inventoryDictatedNotes || '',
  ].join(' ');
  form.inventorySuggestions = createInventorySuggestions({
    notes,
    photoCount: form.inventoryPhotoData?.length || 0,
  });
  renderInventorySuggestions(form);
  sheetConfirmation.textContent = 'Demo suggestions ready · review every item.';
}

function handleInventorySuggestionAction(button) {
  const form = button.closest('[data-tote-registration-form], [data-inventory-review-form]');
  const card = button.closest('[data-suggestion-index]');
  const index = Number(card?.dataset.suggestionIndex);
  const current = form?.inventorySuggestions?.[index];
  if (!form || !current || !Number.isInteger(index)) return;
  const action = button.dataset.suggestionAction;
  const correction = card.querySelector('[data-suggestion-correction]')?.value || '';
  try {
    form.inventorySuggestions[index] = reviewInventorySuggestion(current, action, correction);
    renderInventorySuggestions(form);
    sheetConfirmation.textContent = action === 'reject' ? 'Suggestion removed.' : 'Suggestion reviewed.';
  } catch (error) {
    sheetConfirmation.textContent = error?.code === 'correction_required' ? 'Enter the corrected item name.' : 'Review could not be saved.';
  }
}

function startInventoryDictation(form) {
  const status = form?.querySelector('[data-dictation-status]');
  const transcript = form?.querySelector('[data-dictation-transcript]');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!form || !SpeechRecognition) {
    if (status) status.textContent = 'Dictation unavailable · type normally';
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  if (status) status.textContent = 'Listening…';
  recognition.addEventListener('result', (event) => {
    const spoken = String(event.results?.[0]?.[0]?.transcript || '').trim();
    form.inventoryDictatedNotes = [form.inventoryDictatedNotes || '', spoken].filter(Boolean).join(' ');
    if (transcript) transcript.textContent = form.inventoryDictatedNotes || 'No dictated text.';
    if (status) status.textContent = 'Dictation added · review before saving';
  });
  recognition.addEventListener('error', () => {
    if (status) status.textContent = 'Dictation unavailable · type normally';
  });
  recognition.addEventListener('end', () => {
    if (status?.textContent === 'Listening…') status.textContent = 'No speech captured · type normally';
  });
  recognition.start();
}

async function completeToteRegistration(form) {
  const formData = new FormData(form);
  const name = String(formData.get('toteName') || '').trim();
  if (!name) {
    sheetConfirmation.textContent = 'Name the tote to continue.';
    return;
  }
  let inventorySnapshot;
  try {
    inventorySnapshot = buildInventorySnapshot({
      photos: form.inventoryPhotoData || [],
      typedNotes: form.querySelector('[data-inventory-notes]')?.value || '',
      dictatedNotes: form.inventoryDictatedNotes || '',
      suggestions: form.inventorySuggestions || [],
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    sheetConfirmation.textContent = error?.code === 'photos_required'
      ? 'Add at least one private contents photo.'
      : error?.code === 'suggestions_pending'
        ? 'Keep, remove, or correct every suggestion before saving.'
        : 'Review the contents before saving.';
    return;
  }
  return runSheetActionOnce('toteRegistrationRecorded', async () => {
    const assetTag = sheet.dataset.scannedToteId || nextSyntheticToteId();
    const now = inventorySnapshot.createdAt;
    const result = await commitLocalState((state) => registerTote(state, {
      id: createIdentity(),
      assetTag,
      name,
      description: inventorySnapshot.notes,
      photo: '',
      inventorySnapshot,
      now,
    }));
    if (!result.ok) {
      if (result.reason === 'registration_draft_missing') {
        sheetConfirmation.textContent = 'Open the Vault and take an empty tote before registering it.';
      }
      return false;
    }
    renderCloset();
    updateResidentSummary();
    renderActivityList();
    sheetConfirmation.textContent = `Registered · ${name}`;
    sheetConfirmation.dataset.confirmed = 'true';
    sheetOptions.innerHTML = `<div class="registration-success"><b>Tote added to your closet.</b><span>At home · $0 until stored</span><button class="sheet-secondary-button" type="button" data-action="simulate-tote-scan">Register another</button></div>`;
    statusCard.innerHTML = '<b>At home · $0</b><span>Billing starts only after storage custody is confirmed.</span>';
    return true;
  });
}

function activeRequestToteIds() {
  return new Set(getRequests()
    .filter((request) => Number(request.statusIndex || 0) < liveStatusSteps.length - 1)
    .flatMap((request) => request.toteIds));
}

function eligibleTotes(kind) {
  const activeIds = activeRequestToteIds();
  return getTotes().filter((tote) => {
    if (activeIds.has(tote.id)) return false;
    if (kind === 'pickup') return tote.status === 'at_home';
    return tote.status === 'stored';
  });
}

function getVaultCapacity() {
  return calculateVaultCapacity(getLocalState());
}

function renderServiceRequest(kind) {
  const isPickup = kind === 'pickup';
  const totes = eligibleTotes(kind);
  setSheet({
    action: `request-${kind}`, kicker: isPickup ? 'Pickup' : 'Return',
    title: isPickup ? 'Request pickup' : 'Request return',
    body: isPickup ? 'Choose registered totes, handoff, and timing.' : 'Choose stored totes, destination, and timing.',
  });
  sheet.classList.add('is-service-request');
  const toteChoices = totes.length
    ? totes.map((tote, index) => `<label class="service-tote"><input type="checkbox" name="toteId" value="${escapeHTML(tote.id)}" ${index === 0 ? 'checked' : ''} /><span><b>${escapeHTML(tote.name)}</b><small>${escapeHTML(toteDisplayId(tote))} · ${toteStatusLabel(tote.status)}</small></span></label>`).join('')
    : '<div class="service-empty">No eligible totes. Register a tote first.</div>';
  sheetOptions.innerHTML = `<form class="service-request-form" data-service-request-form data-service-kind="${kind}">
    <fieldset><legend>${isPickup ? 'Totes to store' : 'Totes to return'}</legend><div class="service-tote-list">${toteChoices}</div></fieldset>
    <fieldset><legend>${isPickup ? 'Pickup from' : 'Return to'}</legend><div class="choice-grid">
      <label><input type="radio" name="location" value="drop_zone" checked /><span><b>Vault drop zone</b><small>${getVaultCapacity()} demo spaces available</small></span></label>
      <label><input type="radio" name="location" value="unit" /><span><b>Unit service</b><small>Door or one-time access</small></span></label>
    </div><p class="capacity-note">Unit service fallback if the Vault is full.</p></fieldset>
    <fieldset><legend>When</legend><div class="choice-grid choice-grid--three">
      <label><input type="radio" name="timing" value="today" checked /><span><b>Today</b></span></label>
      <label><input type="radio" name="timing" value="tomorrow" /><span><b>Tomorrow</b></span></label>
      <label><input type="radio" name="timing" value="specific" /><span><b>Specific window</b></span></label>
    </div><label class="specific-window-fields" data-specific-window hidden>Specific date and time<input type="datetime-local" name="specificWindow" /></label></fieldset>
    <fieldset class="unit-service-options" hidden><legend>Unit handoff</legend><div class="choice-grid">
      <label><input type="radio" name="serviceMode" value="scheduled" checked /><span><b>Scheduled handoff</b><small>Resident present</small></span></label>
      <label><input type="radio" name="serviceMode" value="autonomous" /><span><b>Autonomous access</b><small>One-time access code</small></span></label>
    </div><div data-autonomous-safeguards hidden>
      <label class="access-code-field" hidden>One-time access code<input name="accessCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="Required only for autonomous access" /></label>
      <div class="custody-policy"><b>Exact-window safeguards</b><span>No entry; reschedule · Resident can cancel before arrival</span></div>
      <label class="access-policy-check"><input type="checkbox" name="accessPolicyAccepted" /> I approve autonomous entry only during the exact selected window.</label>
    </div></fieldset>
    <div class="custody-policy"><b>Production must scan exact tote IDs at custody transfer.</b><span>This prototype records local synthetic events only. Never leave totes in a hallway.</span></div>
    <button class="sheet-primary-button" type="submit" ${totes.length ? '' : 'disabled'}>Confirm ${kind}</button>
  </form>`;
  sheetConfirmation.textContent = isPickup ? 'Pay only while stored.' : 'Billing stops when each tote scans out of storage for return.';
  statusCard.innerHTML = '<b>Prototype custody</b><span>Exact local tote IDs · synthetic transitions · no live authorization.</span>';
}

function statusStepMarkup(key, label, index, activeIndex) {
  return `<article class="status-step ${index <= activeIndex ? 'is-active' : ''}" data-status-step="${key}"><span class="status-dot"></span><b>${label}</b></article>`;
}

function renderLiveStatusTracker(mode = 'delivery', activeIndex = 0) {
  const progressWidth = `${Math.max(0, Math.min(100, (activeIndex / (liveStatusSteps.length - 1)) * 100))}%`;
  return `<div class="live-status-tracker" data-live-status-tracker data-status-mode="${mode}" style="--status-progress: ${progressWidth};"><p>${mode === 'pickup' ? 'Pickup request is in progress.' : 'Return request is in progress.'}</p><div class="status-rail" aria-hidden="true"><i></i></div><div class="status-steps">${liveStatusSteps.map(([key, label], index) => statusStepMarkup(key, label, index, activeIndex)).join('')}</div></div>`;
}

function advanceLiveStatus(mode = 'delivery', activeIndex = 1) {
  statusCard.hidden = false;
  statusCard.innerHTML = renderLiveStatusTracker(mode, activeIndex);
}

function startOrderStatus(mode = 'delivery', requestId = getRequests()[0]?.id) {
  const request = getRequests().find((item) => item.id === requestId);
  const activeIndex = Number(request?.statusIndex || 0);
  sheetConfirmation.hidden = false;
  sheetConfirmation.textContent = mode === 'pickup' ? 'Pickup submitted.' : 'Return submitted.';
  statusCard.innerHTML = `${renderLiveStatusTracker(mode, activeIndex)}${request && activeIndex < liveStatusSteps.length - 1 ? `<button class="sheet-secondary-button" type="button" data-action="advance-custody" data-request-id="${escapeHTML(request.id)}" data-expected-status-index="${activeIndex}">Advance demo custody</button>` : ''}`;
}

async function advanceCustody(requestId, expectedStatusIndex) {
  const request = getRequests().find((item) => item.id === requestId);
  if (!request || request.statusIndex >= liveStatusSteps.length - 1) return false;
  const now = new Date().toISOString();
  const result = await commitLocalState((state) => advanceServiceRequest(state, { requestId, expectedStatusIndex, now }));
  if (!result.ok) return false;
  renderActivityList();
  renderCloset();
  updateResidentSummary();
  startOrderStatus(request.kind === 'pickup' ? 'pickup' : 'delivery', requestId);
  return true;
}

async function completeVaultRetrieval(toteId) {
  const result = await commitLocalState((state) => retrieveVaultTote(state, {
    toteId,
    now: new Date().toISOString(),
  }));
  if (!result.ok) return false;
  renderActivityList();
  renderCloset();
  updateResidentSummary();
  closeSheet();
  return true;
}

async function completeServiceRequest(form) {
  const data = new FormData(form);
  const kind = form.dataset.serviceKind || 'pickup';
  const ids = data.getAll('toteId').map(String);
  const location = String(data.get('location') || 'drop_zone');
  const timing = String(data.get('timing') || 'today');
  const specificWindow = timing === 'specific' ? String(data.get('specificWindow') || '').trim() : '';
  const serviceMode = location === 'unit' ? String(data.get('serviceMode') || 'scheduled') : 'scheduled';
  const accessCode = location === 'unit' && serviceMode === 'autonomous' ? String(data.get('accessCode') || '').trim() : '';
  const accessPolicyAccepted = data.get('accessPolicyAccepted') === 'on';
  if (!ids.length) {
    sheetConfirmation.textContent = 'Select at least one tote.';
    return;
  }
  if (location === 'unit' && serviceMode === 'autonomous' && !accessCode) {
    sheetConfirmation.textContent = 'Enter a one-time access code.';
    return;
  }
  if (location === 'unit' && serviceMode === 'autonomous' && (timing !== 'specific' || !specificWindow)) {
    sheetConfirmation.textContent = 'Autonomous access requires a specific date and time.';
    return;
  }
  if (location === 'unit' && serviceMode === 'autonomous' && !accessPolicyAccepted) {
    sheetConfirmation.textContent = 'Approve the exact-window safeguards to continue.';
    return;
  }
  if (timing === 'specific' && !specificWindow) {
    sheetConfirmation.textContent = 'Choose a specific date and time.';
    return;
  }
  clearTransientAccessCode(form);
  return runSheetActionOnce('serviceRequestRecorded', async () => {
    const result = await commitLocalState((state) => submitServiceRequest(state, {
      id: createIdentity(),
      kind,
      toteIds: ids,
      location,
      timing,
      specificWindow,
      serviceMode,
      now: new Date().toISOString(),
    }));
    if (!result.ok) {
      if (result.reason === 'tote_ineligible') {
        sheetConfirmation.textContent = 'One of these totes already has an active request. Refresh and choose again.';
      } else if (result.reason === 'vault_full') {
        sheetConfirmation.textContent = `Not enough Vault space · ${getVaultCapacity()} available. Choose Unit service.`;
      }
      return false;
    }
    renderCloset();
    updateResidentSummary();
    renderActivityList();
    const locationLabel = location === 'drop_zone' ? 'Vault drop zone' : 'Unit service';
    sheetOptions.innerHTML = `<div class="registration-success"><b>${kind === 'pickup' ? 'Pickup' : 'Return'} request saved.</b><span>${escapeHTML(ids.join(', '))} · ${escapeHTML(locationLabel)}${specificWindow ? ` · ${escapeHTML(specificWindow)}` : ''}</span></div>`;
    startOrderStatus(kind === 'pickup' ? 'pickup' : 'delivery');
    sheetConfirmation.textContent = `${kind === 'pickup' ? 'Pickup' : 'Return'} submitted · ${locationLabel}`;
    sheetConfirmation.dataset.confirmed = 'true';
    return true;
  });
}

function inventorySummaryMarkup(tote) {
  const checkIn = tote?.inventoryCheckIn;
  if (!checkIn) return '<div class="inventory-summary"><b>No contents check-in</b><span>This older synthetic tote has no inventory snapshot.</span></div>';
  const revisionCount = tote.inventoryRevisions?.length || tote.inventoryRevision || 1;
  return `<div class="inventory-summary">
    <div><b>${checkIn.photos.length} private photo${checkIn.photos.length === 1 ? '' : 's'}</b><span>Check-in revision 1 of ${revisionCount}</span></div>
    <p>${escapeHTML(checkIn.notes || 'No written notes.')}</p>
    <small>${checkIn.reviewedSuggestions.length ? checkIn.reviewedSuggestions.map(escapeHTML).join(' · ') : 'No reviewed suggestions kept'}</small>
  </div>`;
}

function renderInventoryReview(toteId) {
  const tote = getTotes().find((item) => item.id === toteId);
  if (!tote?.inventoryCheckIn) {
    renderToteDetail(toteId);
    sheetConfirmation.textContent = 'This tote does not have an original contents check-in.';
    return;
  }
  setSheet({
    action: 'review-inventory',
    kicker: 'Pickup review',
    title: 'Compare contents',
    body: 'The original check-in stays unchanged. Add current photos and review what is inside now.',
  });
  sheet.classList.add('is-registration');
  sheet.dataset.activeToteId = toteId;
  sheetOptions.innerHTML = `${inventorySummaryMarkup(tote)}<form class="registration-form inventory-checkin-form" data-inventory-review-form data-tote-id="${escapeHTML(toteId)}">
    ${inventoryCaptureMarkup({ submitLabel: 'Save pickup review' })}
  </form>`;
  const form = sheetOptions.querySelector('[data-inventory-review-form]');
  initializeInventoryForm(form, {
    typedNotes: tote.inventoryCheckIn.typedNotes || tote.inventoryCheckIn.notes,
    dictatedNotes: tote.inventoryCheckIn.dictatedNotes || '',
    suggestions: createInventorySuggestions({
      notes: tote.inventoryCheckIn.notes,
      photoCount: tote.inventoryCheckIn.photos.length,
    }),
  });
  sheetConfirmation.textContent = 'Add current photos, then keep, remove, or correct every suggestion.';
  statusCard.innerHTML = '<b>Comparison only</b><span>The original check-in remains immutable in local revision history.</span>';
}

function inventoryComparisonMarkup(tote, comparison) {
  const deltaLabel = comparison.photoCountDelta === 0
    ? 'Same photo count'
    : `${Math.abs(comparison.photoCountDelta)} photo${Math.abs(comparison.photoCountDelta) === 1 ? '' : 's'} ${comparison.photoCountDelta > 0 ? 'added' : 'fewer'}`;
  return `<div class="inventory-comparison">
    <div><span>Check-in</span><b>${comparison.checkInPhotoCount} photos</b></div>
    <div><span>Pickup review</span><b>${comparison.pickupPhotoCount} photos</b></div>
    <p><b>${escapeHTML(deltaLabel)}</b> · ${comparison.notesChanged ? 'Notes changed' : 'Notes unchanged'}</p>
    <small>${comparison.addedSuggestions.length ? `Added: ${comparison.addedSuggestions.map(escapeHTML).join(', ')}` : 'No reviewed items added'}<br />${comparison.removedSuggestions.length ? `Removed: ${comparison.removedSuggestions.map(escapeHTML).join(', ')}` : 'No reviewed items removed'}</small>
  </div>
  <button class="sheet-primary-button" type="button" data-action="request-pickup" data-tote-id="${escapeHTML(tote.id)}">Continue to pickup</button>
  <button class="sheet-link-button" type="button" data-action="open-detail" data-tote-id="${escapeHTML(tote.id)}">Back to tote</button>`;
}

async function completeInventoryReview(form) {
  const toteId = form.dataset.toteId;
  let snapshot;
  try {
    snapshot = buildInventorySnapshot({
      photos: form.inventoryPhotoData || [],
      typedNotes: form.querySelector('[data-inventory-notes]')?.value || '',
      dictatedNotes: form.inventoryDictatedNotes || '',
      suggestions: form.inventorySuggestions || [],
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    sheetConfirmation.textContent = error?.code === 'photos_required'
      ? 'Add current contents photos for the pickup comparison.'
      : error?.code === 'suggestions_pending'
        ? 'Review every suggestion before saving.'
        : 'The pickup review is incomplete.';
    return false;
  }
  const saved = await runSheetActionOnce('inventoryReviewRecorded', async () => {
    const result = await commitLocalState((state) => reviseToteInventory(state, {
      toteId,
      snapshot,
      now: snapshot.createdAt,
    }));
    return result.ok;
  });
  if (!saved) return false;
  const tote = getTotes().find((item) => item.id === toteId);
  const comparison = compareToteInventory(tote);
  sheetTitle.textContent = 'Review saved';
  sheetBody.textContent = 'Compare the original check-in with the pickup review.';
  sheetOptions.innerHTML = inventoryComparisonMarkup(tote, comparison);
  sheetConfirmation.textContent = 'Pickup review saved as a new revision.';
  sheetConfirmation.dataset.confirmed = 'true';
  statusCard.innerHTML = '<b>Revision preserved</b><span>The original contents record was not overwritten.</span>';
  renderCloset();
  renderActivityList();
  return true;
}

function billingLabelForTote(tote) {
  if (tote.status === 'stored' || tote.status === 'return_requested') return '$15/mo while stored';
  if (tote.status === 'vault_ready') return '$0 · ready in Vault';
  if (tote.status === 'in_transit') return '$0 · in transit';
  if (tote.status === 'at_home' || tote.status === 'pickup_requested') return '$0 · at home';
  return '$0 · not in storage';
}

function renderToteDetail(id) {
  const tote = getTotes().find((item) => item.id === id) || getTotes()[0];
  setSheet({ action: 'open-detail', kicker: 'Tote', title: tote.name, body: `${toteDisplayId(tote)} · ${tote.location}` });
  const action = tote.status === 'stored'
    ? 'request-return'
    : tote.status === 'at_home'
      ? tote.inventoryCheckIn ? 'review-inventory' : 'request-pickup'
      : tote.status === 'vault_ready'
        ? 'complete-vault-retrieval'
        : '';
  const actionLabel = action === 'request-return'
    ? 'Request return'
    : action === 'review-inventory'
      ? 'Review contents for pickup'
      : action === 'complete-vault-retrieval'
        ? 'Confirm resident retrieval'
        : 'Request pickup';
  sheetOptions.innerHTML = `${totePhotoMarkup(tote)}<video class="inline-product-video tote-detail-video" data-tote-hero-video autoplay muted loop playsinline preload="metadata" poster="assets/provided/box-closet-tote-rotation-poster.jpg" aria-label="Box Closet tote rotation"><source src="assets/provided/box-closet-tote-rotation-demo.mp4" type="video/mp4" /></video><div class="tote-detail-card"><span class="tote-detail-status">${toteStatusLabel(tote.status)}</span><p>${escapeHTML(tote.description || 'No description added.')}</p><div><b>Billing</b><span>${billingLabelForTote(tote)}</span></div></div>${inventorySummaryMarkup(tote)}${action ? `<button class="sheet-primary-button" type="button" data-action="${action}" data-tote-id="${escapeHTML(tote.id)}">${actionLabel}</button>` : ''}`;
  statusCard.innerHTML = '<b>Custody</b><span>Exact tote ID is required at every handoff.</span>';
}

function renderCapacityInfo() {
  const available = getVaultCapacity();
  setSheet({ action: 'open-route', kicker: 'Vault', title: `${available} demo spaces available`, body: 'This local prototype reserves capacity before each Vault drop-zone request.' });
  sheetOptions.innerHTML = '<div class="capacity-card"><b>Synthetic capacity model</b><span>Choose Unit service when the local demo reaches zero.</span></div>';
  statusCard.innerHTML = '<b>Prototype check</b><span>Production availability requires a live property-capacity service.</span>';
}

function renderExceptionInfo() {
  const draft = getRegistrationDraft();
  if (draft.count > 0) {
    const label = `${draft.count} tote${draft.count === 1 ? '' : 's'}`;
    setSheet({ action: 'open-exceptions', kicker: 'Registration draft', title: `Finish registering ${label}`, body: 'A synthetic Vault sensor event matched empty totes to this private account session.' });
    sheetOptions.innerHTML = `<div class="capacity-card"><b>${escapeHTML(label)} at home</b><span>Scan each QR after packing. Billing has not started.</span></div><button class="sheet-primary-button" type="button" data-action="register-tote">Register tote</button>`;
    statusCard.innerHTML = '<b>Local demo draft</b><span>Stored only in this browser · resolves one tote per registration.</span>';
    return;
  }
  setSheet({ action: 'open-exceptions', kicker: 'Alerts', title: 'All clear', body: 'No unregistered totes, access failures, or capacity conflicts.' });
  sheetOptions.innerHTML = '<div class="capacity-card"><b>0 action items</b><span>We will prompt only when something needs attention.</span></div>';
  statusCard.innerHTML = '<b>Quiet by default</b><span>High-signal alerts only.</span>';
}

function residenceSelectMarkup(current) {
  return `<select name="settingsLocation">${residenceOptions.map((residence) => `<option${residence === current ? ' selected' : ''}>${escapeHTML(residence)}</option>`).join('')}</select>`;
}

function renderSettingsTab(tab = 'profile') {
  const profile = getProfile();
  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Profile';
  if (tab === 'appearance') {
    const appearance = getAppearance();
    return `<div class="appearance-panel" data-appearance-toggle><p>Choose the app canvas.</p><div class="appearance-switch" role="group" aria-label="Appearance mode"><button type="button" data-appearance-choice="dark" class="${appearance === 'dark' ? 'is-active' : ''}">Dark</button><button type="button" data-appearance-choice="bright" class="${appearance === 'bright' ? 'is-active' : ''}">Bright</button></div><small>Your choice stays on this device.</small></div>`;
  }
  if (tab === 'residence') return `<form class="settings-form" data-settings-residence-form novalidate><label class="settings-field"><span>Residence</span>${residenceSelectMarkup(profile.location || residenceOptions[0])}</label><button class="profile-submit" type="submit">Transfer residence</button></form>`;
  if (tab === 'notifications') return `<div class="notification-list notification-list--compact" data-notification-history>${buildNotificationHistory()}</div>`;
  return `<form class="settings-form" data-settings-profile-form novalidate><label class="settings-photo"><span class="settings-photo-preview" data-settings-photo-preview>${escapeHTML(initialsFor(profile))}</span><b>Update photo</b><small data-profile-photo-status aria-live="polite">Stored only in this browser.</small><input data-settings-profile-picture type="file" name="profilePicture" accept="image/*" /></label><div class="settings-field-grid"><label class="settings-field"><span>First name</span><input name="firstName" autocomplete="given-name" required value="${escapeHTML(profile.firstName || '')}" /></label><label class="settings-field"><span>Last name</span><input name="lastName" autocomplete="family-name" required value="${escapeHTML(profile.lastName || '')}" /></label><label class="settings-field settings-wide"><span>Email</span><input name="email" type="email" autocomplete="email" required value="${escapeHTML(profile.email || '')}" /></label><label class="settings-field settings-wide"><span>Phone</span><input name="phone" type="tel" autocomplete="tel" required value="${escapeHTML(profile.phone || '')}" /></label></div><button class="profile-submit" type="submit">Save</button><button class="sheet-link-button" type="button" data-action="clear-local-data">Clear local demo data</button></form>`;
}

function renderSettingsPanel(activeTab = 'profile', saveMessage = '') {
  setSheet({ action: 'open-settings', kicker: 'Settings', title: activeTab === 'notifications' ? 'History' : activeTab === 'residence' ? 'Residence' : activeTab === 'appearance' ? 'Appearance' : 'Profile', body: '' });
  sheet.classList.add('is-settings');
  sheetOptions.innerHTML = `<nav class="settings-tabs" aria-label="Settings sections"><button type="button" data-settings-tab="profile" class="${activeTab === 'profile' ? 'is-active' : ''}">Profile</button><button type="button" data-settings-tab="residence" class="${activeTab === 'residence' ? 'is-active' : ''}">Residence</button><button type="button" data-settings-tab="appearance" class="${activeTab === 'appearance' ? 'is-active' : ''}">Appearance</button><button type="button" data-settings-tab="notifications" class="${activeTab === 'notifications' ? 'is-active' : ''}">History</button></nav>${saveMessage ? `<div class="settings-inline-save-note" data-settings-inline-save-note>${escapeHTML(saveMessage)}</div>` : ''}<div class="settings-panel-body">${renderSettingsTab(activeTab)}</div>`;
  if (activeTab === 'profile') {
    const profile = getProfile();
    const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Profile';
    renderProfileImage(sheetOptions.querySelector('[data-settings-photo-preview]'), profile.profilePicture, fullName, initialsFor(profile));
  }
  sheetConfirmation.hidden = true;
  statusCard.hidden = true;
}

function renderClearLocalDataConfirm() {
  setSheet({ action: 'clear-local-data', kicker: 'Privacy', title: 'Clear local demo data?', body: 'Removes this prototype profile, photos, totes, requests, and history from this browser only.' });
  sheetOptions.innerHTML = '<button class="sheet-primary-button" type="button" data-action="confirm-clear-local-data">Clear this device</button><button class="sheet-link-button" type="button" data-action="open-settings">Cancel</button>';
  statusCard.innerHTML = '<b>Local only</b><span>This does not contact any live Box Closet system.</span>';
}

async function clearLocalPrototypeData() {
  if (!navigator.locks || typeof navigator.locks.request !== 'function') {
    showPersistenceFailure('locks_unavailable');
    return false;
  }
  try {
    await navigator.locks.request(STATE_LOCK_NAME, { mode: 'exclusive' }, () => {
      localPrototypeStorageKeys.forEach((key) => localStorage.removeItem(key));
    });
    location.reload();
    return true;
  } catch {
    showPersistenceFailure('transaction_failed');
    return false;
  }
}

function renderActivityHistoryPanel() {
  setSheet({ action: 'open-proof', kicker: 'History', title: 'Every handoff', body: 'Recent Box Closet events.' });
  sheet.classList.add('is-activity-history');
  sheetOptions.innerHTML = `<div class="notification-list notification-list--compact activity-history-list" data-activity-history>${buildNotificationHistory()}</div>`;
  sheetConfirmation.hidden = true;
  statusCard.hidden = true;
}

function openSheet(type, source) {
  if (type === 'open-vault' || type === 'vault-dropoff') renderVaultAccess();
  else if (type === 'register-tote') renderRegisterToteFlow();
  else if (type === 'request-pickup') renderServiceRequest('pickup');
  else if (type === 'request-return') renderServiceRequest('return');
  else if (type === 'open-settings' || type === 'open-profile') renderSettingsPanel('profile');
  else if (type === 'open-proof') renderActivityHistoryPanel();
  else if (type === 'open-detail') renderToteDetail(source?.dataset.toteId);
  else if (type === 'open-route') renderCapacityInfo();
  else if (type === 'open-exceptions') renderExceptionInfo();
  else if (type === 'open-memories') switchScreen('closet');
}

function closeSheet() {
  clearTransientAccessCode();
  sheet.classList.remove('is-open', 'is-settings', 'is-activity-history', 'is-service-request', 'is-registration');
  sheet.setAttribute('aria-hidden', 'true');
  requestAnimationFrame(syncMediaPlayback);
}

function completionLabelForSwipe(input) {
  if (input.matches('[data-unlock-slider]')) return 'Vault open';
  return 'Approved';
}

function completeSwipeControl(input) {
  const control = input.closest('[data-swipe-control]');
  if (!control) return;
  if (control.swipeAnimationFrame) cancelAnimationFrame(control.swipeAnimationFrame);
  input.value = 100;
  applySwipePosition(input, 100);
  control.classList.remove('is-pending');
  control.classList.add('is-approved');
  const label = control.querySelector('.swipe-label');
  const thumb = control.querySelector('[data-swipe-thumb]');
  if (label) label.textContent = completionLabelForSwipe(input);
  if (thumb) thumb.textContent = '✓';
}

function swipePixelProperty(control, name, fallback) {
  const value = Number.parseFloat(getComputedStyle(control).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

function applySwipePosition(input, requestedValue = input.value) {
  const control = input.closest('[data-swipe-control]');
  if (!control) return;
  const geometry = calculateSwipeGeometry({
    controlWidth: control.clientWidth,
    inset: swipePixelProperty(control, '--swipe-inset', 6),
    thumbSize: swipePixelProperty(control, '--swipe-thumb-size', 46),
    value: requestedValue,
  });
  control.style.setProperty('--swipe-progress', geometry.progress);
  control.style.setProperty('--thumb-x', `${geometry.thumbX}px`);
}

function updateSwipeControl(input) {
  const control = input.closest('[data-swipe-control]');
  if (!control) return;
  if (control.swipeAnimationFrame) cancelAnimationFrame(control.swipeAnimationFrame);
  control.swipeAnimationFrame = requestAnimationFrame(() => {
    control.swipeAnimationFrame = null;
    applySwipePosition(input);
  });
}

function resetSwipeControl(input) {
  const control = input.closest('[data-swipe-control]');
  if (!control) return;
  if (control.swipeAnimationFrame) cancelAnimationFrame(control.swipeAnimationFrame);
  input.value = 0;
  applySwipePosition(input, 0);
  control.classList.remove('is-approved', 'is-pending');
  const label = control.querySelector('.swipe-label');
  const thumb = control.querySelector('[data-swipe-thumb]');
  if (label) label.textContent = control.dataset.swipeLabel || input.getAttribute('aria-label') || 'Swipe to approve';
  if (thumb) thumb.textContent = '›';
}

async function runSwipeApprovalOnce(input, callback) {
  if (input.dataset.swipeApproved === 'true') return;
  input.dataset.swipeApproved = 'true';
  input.disabled = true;
  input.setAttribute('aria-disabled', 'true');
  input.closest('[data-swipe-control]')?.classList.add('is-pending');
  const result = await callback();
  if (result === false) {
    delete input.dataset.swipeApproved;
    input.disabled = false;
    input.removeAttribute('aria-disabled');
    resetSwipeControl(input);
  } else {
    completeSwipeControl(input);
  }
  return result;
}

async function handleOptionConfirm(optionText) {
  const result = await commitLocalState((state) => appendHistoryEvent(state, {
    title: 'Confirmed',
    detail: optionText,
    now: new Date().toISOString(),
  }));
  if (!result.ok) return false;
  sheetConfirmation.textContent = `Confirmed · ${optionText}`;
  sheetConfirmation.dataset.confirmed = 'true';
  renderActivityList();
  return true;
}

function forceAppUpdate() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(false);
  return navigator.serviceWorker.getRegistration().then((registration) => registration ? registration.update().then(() => true) : false);
}

profileForm?.addEventListener('submit', handleProfileSubmit);
profileForm?.profilePicture?.addEventListener('change', async (event) => {
  await handleProfilePicture(event.target.files?.[0]);
  event.target.value = '';
});
tabs.forEach((tab) => tab.addEventListener('click', () => switchScreen(tab.dataset.tab)));
document.addEventListener('visibilitychange', syncMediaPlayback);
window.addEventListener('pagehide', clearTransientAccessCode);
window.addEventListener('resize', () => {
  document.querySelectorAll('[data-swipe-control] .swipe-range').forEach((input) => applySwipePosition(input));
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') clearTransientAccessCode();
});

window.BoxClosetAppPrototype = {
  switchScreen, openSheet, closeSheet, handleOptionConfirm, forceAppUpdate, openCameraScan,
  unlockVault, renderSettingsPanel, renderSettingsTab, buildNotificationHistory, renderSwipeControl,
  renderLiveStatusTracker, advanceLiveStatus, startOrderStatus, completeSwipeControl,
  runSwipeApprovalOnce, syncMediaPlayback, getAppearance, setAppearance, applyAppearance,
  renderRegisterToteFlow, renderServiceRequest, getTotes,
};

function handleAction(action, target) {
  if (action === 'close-sheet') closeSheet();
  else if (action === 'open-unreadable-state-recovery-confirm') renderUnreadableStateRecoveryConfirm();
  else if (action === 'cancel-unreadable-state-recovery') cancelUnreadableStateRecovery();
  else if (action === 'confirm-unreadable-state-recovery') clearLocalPrototypeData();
  else if (action === 'clear-local-data') renderClearLocalDataConfirm();
  else if (action === 'confirm-clear-local-data') clearLocalPrototypeData();
  else if (action === 'advance-custody') runControlActionOnce(target, () => advanceCustody(
    target.dataset.requestId,
    Number(target.dataset.expectedStatusIndex),
  ));
  else if (action === 'complete-vault-retrieval') completeVaultRetrieval(target.dataset.toteId);
  else if (action === 'review-inventory') renderInventoryReview(target.dataset.toteId);
  else if (action === 'suggest-inventory') suggestInventoryItems(target.closest('[data-tote-registration-form], [data-inventory-review-form]'));
  else if (action === 'confirm-option') handleOptionConfirm(target.textContent.trim());
  else if (action === 'scan-vault') openCameraScan();
  else if (action === 'approve-vault') unlockVault('Approve');
  else if (action === 'scan-tote') toteCameraInput?.click();
  else if (action === 'simulate-tote-scan') {
    resetSheetActionGuards();
    renderToteRegistrationForm();
  }
  else openSheet(action, target);
}

document.addEventListener('click', async (event) => {
  const appearanceChoice = event.target.closest('[data-appearance-choice]');
  if (appearanceChoice) {
    const appearance = await setAppearance(appearanceChoice.dataset.appearanceChoice);
    renderSettingsPanel('appearance', appearance === 'bright' ? 'Bright mode on' : 'Dark mode on');
    return;
  }
  const settingsTab = event.target.closest('[data-settings-tab]');
  if (settingsTab) {
    renderSettingsPanel(settingsTab.dataset.settingsTab);
    return;
  }
  const filter = event.target.closest('[data-tote-filter]');
  if (filter) {
    document.querySelectorAll('[data-tote-filter]').forEach((button) => button.classList.toggle('is-active', button === filter));
    renderCloset(filter.dataset.toteFilter);
    return;
  }
  const suggestionAction = event.target.closest('[data-suggestion-action]');
  if (suggestionAction) {
    handleInventorySuggestionAction(suggestionAction);
    return;
  }
  const removePhoto = event.target.closest('[data-remove-inventory-photo]');
  if (removePhoto) {
    const form = removePhoto.closest('[data-tote-registration-form], [data-inventory-review-form]');
    const index = Number(removePhoto.dataset.removeInventoryPhoto);
    if (form && Number.isInteger(index)) {
      form.inventoryPhotoData.splice(index, 1);
      renderInventoryPhotoGrid(form);
      sheetConfirmation.textContent = 'Photo removed before save.';
    }
    return;
  }
  const dictate = event.target.closest('[data-dictate-inventory]');
  if (dictate) {
    startInventoryDictation(dictate.closest('[data-tote-registration-form], [data-inventory-review-form]'));
    return;
  }
  const actionTarget = event.target.closest('[data-action]');
  if (actionTarget) handleAction(actionTarget.dataset.action, actionTarget);
});

document.addEventListener('submit', async (event) => {
  if (event.target.matches('[data-tote-registration-form]')) {
    event.preventDefault();
    completeToteRegistration(event.target);
  }
  if (event.target.matches('[data-inventory-review-form]')) {
    event.preventDefault();
    completeInventoryReview(event.target);
  }
  if (event.target.matches('[data-service-request-form]')) {
    event.preventDefault();
    completeServiceRequest(event.target);
  }
  if (event.target.matches('[data-settings-profile-form]')) {
    event.preventDefault();
    const data = new FormData(event.target);
    const profile = { firstName: String(data.get('firstName') || '').trim(), lastName: String(data.get('lastName') || '').trim(), email: String(data.get('email') || '').trim(), phone: String(data.get('phone') || '').trim(), updatedAt: new Date().toISOString() };
    if (!profile.firstName || !profile.lastName || !profile.email || !profile.phone) {
      renderSettingsPanel('profile', 'Complete profile');
      return;
    }
    const saved = await saveProfile(profile, {
      title: 'Profile updated',
      detail: `${profile.firstName} ${profile.lastName}`,
      now: profile.updatedAt,
    });
    if (saved) renderSettingsPanel('profile', 'Saved');
  }
  if (event.target.matches('[data-settings-residence-form]')) {
    event.preventDefault();
    const existing = getProfile();
    const location = String(new FormData(event.target).get('settingsLocation') || '').trim();
    if (!location) {
      renderSettingsPanel('residence', 'Choose a residence');
      return;
    }
    if (location === existing.location) {
      renderSettingsPanel('residence', 'Residence unchanged');
      return;
    }
    const profile = { location, updatedAt: new Date().toISOString() };
    const saved = await saveProfile(profile, {
      title: 'Residence transferred',
      detail: location,
      now: profile.updatedAt,
    });
    if (saved) renderSettingsPanel('residence', 'Residence updated');
  }
});

document.addEventListener('change', (event) => {
  if (event.target.matches('[data-service-request-form] input[name="timing"]')) {
    const form = event.target.closest('[data-service-request-form]');
    const specificWindow = form?.querySelector('[data-specific-window]');
    if (specificWindow) specificWindow.hidden = event.target.value !== 'specific';
  }
  if (event.target.matches('[data-service-request-form] input[name="location"]')) {
    const form = event.target.closest('[data-service-request-form]');
    const unitOptions = form?.querySelector('.unit-service-options');
    if (unitOptions) unitOptions.hidden = event.target.value !== 'unit';
    if (event.target.value !== 'unit') {
      const scheduled = form?.querySelector('input[name="serviceMode"][value="scheduled"]');
      const accessCodeField = form?.querySelector('.access-code-field');
      const safeguards = form?.querySelector('[data-autonomous-safeguards]');
      if (scheduled) scheduled.checked = true;
      if (accessCodeField) accessCodeField.hidden = true;
      if (safeguards) safeguards.hidden = true;
      clearTransientAccessCode(form);
    }
  }
  if (event.target.matches('[data-service-request-form] input[name="serviceMode"]')) {
    const form = event.target.closest('[data-service-request-form]');
    const accessCodeField = form?.querySelector('.access-code-field');
    const safeguards = form?.querySelector('[data-autonomous-safeguards]');
    if (accessCodeField) accessCodeField.hidden = event.target.value !== 'autonomous';
    if (safeguards) safeguards.hidden = event.target.value !== 'autonomous';
    if (event.target.value !== 'autonomous') clearTransientAccessCode(form);
  }
  if (event.target.matches('[data-settings-profile-picture]')) {
    const input = event.target;
    handleProfilePicture(input.files?.[0], async (image) => {
      const profile = { profilePicture: image, updatedAt: new Date().toISOString() };
      const saved = await saveProfile(profile, {
        title: 'Profile photo updated',
        detail: 'Photo changed',
        now: profile.updatedAt,
      });
      if (saved) renderSettingsPanel('profile', 'Photo updated');
      return saved ? 'persisted' : false;
    }).finally(() => { input.value = ''; });
  }
  if (event.target.matches('[data-inventory-photos]')) {
    handleInventoryPhotos(event.target);
  }
});

document.addEventListener('input', (event) => {
  if (event.target.matches('[data-unlock-slider]')) {
    const approved = Number(event.target.value) > 92;
    updateSwipeControl(event.target);
    if (approved) runSwipeApprovalOnce(event.target, () => unlockVault('Swipe open'));
  }
});

function reportUnavailableScan(kind) {
  sheetConfirmation.textContent = 'QR decoding is not connected in this synthetic prototype.';
  statusCard.innerHTML = `<b>No scan recorded</b><span>${kind === 'vault' ? 'Use Approve demo or Swipe open demo.' : 'Use demo QR to continue.'}</span>`;
}

vaultCameraInput?.addEventListener('change', () => reportUnavailableScan('vault'));
toteCameraInput?.addEventListener('change', () => reportUnavailableScan('tote'));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSheet();
  const target = event.target.closest('[data-action]');
  if ((event.key === 'Enter' || event.key === ' ') && target) {
    event.preventDefault();
    handleAction(target.dataset.action, target);
  }
});

function bootApp() {
  try {
    cachedLocalState = readResidentState(localStorage, { defaultTotes });
    unreadableStateError = null;
  } catch (error) {
    if (error?.code === 'STATE_UNREADABLE') {
      cachedLocalState = null;
      unreadableStateError = error;
      applyAppearance('dark');
      renderUnreadableStateRecovery('Local demo data needs recovery. Nothing was changed.');
      return;
    }
    throw error;
  }
  applyAppearance(cachedLocalState.appearance);
  loadProfile();
  renderCloset();
  renderActivityList();
  updateResidentSummary();
  requestAnimationFrame(syncMediaPlayback);
}

bootApp();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js').then((registration) => registration.update()).catch(() => {}));
}
