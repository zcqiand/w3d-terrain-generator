// 生成客户端——Task 6 `POST /api/terrain` / `GET /api/presets` 契约的前端薄包装。
// 纯逻辑零三方依赖：不触 Math.random / Date.now，错误归一三层
// （fetch reject → NETWORK；非 2xx 解析 {error:{code,message}} → 同 code；
//   响应体非 JSON → HTTP_<status> 兜底）——案例一 quoteClient 同款形状。
// 300ms 防抖 + stale-response 丢弃归 Task 8 面板，本文件只透传 init（AbortSignal）。

/** 后端 TerrainProp 前端本地镜像（backend/src/generate/props.ts 同形）。 */
export interface TerrainProp {
  /** 所属 propType id（如 'broadleaf'），场景按此分组取色 */
  id: string;
  kind: 'tree' | 'rock';
  /** 网格归一坐标 ∈ [0, 1) */
  x: number;
  y: number;
  /** 落点高程 ∈ [0, 1] */
  height: number;
}

/** 后端 Waypoint 前端本地镜像（backend/src/generate/path.ts 同形）。 */
export interface Waypoint {
  /** 网格归一坐标 ∈ [0, 1) */
  x: number;
  y: number;
}

/** 后端 TerrainDocument 前端本地镜像（backend/src/generate/terrain.ts 同形，五键全文）。 */
export interface TerrainDocument {
  seed: number;
  gridSize: number;
  heightmap: number[];
  props: TerrainProp[];
  path: Waypoint[];
}

/** 后端 PresetParams 前端本地镜像（backend/src/presets.ts 同形）。 */
export interface PresetParams {
  gridSize: number;
  octaves: number;
  waterLevel: number;
  seedDefault: number;
  minSpacing: number;
  propTypes: { id: string; kind: 'tree' | 'rock'; density: number }[];
  palette: string[];
}

/** 后端 Preset 前端本地镜像（GET /api/presets 数组每项）。 */
export interface PresetDocument {
  id: string;
  label: string;
  params: PresetParams;
}

/** 非 2xx（取 error.code）或断链（code='NETWORK'）统一抛出。 */
export class TerrainError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'TerrainError';
    this.code = code;
  }
}

// fetch reject = 网络层断链（DNS/离线/拒连）或调用方 abort（AbortController）——一律归 NETWORK。
// 推论（review M3 在案）：Task 8 stale-discard 不能靠捕获 TerrainError 区分「被自己取消」，
// 须比对自身世代序号 / aborted 标志。
async function request(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new TerrainError('NETWORK', '网络请求失败，请检查连接后重试');
  }
}

async function terrainErrorFrom(response: Response): Promise<TerrainError> {
  let code = `HTTP_${response.status}`;
  let message = `请求失败（HTTP ${response.status}）`;
  try {
    const payload = (await response.json()) as {
      error?: { code?: unknown; message?: unknown };
    };
    if (typeof payload.error?.code === 'string') code = payload.error.code;
    if (typeof payload.error?.message === 'string') message = payload.error.message;
  } catch {
    // 响应体非 JSON：保留 HTTP 状态码兜底形状
  }
  return new TerrainError(code, message);
}

/** GET /api/presets——相对路径同源请求，dev 由 vite proxy 转发到本地 Fastify（8808）。 */
export async function fetchPresets(): Promise<PresetDocument[]> {
  const response = await request('/api/presets');
  if (!response.ok) {
    throw await terrainErrorFrom(response);
  }
  return (await response.json()) as PresetDocument[];
}

// init 可选项（review M1 收窄）：只透传 signal 取消在途请求（Task 8 面板防抖用）；
// method/headers/body 由本客户端固定，不收 RequestInit 全集以防调用方传入被静默覆盖的字段
export async function postTerrain(
  seed: number,
  presetId: string,
  init?: { signal?: AbortSignal },
): Promise<TerrainDocument> {
  const response = await request('/api/terrain', {
    ...init,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seed, presetId }),
  });
  if (!response.ok) {
    throw await terrainErrorFrom(response);
  }
  return (await response.json()) as TerrainDocument;
}
