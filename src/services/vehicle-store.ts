import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Vehicle, InterestProfile } from '@/models';
import { DEFAULT_INTEREST_PROFILE } from '@/models';
import { parseCopartCsv } from '@/adapters/copart-csv-adapter';
import type { CopartImportResult } from '@/adapters/copart-csv-adapter';
import { UserProvidedIAAAdapter } from '@/adapters/user-provided-iaa-adapter';
import { parseIAASearchResults } from '@/adapters/iaa-page-parser';
import type { IAAVehicleInput } from '@/adapters/user-provided-iaa-adapter';
import { generateId } from '@/utils/id';

export interface VehicleStore {
  vehicles: Vehicle[];
  interestProfile: InterestProfile;
  lastImportResult: CopartImportResult | null;
  importHistory: { timestamp: string; source: string; added: number; updated: number }[];
  importCopartCsv: (csvContent: string) => CopartImportResult;
  addIAAFromUrl: (url: string) => Vehicle;
  addIAAFromManualEntry: (input: IAAVehicleInput) => Vehicle;
  addIAAFromPageContent: (content: string, pageUrl?: string) => Vehicle;
  addIAAFromPastedContent: (content: string) => { added: number; vehicles: Vehicle[] };
  addIAAFromStructuredData: (data: IAAVehicleInput[]) => { vehicles: Vehicle[]; errors: { row?: number; message: string }[] };
  addCopartFromUrl: (url: string) => Vehicle;
  updateVehicle: (id: string, updates: Partial<Vehicle>) => void;
  removeVehicle: (id: string) => void;
  addUserNote: (id: string, note: string) => void;
  markDecisionRequired: (id: string, required: boolean) => void;
  markInactive: (id: string) => void;
  updateInterestProfile: (profile: Partial<InterestProfile>) => void;
  getVehicleById: (id: string) => Vehicle | undefined;
  getVehiclesBySource: (source: 'copart' | 'iaa' | 'manual') => Vehicle[];
  getActiveVehicles: () => Vehicle[];
  getRecentChanges: () => Vehicle['changeHistory'];
}

export const useVehicleStore = create<VehicleStore>()(
  persist(
    (set, get) => ({
      vehicles: [],
      interestProfile: DEFAULT_INTEREST_PROFILE,
      lastImportResult: null,
      importHistory: [],

      importCopartCsv: (csvContent: string) => {
        const state = get();
        const result = parseCopartCsv(csvContent, { interestProfile: state.interestProfile, existingVehicles: state.vehicles });
        const updatedIds = new Set(result._updatedVehicles.map((v) => v.id));
        const updatedVehicles = state.vehicles.map((v) => updatedIds.has(v.id) ? result._updatedVehicles.find((u) => u.id === v.id)! : v);
        const existingIds = new Set(state.vehicles.map((v) => v.id));
        const newVehicles = result._newVehicles.filter((v) => !existingIds.has(v.id));
        set({
          vehicles: [...updatedVehicles, ...newVehicles],
          lastImportResult: result,
          importHistory: [...state.importHistory, { timestamp: new Date().toISOString(), source: 'copart_csv', added: result.added, updated: result.updated }],
        });
        return result;
      },

      addIAAFromUrl: (url: string) => {
        const adapter = new UserProvidedIAAAdapter();
        const vehicle = adapter.fromListingUrl(url);
        set((state) => ({ vehicles: [...state.vehicles, vehicle] }));
        return vehicle;
      },

      addIAAFromManualEntry: (input: IAAVehicleInput) => {
        const adapter = new UserProvidedIAAAdapter();
        const vehicle = adapter.fromManualEntry(input);
        set((state) => ({ vehicles: [...state.vehicles, vehicle] }));
        return vehicle;
      },

      addIAAFromPageContent: (content: string, pageUrl?: string) => {
        const adapter = new UserProvidedIAAAdapter();
        const vehicle = adapter.fromPageContent(content, pageUrl);
        set((state) => ({ vehicles: [...state.vehicles, vehicle] }));
        return vehicle;
      },

      addIAAFromPastedContent: (content: string) => {
        const vehicles = parseIAASearchResults(content);
        if (vehicles.length > 0) {
          set((state) => ({ vehicles: [...state.vehicles, ...vehicles] }));
        }
        return { added: vehicles.length, vehicles };
      },

      addIAAFromStructuredData: (data: IAAVehicleInput[]) => {
        const adapter = new UserProvidedIAAAdapter();
        const result = adapter.fromStructuredData(data);
        set((state) => ({ vehicles: [...state.vehicles, ...result.vehicles] }));
        return { vehicles: result.vehicles, errors: result.errors };
      },

      addCopartFromUrl: (url: string) => {
        const now = new Date().toISOString();
        const lotMatch = url.match(/lot\/(\d+)/i);
        const lotNumber = lotMatch ? lotMatch[1] : generateId().substring(0, 8);
        const vehicle: Vehicle = {
          id: generateId(), source: 'copart', sourceId: lotNumber, listingUrl: url,
          year: null, make: '', model: '', trim: '', vin: '',
          odometer: null, odometerUnit: 'miles', titleType: 'unknown',
          primaryDamage: '', secondaryDamage: '', runAndDrive: 'unknown', keyStatus: 'unknown',
          currentBid: null, buyNowPrice: null, auctionDate: null, branch: '', location: '',
          imageUrls: [], firstSeen: now, lastSeen: now, userNotes: '',
          isActive: true, requiresDecision: false, changeHistory: [],
        };
        set((state) => ({ vehicles: [...state.vehicles, vehicle] }));
        return vehicle;
      },

      updateVehicle: (id, updates) => set((state) => ({ vehicles: state.vehicles.map((v) => v.id === id ? { ...v, ...updates, lastSeen: new Date().toISOString() } : v) })),
      removeVehicle: (id) => set((state) => ({ vehicles: state.vehicles.filter((v) => v.id !== id) })),
      addUserNote: (id, note) => set((state) => ({ vehicles: state.vehicles.map((v) => v.id === id ? { ...v, userNotes: v.userNotes ? `${v.userNotes}
${note}` : note } : v) })),
      markDecisionRequired: (id, required) => set((state) => ({ vehicles: state.vehicles.map((v) => v.id === id ? { ...v, requiresDecision: required } : v) })),
      markInactive: (id) => set((state) => ({ vehicles: state.vehicles.map((v) => v.id === id ? { ...v, isActive: false } : v) })),
      updateInterestProfile: (profile) => set((state) => ({ interestProfile: { ...state.interestProfile, ...profile } })),
      getVehicleById: (id) => get().vehicles.find((v) => v.id === id),
      getVehiclesBySource: (source) => get().vehicles.filter((v) => v.source === source),
      getActiveVehicles: () => get().vehicles.filter((v) => v.isActive),
      getRecentChanges: () => {
        const all: Vehicle['changeHistory'] = [];
        for (const v of get().vehicles) all.push(...v.changeHistory);
        return all.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      },
    }),
    { name: 'vehicle-scout-storage', version: 1 }
  )
);
