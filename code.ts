// Color Style Exporter
// Figma の M3/sys/light/ カラースタイルを JSON または Flutter (Dart) の ColorScheme として書き出す。

const STYLE_PREFIX = 'M3/sys/light/';

// 共通の対応表（JSON の出力順）
//   token: Figma スタイル名（STYLE_PREFIX より後ろ）
//   json : JSON のキー名
//   dart : Flutter ColorScheme のプロパティ名（null は Dart に出力しない）
interface ColorToken {
  token: string;
  json: string;
  dart: string | null;
}

const COLOR_TOKENS: ColorToken[] = [
  { token: 'primary', json: 'primary', dart: 'primary' },
  { token: 'surface-tint', json: 'surfaceTint', dart: 'surfaceTint' },
  { token: 'on-primary', json: 'onPrimary', dart: 'onPrimary' },
  { token: 'primary-container', json: 'primaryContainer', dart: 'primaryContainer' },
  { token: 'on-primary-container', json: 'onPrimaryContainer', dart: 'onPrimaryContainer' },
  { token: 'secondary', json: 'secondary', dart: 'secondary' },
  { token: 'on-secondary', json: 'onSecondary', dart: 'onSecondary' },
  { token: 'secondary-container', json: 'secondaryContainer', dart: 'secondaryContainer' },
  { token: 'on-secondary-container', json: 'onSecondaryContainer', dart: 'onSecondaryContainer' },
  { token: 'tertiary', json: 'tertiary', dart: 'tertiary' },
  { token: 'on-tertiary', json: 'onTertiary', dart: 'onTertiary' },
  { token: 'tertiary-container', json: 'tertiaryContainer', dart: 'tertiaryContainer' },
  { token: 'on-tertiary-container', json: 'onTertiaryContainer', dart: 'onTertiaryContainer' },
  { token: 'error', json: 'error', dart: 'error' },
  { token: 'on-error', json: 'onError', dart: 'onError' },
  { token: 'error-container', json: 'errorContainer', dart: 'errorContainer' },
  { token: 'on-error-container', json: 'onErrorContainer', dart: 'onErrorContainer' },
  // background / onBackground / surfaceVariant は Flutter 3.18 以降で非推奨のため Dart には出さない
  // （Flutter 側では surface / onSurface / surfaceContainerHighest を使う）
  { token: 'background', json: 'background', dart: null },
  { token: 'on-background', json: 'onBackground', dart: null },
  { token: 'surface', json: 'surface', dart: 'surface' },
  { token: 'on-surface', json: 'onSurface', dart: 'onSurface' },
  { token: 'surface-variant', json: 'surfaceVariant', dart: null },
  { token: 'on-surface-variant', json: 'onSurfaceVariant', dart: 'onSurfaceVariant' },
  { token: 'outline', json: 'outline', dart: 'outline' },
  { token: 'outline-variant', json: 'outlineVariant', dart: 'outlineVariant' },
  { token: 'shadow', json: 'shadow', dart: 'shadow' },
  { token: 'scrim', json: 'scrim', dart: 'scrim' },
  { token: 'inverse-surface', json: 'inverseSurface', dart: 'inverseSurface' },
  { token: 'inverse-on-surface', json: 'inverseOnSurface', dart: 'onInverseSurface' },
  { token: 'inverse-primary', json: 'inversePrimary', dart: 'inversePrimary' },
  { token: 'primary-fixed', json: 'primaryFixed', dart: 'primaryFixed' },
  { token: 'on-primary-fixed', json: 'onPrimaryFixed', dart: 'onPrimaryFixed' },
  { token: 'primary-fixed-dim', json: 'primaryFixedDim', dart: 'primaryFixedDim' },
  { token: 'on-primary-fixed-variant', json: 'onPrimaryFixedVariant', dart: 'onPrimaryFixedVariant' },
  { token: 'secondary-fixed', json: 'secondaryFixed', dart: 'secondaryFixed' },
  { token: 'on-secondary-fixed', json: 'onSecondaryFixed', dart: 'onSecondaryFixed' },
  { token: 'secondary-fixed-dim', json: 'secondaryFixedDim', dart: 'secondaryFixedDim' },
  { token: 'on-secondary-fixed-variant', json: 'onSecondaryFixedVariant', dart: 'onSecondaryFixedVariant' },
  { token: 'tertiary-fixed', json: 'tertiaryFixed', dart: 'tertiaryFixed' },
  { token: 'on-tertiary-fixed', json: 'onTertiaryFixed', dart: 'onTertiaryFixed' },
  { token: 'tertiary-fixed-dim', json: 'tertiaryFixedDim', dart: 'tertiaryFixedDim' },
  { token: 'on-tertiary-fixed-variant', json: 'onTertiaryFixedVariant', dart: 'onTertiaryFixedVariant' },
  { token: 'surface-dim', json: 'surfaceDim', dart: 'surfaceDim' },
  { token: 'surface-bright', json: 'surfaceBright', dart: 'surfaceBright' },
  { token: 'surface-container-lowest', json: 'surfaceContainerLowest', dart: 'surfaceContainerLowest' },
  { token: 'surface-container-low', json: 'surfaceContainerLow', dart: 'surfaceContainerLow' },
  { token: 'surface-container', json: 'surfaceContainer', dart: 'surfaceContainer' },
  { token: 'surface-container-high', json: 'surfaceContainerHigh', dart: 'surfaceContainerHigh' },
  { token: 'surface-container-highest', json: 'surfaceContainerHighest', dart: 'surfaceContainerHighest' }
];

