import type { Vehicle } from '@/models';
import type { InterestProfile } from '@/models';

export function matchesInterestProfile(vehicle: Vehicle, profile: InterestProfile): boolean {
  if (profile.makes.length > 0) {
    const vehicleMake = vehicle.make.toLowerCase();
    const matches = profile.makes.some(
      (m) => vehicleMake.includes(m.toLowerCase()) || m.toLowerCase().includes(vehicleMake)
    );
    if (!matches) return false;
  }
  if (profile.models.length > 0) {
    const vehicleModel = vehicle.model.toLowerCase();
    const matches = profile.models.some(
      (m) => vehicleModel.includes(m.toLowerCase()) || m.toLowerCase().includes(vehicleModel)
    );
    if (!matches) return false;
  }
  if (profile.yearMin !== null && vehicle.year !== null) {
    if (vehicle.year < profile.yearMin) return false;
  }
  if (profile.yearMax !== null && vehicle.year !== null) {
    if (vehicle.year > profile.yearMax) return false;
  }
  if (profile.allowedTitleTypes.length > 0) {
    if (!profile.allowedTitleTypes.includes(vehicle.titleType)) return false;
  }
  if (profile.allowedDamageTypes.length > 0) {
    const vehicleDamage = vehicle.primaryDamage.toLowerCase();
    const matches = profile.allowedDamageTypes.some((d) => vehicleDamage.includes(d.toLowerCase()));
    if (!matches) return false;
  }
  if (profile.excludedDamageTypes.length > 0) {
    const vehicleDamage = vehicle.primaryDamage.toLowerCase();
    const excluded = profile.excludedDamageTypes.some((d) => vehicleDamage.includes(d.toLowerCase()));
    if (excluded) return false;
  }
  if (profile.requireRunAndDrive === true) {
    if (vehicle.runAndDrive !== 'yes') return false;
  }
  if (profile.requireKeys === true) {
    if (vehicle.keyStatus !== 'present') return false;
  }
  if (profile.maxBid !== null && vehicle.currentBid !== null) {
    if (vehicle.currentBid > profile.maxBid) return false;
  }
  if (profile.maxBuyNow !== null && vehicle.buyNowPrice !== null) {
    if (vehicle.buyNowPrice > profile.maxBuyNow) return false;
  }
  if (profile.odometerMax !== null && vehicle.odometer !== null) {
    if (vehicle.odometer > profile.odometerMax) return false;
  }
  if (profile.locations.length > 0) {
    const vehicleLocation = `${vehicle.location} ${vehicle.branch}`.toLowerCase();
    const matches = profile.locations.some((loc) => vehicleLocation.includes(loc.toLowerCase()));
    if (!matches) return false;
  }
  return true;
}

export function calculateMatchScore(vehicle: Vehicle, profile: InterestProfile): number {
  if (!matchesInterestProfile(vehicle, profile)) return 0;
  let score = 50;
  let bonus = 0;
  if (profile.makes.length > 0 && vehicle.make) {
    const exactMatch = profile.makes.some((m) => m.toLowerCase() === vehicle.make.toLowerCase());
    if (exactMatch) bonus += 10;
  }
  if (profile.models.length > 0 && vehicle.model) {
    const exactMatch = profile.models.some((m) => m.toLowerCase() === vehicle.model.toLowerCase());
    if (exactMatch) bonus += 10;
  }
  if (vehicle.keyStatus === 'present') bonus += 5;
  if (vehicle.runAndDrive === 'yes') bonus += 10;
  if (vehicle.titleType === 'clean') bonus += 5;
  if (profile.maxBid !== null && vehicle.currentBid !== null) {
    const priceRatio = 1 - vehicle.currentBid / profile.maxBid;
    bonus += Math.max(0, priceRatio * 10);
  }
  return Math.min(100, score + Math.min(bonus, 50));
}
