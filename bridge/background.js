"use strict";
chrome.action.onClicked.addListener((tab) => {
  if (!tab || typeof tab.id !== "number") return;
  const url = chrome.runtime.getURL("bridge/app.html") +
    "?siapTabId=" + encodeURIComponent(tab.id);
  chrome.tabs.create({ url });
});
