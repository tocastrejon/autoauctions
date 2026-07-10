import Papa from 'papaparse';
import type { Vehicle, ChangeRecord, VehicleImportResult, ImportError, TitleType, RunAndDriveStatus, KeyStatus } from '@/models';
import type { InterestProfile } from '@/models';
import { generateId } from '@/utils/id';
import { matchesInterestProfile } from '@/services/interest-filter';

interface CopartCsvRow { [key: string]: string | undefined; }

const COLUMN_MAP: Record<string, string> = {
  'lot number': 'lotNumber', 'lot #': 'lotNumber', 'lot': 'lotNumber',
  'year': 'year', 'make': 'make', 'model name': 'model', 'model': 'model', 'trim': 'trim', 'vin': 'vin',
  'odometer': 'odometer', 'title/sale doc': 'titleType', 'title type': 'titleType', 'title': 'titleType',
  'primary damage': 'primaryDamage', 'damage description': 'primaryDamage', 'secondary damage': 'secondaryDamage',
  'drive': 'runAndDrive', 'run and drive': 'runAndDrive', 'runs and drives': 'runAndDrive',
  'keys': 'keyStatus', 'key': 'keyStatus',
  'current bid': 'currentBid', 'high bid': 'currentBid', 'buy it now': 'buyNowPrice', 'buy now': 'buyNowPrice',
  'sale date': 'auctionDate', 'auction date': 'auctionDate',
  'location': 'location', 'yard': 'location', 'branch': 'branch', 'facility': 'branch',
  'image url': 'imageUrl', 'image': 'imageUrl', 'thumbnail': 'imageUrl',
};

function parseTitleType(value: string | undefined): TitleType {
  if (!value) return 'unknown';
  const l = value.toLowerCase().trim();
  if (l.includes('clean')) return 'clean';
  if (l.includes('salvage')) return 'salvage';
  if (l.includes('rebuilt')) return 'rebuilt';
  if (l.includes('flood')) return 'flood';
  if (l.includes('parts')) return 'parts_only';
  if (l.includes('certificate') || l.includes('destruction')) return 'certificate_of_destruction';
  return 'unknown';
}

function parseRunAndDrive(value: string | undefined): RunAndDriveStatus {
  if (!value) return 'unknown';
  const l = value.toLowerCase().trim();
  if (l === 'yes' || l === 'y' || l === 'run & drive' || l === 'runs and drives') return 'yes';
  if (l === 'no' || l === 'n' || l === 'starts') return 'no';
  return 'unknown';
}

function parseKeyStatus(value: string | undefined): KeyStatus {
  if (!value) return 'unknown';
  const l = value.toLowerCase().trim();
  if (l === 'yes' || l === 'y' || l === 'present') return 'present';
  if (l === 'no' || l === 'n' || l === 'missing') return 'missing';
  return 'unknown';
}

function parseNumeric(value: string | undefined): number | null {
  if (!value) return null;
  const num = parseFloat(value.replace(/[$,\s]/g, ''));
  return isNaN(num) ? null : num;
}

function parseYear(value: string | undefined): number | null {
  if (!value) return null;
  const num = parseInt(value.trim(), 10);
  if (isNaN(num) || num < 1900 || num > 2100) return null;
  return num;
}

function rowToVehicle(fields: Record<string, string>, now: string): Vehicle | null {
  const lotNumber = fields['lotNumber']?.trim();
  if (!lotNumber) return null;
  return {
    id: generateId(), source: 'copart', sourceId: lotNumber,
    listingUrl: `https://www.copart.com/lot/${lotNumber}`,
    year: parseYear(fields['year']), make: fields['make']?.trim() || '', model: fields['model']?.trim() || '',
    trim: fields['trim']?.trim() || '', vin: fields['vin']?.trim() || '',
    odometer: parseNumeric(fields['odometer']), odometerUnit: 'miles',
    titleType: parseTitleType(fields['titleType']),
    primaryDamage: fields['primaryDamage']?.trim() || '', secondaryDamage: fields['secondaryDamage']?.trim() || '',
    runAndDrive: parseRunAndDrive(fields['runAndDrive']), keyStatus: parseKeyStatus(fields['keyStatus']),
    currentBid: parseNumeric(fields['currentBid']), buyNowPrice: parseNumeric(fields['buyNowPrice']),
    auctionDate: fields['auctionDate']?.trim() || null,
    branch: fields['branch']?.trim() || '', location: fields['location']?.trim() || '',
    imageUrls: fields['imageUrl'] ? [fields['imageUrl'].trim()] : [],
    firstSeen: now, lastSeen: now, userNotes: '', isActive: true, requiresDecision: false, changeHistory: [],
  };
}

