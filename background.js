// QR Wrider background: right-click menus that hand text to the popup.
"use strict";

const MENUS = [
  { id: "qw-page", title: "QR code for this page", contexts: ["page"] },
  { id: "qw-link", title: "QR code for this link", contexts: ["link"] },
  { id: "qw-selection", title: "QR code for selected text", contexts: ["selection"] },
  { id: "qw-image", title: "QR code for this image", contexts: ["image"] }
];

async function installMenus() {
  // Clear first so extension updates never hit duplicate-ID errors.
  await chrome.contextMenus.removeAll();
  for (const menu of MENUS) chrome.contextMenus.create(menu);
}

// Pick the text for the menu item that was clicked, by menu id, so a link
// inside a selection (or an image inside a link) encodes what the label says.
function textForMenu(info, tab) {
  switch (info.menuItemId) {
    case "qw-link": return info.linkUrl || "";
    case "qw-selection": return info.selectionText || "";
    case "qw-image": return info.srcUrl || "";
    case "qw-page": return info.pageUrl || tab?.url || "";
    default: return info.linkUrl || info.selectionText || info.srcUrl || info.pageUrl || tab?.url || "";
  }
}

if (typeof chrome !== "undefined" && chrome.runtime?.onInstalled) {
  chrome.runtime.onInstalled.addListener(() => { installMenus(); });

  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    const text = textForMenu(info, tab);
    if (!text || !text.trim()) return;
    // Timestamp lets the popup drop stale pending text if it never opened.
    await chrome.storage.session.set({ qwPendingText: text, qwPendingAt: Date.now() });
    try {
      await chrome.action.openPopup();
    } catch {
      await chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?full=1") });
    }
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { MENUS, textForMenu };
}
