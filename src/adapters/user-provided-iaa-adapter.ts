import type { Vehicle, TitleType, RunAndDriveStatus, KeyStatus, VehicleImportResult, ImportError } from '@/models';
import { generateId } from '@/utils/id';

export interface IAAVehicleInput {
  stockNumber?: string; listingUrl?: string; year?: number | string; make?: string; model?: string;
  trim?: string; odometer?: number | string; titleType?: string; primaryDamage?: string;
  secondaryDamage?: string; runAndDrive?: string; keyStatus?: string; currentBid?: number | string;
  buyNowPrice?: number | string; auctionDate?: string; branch?: string; location?: string;
  imageUrls?: string[]; userNotes?: string;
}

export interface BrowserExtensionPayload {
  source: 'vehicle-scout-extension'; version: string; capturedAt: string; pageUrl: string; vehicleData: IAAVehicleInput;
}

function normalizeTitleType(value?: string): TitleType {
  if (!value) return 'unknown';
  const l = value.toLowerCase().trim();
  if (l.includes('clean')) return 'clean';
  if (l.includes('salvage')) return 'salvage';
  if (l.includes('rebuilt') || l.includes('reconstructed')) return 'rebuilt';
  if (l.includes('flood')) return 'flood';
  if (l.includes('parts')) return 'parts_only';
  if (l.includes('certificate') || l.includes('destruction')) return 'certificate_of_destruction';
  return 'unknown';
}

function normalizeRunAndDrive(value?: string): RunAndDriveStatus {
  if (!value) return 'unknown';
  const l = value.toLowerCase().trim();
  if (l === 'yes' || l === 'y' || l.includes('run') || l.includes('drive')) return 'yes';
  if (l === 'no' || l === 'n' || l === 'starts only' || l === 'stationary') return 'no';
  return 'unknown';
}

function normalizeKeyStatus(value?: string): KeyStatus {
  if (!value) return 'unknown';
  const l = value.toLowerCase().trim();
  if (l === 'yes' || l === 'y' || l === 'present') return 'present';
  if (l === 'no' || l === 'n' || l === 'missing' || l === 'absent') return 'missing';
  return 'unknown';
}

function parseNumeric(value?: number | string): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') return value;
  const num = parseFloat(value.replace(/[$,\s]/g, ''));
  return isNaN(num) ? null : num;
}

function parseYear(value?: number | string): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = typeof value === 'number' ? value : parseInt(String(value).trim(), 10);
  if (isNaN(num) || num < 1900 || num > 2100) return null;
  return num;
}

function extractStockFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes('iaai.com')) return null;
    const pathMatch = parsed.pathname.match(/VehicleDetail\/(\d+)/i);
    if (pathMatch) return pathMatch[1];
    const paramMatch = parsed.searchParams.get('itemID');
    if (paramMatch) return paramMatch;
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (last && /^\d+$/.test(last)) return last;
    return null;
  } catch { return null; }
}

