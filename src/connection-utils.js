/**
 * Connection utility helpers shared across sketch/connect/validate.
 * @module connection-utils
 */

/**
 * Resolve connection type with a stable default.
 * @param {{ type?: string }} conn
 * @returns {string}
 */
export function connectionType(conn) {
  return (conn.type && String(conn.type)) || 'road';
}

/**
 * By default, connections are required unless explicitly marked optional.
 * @param {{ required?: boolean }} conn
 * @returns {boolean}
 */
export function isRequiredConnection(conn) {
  return conn.required !== false;
}

/**
 * Stable identity key for a connection definition.
 * @param {{ from: string, to: string, type?: string }} conn
 * @param {number} index
 * @returns {string}
 */
export function connectionKey(conn, index) {
  return `${index}:${conn.from}->${conn.to}:${connectionType(conn)}`;
}

/**
 * Whether required connection failures should hard-fail generation.
 * @param {{ validation?: { hardFailConnections?: boolean } }} spec
 * @returns {boolean}
 */
export function hardFailConnections(spec) {
  if (spec && spec.validation && typeof spec.validation.hardFailConnections === 'boolean') {
    return spec.validation.hardFailConnections;
  }
  return true;
}
