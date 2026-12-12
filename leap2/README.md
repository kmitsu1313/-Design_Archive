# Leap 2 首页球体与实时监控

当前本地开发分支：fix/leap-sphere-live。控制范围是首页球体；双抓可直接打开高亮资料的详情，详情和分类中暂停手势。主分支与 Trae 原来的 8765 程序均未改动。

## 启动与第一次使用

1. 用 USB 3 数据线接好 Leap Motion Controller 2，安装 Ultraleap Hyperion。官方 Control Panel / Visualizer 应能识别设备。官方安装说明：https://docs.ultraleap.com/hand-tracking/desktop-setup.html
2. 双击项目里的 leap-portal-bridge/start.cmd；也可以在项目根目录运行 python leap-portal-bridge/server.py。
3. 启动器打开 http://localhost:8766/__leap/dashboard。左边是实际网站，右边显示设备采样、手骨架、抓握强度、实际输出角速度、网页心跳和错误。
4. 等待原有入场动画结束，将手放在镜头范围内，手掌保持自然张开约半秒，自动建立自然手姿零点。无需翻转手掌。
5. 如果左右或前后方向与预期相反，在球体页面右下角勾选“左右反向”或“前后反向”。直接用灵敏度滑块调整速度；不需要编辑源码。

默认使用 8766 端口，避免与 Trae 已有的 8765 程序混淆。本次请使用 8766 入口。

## 你指定的动作

| 动作 | 响应 |
| --- | --- |
| 手掌向左／右轻微倾斜 | 球体向相应方向持续转动 |
| 手掌轻微后仰／前趴 | 球体纵向转动 |
| 握拳抓一次 | 立即停止，保持握拳期间不旋转 |
| 五指重新张开 | 恢复倾斜控制 |
| 抓—松—抓，约一秒内完成 | 直接打开中央高亮资料的详情 |
| 保持长握、力度抖动、只闭合很短一下 | 不会当成双抓 |
| 手丢失、数据停止、离开首页球体 | 停止输出，不保留旧转速 |
| 关闭详情后重新张手 | 重新确认自然手姿，再控制球体 |

自然位置有约 3° 死区；在约 3–18° 小幅倾斜内平滑调速，避免原来的 10/30/70° 每秒硬跳档。超出 35° 的大倾斜会暂停并提示回正。默认速度较低，第一次确认方向后再提高灵敏度。

双抓需要两次独立、持续约 90ms 的抓握，中间至少约 75ms 的张手，第二次在约 900ms 内完成。首次进入时已经握拳不会触发详情；必须先张手校准。

进入详情后，手势暂停，不会操纵详情滚动或其他网页。关闭详情请使用原页面的关闭按钮。

## 后端观测的内容

- 设备侧：直接从 Hyperion 的 LeapC API 读取手数、帧率、掌面法线、抓握强度与手骨架。
- 网页侧：前端约每 300ms 回传页面状态、yaw/pitch、角速度、抓握阶段、帧率和错误，后端据此判断网页是否仍在运行。
- 站点侧：每 20 秒探测 GitHub Pages 的状态码和耗时。在线探测失败与本地网页运行状态分别显示。
- 右侧监控约每 400ms 更新；手势数据通过 SSE 约 60Hz 传输，在网页渲染循环里按时间积分转动。
- 原始骨架图使用官方 SDK 的追踪数据。它不是官方 Control Panel 窗口的录屏；官方窗口可同时打开核对。

优先读取本地项目的网页和资源，未检出的资料才从线上补取。本分支文件需保留原有目录结构，不能只将 server.py 单独移到其他文件夹。

## 针对 Trae 原桥接的修正

- LeapC 的正常超时码修正为 0xE2010004。
- 补齐 pack=1 的 LEAP_CONNECTION_MESSAGE.device_id，64 位结构体长度为 20 字节。
- 配置 Desktop 模式和后台帧，读取到数据后再报告连接状态。
- 无手帧立即清除输入；超过约 150ms 未收到新数据即停转。
- 控制器固定使用同一只主手，换手或重新识别时重新确认零点。
- 单次抓握、张手恢复和双抓进入详情使用独立状态判定，避免持续握拳重复触发。
- 前端直接驱动球体角速度，保留原有 ESP32 协议，避免把手部操作继续塞进旧分档转速。

运行环境：Windows、64 位 Python 3.10+、现代 Chrome / Edge；不需要 pip 包。

## 验证与后续调节

自动化检查：

    node --test tests/hand-input.test.cjs tests/tilt-control.test.cjs
    python -m unittest discover -s tests -p "test_*bridge.py" -v

浏览器检查需要 Playwright：

    node --test tests/leap-browser.test.cjs

此环境已经实连官方追踪服务并读到约 117fps 的数据；当时没有手进入画面，所以不将其视为真人抓握和倾斜的验收。最终应由使用者确认轻微倾斜的方向、暂停是否及时、双抓节奏是否舒适，再按展台位置微调。

技术依据：
https://docs.ultraleap.com/api-reference/tracking-api/
https://github.com/ultraleap/UnityPlugin/blob/main/Packages/Tracking/Core/Runtime/Plugins/LeapCSharp/LeapC.cs
