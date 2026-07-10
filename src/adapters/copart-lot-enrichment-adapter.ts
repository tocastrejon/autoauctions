import type { Vehicle } from '@/models';

export interface LotEnrichmentConfig {
  enabled: boolean;
  minRequestDelayMs: number;
  maxLotsPerSession: number;
  userAgent: string;
}

export const DEFAULT_ENRICHMENT_CONFIG: LotEnrichmentConfig = {
  enabled: false,
  minRequestDelayMs: 5000,
  maxLotsPerSession: 10,
  userAgent: 'VehicleScout/1.0 (Personal Research Tool)',
};

export interface EnrichmentResult {
  success: boolean;
  vehicleId: string;
  enrichedFields: Partial<Vehicle>;
  error?: string;
}

export class CopartLotEnrichmentAdapter {
  private config: LotEnrichmentConfig;
  private requestCount: number = 0;
  private lastRequestTime: number = 0;

  constructor(config: Partial<LotEnrichmentConfig> = {}) {
    this.config = { ...DEFAULT_ENRICHMENT_CONFIG, ...config };
  }

  isAvailable(): boolean {
    return this.config.enabled && this.requestCount < this.config.maxLotsPerSession;
  }

  getStatus() {
    return { enabled: this.config.enabled, requestsRemaining: Math.max(0, this.config.maxLotsPerSession - this.requestCount), available: this.isAvailable() };
  }

  setEnabled(enabled: boolean): void { this.config.enabled = enabled; if (!enabled) this.requestCount = 0; }
  resetSession(): void { this.requestCount = 0; this.lastRequestTime = 0; }

  async enrichVehicle(vehicle: Vehicle): Promise<EnrichmentResult> {
    if (!this.config.enabled) return { success: false, vehicleId: vehicle.id, enrichedFields: {}, error: 'Lot enrichment is disabled.' };
    if (this.requestCount >= this.config.maxLotsPerSession) return { success: false, vehicleId: vehicle.id, enrichedFields: {}, error: 'Session limit reached.' };
    const now = Date.now();
    if (now - this.lastRequestTime < this.config.minRequestDelayMs) return { success: false, vehicleId: vehicle.id, enrichedFields: {}, error: 'Rate limit: please wait.' };
    if (!isValidCopartLotUrl(vehicle.listingUrl)) return { success: false, vehicleId: vehicle.id, enrichedFields: {}, error: 'Invalid Copart lot URL.' };
    this.requestCount++;
    this.lastRequestTime = now;
    return { success: false, vehicleId: vehicle.id, enrichedFields: {}, error: 'Use browser extension or manual entry to add details.' };
  }
}

export function isValidCopartLotUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith('copart.com')) return false;
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.pathname.startsWith('/lot/')) return false;
    const restricted = ['/member/', '/account/', '/login', '/register', '/bid/', '/mybids/', '/dashboard/', '/api/', '/admin/'];
    for (const r of restricted) { if (parsed.pathname.toLowerCase().includes(r)) return false; }
    return true;
  } catch { return false; }
}
