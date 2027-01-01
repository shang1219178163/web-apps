import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/name_picker/js/core.js', import.meta.url), 'utf8');

function createPicker() {
  const window = { NamePicker: {} };
  runInNewContext(source, { window });
  const values = new Map();
  const options = {
    storage: {
      getJSON: (key, fallback) => values.get(key) ?? fallback,
      setJSON: (key, value) => values.set(key, value)
    },
    raf: () => 1,
    caf: () => {},
    randomIndex: () => 0,
    getPickCount: () => options.count,
    count: 2
  };
  const core = window.NamePicker.createCore(options);
  core.importNames(['小王', '小李', '小张', '小陈']);
  return { core, options, values };
}

test('连续批量点名直到名单用完，结果不重复且完整保存', () => {
  const { core, values } = createPicker();
  const batches = [];
  core.subscribe(event => {
    if (event.change?.batch) batches.push(...event.change.batch);
  });
  for (let i = 0; i < 2; i++) {
    core.startRoll();
    core.stopRoll();
  }
  assert.equal(new Set(batches).size, 4);
  assert.deepEqual([...core.getSnapshot().latest], batches.slice(-2));
  assert.deepEqual([...values.get('picker.picked')], batches);
  core.startRoll();
  assert.equal(core.getSnapshot().rolling, false);
});

test('取消点名不消耗名额，非法或超额人数不能开始', () => {
  const { core, options } = createPicker();
  core.startRoll();
  core.cancelRoll();
  assert.equal(core.getSnapshot().counts.remaining, 4);
  for (const count of [0, -1, 1.5, NaN, 5]) {
    options.count = count;
    core.startRoll();
    assert.equal(core.getSnapshot().rolling, false);
  }
  options.count = 1;
  core.startRoll();
  core.stopRoll();
  assert.equal(core.getSnapshot().counts.remaining, 3);
  options.count = 4;
  core.startRoll();
  assert.equal(core.getSnapshot().rolling, false);
});

test('高亮范围只覆盖最近完成的一批，取消不改变范围，重置清空', () => {
  const { core, options, values } = createPicker();
  core.startRoll();
  core.stopRoll();
  assert.equal(values.get('picker.batchSize'), 2);
  options.count = 1;
  core.startRoll();
  core.cancelRoll();
  assert.equal(core.getSnapshot().batchStart, 0);
  core.startRoll();
  core.stopRoll();
  assert.equal(core.getSnapshot().batchStart, 2);
  assert.equal(values.get('picker.batchSize'), 1);
  core.resetRecords();
  assert.equal(values.get('picker.batchSize'), 0);
});
