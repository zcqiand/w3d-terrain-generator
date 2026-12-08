import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRenderer } from './render/rendererFactory.js';
import { TerrainError, fetchPresets, postTerrain } from './config/terrainClient.js';
import type { PresetDocument, TerrainDocument } from './config/terrainClient.js';
import { buildTerrainScene } from './scene/terrainScene.js';

// ---- 挂载点（显式判空，不用非空断言；起别名钉死非空型供函数体使用）----
const appOrNull = document.querySelector<HTMLDivElement>('#app');
if (appOrNull === null) {
  throw new Error('初始化失败：index.html 缺少 #app 挂载点');
}
const app: HTMLDivElement = appOrNull;

// ---- 重入状态：失败重试会整场重建，先回收上一场的渲染资源与循环 ----
// 面板（预设/seed 选择 → rig.rebuild + 防抖 postTerrain）在 Task 8 落位，届时只扩 mountScene。
let activeRenderer: THREE.WebGLRenderer | null = null;
let frameHandle = 0;
let onResize: (() => void) | null = null;
let starting = false; // in-flight 守卫：双击「重试」不会并发跑第二个 start()

function teardownPreviousScene(): void {
  if (frameHandle !== 0) {
    cancelAnimationFrame(frameHandle);
    frameHandle = 0;
  }
  if (onResize !== null) {
    window.removeEventListener('resize', onResize);
    onResize = null;
  }
  if (activeRenderer !== null) {
    activeRenderer.dispose();
    activeRenderer.forceContextLoss(); // 整场丢弃：显式释放 WebGL 上下文防句柄累积
    activeRenderer = null;
  }
}

function fatalMessage(err: unknown): string {
  if (err instanceof TerrainError) {
    // 5xx（含 vite proxy 断链 502）与 NETWORK 同话术：服务侧问题
    const serviceDown = err.code === 'NETWORK' || /^HTTP_5\d\d$/.test(err.code);
    return serviceDown ? '服务暂不可用，请稍后重试' : err.message;
  }
  return '加载失败，请检查网络后重试';
}

/** 全页错误态：预设/地形拉取失败时整页降级，「重试」重新走完整启动流。 */
function showFatalError(message: string): void {
  teardownPreviousScene();
  app.innerHTML = '';
  const overlay = document.createElement('div');
  overlay.className = 'fatal-error';
  const text = document.createElement('p');
  text.className = 'fatal-error-text';
  text.textContent = message;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'fatal-error-retry';
  retry.textContent = '重试';
  retry.addEventListener('click', () => {
    void start().catch(logFatal);
  });
  overlay.append(text, retry);
  app.appendChild(overlay);
}

async function start(): Promise<void> {
  if (starting) return; // 上一场启动流仍在挂起（如 fetchPresets 在途）：本次点击忽略
  starting = true;
  try {
    await bootOnce();
  } finally {
    starting = false;
  }
}

async function bootOnce(): Promise<void> {
  teardownPreviousScene();
  app.innerHTML = '';

  // ---- 拉预设表：失败即全页错误态（唯一数据源，不落本地兜底形状）----
  let presets: PresetDocument[];
  try {
    presets = await fetchPresets();
  } catch (err) {
    showFatalError(fatalMessage(err));
    return;
  }
  if (presets.length === 0) {
    showFatalError('服务未返回任何预设');
    return;
  }

  // ---- 首个预设生成首盘地形（面板落位前先看得到沙盘；preset 决定 palette 与水位）----
  const preset = presets[0]!;
  let doc: TerrainDocument;
  try {
    doc = await postTerrain(preset.params.seedDefault, preset.id);
  } catch (err) {
    showFatalError(fatalMessage(err));
    return;
  }

  // ---- 挂场景：createRenderer（WebGL 被禁等）/装配链路任何异常都不许静默白屏，
  //      全部收口到全页错误态（showFatalError 自带 teardown 回收半建好的场景）----
  try {
    mountScene(preset, doc);
  } catch (err) {
    showFatalError(fatalMessage(err));
  }
}

function mountScene(preset: PresetDocument, doc: TerrainDocument): void {
  // ---- 渲染器（唯一创建口：rendererFactory 接缝，WebGPU 双轨回填只动那一个文件）----
  const canvas = document.createElement('canvas');
  app.appendChild(canvas);
  const renderer = createRenderer(canvas);
  activeRenderer = renderer;
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(window.devicePixelRatio);

  // ---- 场景与相机 ----
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#14141f');

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    200,
  );

  // ---- 灯光：环境光打底 + 平行光主灯 + 冷色补光，地形起伏与实例色才立得起来 ----
  scene.add(new THREE.AmbientLight('#ffffff', 0.55));
  const keyLight = new THREE.DirectionalLight('#fff4e6', 1.4);
  keyLight.position.set(6, 10, 4);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight('#a8c4ff', 0.35);
  fillLight.position.set(-6, 5, -4);
  scene.add(fillLight);

  // ---- 生态沙盘：真 TerrainDocument 单一数据源（palette/水位取自 preset）----
  const rig = buildTerrainScene(scene, doc, preset.params.palette, preset.params.waterLevel);

  // ---- ch7 自动取景：包围盒定目标点，相机斜上方向俯瞰整盘 ----
  const bbox = new THREE.Box3().setFromObject(rig.root);
  const center = bbox.getCenter(new THREE.Vector3());
  const size = bbox.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const distance = maxDim * 1.2;
  camera.position.set(
    center.x + distance * 0.55,
    center.y + distance * 0.65,
    center.z + distance * 0.75,
  );
  camera.lookAt(center);

  // ---- OrbitControls：左键旋转 / 右键平移 / 滚轮缩放，阻尼让手感不生硬 ----
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(center);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxDistance = maxDim * 4;
  controls.minDistance = maxDim * 0.3;
  controls.update();

  // ---- resize 回路（重入时先摘旧监听）----
  onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  // ---- requestAnimationFrame 渲染循环：damping 需要每帧 controls.update ----
  function tick(): void {
    controls.update();
    renderer.render(scene, camera);
    frameHandle = requestAnimationFrame(tick);
  }
  frameHandle = requestAnimationFrame(tick);
}

/** start() 理论上不再 reject（bootOnce 已全程收口）；此处兜底防未处理 rejection。 */
function logFatal(err: unknown): void {
  console.error('start() 异常：', err);
}

void start().catch(logFatal);
