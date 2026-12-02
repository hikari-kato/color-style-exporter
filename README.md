# color-style-exporter
BCアプリ用に、Figma のカラースタイルを JSON または Flutter（Dart）のコードとして書き出すプラグイン。

## 前提
- Figma ファイルに `M3/sys/light/〜` の名前のカラースタイル（ローカルスタイル）があること
  - Material Theme Builder などで作ったテーマに、color-style-updater で調整をかけたあとに使う想定
- 開発する場合は Node.js 18 以上
- 書き出した Dart コードは **Flutter 3.22 以上** が必要（`surfaceContainer*` や `primaryFixed` などのプロパティを使うため）

## セットアップとビルド
```
npm install
npm run build   # TypeScript をコンパイルして dist/code.js を作る
npm run watch   # 開発時の自動コンパイル
npm test        # ビルドして、モックデータで出力をテストする
```
`dist/code.js` は Figma が直接読むので、code.ts を直したら必ずビルドして一緒にコミットする。

## Figma への読み込み
1. Figma デスクトップアプリで「プラグイン → 開発 → マニフェストからプラグインをインポート」を選ぶ
2. このフォルダの `manifest.json` を選ぶ
3. 同じ id（`color-style-exporter`）のプラグインを別のフォルダから読み込んでいる場合は、先にそちらを削除する

## 使い方
1. 書き出したいファイルでプラグインを起動する
2. 「JSONコードを出力」か「Dartコードを出力」を押す
3. 「クリップボードにコピー」でコピーして、エンジニアに渡す

スタイルが見つからない、単色でない、塗りが複数枚ある、非表示、半透明のときは、画面の下と Figma の通知に警告が出る。
- 見つからない／単色でない／塗りがないスタイルは黒（`#000000`）で出力されるので、警告が出たら Figma 側を直してから書き出し直す
- 塗りが複数枚あるときは1枚目の色を出力する
- 半透明のときはアルファ付き（JSON は `#rrggbbaa`、Dart は `0xAARRGGBB`）で出力する
- Dart では警告がコードの先頭に `// WARNING:` コメントとしても入る

## 出力形式
### JSON
`brightness` と、M3 のカラーロール49個をフラットに並べた形式（light のみ）。
```json
{
  "brightness": "light",
  "primary": "#a03f55",
  "surfaceTint": "#a03f55",
  "onPrimary": "#ffffff",
  ...
}
```

### Dart（Flutter）
`ColorScheme` の定数として出力する（light のみ）。
```dart
import 'package:flutter/material.dart';

const lightColorScheme = ColorScheme(
  brightness: Brightness.light,
  primary: Color(0xFFa03f55),
  onPrimary: Color(0xFFffffff),
  ...
);
```
Flutter 3.18 以降で非推奨になった `background`・`onBackground`・`surfaceVariant` は出力しない。Flutter 側では次のように置き換える。

| 非推奨 | 代わりに使うもの |
|---|---|
| `background` | `surface` |
| `onBackground` | `onSurface` |
| `surfaceVariant` | `surfaceContainerHighest` |

JSON には互換性のため、この3つも引き続き含まれる。

## 書き出すスタイルの対応表
`code.ts` の `COLOR_TOKENS` に、Figma のスタイル名・JSON のキー・Dart のプロパティ名を1か所にまとめている。スタイルを追加するときはここに1行足す。

## 制限
- light テーマのみ対応（`M3/sys/dark/` は書き出さない）
