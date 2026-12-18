# EdgePi E87N OpenWrt 构建项目

基于 OpenWrt 25.12.6 和 Linux 6.12.112 的 EdgePi E87N 可复现固件构建项目。源码固定在官方 [`openwrt/openwrt` v25.12.6 标签](https://github.com/openwrt/openwrt/tree/v25.12.6)（commit `64900e756efa667774214f9c6b17c113222e01f7`）。构建时会应用 `patches/openwrt-e87n.patch` 集成补丁、安装 `board/mediatek/dts/` 中的设备树文件、合入 `NV3007` 屏幕驱动及补丁，并叠加 `board/files/` 自定义文件。

该配置面向搭载 MT7987A、1 GB 或 2 GB DDR4 内存和 8 GB eMMC 的 EdgePi E87N，集成了双 2.5 GbE 网口、双 PCIe M.2 NVMe 2230 插槽、USB 3.2 Type-A 接口、NV3007 1.65 英寸显示屏和 PWM 风扇。E87N 不含无线硬件。

## 集成内容

### 设备树（`board/mediatek/dts/`）
构建脚本会将以下 DTS 文件安装到固定的 OpenWrt 源码树中：
- `mt7987.dtsi` 和 `mt7987a.dtsi`：提供 MT7987 SoC 描述。
- `mt7987a-edgepi-e87n.dts`：描述 EdgePi E87N 板级硬件。

### 屏幕驱动与补丁（`board/mediatek/`）
- `files-6.12/drivers/staging/fbtft/fb_nv3007.c`：NV3007 帧缓冲驱动源码。
- `patches-6.12/999-fb-tft-nv3007.patch`：在 `drivers/staging/fbtft/` 的 `Kconfig` 与 `Makefile` 中注册 `CONFIG_FB_TFT_NV3007`。

### 软件包与权限（`package/`）
仓库内置以下 OpenWrt 软件包源码，并在执行 feeds 更新、配置和编译前叠加到官方 OpenWrt 源码树中：
- `luci-app-display`、`luci-app-fanctrol` 及其依赖的 `fancontrol` 守护进程。
- `homebox`（v0.1.3 内网测速工具，内置 `homebox-linux-arm64-musl` 预编译二进制及自适应 IP/端口的 LuCI 页面）。

`build-e87n.sh` 在拷贝软件包后会自动为 `fancontrol` 和 `display-control` 等脚本及二进制文件恢复 `0755` 可执行权限，避免因跨平台上传或编辑导致权限丢失。

### Feeds 与主要配置（`config/`）
- `feeds.conf.default`：`luci` 跟踪 `openwrt-25.12` 分支。
- `e87n.config`：默认启用上述集成包、`luci-theme-footstrap`、`ntfs3-mount`、`luci-app-filemanager`、`ttyd` / `luci-app-ttyd`（含简体中文语言包）、`samba4-server` / `luci-app-samba4`、`adguardhome` / `luci-app-adguardhome`，以及 USB 3.0、NVMe、PWM 风扇、背光控制、`nftables` 流卸载、MT7987 2.5G PHY 固件和 `CONFIG_CCACHE=y` 编译缓存。

### 状态页自定义文件（`board/files/`）
通过 OpenWrt 的 `files/` 覆盖目录直接打包进固件：
- `usr/share/rpcd/acl.d/luci-status-ppe.json`：授权读取 `/sys/kernel/debug/ppe0/bind` 与 `/sys/kernel/debug/ppe1/bind`。
- `www/luci-static/resources/view/status/include/35_ppe.js`：在 LuCI 状态总览页显示双 PPE 硬件卸载连接数（PPE0 / PPE1 / 总计）。

### 内核、网络与存储
构建直接使用 OpenWrt 源码树内置的 Linux 6.12 内核及补丁系列，不依赖外部特定环境的内核仓库。

- E87N 板级 DTS 描述了外置 RTL8221B-VB-CG PHY；OpenWrt 自带的 MT7987 以太网驱动提供 SoC MAC 与双 PPE v2 支持。首次启动默认开启软件及 `nftables` 硬件流卸载（`flow_offloading` / `flow_offloading_hw`）。
- 以太网 MAC 地址由 eMMC CID 确定性派生，WAN 口地址在 LAN 基础地址上递增；网口映射为 `LAN=eth0`、`WAN=eth1`，并配置对应的活动 LED。
- 已为该板型启用 OpenWrt 的 eMMC `sysupgrade` 升级路径，并内置 `sgdisk` 用于首次启动时的 GPT 分区校验与修复。

### 集成校验
编译前，`build-e87n.sh` 会对固定的 OpenWrt 源码树运行 `scripts/check-e87n-integration.py`，检查内存容量交由 bootloader 传递、eMMC 升级与 CID MAC 逻辑、USB 3.0、双 PCIe 控制器、PHY 固件与以太网驱动支持、网口/LED 映射、默认流卸载设置，以及 E87N 镜像包列表（含 GPT 修复工具）。

## 构建方法

在已安装标准 OpenWrt 编译依赖的 Linux 主机上运行：

```sh
./build-e87n.sh
```

可通过 `JOBS` 指定并发数，例如 `JOBS=8 ./build-e87n.sh`。生成的固件镜像与 manifest 清单位于 `build/openwrt/bin/targets/mediatek/filogic/`。

也可以手动触发 GitHub Actions 中的 **Build E87N firmware** 工作流。工作流已配置 `~/.openwrt-dl` 下载缓存与 `~/.ccache` 编译缓存以加速后续构建，完成后会将 `sysupgrade` 镜像、manifest 和校验和打包为 artifact 上传。刷机前请先确认设备救砖与安装流程。

## 刷机后快速检查

```sh
# 确认硬件加速（双 PPE v2）已生效
uci show firewall.@defaults[0] | grep flow_offloading
nft list flowtables
ls /sys/kernel/debug/ppe0 /sys/kernel/debug/ppe1

# 确认屏幕驱动与设备节点
lsmod | grep -i nv3007
ls -l /dev/fb0
/usr/sbin/display-control status

# 确认风扇控制服务与 cooling_device
ps | grep fancontrol
for d in /sys/class/thermal/cooling_device*; do
  echo "$d: type=$(cat $d/type) cur=$(cat $d/cur_state) max=$(cat $d/max_state)"
done
```
