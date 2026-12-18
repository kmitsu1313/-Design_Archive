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

// 只检查同一个入口实际加载的脚本。原型和正式站允许各自有同名函数。
for (const page of ['desktop.html', 'index-v2.html', 'qa-dom.html']) {
  test(page + ' 不重复声明或重新赋值历史入口函数', () => {
    const scripts = new Set([...read(page).matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)]
      .map(([, file]) => file));
    const owners = new Map();
    for (const file of scripts) {
      const source = read(file);
      new vm.Script(source, { filename: file });
      for (const [, name] of source.matchAll(/^(?:async\s+)?function\s+(\w+)\s*\(/gm)) {
        assert.ok(!owners.has(name), name + ' 同时出现在 ' + owners.get(name) + ' 和 ' + file);
        owners.set(name, file);
      }
    }
    const names = [...owners.keys(), 'bind7', 'pickBook7', 'header7', 'center7', 'render'];
    // 排除拖动、缩放等同名局部状态赋值，只匹配历史脚本使用的函数覆盖写法。
    const overwrite = new RegExp('(?:^|[;{}])\\s*(?:window\\.)?(' + names.join('|') +
      ')\\s*=\\s*(?:async\\s*)?(?:function\\b|(?:\\w+|\\([^)]*\\))\\s*=>)', 'm');
    for (const file of scripts) {
      const match = read(file).match(overwrite);
      assert.ok(!match, file + ' 覆盖了 ' + match?.[1]);
    }
    if (page === 'desktop.html') {
      for (const name of ['render7', 'mesh8', 'details7', 'library7', 'setOrbit8', 'home7', 'changeRoute']) {
        assert.ok(owners.has(name), '缺少 ' + name);
      }
    }
  });
}

test('站点入口、图像叙事和原型使用可访问的本地脚本及样式', () => {
  for (const page of ['../index.html', '../sphere/index.html', 'desktop.html', 'index.html',
    'index-v2.html', 'qa-dom.html', 'hongqi.html', 'hongqi-revised/index.html',
    'wendao/index.html', 'minsheng/index.html']) {
    for (const [, url] of read(page).matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"?#]+\.(?:js|css))(?=["?#])/gi)) {
      if (/^(?:https?:)?\/\//.test(url)) continue;
      const file = path.resolve(__dirname, '../library', path.dirname(page), url);
      assert.ok(fs.existsSync(file), page + ' 缺少 ' + url);
      assert.doesNotMatch(path.basename(file), /(?:-[rv]\d+|-\d{8})\.(?:js|css)$/i);
    }
  }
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
