/**
 * Dynamically generates floors and flat numbers for a tower from a starting flat code.
 * Preserves alphabetic/symbol prefixes and adapts floor + flat numbering sequences.
 * Examples:
 *  - D101, 3 floors, 4 flats/floor -> Floor 1: D101..D104, Floor 2: D201..D204, Floor 3: D301..D304
 *  - A101, 2 floors, 3 flats/floor -> Floor 1: A101..A103, Floor 2: A201..A203
 *  - B-101, 2 floors, 3 flats/floor -> Floor 1: B-101..B-103, Floor 2: B-201..B-203
 *  - 101, 2 floors, 2 flats/floor -> Floor 1: 101..102, Floor 2: 201..202
 *  - A1, 2 floors, 3 flats/floor -> Floor 1: A1..A3, Floor 2: A4..A6
 *  - A01, 2 floors, 3 flats/floor -> Floor 1: A01..A03, Floor 2: A04..A06
 */

export function parseStartingFlatPattern(startingFlatNumber) {
  const raw = (startingFlatNumber || '').trim();
  if (!raw) {
    return {
      valid: false,
      prefix: '',
      startFloor: 1,
      startUnit: 1,
      unitWidth: 2,
      mode: 'floor-unit',
      error: 'Please enter a starting flat number (e.g. D101 or A101).'
    };
  }

  const match = raw.match(/^(.*?)(\d+)$/);
  if (!match) {
    // Do NOT force hardcoded 101 onto pure letters like "A" — require an actual starting number
    return {
      valid: false,
      prefix: raw,
      startFloor: 1,
      startUnit: 1,
      unitWidth: 2,
      mode: 'invalid',
      error: `Please include starting flat numbers after "${raw}" (e.g. ${raw}101 or ${raw}1).`
    };
  }

  const prefix = match[1] || '';
  const digits = match[2];

  if (digits.length >= 3) {
    const unitWidth = 2;
    const floorPart = digits.slice(0, -unitWidth);
    const unitPart = digits.slice(-unitWidth);
    const startFloor = Math.max(0, parseInt(floorPart, 10));
    const startUnit = Math.max(1, parseInt(unitPart, 10));
    return { valid: true, prefix, startFloor, startUnit, unitWidth, mode: 'floor-unit', error: '' };
  }

  if (digits.length === 2) {
    if (digits.startsWith('0')) {
      // e.g. A01 -> sequential two-digit sequence A01, A02, A03...
      return {
        valid: true,
        prefix,
        startFloor: 1,
        startUnit: Math.max(1, parseInt(digits, 10)),
        unitWidth: 2,
        mode: 'sequential',
        error: ''
      };
    }
    const startFloor = Math.max(1, parseInt(digits[0], 10));
    const startUnit = Math.max(1, parseInt(digits[1], 10));
    return { valid: true, prefix, startFloor, startUnit, unitWidth: 1, mode: 'floor-unit', error: '' };
  }

  // Single digit e.g. A1 or 1
  return {
    valid: true,
    prefix,
    startFloor: 1,
    startUnit: Math.max(1, parseInt(digits, 10)),
    unitWidth: 1,
    mode: 'sequential',
    error: ''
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
  const pattern = parseStartingFlatPattern(startingFlatNumber);
  if (!pattern.valid) {
    return [];
  }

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
        const dynamicSeqWidth = Math.max(pattern.unitWidth, String(seqNum).length);
        flatCode = `${pattern.prefix}${pattern.unitWidth > 1 ? String(seqNum).padStart(dynamicSeqWidth, '0') : seqNum}`;
        seqNum += 1;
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
 * Merges regenerated floors without overwriting existing occupied or persisted flat records.
 */
export function mergeRegeneratedFloorsPreservingExisting(existingFloors = [], regeneratedFloors = []) {
  if (!Array.isArray(existingFloors) || existingFloors.length === 0) {
    return regeneratedFloors;
  }

  const usedNumbers = new Set();
  const merged = [];

  const maxFloors = Math.max(existingFloors.length, regeneratedFloors.length);
  for (let i = 0; i < maxFloors; i++) {
    const existingFloor = existingFloors[i];
    const regenFloor = regeneratedFloors[i];

    if (existingFloor && !regenFloor) {
      const hasOccupiedOrPersisted = (existingFloor.flats || []).some(
        (fl) => fl.status === 'Occupied' || fl.residentName || /^\d+$/.test(String(fl.id || ''))
      );
      if (hasOccupiedOrPersisted) {
        (existingFloor.flats || []).forEach((fl) =>
          usedNumbers.add(String(fl.number || '').trim().toUpperCase())
        );
        merged.push(existingFloor);
      }
      continue;
    }

    if (!existingFloor && regenFloor) {
      const filteredFlats = (regenFloor.flats || []).filter((fl) => {
        const key = String(fl.number || '').trim().toUpperCase();
        if (!key || usedNumbers.has(key)) return false;
        usedNumbers.add(key);
        return true;
      });
      merged.push({
        ...regenFloor,
        totalFlats: filteredFlats.length,
        vacantFlats: filteredFlats.length,
        flats: filteredFlats
      });
      continue;
    }

    // Both exist: keep existing flats intact first, append non-duplicate generated slots up to target count
    const preservedFlats = [...(existingFloor.flats || [])];
    preservedFlats.forEach((fl) =>
      usedNumbers.add(String(fl.number || '').trim().toUpperCase())
    );

    for (const candidate of regenFloor.flats || []) {
      const key = String(candidate.number || '').trim().toUpperCase();
      if (preservedFlats.length < (regenFloor.flats || []).length && key && !usedNumbers.has(key)) {
        usedNumbers.add(key);
        preservedFlats.push(candidate);
      }
    }

    const occupiedCount = preservedFlats.filter((f) => f.status === 'Occupied').length;
    merged.push({
      ...existingFloor,
      floorNumber: regenFloor.floorNumber,
      name: existingFloor.name || regenFloor.name,
      flats: preservedFlats,
      totalFlats: preservedFlats.length,
      occupiedFlats: occupiedCount,
      vacantFlats: preservedFlats.length - occupiedCount
    });
  }

  return merged;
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
