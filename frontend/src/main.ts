import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRenderer } from './render/rendererFactory.js';
import { TerrainError, fetchPresets, postTerrain } from './config/terrainClient.js';
import type { PresetDocument, TerrainDocument } from './config/terrainClient.js';
import { buildTerrainScene } from './scene/terrainScene.js';
import type { TerrainRig } from './scene/terrainScene.js';
import { createTerrainPanel } from './ui/terrainPanel.js';
import { createDebouncer, createGenerationGuard } from './ui/regenGuard.js';

// ---- 挂载点（显式判空，不用非空断言；起别名钉死非空型供函数体使用）----
const appOrNull = document.querySelector<HTMLDivElement>('#app');
if (appOrNull === null) {
  throw new Error('初始化失败：index.html 缺少 #app 挂载点');
}
const app: HTMLDivElement = appOrNull;
const panelRootOrNull = document.querySelector<HTMLDivElement>('#panel');
if (panelRootOrNull === null) {
  throw new Error('初始化失败：index.html 缺少 #panel 面板容器');
}
const panelRoot: HTMLDivElement = panelRootOrNull;

// ---- 重入状态：失败重试会整场重建，先回收上一场的渲染资源与循环 ----
let activeRenderer: THREE.WebGLRenderer | null = null;
let frameHandle = 0;
let onResize: (() => void) | null = null;
let starting = false; // in-flight 守卫：双击「重试」不会并发跑第二个 start()
let activeRig: TerrainRig | null = null; // 面板同 preset 换 seed 走 rig.rebuild（Task 7 契约）
let activePresetId: string | null = null; // 换 preset = palette/水位变 → 整场重建而非 rebuild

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
  activeRig = null;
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

  // ---- 三层护法（Review Focus 4）：① 300ms 防抖 → ② AbortController 掐在途 →
  //      ③ 世代序号丢弃晚到旧响应。判定只看序号不看错误类型（review M3：
  //      terrainClient 把 abort 归一成 TerrainError('NETWORK')，错误层不可区分）----
  const generation = createGenerationGuard();
  let inflight: AbortController | null = null;
  // 经闭包转接 abort：闭包内 inflight 取声明联合型，不吃 bootOnce 主流程的
  // null 收窄（`inflight?.abort()` 直写在主流程会被收窄成 never，tsc 拒编译）
  function abortInflight(): void {
    inflight?.abort();
  }
  const regenDebouncer = createDebouncer(300, () => {
    void requestTerrain();
  });

  // ---- 面板就位：独立容器（#panel），整场重建（app.innerHTML = ''）不清掉它 ----
  panelRoot.innerHTML = '';
  const presetsById = new Map(presets.map((preset) => [preset.id, preset]));
  const panel = createTerrainPanel(panelRoot, presets, {
    onRequest: () => regenDebouncer.trigger(), // 只上报意图：防抖/取消/验号全在上方编排层
  });

  async function requestTerrain(): Promise<void> {
    const preset = presetsById.get(panel.getPresetId());
    if (preset === undefined) return;
    const seed = panel.getSeed();
    if (!Number.isInteger(seed) || seed <= 0) {
      panel.setStatus('请输入正整数种子', true);
      return;
    }

    const myId = generation.begin(); // 作废先前世代（含它们晚到的响应）
    inflight?.abort();
    const controller = new AbortController();
    inflight = controller;

    panel.setStatus('生成中…');
    try {
      const doc = await postTerrain(seed, preset.id, { signal: controller.signal });
      if (!generation.isCurrent(myId)) return; // 旧响应：静默丢弃，不写状态不重建
      inflight = null;
      applyDocument(preset, doc);
    } catch (err) {
      if (!generation.isCurrent(myId)) return; // 被自己 abort/被更新世代作废：M3 禁 catch 判定
      inflight = null;
      panel.setStatus(fatalMessage(err), true);
    }
  }

  /** 新地形落盘：同 preset 换 seed 走 rig.rebuild（Task 7 自释放契约）；换 preset 因
   *  palette/水位是 rig 构造期常量（rebuild 不覆盖），整场重建。 */
  function applyDocument(preset: PresetDocument, doc: TerrainDocument): void {
    if (activeRig === null || activePresetId !== preset.id) {
      teardownPreviousScene();
      app.innerHTML = '';
      mountScene(preset, doc);
    } else {
      activeRig.rebuild(doc);
    }
    panel.setStatus(`已生成 · seed ${doc.seed} · ${preset.label}`);
  }

  // ---- 首个预设生成首盘地形（面板交互前的第一盘；preset 决定 palette 与水位）----
  // 与交互请求共用同一套护法：领世代 + 登记 inflight——用户在首盘在途时抢先交互，
  // 交互请求会 abort 首盘并领走世代；首盘响应晚到按序号静默丢弃，绝不二次
  // mountScene（review I-1：无守卫双 mount = 旧 renderer 不释放 + 双 rAF 循环）。
  const presetOrNull = presets[0];
  if (presetOrNull === undefined) return; // presets.length === 0 已在上文拦下，此处只钉非空型
  const preset: PresetDocument = presetOrNull;
  const bootId = generation.begin();
  abortInflight();
  const bootController = new AbortController();
  inflight = bootController;
  let doc: TerrainDocument;
  try {
    doc = await postTerrain(preset.params.seedDefault, preset.id, {
      signal: bootController.signal,
    });
  } catch (err) {
    if (!generation.isCurrent(bootId)) return; // 被交互请求作废：错误态归在途交互请求管
    showFatalError(fatalMessage(err));
    return;
  }
  if (!generation.isCurrent(bootId)) return; // 晚到旧响应：静默丢弃（review I-1）

  // ---- 挂场景：createRenderer（WebGL 被禁等）/装配链路任何异常都不许静默白屏，
  //      全部收口到全页错误态（showFatalError 自带 teardown 回收半建好的场景）----
  try {
    mountScene(preset, doc);
    panel.setStatus(`已生成 · seed ${doc.seed} · ${preset.label}`);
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
  activeRig = rig; // 面板同 preset 换 seed 走 rig.rebuild；整场重建时 teardown 置空
  activePresetId = preset.id; // applyDocument 以此判「换 preset 须整场重建」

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
