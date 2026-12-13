# Android 触屏验收

这些测试在独立 Android 模拟器里启动已经安装的《逆潮行动》。测试通过系统的触摸事件执行点击、拖动和三指组合，通过 Android 返回键检查菜单栈。探针读取界面和本地保存结果进行断言，不向游戏注入模拟状态。测试会修改该模拟器的游戏偏好和触屏布局，完整撤离会计入战绩。

## 准备

从项目根目录执行。建议使用 JDK 21、Android SDK Platform 35、Build Tools 35.0.0，并将 adb 加入 PATH。使用 `adb devices` 确认专用测试模拟器的编号。

```powershell
$env:ANDROID_SERIAL = 'emulator-5554'
npm ci
npm run verify
npm run android
& .\tools\check-release.ps1
adb -s $env:ANDROID_SERIAL install -r releases\Breaktide-0.4.0.apk
& .\tools\test-android.ps1 -Mode profile
```

首次构建会在本机生成测试签名。系统要求探针和目标 APK 使用同一把签名密钥。使用源码自行验收时，请在同一目录中构建游戏和探针。公开发布的 APK 可直接游玩，不需要探针。不同签名的安装包无法互相覆盖，请使用独立空白模拟器，保留原有设备上的游戏数据。

## 验收顺序

以下操作以默认按键和初始干员潜锋为基准。先运行 `profile` 构建并安装探针，然后可以加 `-ReuseProbe`。修改探针后需重新构建。

```powershell
foreach ($mode in 'layout','restore','touch','controls','extract') {
    & .\tools\test-android.ps1 -Mode $mode -ReuseProbe
}
```

| 模式 | 检查内容 |
| --- | --- |
| profile | 读取本地进度摘要、横屏尺寸和安装版本。同签名升级前后可比较日志中的 progressSha256 |
| layout | 拖动右侧脉冲键，调整大小与透明度，保存 |
| restore | 在下一次启动验证保存结果，局内通过 Android 返回键进入暂停页面，恢复默认并继续行动 |
| touch | 同时移动、聚焦和拖动发射，按顺序抬指和中断触摸，检查是否卡键，暂停后恢复 |
| controls | 检查默认键中心是否可触及，测姿态、标记、地图、长按充能、设备、物资、背包、切换与战术道具 |
| extract | 用摇杆移动，回收货箱，地图导航，与两名 AI 队友完成撤离 |
| action | 分区攻防短时帧率采样，可用 `-Scale 8`、`16` 或 `32` |
| match | 等待一场分区攻防自然结束，检查重新整备与结算 |

日志和截图保存在 `output/android04/`。其中 `layout` 和 `restore` 是连续的两个独立进程，需按顺序执行。模拟器帧率受到宿主显卡、虚拟化驱动和屏幕录制影响，请另行用目标手机确认。
