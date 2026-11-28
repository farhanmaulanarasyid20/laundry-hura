import blueprint from '../../firebase-blueprint.json';

type PropDef = {
  maxLength?: number;
  minLength?: number;
  pattern?: string;
};

type EntityMap = Record<string, { properties: Record<string, PropDef> }>;

const entities = blueprint.entities as unknown as EntityMap;

export function getBlueprintMaxLength(entityName: string, fieldName: string, fallback: number): number {
  const maxLen = entities[entityName]?.properties?.[fieldName]?.maxLength;
  return typeof maxLen === 'number' && maxLen > 0 ? maxLen : fallback;
}

export function getBlueprintPattern(entityName: string, fieldName: string): RegExp | null {
  const pat = entities[entityName]?.properties?.[fieldName]?.pattern;
  return typeof pat === 'string' && pat.length > 0 ? new RegExp(pat) : null;
}

export function clampString(value: string | undefined | null, maxLength: number, fallback = ''): string {
  const clean = (value ?? fallback).trim();
  return clean.length > maxLength ? clean.slice(0, maxLength) : clean;
}

export function sanitizeId(rawId: string, entityName = 'Order', fieldName = 'id'): string {
  const maxLength = getBlueprintMaxLength(entityName, fieldName, 128);
  const pattern = getBlueprintPattern(entityName, fieldName) ?? /^[a-zA-Z0-9_-]+$/;
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLength);
  if (!cleaned || !pattern.test(cleaned)) {
    return `id-${Date.now()}`;
  }
  return cleaned;
}
