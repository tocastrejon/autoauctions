import type { Vehicle } from '@/models';
import type { InterestProfile } from '@/models';
import { matchesInterestProfile, calculateMatchScore } from './interest-filter';

export interface DashboardData {
  topOpportunities: Vehicle[];
  newMatches: Vehicle[];
  priceChanges: PriceChange[];
  upcomingAuctions: Vehicle[];
  riskFlags: RiskFlag[];
  missingInformation: MissingInfo[];
  requiresDecision: Vehicle[];
  totalActive: number;
  totalCopart: number;
  totalIAA: number;
  totalManual: number;
}

export interface PriceChange {
  vehicle: Vehicle;
  field: 'currentBid' | 'buyNowPrice';
  oldValue: number | null;
  newValue: number | null;
  timestamp: string;
  direction: 'up' | 'down';
}

export interface RiskFlag {
  vehicle: Vehicle;
  type: string;
  severity: 'low' | 'medium' | 'high';
  message: string;
}

export interface MissingInfo {
  vehicle: Vehicle;
  missingFields: string[];
  completeness: number;
}

function hoursUntilAuction(auctionDate: string | null): number | null {
  if (!auctionDate) return null;
  try {
    const auction = new Date(auctionDate);
    if (isNaN(auction.getTime())) return null;
    return (auction.getTime() - Date.now()) / (1000 * 60 * 60);
  } catch { return null; }
}

function calculateCompleteness(vehicle: Vehicle): { score: number; missing: string[] } {
  const fields: { field: keyof Vehicle; label: string }[] = [
    { field: 'year', label: 'Year' },
    { field: 'make', label: 'Make' },
    { field: 'model', label: 'Model' },
    { field: 'odometer', label: 'Odometer' },
    { field: 'titleType', label: 'Title Type' },
    { field: 'primaryDamage', label: 'Primary Damage' },
    { field: 'runAndDrive', label: 'Run & Drive' },
    { field: 'keyStatus', label: 'Key Status' },
    { field: 'auctionDate', label: 'Auction Date' },
    { field: 'location', label: 'Location' },
  ];
  const missing: string[] = [];
  let filled = 0;
  for (const { field, label } of fields) {
    const value = vehicle[field];
    if (value === null || value === '' || value === 'unknown') { missing.push(label); }
    else { filled++; }
  }
  return { score: Math.round((filled / fields.length) * 100), missing };
}

export function computeDashboard(vehicles: Vehicle[], interestProfile: InterestProfile): DashboardData {
  const activeVehicles = vehicles.filter((v) => v.isActive);
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const scored = activeVehicles
    .map((v) => ({ vehicle: v, score: calculateMatchScore(v, interestProfile) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  const topOpportunities = scored.slice(0, 10).map((s) => s.vehicle);

  const newMatches = activeVehicles
    .filter((v) => new Date(v.firstSeen) >= oneDayAgo && matchesInterestProfile(v, interestProfile))
    .sort((a, b) => new Date(b.firstSeen).getTime() - new Date(a.firstSeen).getTime());

  const priceChanges: PriceChange[] = [];
  for (const vehicle of activeVehicles) {
    for (const change of vehicle.changeHistory) {
      if ((change.field === 'currentBid' || change.field === 'buyNowPrice') && new Date(change.timestamp) >= oneDayAgo) {
        const oldVal = change.oldValue as number | null;
        const newVal = change.newValue as number | null;
        priceChanges.push({ vehicle, field: change.field as 'currentBid' | 'buyNowPrice', oldValue: oldVal, newValue: newVal, timestamp: change.timestamp, direction: (newVal || 0) > (oldVal || 0) ? 'up' : 'down' });
      }
    }
  }
  priceChanges.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const upcomingAuctions = activeVehicles
    .filter((v) => { const h = hoursUntilAuction(v.auctionDate); return h !== null && h > 0 && h <= 168; })
    .sort((a, b) => (hoursUntilAuction(a.auctionDate) || 999) - (hoursUntilAuction(b.auctionDate) || 999));

  const riskFlags: RiskFlag[] = [];
  for (const vehicle of activeVehicles) {
    const label = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ');
    if (vehicle.keyStatus === 'missing') riskFlags.push({ vehicle, type: 'no_keys', severity: 'medium', message: `${label} - No keys available` });
    if (vehicle.runAndDrive === 'no') riskFlags.push({ vehicle, type: 'no_run_drive', severity: 'medium', message: `${label} - Does not run and drive` });
    if (vehicle.titleType === 'parts_only') riskFlags.push({ vehicle, type: 'parts_only', severity: 'high', message: `${label} - Parts only title` });
    if (vehicle.titleType === 'certificate_of_destruction') riskFlags.push({ vehicle, type: 'certificate_of_destruction', severity: 'high', message: `${label} - Certificate of Destruction` });
    const hours = hoursUntilAuction(vehicle.auctionDate);
    if (hours !== null && hours > 0 && hours <= 24) riskFlags.push({ vehicle, type: 'auction_soon', severity: 'high', message: `${label} - Auction in ${Math.round(hours)} hours` });
  }

  const missingInformation = activeVehicles
    .map((vehicle) => { const { score, missing } = calculateCompleteness(vehicle); return { vehicle, missingFields: missing, completeness: score }; })
    .filter((m) => m.missingFields.length > 0)
    .sort((a, b) => a.completeness - b.completeness);

  const requiresDecision = activeVehicles.filter((v) => v.requiresDecision);

  return {
    topOpportunities, newMatches, priceChanges, upcomingAuctions, riskFlags, missingInformation, requiresDecision,
    totalActive: activeVehicles.length,
    totalCopart: activeVehicles.filter((v) => v.source === 'copart').length,
    totalIAA: activeVehicles.filter((v) => v.source === 'iaa').length,
    totalManual: activeVehicles.filter((v) => v.source === 'manual').length,
  };
}
