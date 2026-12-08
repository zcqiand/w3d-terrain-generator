import { readFileSync } from 'node:fs';

// 数据驱动铁律：预设内容全在 backend/data/presets.json，本文件只持校验与类型。
// loadPresets 在启动期做结构校验，结构非法即 throw（fail-fast，镜像 case-1 的 loadCatalog）——
// 坏数据宁可启动失败，不许带病运行。

export type PropKind = 'tree' | 'rock';

export interface PropType {
  id: string;
  kind: PropKind;
  density: number;
}

export interface PresetParams {
  gridSize: number;
  octaves: number;
  waterLevel: number;
  seedDefault: number;
  minSpacing: number;
  propTypes: PropType[];
  palette: string[];
}

export interface Preset {
  id: string;
  label: string;
  params: PresetParams;
}

/** 以 preset id 为键的预设表（插入序 = JSON 文件内数组序） */
export type PresetMap = Record<string, Preset>;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function fail(message: string): never {
  throw new Error(`presets.json invalid: ${message}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireNumber(params: Record<string, unknown>, key: string, ctx: string): number {
  const value = params[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${ctx}.${key} must be a finite number, got: ${String(value)}`);
  }
  return value;
}

function requireInt(params: Record<string, unknown>, key: string, min: number, ctx: string): number {
  const value = requireNumber(params, key, ctx);
  if (!Number.isInteger(value) || value < min) {
    fail(`${ctx}.${key} must be an integer >= ${min}, got: ${value}`);
  }
  return value;
}

function requireRange(
  params: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
  ctx: string,
): number {
  const value = requireNumber(params, key, ctx);
  if (value < min || value > max) {
    fail(`${ctx}.${key} must be within [${min}, ${max}], got: ${value}`);
  }
  return value;
}

function validateParams(params: unknown, ctx: string): PresetParams {
  if (!isRecord(params)) {
    fail(`${ctx}.params must be an object`);
  }

  requireInt(params, 'gridSize', 32, ctx);
  requireInt(params, 'octaves', 1, ctx);
  requireRange(params, 'waterLevel', 0, 1, ctx);

  const seedDefault = requireNumber(params, 'seedDefault', ctx);
  if (seedDefault <= 0) {
    fail(`${ctx}.seedDefault must be a positive number, got: ${seedDefault}`);
  }

  const minSpacing = requireNumber(params, 'minSpacing', ctx);
  if (minSpacing <= 0 || minSpacing >= 0.2) {
    fail(`${ctx}.minSpacing must be > 0 and < 0.2, got: ${minSpacing}`);
  }

  const propTypes = params.propTypes;
  if (!Array.isArray(propTypes) || propTypes.length === 0) {
    fail(`${ctx}.propTypes must be a non-empty array`);
  }
  const seenPropIds = new Set<string>();
  propTypes.forEach((prop, i) => {
    const propCtx = `${ctx}.propTypes[${i}]`;
    if (!isRecord(prop)) {
      fail(`${propCtx} must be an object`);
    }
    if (typeof prop.id !== 'string' || prop.id === '') {
      fail(`${propCtx}.id must be a non-empty string`);
    }
    if (seenPropIds.has(prop.id)) {
      fail(`${propCtx}.id duplicate: ${prop.id}`);
    }
    seenPropIds.add(prop.id);
    if (prop.kind !== 'tree' && prop.kind !== 'rock') {
      fail(`${propCtx}.kind must be 'tree' | 'rock', got: ${String(prop.kind)}`);
    }
    const density = prop.density;
    if (typeof density !== 'number' || !Number.isFinite(density) || density < 0 || density > 1) {
      fail(`${propCtx}.density must be within [0, 1], got: ${String(density)}`);
    }
  });

  const palette = params.palette;
  if (!Array.isArray(palette) || palette.length === 0) {
    fail(`${ctx}.palette must be a non-empty array`);
  }
  for (const color of palette) {
    if (typeof color !== 'string' || !HEX_COLOR.test(color)) {
      fail(`${ctx}.palette entries must match ${String(HEX_COLOR)}, got: ${String(color)}`);
    }
  }

  return {
    gridSize: params.gridSize as number,
    octaves: params.octaves as number,
    waterLevel: params.waterLevel as number,
    seedDefault,
    minSpacing,
    propTypes: propTypes.map((prop) => ({
      id: (prop as Record<string, unknown>).id as string,
      kind: (prop as Record<string, unknown>).kind as PropKind,
      density: (prop as Record<string, unknown>).density as number,
    })),
    palette: palette as string[],
  };
}

function validatePreset(entry: unknown, index: number): Preset {
  const ctx = `presets[${index}]`;
  if (!isRecord(entry)) {
    fail(`${ctx} must be an object`);
  }
  const id = entry.id;
  if (typeof id !== 'string' || id === '') {
    fail(`${ctx}.id must be a non-empty string`);
  }
  if (typeof entry.label !== 'string' || entry.label === '') {
    fail(`${ctx}(${id}).label must be a non-empty string`);
  }
  return { id, label: entry.label, params: validateParams(entry.params, `${ctx}(${id})`) };
}

/**
 * 从 JSON 文件加载并校验预设集。文件顶层数组，每项 { id, label, params }。
 * 结构非法即 throw（fail-fast at startup），返回以 id 为键的 PresetMap。
 */
export function loadPresets(filePath: string): PresetMap {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch (err) {
    fail(`cannot read ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (err) {
    fail(`cannot parse ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!Array.isArray(parsed)) {
    fail('top level must be an array');
  }

  const presets: PresetMap = {};
  parsed.forEach((entry, index) => {
    const preset = validatePreset(entry, index);
    if (preset.id in presets) {
      fail(`duplicate preset id: ${preset.id}`);
    }
    presets[preset.id] = preset;
  });
  return presets;
}
