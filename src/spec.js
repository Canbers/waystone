/**
 * Spec loader and minimal validator for M0.
 * Validates: seed, size (width/height), zones (id, optional position).
 * Actionable error messages.
 * @module spec
 */

/**
 * Load and parse a spec from JSON string.
 * @param {string} raw - Raw JSON string.
 * @returns {unknown} Parsed JSON (not yet validated).
 */
export function loadSpec(raw) {
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`Invalid JSON: ${e.message}`);
  }
}

/**
 * Validate minimal M0 spec. Throws with actionable message if invalid.
 * @param {unknown} spec - Parsed spec object.
 * @returns {asserts spec is { seed: number, size: { width: number, height: number }, zones: Array<{ id: string, position?: string }> }}
 */
export function validateSpec(spec) {
  if (spec === null || typeof spec !== 'object') {
    throw new Error('Spec must be a JSON object.');
  }

  const s = /** @type {Record<string, unknown>} */ (spec);

  if (typeof s.seed !== 'number' || !Number.isInteger(s.seed)) {
    throw new Error('Spec must have "seed" as an integer number.');
  }

  if (!s.size || typeof s.size !== 'object') {
    throw new Error('Spec must have "size" as an object with "width" and "height".');
  }
  const size = /** @type {Record<string, unknown>} */ (s.size);
  if (typeof size.width !== 'number' || !Number.isInteger(size.width) || size.width < 1) {
    throw new Error('Spec "size.width" must be a positive integer.');
  }
  if (typeof size.height !== 'number' || !Number.isInteger(size.height) || size.height < 1) {
    throw new Error('Spec "size.height" must be a positive integer.');
  }

  if (!Array.isArray(s.zones)) {
    throw new Error('Spec must have "zones" as an array.');
  }
  const zones = /** @type {unknown[]} */ (s.zones);
  if (zones.length === 0) {
    throw new Error('Spec "zones" must contain at least one zone.');
  }
  const positionValues = new Set(['north', 'south', 'east', 'west', 'center']);
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z || typeof z !== 'object') {
      throw new Error(`Spec "zones[${i}]" must be an object.`);
    }
    const zone = /** @type {Record<string, unknown>} */ (z);
    if (typeof zone.id !== 'string' || zone.id.trim() === '') {
      throw new Error(`Spec "zones[${i}].id" must be a non-empty string.`);
    }
    if (zone.position !== undefined) {
      if (typeof zone.position !== 'string' || !positionValues.has(zone.position)) {
        throw new Error(
          `Spec "zones[${i}].position" must be one of: north, south, east, west, center. Got: ${JSON.stringify(zone.position)}`
        );
      }
    }
  }

  const ids = new Set();
  for (let i = 0; i < zones.length; i++) {
    const id = /** @type {{ id: string }} */ (zones[i]).id;
    if (ids.has(id)) {
      throw new Error(`Spec "zones": duplicate zone id "${id}".`);
    }
    ids.add(id);
  }

  // Optional validation behavior flags (hard-fail controls for selected constraint classes)
  if (s.validation !== undefined) {
    if (s.validation === null || typeof s.validation !== 'object') {
      throw new Error('Spec "validation" must be an object or omitted.');
    }
    const validation = /** @type {Record<string, unknown>} */ (s.validation);
    if (
      validation.hardFailConnections !== undefined &&
      typeof validation.hardFailConnections !== 'boolean'
    ) {
      throw new Error('Spec "validation.hardFailConnections" must be a boolean when provided.');
    }
    if (
      validation.hardFailLandmarks !== undefined &&
      typeof validation.hardFailLandmarks !== 'boolean'
    ) {
      throw new Error('Spec "validation.hardFailLandmarks" must be a boolean when provided.');
    }
  }

  // Optional terrain (M1)
  if (s.terrain !== undefined) {
    if (s.terrain !== null && typeof s.terrain !== 'object') {
      throw new Error('Spec "terrain" must be an object or omitted.');
    }
    const t = /** @type {Record<string, unknown>} */ (s.terrain);
    if (t && t.edges !== undefined) {
      if (t.edges !== null && typeof t.edges !== 'object') {
        throw new Error('Spec "terrain.edges" must be an object or omitted.');
      }
      const edgeKeys = new Set(['north', 'south', 'east', 'west', 'all']);
      for (const key of Object.keys(t.edges || {})) {
        if (!edgeKeys.has(key)) {
          throw new Error(`Spec "terrain.edges": unknown edge "${key}". Use north, south, east, west, or all.`);
        }
        const desc = /** @type {Record<string, unknown>} */ (t.edges)[key];
        if (desc && typeof desc === 'object' && desc.type !== undefined && typeof desc.type !== 'string') {
          throw new Error(`Spec "terrain.edges.${key}.type" must be a string.`);
        }
      }
    }
    if (t && Array.isArray(t.features)) {
      for (let i = 0; i < t.features.length; i++) {
        const f = t.features[i];
        if (f && typeof f === 'object') {
          const feat = /** @type {Record<string, unknown>} */ (f);
          if (feat.type === 'elevation' && feat.bias !== undefined && typeof feat.bias !== 'string') {
            throw new Error(`Spec "terrain.features[${i}].bias" must be a string (e.g. north-high, center-high).`);
          }
        }
      }
    }
  }

  // Optional landmarks (M1)
  if (s.landmarks !== undefined) {
    if (!Array.isArray(s.landmarks)) {
      throw new Error('Spec "landmarks" must be an array or omitted.');
    }
    const zoneIds = new Set(zones.map((z) => /** @type {{ id: string }} */ (z).id));
    const sizeValues = new Set(['small', 'medium', 'large']);
    for (let i = 0; i < s.landmarks.length; i++) {
      const lm = s.landmarks[i];
      if (!lm || typeof lm !== 'object') {
        throw new Error(`Spec "landmarks[${i}]" must be an object.`);
      }
      const landmark = /** @type {Record<string, unknown>} */ (lm);
      if (typeof landmark.name !== 'string' || landmark.name.trim() === '') {
        throw new Error(`Spec "landmarks[${i}].name" must be a non-empty string.`);
      }
      if (typeof landmark.zone !== 'string' || landmark.zone.trim() === '') {
        throw new Error(`Spec "landmarks[${i}].zone" must be a non-empty string.`);
      }
      if (!zoneIds.has(landmark.zone)) {
        throw new Error(`Spec "landmarks[${i}].zone" references unknown zone "${landmark.zone}".`);
      }
      if (landmark.size !== undefined) {
        if (typeof landmark.size !== 'string' || !sizeValues.has(landmark.size)) {
          throw new Error(`Spec "landmarks[${i}].size" must be one of: small, medium, large. Got: ${JSON.stringify(landmark.size)}`);
        }
      }
      if (landmark.required !== undefined && typeof landmark.required !== 'boolean') {
        throw new Error(`Spec "landmarks[${i}].required" must be a boolean when provided.`);
      }
    }
  }

  // Optional connections (M2)
  if (s.connections !== undefined) {
    if (!Array.isArray(s.connections)) {
      throw new Error('Spec "connections" must be an array or omitted.');
    }
    const zoneIds = new Set(zones.map((z) => /** @type {{ id: string }} */ (z).id));
    for (let i = 0; i < s.connections.length; i++) {
      const c = s.connections[i];
      if (!c || typeof c !== 'object') {
        throw new Error(`Spec "connections[${i}]" must be an object.`);
      }
      const conn = /** @type {Record<string, unknown>} */ (c);
      if (typeof conn.from !== 'string' || conn.from.trim() === '') {
        throw new Error(`Spec "connections[${i}].from" must be a non-empty zone id.`);
      }
      if (typeof conn.to !== 'string' || conn.to.trim() === '') {
        throw new Error(`Spec "connections[${i}].to" must be a non-empty zone id.`);
      }
      if (!zoneIds.has(conn.from)) {
        throw new Error(`Spec "connections[${i}].from" references unknown zone "${conn.from}".`);
      }
      if (!zoneIds.has(conn.to)) {
        throw new Error(`Spec "connections[${i}].to" references unknown zone "${conn.to}".`);
      }
      if (conn.from === conn.to) {
        throw new Error(`Spec "connections[${i}]": from and to must be different zones.`);
      }
      if (conn.type !== undefined && typeof conn.type !== 'string') {
        throw new Error(`Spec "connections[${i}].type" must be a string when provided.`);
      }
      if (conn.required !== undefined && typeof conn.required !== 'boolean') {
        throw new Error(`Spec "connections[${i}].required" must be a boolean when provided.`);
      }
    }
  }

  // Optional neighbourConstraints (M3b)
  if (s.neighbourConstraints !== undefined) {
    if (s.neighbourConstraints === null || typeof s.neighbourConstraints !== 'object') {
      throw new Error('Spec "neighbourConstraints" must be an object or omitted.');
    }
    const nc = /** @type {Record<string, unknown>} */ (s.neighbourConstraints);
    const edgeKeys = new Set(['north', 'south', 'east', 'west']);
    for (const key of Object.keys(nc)) {
      if (!edgeKeys.has(key)) {
        throw new Error(`Spec "neighbourConstraints": unknown edge "${key}". Use north, south, east, or west.`);
      }
      const value = nc[key];
      if (!value || typeof value !== 'object') {
        throw new Error(`Spec "neighbourConstraints.${key}" must be an object with "segments" array.`);
      }
      const v = /** @type {Record<string, unknown>} */ (value);
      if (!Array.isArray(v.segments)) {
        throw new Error(`Spec "neighbourConstraints.${key}.segments" must be an array.`);
      }
      for (let i = 0; i < v.segments.length; i++) {
        const seg = /** @type {Record<string, unknown>} */ (v.segments[i]);
        if (!seg || typeof seg !== 'object') {
          throw new Error(`Spec "neighbourConstraints.${key}.segments[${i}]" must be an object.`);
        }
        if (typeof seg.start !== 'number' || !Number.isInteger(seg.start) || seg.start < 0) {
          throw new Error(`Spec "neighbourConstraints.${key}.segments[${i}].start" must be a non-negative integer.`);
        }
        if (typeof seg.end !== 'number' || !Number.isInteger(seg.end) || seg.end < 0) {
          throw new Error(`Spec "neighbourConstraints.${key}.segments[${i}].end" must be a non-negative integer.`);
        }
        if (seg.start > seg.end) {
          throw new Error(`Spec "neighbourConstraints.${key}.segments[${i}]": start must not exceed end.`);
        }
        if (typeof seg.terrain !== 'string' || seg.terrain.trim() === '') {
          throw new Error(`Spec "neighbourConstraints.${key}.segments[${i}].terrain" must be a non-empty string.`);
        }
      }
    }
  }
}
