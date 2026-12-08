import * as THREE from 'three';
import type { TerrainDocument, TerrainProp } from '../config/terrainClient.js';

/**
 * 生态沙盘装配把手：TerrainDocument ⇒ 地形网格（heightmap 顶点位移 + palette
 * 高程分层着色）+ 水位面 + props 按 kind 分组合批（InstancedMesh）+ 巡检路径闭环线。
 * 不加载任何外部模型文件，几何全参数化（案例一 cabin 同款）。
 *
 * rig 自身不负责释放——调用方 owns disposal（案例一 cabin 同款）：切场景整场
 * 重建时由调用方 dispose renderer 并丢弃 rig 引用。rig 内部的 rebuild() 每次
 * 会先释放上一轮内容子树（每轮几何 + 材质 dispose、InstancedMesh.dispose()
 * 释放实例缓冲；模块级共享原型几何跳过），同 preset 换 seed 反复重建不泄漏。
 */

export interface TerrainRig {
  /** 换 seed 重建地形内容（同 preset：palette/水位沿用构造值）；内部自释放旧内容。 */
  rebuild(doc: TerrainDocument): void;
  /** 沙盘根节点：外层拿来做包围盒自动取景与整体挂载/摘除。 */
  readonly root: THREE.Group;
}

// ---- 布局常量（世界单位；归一 [0,1] 网格映射到边长 10 的方形沙盘，高程放大 3 倍）----
const WORLD_SIZE = 10;
const HEIGHT_SCALE = 3;
/** 构造缺省水位（未传 waterLevel 时的兜底；main.ts 传 preset.params.waterLevel 真值） */
const DEFAULT_WATER_LEVEL = 0.3;
const WATER_COLOR = '#3a6ea8';
const WATER_OPACITY = 0.7;
/** 路径线抬离地面的高度，防止陷入地形网格 */
const PATH_LIFT = 0.06;

/** 树/岩几何：每 kind 一个原型，InstancedMesh 按实例数合批（Review Focus 2：count=0 合法）。 */
const TREE_GEOMETRY = new THREE.ConeGeometry(0.18, 0.9, 6);
const ROCK_GEOMETRY = new THREE.DodecahedronGeometry(0.22);
/** 实例沿高程落点后向上抬的半身高（几何原点在中心） */
const KIND_Y_OFFSET: Record<TerrainProp['kind'], number> = { tree: 0.45, rock: 0.15 };

/** props 按 kind 计数——InstancedMesh 实例容量的纯逻辑来源（空 props ⇒ 双 0，不崩）。 */
export function countPropsByKind(props: TerrainProp[]): { tree: number; rock: number } {
  const counts = { tree: 0, rock: 0 };
  for (const prop of props) {
    if (prop.kind === 'tree' || prop.kind === 'rock') {
      counts[prop.kind] += 1;
    }
  }
  return counts;
}

/** heightmap 最近格心取样（backend sampleHeight 同形）：坐标 clamp 到 [0,1] 再取整防越界。 */
export function sampleHeightAt(
  heightmap: number[],
  gridSize: number,
  x: number,
  y: number,
): number {
  const cx = Math.min(gridSize - 1, Math.max(0, Math.floor(x * gridSize)));
  const cy = Math.min(gridSize - 1, Math.max(0, Math.floor(y * gridSize)));
  return heightmap[cy * gridSize + cx] ?? 0;
}

/** 归一网格坐标 → 世界坐标（沙盘中心为原点）。 */
function toWorld(normalized: number): number {
  return (normalized - 0.5) * WORLD_SIZE;
}

/** heightmap ⇒ 顶点位移地形网格；palette 沿高程分层给顶点着色。 */
function buildTerrainMesh(doc: TerrainDocument, palette: string[]): THREE.Mesh {
  const g = doc.gridSize;
  const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, g - 1, g - 1);
  const positions = geometry.attributes.position as THREE.BufferAttribute;

  // PlaneGeometry 顶点序 = 行优先（iy 外层 ix 内层），与 heightmap[y*g+x] 行主序一一同址
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i += 1) {
    const height = doc.heightmap[i] ?? 0;
    positions.setZ(i, height * HEIGHT_SCALE);
    const band = Math.min(palette.length - 1, Math.floor(height * palette.length));
    color.set(palette[band] ?? palette[0] ?? '#4a7c3f');
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.rotateX(-Math.PI / 2); // XY 平面立片放倒成 XZ 地面，位移后 z 即世界 y
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  return new THREE.Mesh(geometry, material);
}

