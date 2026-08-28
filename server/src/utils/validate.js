import { config } from '../config/env.js';
import { ApiError } from './ApiError.js';

/** Parses a bounded integer query parameter, falling back to a default. */
export function parseInteger(value, { name, fallback, min, max }) {
  if (value === undefined || value === '') return fallback;

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw ApiError.badRequest(`"${name}" must be a whole number.`);
  }
  if (parsed < min || parsed > max) {
    throw ApiError.badRequest(`"${name}" must be between ${min} and ${max}.`);
  }
  return parsed;
}

/**
 * Traversal depth is capped by the same constant the Cypher patterns are
 * written against — accepting a larger value would silently return truncated
 * results.
 */
export const parseDepth = (value, fallback = 3) =>
  parseInteger(value, { name: 'depth', fallback, min: 0, max: config.maxTraversalDepth });

export const parseLimit = (value, fallback = 10, max = 100) =>
  parseInteger(value, { name: 'limit', fallback, min: 1, max });

export const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return value === 'true' || value === '1';
};

export function requireParam(value, name) {
  if (!value || typeof value !== 'string' || !value.trim()) {
    throw ApiError.badRequest(`"${name}" is required.`);
  }
  return value.trim();
}
