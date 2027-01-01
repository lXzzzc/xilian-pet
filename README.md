# 昔涟 · 任务栏桌宠

<p align="center"><img src="source/昔涟-Q版原图.png" width="192" alt="坐在任务栏上的 Q 版昔涟"></p>

一只坐在 Windows 任务栏上的 Q 版昔涟。她会晃脚、眨眼、打哈欠，困了还会睡着。点一下就能叫醒她。

## [下载 Windows x64 便携版 ZIP](https://github.com/lXzzzc/xilian-pet/releases/latest/download/xilian-pet-Windows-x64.zip)

[所有版本与校验值](https://github.com/lXzzzc/xilian-pet/releases) · 默认大小 192 px · 本地运行 · 无声

1. 点击上方链接下载，右键 ZIP 选择「全部解压」。
2. 进入「昔涟任务栏桌宠」文件夹，双击 `XilianSeat.exe`。请保留整个文件夹。需要桌面图标时，可给这个程序创建快捷方式。
3. 右键昔涟或系统托盘图标，打开「全部动作」或播放「特别彩蛋 · 流光一箭」。

从旧版升级时，请先退出桌宠，将新版完整解压到新文件夹，避免混入旧动作。便携版无需安装 Node.js。GitHub 的 **Code → Download ZIP** 提供开发源码。

## 和昔涟互动

| 操作 | 效果 |
| --- | --- |
| 点击头部或身体 | 点头部触发偷笑或眨眼，点身体触发挥手或打气，睡着时点击唤醒 |
| 按住并拖动 | 调整位置，拖到任务栏附近会自动吸附 |
| 右键 → 全部动作 | 点播 17 个 1080 × 1080 日常动作 |
| 右键 → 特别彩蛋 · 流光一箭 | 播放 15.2 秒宽屏动画，结束后回到原位 |
| 右键 → 自主活动、暂停播放、显示大小 | 调整活动、暂停或继续，选择 192 至 432 px 的五档尺寸 |
| 单击托盘图标 | 隐藏或显示桌宠，也可右键选择「坐回任务栏」找回昔涟 |

「开机自启动」默认关闭。勾选后将在当前用户登录 Windows 时启动。移动或删除文件夹前先取消勾选。位置和显示偏好保存在 `%APPDATA%\Xilian-Sitting\window.json`。

## 制作方法与致谢

**本项目的桌宠制作方法参考了 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)。** 感谢原项目分享透明动画桌宠的制作思路。

当前版本仅使用两批提供的 17 段日常视频和 1 段流光一箭视频。以 Q 版坐姿为基准，统一姿态和播放节奏，去除背景并修整发丝与袜尖边缘，导出带透明通道的无声 WebM。桌宠通过 Electron 透明窗口播放本地素材，使用两个视频元素轮换预载，根据透明度判断鼠标是否点中角色。彩蛋播放期间临时扩展窗口，结束后还原位置。

本项目是《崩坏：星穹铁道》昔涟的非官方同人桌宠。角色及相关原作权益归各自权利人所有。

## 从源码运行

在 Windows x64 环境安装 Node.js 和 npm，下载完整仓库后在项目目录执行以下命令。

```powershell
npm install
npm test
npm start
```

执行 `npm run build` 会将程序和素材复制到 `dist/昔涟任务栏桌宠/`。构建后可运行 `XilianSeat.exe --verify` 测试播放和交互，结果位于 `%APPDATA%\Xilian-Sitting-QA\qa.json`。

- `assets/actions.json` 记录动作清单，`assets/*.webm` 为播放素材。
- `main.cjs` 管理窗口、托盘、菜单和自启动，`logic.cjs` 负责动作调度与位置计算。
- `stage.js` 处理播放、预载和鼠标命中检测，`preload.cjs` 提供窗口通信接口。