/** 水位面：整盘半透明水平面，y = waterLevel * HEIGHT_SCALE。 */
function buildWaterMesh(waterLevel: number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color: WATER_COLOR,
    transparent: true,
    opacity: WATER_OPACITY,
    roughness: 0.3,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = waterLevel * HEIGHT_SCALE;
  return mesh;
}

/**
 * props 按 kind 各建一个 InstancedMesh 合批；零实例 ⇒ count=0 的空 InstancedMesh
 * （three 对 count=0 合法：零绘制、零崩溃——Review Focus 2 前端面钉在此处）。
 * 实例色沿 palette 按序循环（确定性，无随机）。
 */
function buildPropsGroup(doc: TerrainDocument, palette: string[]): THREE.Group {
  const group = new THREE.Group();
  const counts = countPropsByKind(doc.props);
  const geometries: Record<TerrainProp['kind'], THREE.BufferGeometry> = {
    tree: TREE_GEOMETRY,
    rock: ROCK_GEOMETRY,
  };

  for (const kind of ['tree', 'rock'] as const) {
    const mesh = new THREE.InstancedMesh(
      geometries[kind],
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), // 白底承实例色
      counts[kind],
    );
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    let instanceIndex = 0;
    for (const prop of doc.props) {
      if (prop.kind !== kind) continue;
      matrix.makeTranslation(
        toWorld(prop.x),
        prop.height * HEIGHT_SCALE + KIND_Y_OFFSET[kind],
        toWorld(prop.y),
      );
      mesh.setMatrixAt(instanceIndex, matrix);
      color.set(palette[instanceIndex % palette.length] ?? palette[0] ?? '#8b6f47');
      mesh.setColorAt(instanceIndex, color);
      instanceIndex += 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }
  return group;
}

/** 巡检路径闭环线：Waypoint 归一坐标落世界 + heightmap 取样抬离地面。空 path ⇒ 不建线。 */
function buildPathLoop(doc: TerrainDocument): THREE.LineLoop | null {
  if (doc.path.length === 0) return null;
  const points = doc.path.map((waypoint) => {
    const ground = sampleHeightAt(doc.heightmap, doc.gridSize, waypoint.x, waypoint.y);
    return new THREE.Vector3(toWorld(waypoint.x), ground * HEIGHT_SCALE + PATH_LIFT, toWorld(waypoint.y));
  });
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color: '#e8e163' });
  return new THREE.LineLoop(geometry, material);
}

/**
 * 释放内容子树：每轮几何（地形网格/水位面/路径线）与全部材质 dispose；
 * InstancedMesh 走自身 dispose() 释放实例缓冲（instanceMatrix/instanceColor 的
 * GL 侧显存，不随 JS GC 回收）；模块级共享原型几何（TREE_GEOMETRY /
 * ROCK_GEOMETRY）是跨 rebuild 复用的常驻资产，identity 比对跳过不释放——
 * re-dispose 只会造成 GPU 缓冲反复重建（review I1 契约归真）。
 */
function disposeContent(content: THREE.Object3D): void {
  content.traverse((node) => {
    if (node instanceof THREE.InstancedMesh) {
      node.dispose(); // 只释放实例缓冲；几何/材质仍由下方通用分支处置
    }
    if (node instanceof THREE.Mesh || node instanceof THREE.LineLoop) {
      if (node.geometry !== TREE_GEOMETRY && node.geometry !== ROCK_GEOMETRY) {
        node.geometry.dispose();
      }
      const material = node.material;
      if (Array.isArray(material)) {
        material.forEach((m) => m.dispose());
      } else {
        material.dispose();
      }
    }
  });
}

export function buildTerrainScene(
  scene: THREE.Scene,
  doc: TerrainDocument,
  palette: string[],
  waterLevel: number = DEFAULT_WATER_LEVEL,
): TerrainRig {
  const root = new THREE.Group();
  scene.add(root);

  let content = assemble(doc);
  root.add(content);

  function assemble(next: TerrainDocument): THREE.Group {
    const assembled = new THREE.Group();
    assembled.add(buildTerrainMesh(next, palette));
    assembled.add(buildWaterMesh(waterLevel));
    assembled.add(buildPropsGroup(next, palette));
    const pathLoop = buildPathLoop(next);
    if (pathLoop !== null) assembled.add(pathLoop);
    return assembled;
  }

  return {
    rebuild(next: TerrainDocument): void {
      root.remove(content);
      disposeContent(content);
      content = assemble(next);
      root.add(content);
    },
    root,
  };
}
