import { Types } from 'mongoose';

type Plain = Record<string, unknown>;

const convert = (value: unknown): unknown => {
  if (value instanceof Types.ObjectId) return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Map) return Object.fromEntries(value);
  if (Array.isArray(value)) return value.map(convert);
  if (value && typeof value === 'object') return serializeDoc(value as Plain);
  return value;
};

/**
 * Converts a Mongo document (lean or hydrated) into the API shape:
 * `_id` → `id`, ObjectIds → strings, `__v` dropped, secret fields never included.
 * Used both as the schema `toJSON` transform and for `.lean()` results.
 */
export function serializeDoc<T = Plain>(doc: Plain): T {
  const out: Plain = {};
  for (const [key, value] of Object.entries(doc)) {
    if (key === '__v' || key === 'passwordHash') continue;
    if (key === '_id') {
      out.id = convert(value);
      continue;
    }
    out[key] = convert(value);
  }
  return out as T;
}

/** Schema option: `toJSON: jsonTransform` so `res.json(doc)` produces the same shape. */
export const jsonTransform = {
  virtuals: false,
  transform: (_doc: unknown, ret: Plain) => serializeDoc(ret),
};
