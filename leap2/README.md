# Leap Motion Controller 2 球形馆藏交互

本分支 `exhibit-leap2` 从主分支提交 `05d610cd98164682930a15197fbff40e69bf2056` 开始开发。第一阶段接管球形馆藏、分类浏览和资料预览，随后再扩展到整站。保留鼠标、触摸和原有 ESP32 输入。

## 第一次使用

1. 在展览电脑安装 [Ultraleap Hyperion](https://www.ultraleap.com/downloads/leap-motion-controller-2/)。用 USB 3 数据线连接 Leap Motion Controller 2，在官方 Control Panel / Visualizer 里确认能看到手部追踪。
2. 设备放在屏幕前，黑色亮面朝上、线缆朝远离使用者的方向。初次调试把手放在设备上方约 20–40 cm；根据实际屏幕和展台再调位置。[官方桌面摆放说明](https://docs.ultraleap.com/hand-tracking/desktop-setup.html)。
3. 电脑需要 **Windows、64 位 Python 3.10 或以上版本**。网页本身不需要 npm、Unity 或 TouchDesigner。
4. 双击本目录的 `start.cmd`。启动器同时提供本地网页和手部数据桥接，自动打开 `http://127.0.0.1:8080/`。使用 Chrome 或 Edge，点击右下角的“连接手势”。保持启动窗口运行。
5. 等待原有入场动画结束，张开手掌约 0.2 秒，开始操作。第一次出现时保持捏合或握拳不会触发选择，必须先张手。

手势数据只经过本机的 Hyperion、LeapC 和浏览器。服务器仅绑定 `127.0.0.1`。本版本不需要付费 API、云端识别服务或额外 Python 包。

如果启动器找不到 LeapC.dll，可在项目根目录运行：

```powershell
python leap2/server.py --dll "C:\Program Files\Ultraleap\LeapSDK\lib\x64\LeapC.dll"
```

请将路径换成电脑上实际安装的 **64 位 LeapC.dll**，不要从其他下载站寻找 DLL。若提示端口占用，先关闭此前启动的本项目服务或另一个使用 6437 端口的桥接程序。

## 第一阶段的操作

| 动作 | 球体 | 分类 | 资料详情 |
| --- | --- | --- | --- |
| 张开一只手，左右、上下平移 | 左右、上下旋转，可连续转动整圈 | 平移浏览资料 | 在可滚动内容内平移 |
| 停止移动 | 停止拨动，目标保持高亮 | 目标保持高亮 | 停止滚动 |
| 双手张开并拉开 / 靠拢 | 放大 / 缩小，有限幅 | 暂不使用 | 暂不使用 |
| 拇指、食指捏合约 0.12 秒 | 进入中央目标所属分类 | 打开中央目标详情 | 暂不使用 |
| 握拳约 0.45 秒 | 保持当前球体 | 返回球体 | 返回分类 |
| 手离开识别区 | 短暂惯性后恢复待机 | 暂停手势 | 暂停手势 |

中央圆点表示瞄准方向，带描边的资料是将被选中的目标。选择带有距离迟滞和短暂停留要求；必须松开手势才能再次确认或返回。缩放时只处理双手距离，避免球体同时乱转。控制面板可以调整灵敏度或复位球体。

设备断开、追踪帧中断、切换手、打开搜索、切换到其他页面和重新连接时，输入基准及手势状态都会清理；过渡动画中不处理确认。重新识别后先张手，再继续操作。

## 没有设备时检查效果

```powershell
python leap2/server.py --simulate
```

打开网页后点“模拟体验”。在控制面板的小区域移动鼠标模拟手掌，点“捏合选取”“握拳返回”模拟动作，使用加减按钮检查缩放。界面始终标明模拟状态；这不代表设备已经连接或完成真机验收。

## 改动范围与后续接法

| 文件 | 作用 |
| --- | --- |
| `sphere/experience.js` | 增加 `window.DRCSphere` 输入接口、缩放和手势聚焦；保留原有渲染与输入 |
| `sphere/index.html` | 加载三个手势文件 |
| `sphere/hand-input.js` | 独立识别层：校验数据、稳定主手、平滑、增量、防误触、输出动作意图 |
| `sphere/hand.js` | 数据连接、自动重连、球体动作适配、聚焦、操作提示与明确标注的模拟模式 |
| `sphere/hand.css` | 控制面板、中央标记、选中描边与确认反馈 |
| `leap2/server.py` | 从已安装的 LeapC 读取数据，向网页输出手掌坐标、捏合和抓握数据；本地静态服务器 |

第二阶段再接入 `library/` 以及网站其他页面：保留 `hand-input.js`，为活动页面实现点击目标、滚动容器、返回、拖动等动作适配，并通过外层 portal 管理 iframe 之间的输入归属。本阶段没有改动 `library/`、手机端或硬件固件，也没有实现通用桌面鼠标控制。

`drc:hand-action` 事件包含动作类型和来源，便于后续调试与扩展。不要简单向整站派发合成滚轮事件：浏览器不会因为收到合成 wheel 自动滚动，实际应操作正确的滚动容器。

## 技术依据与验证

- [Ultraleap LeapC API](https://docs.ultraleap.com/api-reference/tracking-api/)：原生追踪服务、消息与数据结构。
- [官方 Unity LeapC 绑定](https://github.com/ultraleap/UnityPlugin/blob/main/Packages/Tracking/Core/Runtime/Plugins/LeapCSharp/LeapC.cs)：核对 Windows 64 位下的 pack=1 ABI、字段布局、事件和函数声明。本目录桥接代码未打包或重新分发官方运行库。
- [官方浏览器桥接项目](https://github.com/ultraleap/UltraleapTrackingWebSocket)：现有 LeapJS 协议的参考。本项目使用所需的手部字段；不提供完整 LeapJS 协议、旧版内置手势或 VR 支持。

不依赖额外包的测试：

```powershell
node --test tests/hand-input.test.cjs
python -m unittest discover -s tests -p test_leap_bridge.py -v
```

可选浏览器检查需要另外安装 Playwright。使用本地文件响应和模拟 WebSocket，在浏览器里验证真实页面，不需要设备：

```powershell
node --test tests/leap-browser.test.cjs
```

自动化检查不能替代真机测试。接上设备后仍须检查双手识别、坐标方向、不同站位的灵敏度、误触和长时间运行，并按实际展台调整参数。
