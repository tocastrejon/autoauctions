export interface InterestProfile {
  id: string;
  name: string;
  isActive: boolean;
  makes: string[];
  models: string[];
  yearMin: number | null;
  yearMax: number | null;
  allowedTitleTypes: string[];
  allowedDamageTypes: string[];
  excludedDamageTypes: string[];
  requireRunAndDrive: boolean | null;
  requireKeys: boolean | null;
  maxBid: number | null;
  maxBuyNow: number | null;
  locations: string[];
  maxDistance: number | null;
  odometerMax: number | null;
}

export const DEFAULT_INTEREST_PROFILE: InterestProfile = {
  id: 'default',
  name: 'Default Profile',
  isActive: true,
  makes: [],
  models: [],
  yearMin: null,
  yearMax: null,
  allowedTitleTypes: [],
  allowedDamageTypes: [],
  excludedDamageTypes: [],
  requireRunAndDrive: null,
  requireKeys: null,
  maxBid: null,
  maxBuyNow: null,
  locations: [],
  maxDistance: null,
  odometerMax: null,
};
