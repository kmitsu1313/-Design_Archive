const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '../library', file), 'utf8');

test('页面按注册顺序绑定，下一次绑定前逆序清理', () => {
  const context = vm.createContext({ window: { addEventListener() {} } });
  const runtime = vm.runInContext(read('stable-entry.js') + '\nlibraryRuntime', context);
  const calls = [];
  runtime.onBind(() => calls.push('base'));
  runtime.onBind(() => calls.push('folds'), () => calls.push('disconnect'));
  runtime.onBind(() => calls.push('nav'), () => calls.push('remove'));
  runtime.bindPage();
  runtime.bindPage();
  assert.deepEqual(calls, ['base', 'folds', 'nav', 'remove', 'disconnect', 'base', 'folds', 'nav']);
});

test('桌面入口只保留一份渲染、模型和详情实现', () => {
  const sources = [...read('desktop.html').matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)]
    .map(([, file]) => read(file)).join('\n');
  for (const name of ['render7', 'mesh8', 'details7']) {
    const declarations = sources.match(new RegExp('function\\s+' + name + '\\s*\\(', 'g'));
    assert.equal(declarations?.length, 1, name);
  }
  assert.doesNotMatch(sources, /\b(?:bind7|render7|mesh8|details7)\s*=(?!=)/);
});

test('首次渲染等待注册完成，重复启动不重复通知父页面', () => {
  const calls = [];
  const context = {
    window: { addEventListener() {} },
    document: { documentElement: { classList: { remove: key => calls.push(key) } } },
    render7: () => calls.push('render'),
    parent: { postMessage: message => calls.push(message.type) }
  };
  vm.runInNewContext(read('stable-entry.js'), context);
  assert.deepEqual(calls, []);
  context.window.finishArchiveBoot25();
  context.window.finishArchiveBoot25();
  assert.deepEqual(calls, ['render', 'archive-boot25', 'drc:library-ready']);
});
