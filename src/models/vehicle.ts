export type VehicleSource = 'copart' | 'iaa' | 'manual';
export type TitleType = 'clean' | 'salvage' | 'rebuilt' | 'flood' | 'parts_only' | 'certificate_of_destruction' | 'unknown';
export type RunAndDriveStatus = 'yes' | 'no' | 'unknown';
export type KeyStatus = 'present' | 'missing' | 'unknown';

export interface Vehicle {
  id: string;
  source: VehicleSource;
  sourceId: string;
  listingUrl: string;
  year: number | null;
  make: string;
  model: string;
  trim: string;
  vin: string;
  odometer: number | null;
  odometerUnit: 'miles' | 'kilometers';
  titleType: TitleType;
  primaryDamage: string;
  secondaryDamage: string;
  runAndDrive: RunAndDriveStatus;
  keyStatus: KeyStatus;
  currentBid: number | null;
  buyNowPrice: number | null;
  auctionDate: string | null;
  branch: string;
  location: string;
  imageUrls: string[];
  firstSeen: string;
  lastSeen: string;
  userNotes: string;
  isActive: boolean;
  requiresDecision: boolean;
  changeHistory: ChangeRecord[];
}

export interface ChangeRecord {
  id: string;
  vehicleId: string;
  timestamp: string;
  field: string;
  oldValue: string | number | null;
  newValue: string | number | null;
  source: string;
}

export interface VehicleImportResult {
  added: number;
  updated: number;
  unchanged: number;
  errors: ImportError[];
}

export interface ImportError {
  row?: number;
  sourceId?: string;
  message: string;
}
