include $(TOPDIR)/rules.mk

PKG_NAME:=homebox
PKG_VERSION:=0.1.3
PKG_RELEASE:=1

PKG_MAINTAINER:=Custom <admin@openwrt.org>
PKG_LICENSE:=MIT

RSTRIP:=:
STRIP:=:

include $(INCLUDE_DIR)/package.mk

define Package/homebox
  SECTION:=net
  CATEGORY:=Network
  TITLE:=HomeBox LAN Speed Test Server (v0.1.3)
  URL:=https://github.com/XGHeaven/homebox
  DEPENDS:=@aarch64
endef

define Package/homebox/description
  A self-hosted LAN speed test tool with Web UI for Chrome and mobile browsers.
endef

define Build/Prepare
endef

define Build/Compile
endef

define Package/homebox/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) ./files/homebox-linux-arm64-musl $(1)/usr/bin/homebox

	$(INSTALL_DIR) $(1)/etc/config
	$(INSTALL_CONF) ./files/homebox.config $(1)/etc/config/homebox

	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_BIN) ./files/homebox.init $(1)/etc/init.d/homebox

	$(INSTALL_DIR) $(1)/usr/share/luci/menu.d
	$(INSTALL_DATA) ./files/luci-app-homebox.json $(1)/usr/share/luci/menu.d/luci-app-homebox.json

	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./files/luci-app-homebox.acl.json $(1)/usr/share/rpcd/acl.d/luci-app-homebox.json

	$(INSTALL_DIR) $(1)/www/luci-static/resources/view
	$(INSTALL_DATA) ./files/homebox.js $(1)/www/luci-static/resources/view/homebox.js
endef

$(eval $(call BuildPackage,homebox))