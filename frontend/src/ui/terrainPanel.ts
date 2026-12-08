import type { PresetDocument } from '../config/terrainClient.js';
import { escapeHtml } from './escape.js';

export interface TerrainPanelHooks {
  /**
   * 任一交互（改种子 / 切预设 / 点「重新生成」）都汇入此处。
   * 只负责上报意图：300ms 防抖 + AbortController + 世代丢弃归调用方编排层。
   */
  onRequest(seed: number, presetId: string): void;
}

export interface TerrainPanel {
  /** 状态行文案（escapeHtml 转义内插）；isError=true 加错误配色。 */
  setStatus(message: string, isError?: boolean): void;
  /** 当前种子输入值（number input 的 valueAsNumber，空/非法时为 NaN，由调用方判定）。 */
  getSeed(): number;
  /** 当前选中预设 id。 */
  getPresetId(): string;
}

/**
 * 右侧地形参数面板：种子 number input + 三预设下拉 + 重新生成按钮 + 状态行。
 * 静态骨架一次构建（innerHTML + escapeHtml 转义内插预设文案），事件各自直挂——
 * 元素集合固定、无整体重绘需求，与案例一「store 变化整体重绘 + 委托」的形状不同。
 * 预设文案是服务端 payload：内插前一律 escapeHtml（escape.ts 统一防线）。
 */
export function createTerrainPanel(
  root: HTMLElement,
  presets: PresetDocument[],
  hooks: TerrainPanelHooks,
): TerrainPanel {
  const firstPreset = presets[0];
  if (firstPreset === undefined) {
    throw new Error('面板构建失败：预设表为空');
  }

  const optionsHtml = presets
    .map(
      (preset) =>
        `<option value="${escapeHtml(preset.id)}">${escapeHtml(preset.label)}</option>`,
    )
    .join('');

  // data-fn 锚（seed-input / preset-select / regenerate / terrain-status）是面板
  // 交互契约，勿改字符串。
  root.innerHTML = `
    <section class="panel-group">
      <h3 class="panel-group-title">地形参数</h3>
      <label class="panel-field">种子
        <input class="panel-seed" data-fn="seed-input" type="number" min="1" step="1" />
      </label>
      <label class="panel-field">预设
        <select class="panel-preset" data-fn="preset-select">${optionsHtml}</select>
      </label>
      <button type="button" class="panel-regenerate" data-fn="regenerate">重新生成</button>
    </section>
    <p class="panel-status" data-fn="terrain-status"></p>`;

  const seedInput = root.querySelector<HTMLInputElement>('[data-fn="seed-input"]');
  const presetSelect = root.querySelector<HTMLSelectElement>('[data-fn="preset-select"]');
  const regenerateButton = root.querySelector<HTMLButtonElement>('[data-fn="regenerate"]');
  const statusLine = root.querySelector<HTMLParagraphElement>('[data-fn="terrain-status"]');
  if (
    seedInput === null ||
    presetSelect === null ||
    regenerateButton === null ||
    statusLine === null
  ) {
    throw new Error('面板构建失败：骨架元素缺失');
  }
  // 起别名钉死非空型供闭包使用（同 main.ts 的 #app 判空手法，不用非空断言）
  const seedField: HTMLInputElement = seedInput;
  const presetField: HTMLSelectElement = presetSelect;
  const statusField: HTMLParagraphElement = statusLine;

  // 首个预设的默认种子作初始值（真值来自 fetchPresets payload，不落本地硬编码副本）
  seedField.value = String(firstPreset.params.seedDefault);

  function getPresetId(): string {
    return presetField.value;
  }

  function emitRequest(): void {
    hooks.onRequest(seedField.valueAsNumber, getPresetId());
  }

  seedField.addEventListener('input', emitRequest);

  presetField.addEventListener('change', () => {
    // 切预设：种子重置为该预设默认种子（params.seedDefault 真值），随后一并重生成
    const preset = presets.find((candidate) => candidate.id === getPresetId());
    if (preset !== undefined) {
      seedField.value = String(preset.params.seedDefault);
    }
    emitRequest();
  });

  regenerateButton.addEventListener('click', emitRequest);

  return {
    setStatus(message: string, isError: boolean = false): void {
      // 服务端错误消息可能带任意文本：innerHTML 内插前统一转义
      statusField.innerHTML = escapeHtml(message);
      statusField.classList.toggle('is-error', isError);
    },
    getSeed(): number {
      return seedField.valueAsNumber;
    },
    getPresetId,
  };
}
