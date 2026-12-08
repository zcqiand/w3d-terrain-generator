/** HTML 转义：面板状态行内插预设 / 错误消息文本前的统一防线（案例一同款单一实现）。 */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
