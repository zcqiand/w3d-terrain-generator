import * as THREE from 'three';
import { createRenderer } from './render/rendererFactory.js';

/**
 * 脚手架占位入口：只挂 renderer 工厂接缝的最小回路（canvas + render loop），
 * 业务模块（生成客户端/地形场景/面板）在后续任务落位——落位时替换本文件。
 */

const appOrNull = document.querySelector<HTMLDivElement>('#app');
if (appOrNull === null) {
  throw new Error('初始化失败：index.html 缺少 #app 挂载点');
}
const app: HTMLDivElement = appOrNull;

const canvas = document.createElement('canvas');
app.appendChild(canvas);

// 全仓唯一创建 renderer 的入口（WebGPU 双轨回填只动 rendererFactory.ts）
const renderer = createRenderer(canvas);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#14141f');

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.set(0, 2, 5);
camera.lookAt(0, 0, 0);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function tick(): void {
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
