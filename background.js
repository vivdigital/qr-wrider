// QR Wrider background: right-click menus that hand text to the popup.
"use strict";

const MENUS = [
  { id: "qw-page", title: "QR code for this page", contexts: ["page"] },
  { id: "qw-link", title: "QR code for this link", contexts: ["link"] },
  { id: "qw-selection", title: "QR code for selected text", contexts: ["selection"] },
  { id: "qw-image", title: "QR code for this image", contexts: ["image"] }
];

chrome.runtime.onInstalled.addListener(() => {
  for (const menu of MENUS) chrome.contextMenus.create(menu);
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const text = info.linkUrl || info.selectionText || info.srcUrl || info.pageUrl || tab?.url || "";
  if (!text) return;
  await chrome.storage.session.set({ qwPendingText: text });
  try {
    await chrome.action.openPopup();
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?full=1") });
  }
});
