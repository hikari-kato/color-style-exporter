// 使い方: npm test
//   （= node test/harness.js [before.js] [after.js]。省略時は before = コミット 81998fc の dist/code.js、after = dist/code.js）
// Figma API をモックして、同じスタイルデータから JSON / Dart を出力し、比較する。
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const TOKENS = ['primary','surface-tint','on-primary','primary-container','on-primary-container','secondary','on-secondary','secondary-container','on-secondary-container','tertiary','on-tertiary','tertiary-container','on-tertiary-container','error','on-error','error-container','on-error-container','background','on-background','surface','on-surface','surface-variant','on-surface-variant','outline','outline-variant','shadow','scrim','inverse-surface','inverse-on-surface','inverse-primary','primary-fixed','on-primary-fixed','primary-fixed-dim','on-primary-fixed-variant','secondary-fixed','on-secondary-fixed','secondary-fixed-dim','on-secondary-fixed-variant','tertiary-fixed','on-tertiary-fixed','tertiary-fixed-dim','on-tertiary-fixed-variant','surface-dim','surface-bright','surface-container-lowest','surface-container-low','surface-container','surface-container-high','surface-container-highest'];

// 疑似乱数（再現性のため固定シード）で色を作る。端の値（0, 1, x.5/255 付近）も混ぜる
function makeStyles(seed) {
  let s = seed;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const edge = [0, 1, 0.5 / 255, 254.5 / 255, 1e-7, 0.999999];
  const styles = TOKENS.map((t, i) => ({
    name: 'M3/sys/light/' + t,
    paints: [{ type: 'SOLID', visible: true, opacity: 1, blendMode: 'NORMAL',
      color: { r: i < edge.length ? edge[i] : rnd(), g: rnd(), b: rnd() } }]
  }));
  // 無関係なスタイルも混ぜる
  styles.push({ name: 'M3/surfaces/light/surface1', paints: [
    { type: 'SOLID', visible: true, opacity: 1, color: { r: 1, g: 1, b: 1 } },
    { type: 'SOLID', visible: true, opacity: 0.05, color: { r: 0.9, g: 0.4, b: 0.5 } }] });
  styles.push({ name: 'M3/ref/primary/primary40', paints: [{ type: 'SOLID', visible: true, opacity: 1, color: { r: 0.5, g: 0.2, b: 0.3 } }] });
  return styles;
}

function run(file, styles, type) {
  const code = fs.readFileSync(file, 'utf8');
  const posted = [], notified = [];
  let handler = null;
  const figma = {
    showUI() {},
    getLocalPaintStyles: () => styles,
    getLocalPaintStylesAsync: async () => styles,
    notify: (m, o) => notified.push(m),
    ui: { set onmessage(f) { handler = f; }, get onmessage() { return handler; },
      postMessage: m => posted.push(m) }
  };
  const ctx = { figma, __html__: '', console: { log() {}, error() {} }, Map, Set, Array, Math, JSON, Promise, Error };
  vm.runInNewContext(code, ctx);
  return handler({ type }).then(() => ({ posted, notified }));
}

(async () => {
  let [before, after] = process.argv.slice(2);
  if (!before) {
    const os = require('os'), path = require('path'), { execSync } = require('child_process');
    before = path.join(os.tmpdir(), 'color-style-exporter-81998fc.js');
    fs.writeFileSync(before, execSync('git show 81998fc:dist/code.js'));
  }
  after = after || 'dist/code.js';
  let jsonChecks = 0;
  for (const seed of [1, 42, 2024, 31337, 99999]) {
    const styles = makeStyles(seed);
    const b = await run(before, styles, 'generate-json');
    const a = await run(after, styles, 'generate-json');
    assert.strictEqual(a.posted[0].data, b.posted[0].data, `JSON mismatch seed=${seed}`);
    assert.strictEqual(a.posted[0].warnings.length, 0);
    assert.strictEqual(a.notified.length, 0);
    jsonChecks++;
  }
  console.log(`JSON: ${jsonChecks}/5 シードで修正前と完全一致（警告0件・通知0件）`);

  const styles = makeStyles(42);
  const b = await run(before, styles, 'generate-dart');
  const a = await run(after, styles, 'generate-dart');
    // 期待: 修正前から background/onBackground/surfaceVariant の3行を除いたものと一致
  const expected = b.posted[0].data.split('\n')
    .filter(l => !/^  (background|onBackground|surfaceVariant): /.test(l)).join('\n');
  assert.strictEqual(a.posted[0].data, expected, 'Dart の差分が想定外');
  console.log('Dart: 差分は background / onBackground / surfaceVariant の3行削除のみ');

  // 異常系
  const bad = makeStyles(7).filter(s => s.name !== 'M3/sys/light/error');
  const find = n => bad.find(s => s.name === 'M3/sys/light/' + n);
  find('primary').paints[0].opacity = 0.5;
  find('secondary').paints = [{ type: 'GRADIENT_LINEAR', visible: true, gradientStops: [] }];
  find('tertiary').paints[0].visible = false;
  find('surface').paints.push({ type: 'SOLID', visible: true, opacity: 0.05, color: { r: 1, g: 0, b: 0 } });
  find('outline').paints = [];
  find('shadow').paints[0].color = { r: 1.2, g: -0.1, b: 0.5 };
  for (const t of ['generate-json', 'generate-dart']) {
    const r = await run(after, bad, t);
    const m = r.posted[0];
    console.log(`\n[異常系 ${t}] 警告 ${m.warnings.length}件 / notify: ${r.notified[0]}`);
    m.warnings.forEach(w => console.log('  - ' + w));
    assert.strictEqual(m.warnings.length, 6);
    assert.strictEqual(r.notified.length, 1);
    if (t === 'generate-json') {
      const j = JSON.parse(m.data);
      assert.match(j.primary, /^#[0-9a-f]{6}80$/);
      assert.strictEqual(j.shadow, '#ff0080');
      console.log('  primary(50%) =', j.primary, '/ shadow(範囲外クランプ) =', j.shadow);
    } else {
      assert.ok(m.data.startsWith('// WARNING: '));
      assert.match(m.data, /  primary: Color\(0x80[0-9a-f]{6}\)/);
    }
  }
  // 例外 → UI に error を返し、ハングしない
  for (const t of ['generate-json', 'generate-dart']) {
    const code = fs.readFileSync(after, 'utf8');
    const posted = [], notified = []; let h;
    const figma = { showUI() {}, getLocalPaintStylesAsync: async () => { throw new Error('boom'); },
      notify: m => notified.push(m), ui: { set onmessage(f) { h = f; }, postMessage: m => posted.push(m) } };
    vm.runInNewContext(code, { figma, __html__: '', console: { log() {}, error() {} }, Map, Set, Array, Math, JSON, Promise, Error });
    await h({ type: t });
    assert.strictEqual(JSON.stringify(posted[0]), JSON.stringify({ type: 'error', message: 'boom' }));
    assert.strictEqual(notified.length, 1);
  }
  console.log('\n例外時: JSON/Dart とも UI に {type:"error"} を返し、figma.notify も出る（ハングしない）');
  console.log('\nALL TESTS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
