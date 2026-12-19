# This is free software, licensed under the GNU General Public License v3.

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-Traffic-Offloading
PKG_VERSION:=26.12.1
PKG_RELEASE:=1
PKG_PO_VERSION:=$(PKG_VERSION)

PKG_CONFIG_DEPENDS:= \
	CONFIG_PACKAGE_$(PKG_NAME)_INCLUDE_Haproxy

LUCI_TITLE:=LuCI support for Traffic Offloading (OpenWrt 25.12 Slim: Xray-only aarch64, TProxy, zh_Hans)
# Bundled aarch64 xray binary; let buildroot assign target arch
LUCI_DEPENDS:=+coreutils +coreutils-base64 +coreutils-nohup +coreutils-timeout +curl \
	+ip-full +libuci-lua +lua +luci-compat +luci-lib-jsonc +resolveip +tcping \
	+geoview +unzip \
	+dnsmasq-full +dnsmasq_full_nftset \
	+nftables +kmod-nft-socket +kmod-nft-tproxy +kmod-nft-nat

define Package/$(PKG_NAME)/config
menu "Configuration"
	depends on PACKAGE_$(PKG_NAME)

config PACKAGE_$(PKG_NAME)_INCLUDE_Haproxy
	bool "Include Haproxy"
	select PACKAGE_haproxy
	default y if aarch64||arm||i386||x86_64

endmenu
endef

define Package/$(PKG_NAME)/conffiles
/etc/config/traffic_offloading
/usr/share/traffic_offloading/direct_ip
/usr/share/traffic_offloading/domains_excluded
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
