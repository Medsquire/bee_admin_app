/**
 * Dynamically generates floors and flat numbers for a tower from a starting flat code.
 * Preserves alphabetic/symbol prefixes and adapts floor + flat numbering sequences.
 * Examples:
 *  - D101, 3 floors, 4 flats/floor -> Floor 1: D101..D104, Floor 2: D201..D204, Floor 3: D301..D304
 *  - A-101, 2 floors, 3 flats/floor -> Floor 1: A-101..A-103, Floor 2: A-201..A-203
 *  - 101, 2 floors, 2 flats/floor -> Floor 1: 101..102, Floor 2: 201..202
 *  - A1, 2 floors, 3 flats/floor -> Floor 1: A1..A3, Floor 2: A4..A6
 */

export function parseStartingFlatPattern(startingFlatNumber) {
  const raw = (startingFlatNumber || '').trim();
  if (!raw) {
    return { valid: false, prefix: '', startFloor: 1, startUnit: 1, unitWidth: 2, mode: 'floor-unit' };
  }

  const match = raw.match(/^(.*?)(\d+)$/);
  if (!match) {
    // Pure alphabetic prefix without trailing digits (e.g. "D" -> D101...)
    return { valid: true, prefix: raw, startFloor: 1, startUnit: 1, unitWidth: 2, mode: 'floor-unit' };
  }

  const prefix = match[1] || '';
  const digits = match[2];

  if (digits.length >= 3) {
    const unitWidth = 2;
    const floorPart = digits.slice(0, -unitWidth);
    const unitPart = digits.slice(-unitWidth);
    const startFloor = Math.max(0, parseInt(floorPart, 10));
    const startUnit = Math.max(1, parseInt(unitPart, 10));
    return { valid: true, prefix, startFloor, startUnit, unitWidth, mode: 'floor-unit' };
  }

  if (digits.length === 2) {
    if (digits.startsWith('0')) {
      // e.g. A01 -> start at floor 1, unit 01 with 2 digits
      return {
        valid: true,
        prefix,
        startFloor: 1,
        startUnit: Math.max(1, parseInt(digits, 10)),
        unitWidth: 2,
        mode: 'floor-unit-01'
      };
    }
    const startFloor = Math.max(1, parseInt(digits[0], 10));
    const startUnit = Math.max(1, parseInt(digits[1], 10));
    return { valid: true, prefix, startFloor, startUnit, unitWidth: 1, mode: 'floor-unit' };
  }

  // Single digit e.g. A1 or 1
  return {
    valid: true,
    prefix,
    startFloor: 1,
    startUnit: Math.max(1, parseInt(digits, 10)),
    unitWidth: 1,
    mode: 'sequential'
  };
}

export function generateTowerFloors({
  blockId,
  startingFlatNumber,
  floorsCount,
  flatsPerFloor
}) {
  const totalFloors = Math.max(1, Math.min(100, Number(floorsCount) || 1));
  const perFloor = Math.max(1, Math.min(50, Number(flatsPerFloor) || 1));
  const pattern = parseStartingFlatPattern(startingFlatNumber || '101');

  const floors = [];
  let seqNum = pattern.startUnit;

  for (let fIdx = 0; fIdx < totalFloors; fIdx++) {
    const floorNumber = fIdx + 1;
    const floorCodeNum = pattern.startFloor + fIdx;
    const floorId = `${blockId}-F${floorNumber}`;
    const flats = [];

    for (let uIdx = 0; uIdx < perFloor; uIdx++) {
      let flatCode = '';
      if (pattern.mode === 'sequential') {
        flatCode = `${pattern.prefix}${seqNum}`;
        seqNum += 1;
      } else if (pattern.mode === 'floor-unit-01' && totalFloors === 1) {
        const unitVal = pattern.startUnit + uIdx;
        flatCode = `${pattern.prefix}${String(unitVal).padStart(2, '0')}`;
      } else {
        const unitVal = pattern.startUnit + uIdx;
        const dynamicWidth = Math.max(pattern.unitWidth, String(pattern.startUnit + perFloor - 1).length);
        flatCode = `${pattern.prefix}${floorCodeNum}${String(unitVal).padStart(dynamicWidth, '0')}`;
      }

      flats.push({
        id: `${floorId}-U${uIdx + 1}-${flatCode}`,
        number: flatCode,
        status: 'Vacant',
        residentType: null,
        residentName: null,
        phone: null,
        email: null,
        activeMaintenance: 0
      });
    }

    floors.push({
      id: floorId,
      floorNumber,
      name: `Floor ${floorNumber}`,
      totalFlats: flats.length,
      occupiedFlats: 0,
      vacantFlats: flats.length,
      activeMaintenance: 0,
      flats
    });
  }

  return floors;
}

/**
 * Returns a Set of duplicate flat numbers (case-insensitive) within a single tower's floors.
 */
export function findDuplicateFlatNumbers(floors = []) {
  const seen = new Map();
  const duplicates = new Set();

  floors.forEach((floor) => {
    (floor.flats || []).forEach((flat) => {
      const normalized = String(flat.number || '').trim().toUpperCase();
      if (!normalized) return;
      if (seen.has(normalized)) {
        duplicates.add(normalized);
      } else {
        seen.set(normalized, true);
      }
    });
  });

  return duplicates;
}
