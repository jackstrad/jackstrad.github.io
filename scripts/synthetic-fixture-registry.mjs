const freeze = (value) => Object.freeze(value);

export const primarySyntheticResident = freeze({
  id: 'synthetic-resident-001',
  firstName: 'Avery',
  lastName: 'Synthetic',
  displayName: 'Avery Synthetic',
  synthetic: true,
});

export const syntheticResidenceOptions = freeze([
  'Synthetic Atlas Court',
  'Synthetic Beacon Row',
  'Synthetic Cedar Commons',
  'Synthetic Delta Point',
  'Synthetic Elm Square',
  'Synthetic Fjord Place',
  'Synthetic Grove Terrace',
  'Synthetic Harbor Flats',
  'Synthetic Indigo Lofts',
  'Synthetic Juniper Yard',
  'Synthetic Keystone Hall',
  'Synthetic Lantern House',
]);

export const syntheticShelfFixtures = freeze({
  primary: freeze({
    id: 'synthetic-shelf-b14',
    label: 'Synthetic Shelf B-14',
    shortLabel: 'Synthetic B-14',
    synthetic: true,
  }),
  secondary: freeze({
    id: 'synthetic-shelf-b15',
    label: 'Synthetic Shelf B-15',
    shortLabel: 'Synthetic B-15',
    synthetic: true,
  }),
});

export const defaultSyntheticTotes = freeze([
  freeze({
    id: 'synthetic-tote-2041',
    assetTag: 'synthetic-tote-2041',
    name: 'Winter gear',
    description: 'Coats, gloves, and ski layers',
    status: 'stored',
    location: syntheticShelfFixtures.primary.label,
    synthetic: true,
  }),
  freeze({
    id: 'synthetic-tote-2046',
    assetTag: 'synthetic-tote-2046',
    name: 'Ski gear',
    description: 'Packed and ready',
    status: 'at_home',
    location: 'At home',
    synthetic: true,
  }),
]);

export const syntheticGeneratedToteFixture = freeze({
  id: 'synthetic-tote-2047',
  assetTag: 'synthetic-tote-2047',
  name: 'Pilot gear',
  synthetic: true,
});

export const syntheticLibraryTotes = freeze([
  freeze({ assetTag: 'synthetic-tote-001', name: 'Winter gear', synthetic: true }),
  freeze({ assetTag: 'synthetic-tote-002', name: 'Holiday decor', synthetic: true }),
  freeze({ assetTag: 'synthetic-tote-003', name: 'Guest setup', synthetic: true }),
]);

export const syntheticRouteFixtures = freeze({
  primary: freeze({
    id: 'synthetic-route-022',
    label: 'Synthetic Route 022',
    window: 'Tue 2–5 PM',
    synthetic: true,
  }),
});

export const syntheticVaultFixtures = freeze({
  primary: freeze({
    id: 'synthetic-vault-014',
    label: 'Synthetic Vault 014',
    synthetic: true,
  }),
});

export const syntheticTimestampFixtures = freeze({
  vaultUnlockApprovedAt: freeze({ iso: '2026-07-23T12:00:00.000Z', display: 'Synthetic 12:00 PM', synthetic: true }),
  toteRegisteredAt: freeze({ iso: '2026-07-23T12:01:00.000Z', display: 'Synthetic 12:01 PM', synthetic: true }),
  secondVaultUnlockAt: freeze({ iso: '2026-07-23T12:02:00.000Z', display: 'Synthetic 12:02 PM', synthetic: true }),
  inventoryEmptyAt: freeze({ iso: '2026-07-23T12:03:00.000Z', display: 'Synthetic 12:03 PM', synthetic: true }),
  cappedVaultUnlockAt: freeze({ iso: '2026-07-23T12:04:00.000Z', display: 'Synthetic 12:04 PM', synthetic: true }),
  dropRouteCompleteAt: freeze({ iso: '2026-07-23T13:00:00.000Z', display: 'Synthetic 1:00 PM', synthetic: true }),
  unitRouteCompleteAt: freeze({ iso: '2026-07-23T13:01:00.000Z', display: 'Synthetic 1:01 PM', synthetic: true }),
  registeredPickupAt: freeze({ iso: '2026-07-23T14:00:00.000Z', display: 'Synthetic 2:00 PM', synthetic: true }),
  pickupSubmittedAt: freeze({ iso: '2026-07-23T14:01:00.000Z', display: 'Synthetic 2:01 PM', synthetic: true }),
  profileUpdatedAt: freeze({ iso: '2026-07-23T15:00:00.000Z', display: 'Synthetic 3:00 PM', synthetic: true }),
  requestCreatedAt: freeze({ iso: '2026-07-23T16:30:00.000Z', display: 'Synthetic 4:30 PM', synthetic: true }),
  firstActivationAt: freeze({ iso: '2026-07-23T16:00:00.000Z', display: 'Synthetic 4:00 PM', synthetic: true }),
  duplicateActivationAt: freeze({ iso: '2026-07-23T16:00:01.000Z', display: 'Synthetic 4:00:01 PM', synthetic: true }),
  ledgerResidentSealedAt: freeze({ iso: '2026-07-24T09:02:00.000Z', display: 'Synthetic 9:02 AM', synthetic: true }),
  ledgerVaultVerifiedAt: freeze({ iso: '2026-07-24T09:14:00.000Z', display: 'Synthetic 9:14 AM', synthetic: true }),
  ledgerRouteScannedAt: freeze({ iso: '2026-07-24T09:31:00.000Z', display: 'Synthetic 9:31 AM', synthetic: true }),
  ledgerShelfConfirmedAt: freeze({ iso: '2026-07-24T09:48:00.000Z', display: 'Synthetic 9:48 AM', synthetic: true }),
});

const knownFixtures = freeze({
  resident: freeze([primarySyntheticResident.id, primarySyntheticResident.displayName]),
  property: syntheticResidenceOptions,
  tote: freeze([
    ...defaultSyntheticTotes.flatMap((fixture) => [fixture.id, fixture.assetTag]),
    syntheticGeneratedToteFixture.id,
    syntheticGeneratedToteFixture.assetTag,
    ...syntheticLibraryTotes.map((fixture) => fixture.assetTag),
  ]),
  route: freeze(Object.values(syntheticRouteFixtures).flatMap((fixture) => [fixture.id, fixture.label])),
  shelf: freeze(Object.values(syntheticShelfFixtures).flatMap((fixture) => [fixture.id, fixture.label, fixture.shortLabel])),
  timestamp: freeze(Object.values(syntheticTimestampFixtures).flatMap((fixture) => [fixture.iso, fixture.display])),
  vault: freeze(Object.values(syntheticVaultFixtures).flatMap((fixture) => [fixture.id, fixture.label])),
});

export function assertKnownSyntheticFixture(type, value) {
  const known = knownFixtures[type];
  if (!known) throw new Error(`Unknown synthetic fixture type: ${type}`);
  if (!known.includes(value)) throw new Error(`Unknown synthetic ${type}: ${value}`);
  return value;
}
