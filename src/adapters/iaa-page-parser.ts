import type { Vehicle } from '@/models';
import type { IAAVehicleInput } from './user-provided-iaa-adapter';
import { UserProvidedIAAAdapter } from './user-provided-iaa-adapter';

export function parseIAASearchResults(content: string): Vehicle[] {
  const vehicles: Vehicle[] = [];
  const adapter = new UserProvidedIAAAdapter();
  const lines = content.split(String.fromCharCode(10)).map(function(l) { return l.trim(); }).filter(Boolean);

  const vehicleBlocks = splitIntoVehicleBlocks(lines);

  if (vehicleBlocks.length > 0) {
    for (const block of vehicleBlocks) {
      const input = parseVehicleBlock(block);
      if (input.make || input.stockNumber || input.year) {
        vehicles.push(adapter.fromManualEntry(input));
      }
    }
  }

  if (vehicles.length === 0) {
    const lineVehicles = parseLineByLine(lines, adapter);
    vehicles.push(...lineVehicles);
  }

  return vehicles;
}

function splitIntoVehicleBlocks(lines: string[]): string[][] {
  const blocks: string[][] = [];
  let currentBlock: string[] = [];

  const vehicleStartPatterns = [
    /^\d{7,9}$/,
    /^(19|20)\d{2}\s+\w+/i,
    /stock\s*#?\s*:?\s*\d{7,9}/i,
    /^lot\s*#?\s*:?\s*\d+/i,
    /^item\s*#?\s*:?\s*\d+/i,
  ];

  const separatorPatterns = [
    /^[-=]{3,}$/,
    /^vehicle\s+\d+/i,
    /^\d+\s*\.\s*(19|20)\d{2}/i,
    /^bid\s+(now|history)/i,
  ];

  for (const line of lines) {
    const isStart = vehicleStartPatterns.some(function(p) { return p.test(line); });
    const isSeparator = separatorPatterns.some(function(p) { return p.test(line); });

    if ((isStart || isSeparator) && currentBlock.length > 2) {
      blocks.push(currentBlock);
      currentBlock = isSeparator ? [] : [line];
    } else {
      currentBlock.push(line);
    }
  }

  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  if (blocks.length <= 1 && lines.length > 10) {
    return splitByYearMakePattern(lines);
  }

  return blocks;
}

function splitByYearMakePattern(lines: string[]): string[][] {
  const blocks: string[][] = [];
  let currentBlock: string[] = [];
  const ymmPattern = /^(19|20)\d{2}\s+[A-Z][a-zA-Z]+\s+/;

  for (const line of lines) {
    if (ymmPattern.test(line) && currentBlock.length > 0) {
      blocks.push(currentBlock);
      currentBlock = [line];
    } else {
      currentBlock.push(line);
    }
  }
  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  return blocks;
}

function parseVehicleBlock(lines: string[]): IAAVehicleInput {
  const input: IAAVehicleInput = {};
  const text = lines.join(' ');

  const stockMatch = text.match(/(?:stock|item|lot)\s*#?\s*:?\s*(\d{7,9})/i) || text.match(/\b(\d{8})\b/);
  if (stockMatch) input.stockNumber = stockMatch[1];

  for (const line of lines) {
    const ymmMatch = line.match(/\b((?:19|20)\d{2})\s+([A-Z][a-zA-Z]+(?:\s*-\s*[A-Z][a-zA-Z]+)?)\s+(.*?)(?:\s*[-|]\s*|$)/i);
    if (ymmMatch) {
      input.year = ymmMatch[1];
      input.make = ymmMatch[2].trim();
      input.model = ymmMatch[3].trim().replace(/\s{2,}/g, ' ');
      break;
    }
    const ymMatch = line.match(/\b((?:19|20)\d{2})\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]*)*)/i);
    if (ymMatch && !input.year) {
      const parts = ymMatch[2].trim().split(/\s+/);
      input.year = ymMatch[1];
      input.make = parts[0];
      input.model = parts.slice(1).join(' ');
    }
  }

  const damageMatch = text.match(/(?:primary\s*)?damage\s*:?\s*([^|,]+)/i);
  if (damageMatch) input.primaryDamage = damageMatch[1].trim();
  const secDamageMatch = text.match(/secondary\s*damage\s*:?\s*([^|,]+)/i);
  if (secDamageMatch) input.secondaryDamage = secDamageMatch[1].trim();

  const titleMatch = text.match(/(?:title|doc\s*type)\s*:?\s*([^|,]+)/i);
  if (titleMatch) input.titleType = titleMatch[1].trim();

  const odoMatch = text.match(/(?:odometer|mileage|miles)\s*:?\s*([\d,]+)/i);
  if (odoMatch) input.odometer = odoMatch[1].replace(/,/g, '');

  const bidMatch = text.match(/(?:current\s*bid|high\s*bid|bid)\s*:?\s*\$?([\d,]+)/i);
  if (bidMatch) input.currentBid = bidMatch[1].replace(/,/g, '');
  const buyMatch = text.match(/(?:buy\s*(?:it\s*)?now)\s*:?\s*\$?([\d,]+)/i);
  if (buyMatch) input.buyNowPrice = buyMatch[1].replace(/,/g, '');

  const locMatch = text.match(/(?:location|branch|yard|facility)\s*:?\s*([^|,]+)/i);
  if (locMatch) input.location = locMatch[1].trim();

  const dateMatch = text.match(/(?:auction|sale)\s*(?:date|time)?\s*:?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\w+\s+\d{1,2},?\s*\d{4})/i);
  if (dateMatch) input.auctionDate = dateMatch[1].trim();

  const radMatch = text.match(/(?:run\s*(?:and|&)\s*drive|starts?\s*&?\s*drives?)\s*:?\s*(yes|no)/i);
  if (radMatch) input.runAndDrive = radMatch[1];

  const keyMatch = text.match(/keys?\s*:?\s*(yes|no|present|missing)/i);
  if (keyMatch) input.keyStatus = keyMatch[1];

  const urlMatch = text.match(/(https?:\/\/[^\s]*iaai\.com[^\s]*)/i);
  if (urlMatch) input.listingUrl = urlMatch[1];

  return input;
}

function parseLineByLine(lines: string[], adapter: UserProvidedIAAAdapter): Vehicle[] {
  const vehicles: Vehicle[] = [];
  const ymmPattern = /\b((?:19|20)\d{2})\s+([A-Z][a-zA-Z]+(?:\s*-\s*[A-Z][a-zA-Z]+)?)\s+([\w\s]+)/i;

  for (const line of lines) {
    const match = line.match(ymmPattern);
    if (match) {
      const input: IAAVehicleInput = {
        year: match[1],
        make: match[2].trim(),
        model: match[3].trim().replace(/\s{2,}/g, ' ').replace(/\s*[-|].*$/, ''),
      };

      const stockMatch = line.match(/(?:stock|item|lot)\s*#?\s*:?\s*(\d{7,9})/i) || line.match(/\b(\d{8})\b/);
      if (stockMatch) input.stockNumber = stockMatch[1];

      const priceMatch = line.match(/\$\s*([\d,]+)/);
      if (priceMatch) input.currentBid = priceMatch[1].replace(/,/g, '');

      const dmgMatch = line.match(/(?:damage|dmg)\s*:?\s*([^|$,]+)/i);
      if (dmgMatch) input.primaryDamage = dmgMatch[1].trim();

      vehicles.push(adapter.fromManualEntry(input));
    }
  }

  return vehicles;
}