// Dart の ColorScheme では surfaceTint を inversePrimary の直後に置く（従来の出力順を維持）
const DART_TOKEN_ORDER: ColorToken[] = (() => {
  const list = COLOR_TOKENS.filter(t => t.dart !== null && t.token !== 'surface-tint');
  const tint = COLOR_TOKENS.find(t => t.token === 'surface-tint') as ColorToken;
  const idx = list.findIndex(t => t.token === 'inverse-primary');
  list.splice(idx + 1, 0, tint);
  return list;
})();

interface ResolvedColor {
  r: number;
  g: number;
  b: number;
  a: number; // 0〜1
  found: boolean;
}

// 0〜1 の値を 2桁の16進数に（0〜255 にクランプ）
function toHex2(n: number): string {
  const v = Math.min(255, Math.max(0, Math.round(n * 255)));
  const hex = v.toString(16);
  return hex.length === 1 ? '0' + hex : hex;
}

// JSON 用: #rrggbb（半透明のときだけ #rrggbbaa）
function toJsonHex(c: ResolvedColor): string {
  const base = '#' + toHex2(c.r) + toHex2(c.g) + toHex2(c.b);
  return c.a < 1 ? base + toHex2(c.a) : base;
}

// Dart 用: 0xAARRGGBB
function toDartHex(c: ResolvedColor): string {
  const alpha = c.a < 1 ? toHex2(c.a).toUpperCase() : 'FF';
  return `0x${alpha}${toHex2(c.r)}${toHex2(c.g)}${toHex2(c.b)}`;
}

// スタイルから色を取り出す。問題があれば warnings に追加する（黙って黒を出さない）
function resolveColor(byName: Map<string, PaintStyle>, token: string, warnings: string[]): ResolvedColor {
  const name = STYLE_PREFIX + token;
  const style = byName.get(name);
  const fallback: ResolvedColor = { r: 0, g: 0, b: 0, a: 1, found: false };

  if (!style) {
    warnings.push(`見つかりません: ${name}（黒で出力）`);
    return fallback;
  }
  const paints = style.paints;
  if (!paints || paints.length === 0) {
    warnings.push(`塗りがありません: ${name}（黒で出力）`);
    return fallback;
  }
  const paint = paints[0];
  if (paint.type !== 'SOLID') {
    warnings.push(`単色ではありません（${paint.type}）: ${name}（黒で出力）`);
    return fallback;
  }
  if (paints.length > 1) {
    warnings.push(`塗りが${paints.length}枚あります: ${name}（1枚目の色だけを出力）`);
  }
  if (paint.visible === false) {
    warnings.push(`塗りが非表示です: ${name}`);
  }
  const solid = paint as SolidPaint;
  const a = solid.opacity === undefined ? 1 : solid.opacity;
  if (a < 1) {
    warnings.push(`半透明です（${Math.round(a * 100)}%）: ${name}（アルファ付きで出力）`);
  }
  return { r: solid.color.r, g: solid.color.g, b: solid.color.b, a, found: true };
}

function generateJson(byName: Map<string, PaintStyle>, warnings: string[]): string {
  const colorScheme: { [key: string]: string } = { brightness: 'light' };
  for (const t of COLOR_TOKENS) {
    colorScheme[t.json] = toJsonHex(resolveColor(byName, t.token, warnings));
  }
  return JSON.stringify(colorScheme, null, 2);
}

function generateDart(byName: Map<string, PaintStyle>, warnings: string[]): string {
  const lines = DART_TOKEN_ORDER.map(t => {
    const color = toDartHex(resolveColor(byName, t.token, warnings));
    return `  ${t.dart}: Color(${color})`;
  });

  let dartCode = '';
  if (warnings.length > 0) {
    dartCode += warnings.map(w => `// WARNING: ${w}`).join('\n') + '\n';
  }
  dartCode += `import 'package:flutter/material.dart';\n\n`;
  dartCode += `const lightColorScheme = ColorScheme(\n`;
  dartCode += `  brightness: Brightness.light,\n`;
  dartCode += lines.join(',\n') + '\n';
  dartCode += `);\n`;
  return dartCode;
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return typeof e === 'string' ? e : '不明なエラーが発生しました';
}

figma.showUI(__html__, { width: 500, height: 600 });

figma.ui.onmessage = async (msg: { type?: string }) => {
  const kind = msg && msg.type === 'generate-dart' ? 'Dart' : 'JSON';
  try {
    if (!msg || (msg.type !== 'generate-json' && msg.type !== 'generate-dart')) {
      throw new Error(`不明なメッセージです: ${msg && msg.type}`);
    }
    const styles = await figma.getLocalPaintStylesAsync();
    const byName = new Map(styles.map(s => [s.name, s] as [string, PaintStyle]));
    const warnings: string[] = [];
    const data = msg.type === 'generate-json'
      ? generateJson(byName, warnings)
      : generateDart(byName, warnings);

    // 同じスタイルの警告が重複しないように
    const uniqueWarnings = Array.from(new Set(warnings));
    figma.ui.postMessage({ type: 'response', data, warnings: uniqueWarnings });
    if (uniqueWarnings.length > 0) {
      figma.notify(`${kind}を出力しました（警告 ${uniqueWarnings.length}件。内容はプラグイン画面を確認してください）`, { error: true });
    }
  } catch (e) {
    const message = errorMessage(e);
    console.error(`Error generating ${kind}:`, e);
    figma.ui.postMessage({ type: 'error', message });
    figma.notify(`${kind}の出力に失敗しました: ${message}`, { error: true });
  }
};