function parsePageContent(content: string): Partial<IAAVehicleInput> {
  const result: Partial<IAAVehicleInput> = {};
  const lines = content.split(String.fromCharCode(10)).map(function(l) { return l.trim(); }).filter(Boolean);
  const fullText = lines.join(String.fromCharCode(10));

  for (let i = 0; i < lines.length; i++) {
    const ymmMatch = lines[i].match(/^(\d{4})\s+(\w+)\s+(.+?)(?:\s*-\s*|\s*$)/);
    if (ymmMatch) { result.year = ymmMatch[1]; result.make = ymmMatch[2]; result.model = ymmMatch[3].trim(); break; }
  }

  const patterns: [string, RegExp][] = [
    ['stockNumber', /(?:stock|item|lot)\s*(?:#|number|id)?\s*[:\-]?\s*(\d+)/i],
    ['year', /(?:year)\s*[:\-]?\s*(\d{4})/i],
    ['make', /(?:make)\s*[:\-]?\s*(.+)/i],
    ['model', /(?:model)\s*[:\-]?\s*(.+)/i],
    ['trim', /(?:trim|series)\s*[:\-]?\s*(.+)/i],
    ['odometer', /(?:odometer|mileage|miles)\s*[:\-]?\s*([\d,]+)/i],
    ['titleType', /(?:title|doc type|sale doc)\s*[:\-]?\s*(.+)/i],
    ['primaryDamage', /(?:primary\s*damage|damage)\s*[:\-]?\s*(.+)/i],
    ['secondaryDamage', /(?:secondary\s*damage)\s*[:\-]?\s*(.+)/i],
    ['runAndDrive', /(?:run\s*(?:and|&)\s*drive|starts?)\s*[:\-]?\s*(.+)/i],
    ['keyStatus', /(?:keys?)\s*[:\-]?\s*(.+)/i],
    ['currentBid', /(?:current\s*bid|high\s*bid|bid)\s*[:\-]?\s*\$?([\d,]+)/i],
    ['buyNowPrice', /(?:buy\s*(?:it\s*)?now|buy\s*now\s*price)\s*[:\-]?\s*\$?([\d,]+)/i],
    ['auctionDate', /(?:auction|sale)\s*(?:date|time)?\s*[:\-]?\s*(.+)/i],
    ['branch', /(?:branch|facility|yard)\s*[:\-]?\s*(.+)/i],
    ['location', /(?:location|city|state)\s*[:\-]?\s*(.+)/i],
  ];
  for (const [field, regex] of patterns) {
    const match = fullText.match(regex);
    if (match && match[1]) (result as Record<string, string>)[field] = match[1].trim();
  }

  const urlRegex = /https?:\/\/[^\s"'<>]+\.(?:jpg|jpeg|png|webp|gif)/gi;
  const imageMatches = fullText.match(urlRegex);
  if (imageMatches) result.imageUrls = [...new Set(imageMatches)];

  return result;
}

export class UserProvidedIAAAdapter {
  fromManualEntry(input: IAAVehicleInput): Vehicle {
    const now = new Date().toISOString();
    const stockNumber = input.stockNumber?.trim() || generateId().substring(0, 8);
    return {
      id: generateId(), source: 'iaa', sourceId: stockNumber,
      listingUrl: input.listingUrl?.trim() || ('https://www.iaai.com/VehicleDetail/' + stockNumber),
      year: parseYear(input.year), make: input.make?.trim() || '', model: input.model?.trim() || '',
      trim: input.trim?.trim() || '', vin: '',
      odometer: parseNumeric(input.odometer), odometerUnit: 'miles',
      titleType: normalizeTitleType(input.titleType),
      primaryDamage: input.primaryDamage?.trim() || '', secondaryDamage: input.secondaryDamage?.trim() || '',
      runAndDrive: normalizeRunAndDrive(input.runAndDrive), keyStatus: normalizeKeyStatus(input.keyStatus),
      currentBid: parseNumeric(input.currentBid), buyNowPrice: parseNumeric(input.buyNowPrice),
      auctionDate: input.auctionDate?.trim() || null,
      branch: input.branch?.trim() || '', location: input.location?.trim() || '',
      imageUrls: input.imageUrls || [],
      firstSeen: now, lastSeen: now, userNotes: input.userNotes?.trim() || '',
      isActive: true, requiresDecision: false, changeHistory: [],
    };
  }

  fromListingUrl(url: string, additionalData?: Partial<IAAVehicleInput>): Vehicle {
    const stockNumber = extractStockFromUrl(url);
    return this.fromManualEntry({ stockNumber: stockNumber || undefined, listingUrl: url, ...additionalData });
  }

  fromPageContent(content: string, pageUrl?: string): Vehicle {
    const parsed = parsePageContent(content);
    return this.fromManualEntry({ ...parsed, listingUrl: pageUrl });
  }

  fromStructuredData(data: IAAVehicleInput[]): VehicleImportResult & { vehicles: Vehicle[] } {
    const errors: ImportError[] = [];
    const vehicles: Vehicle[] = [];
    for (let i = 0; i < data.length; i++) {
      try { vehicles.push(this.fromManualEntry(data[i])); }
      catch (err) { errors.push({ row: i + 1, message: 'Failed: ' + (err instanceof Error ? err.message : 'Unknown') }); }
    }
    return { added: vehicles.length, updated: 0, unchanged: 0, errors, vehicles };
  }

  fromBrowserExtension(payload: BrowserExtensionPayload): Vehicle {
    if (payload.source !== 'vehicle-scout-extension') throw new Error('Invalid extension payload');
    return this.fromManualEntry({ ...payload.vehicleData, listingUrl: payload.pageUrl });
  }

  static isValidIAAUrl(url: string): boolean {
    try { return new URL(url).hostname.includes('iaai.com'); } catch { return false; }
  }

  static extractStockNumber(url: string): string | null { return extractStockFromUrl(url); }
}