function detectChanges(existing: Vehicle, updated: Vehicle, now: string): ChangeRecord[] {
  const changes: ChangeRecord[] = [];
  const fieldsToTrack: (keyof Vehicle)[] = ['currentBid', 'buyNowPrice', 'auctionDate', 'primaryDamage', 'secondaryDamage', 'titleType', 'odometer', 'runAndDrive', 'keyStatus', 'location', 'branch'];
  for (const field of fieldsToTrack) {
    const oldVal = existing[field];
    const newVal = updated[field];
    if (oldVal !== newVal && newVal !== null && newVal !== '') {
      changes.push({ id: generateId(), vehicleId: existing.id, timestamp: now, field, oldValue: oldVal as string | number | null, newValue: newVal as string | number | null, source: 'copart_csv_import' });
    }
  }
  return changes;
}

export interface CopartCsvAdapterOptions {
  interestProfile?: InterestProfile | null;
  existingVehicles?: Vehicle[];
}

export interface CopartImportResult extends VehicleImportResult {
  _newVehicles: Vehicle[];
  _updatedVehicles: Vehicle[];
}

export function parseCopartCsv(csvContent: string, options: CopartCsvAdapterOptions = {}): CopartImportResult {
  const { interestProfile = null, existingVehicles = [] } = options;
  const now = new Date().toISOString();
  const errors: ImportError[] = [];

  const existingByLot = new Map<string, Vehicle>();
  for (const v of existingVehicles) {
    if (v.source === 'copart') existingByLot.set(v.sourceId, v);
  }

  const parsed = Papa.parse<CopartCsvRow>(csvContent, { header: true, skipEmptyLines: true, transformHeader: (h: string) => h.trim() });
  if (parsed.errors.length > 0) {
    for (const err of parsed.errors) {
      errors.push({ row: err.row !== undefined ? err.row + 1 : undefined, message: `CSV parse error: ${err.message}` });
    }
  }

  let added = 0, updated = 0, unchanged = 0;
  const processedLots = new Set<string>();
  const newVehicles: Vehicle[] = [];
  const updatedVehicles: Vehicle[] = [];

  for (let rowIdx = 0; rowIdx < parsed.data.length; rowIdx++) {
    const rawRow = parsed.data[rowIdx];
    const fields: Record<string, string> = {};
    for (const [rawHeader, value] of Object.entries(rawRow)) {
      const mapped = COLUMN_MAP[rawHeader.toLowerCase().trim()];
      if (mapped && value) fields[mapped] = value;
    }

    const vehicle = rowToVehicle(fields, now);
    if (!vehicle) { errors.push({ row: rowIdx + 1, message: 'Missing lot number' }); continue; }
    if (processedLots.has(vehicle.sourceId)) continue;
    processedLots.add(vehicle.sourceId);

    if (interestProfile && !matchesInterestProfile(vehicle, interestProfile)) continue;

    const existing = existingByLot.get(vehicle.sourceId);
    if (existing) {
      const changes = detectChanges(existing, vehicle, now);
      if (changes.length > 0) {
        updatedVehicles.push({ ...existing, ...vehicle, id: existing.id, firstSeen: existing.firstSeen, lastSeen: now, changeHistory: [...existing.changeHistory, ...changes], userNotes: existing.userNotes });
        updated++;
      } else {
        updatedVehicles.push({ ...existing, lastSeen: now });
        unchanged++;
      }
    } else {
      newVehicles.push(vehicle);
      added++;
    }
  }

  return { added, updated, unchanged, errors, _newVehicles: newVehicles, _updatedVehicles: updatedVehicles };
}
