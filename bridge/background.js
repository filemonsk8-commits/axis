"use strict";

const api = globalThis.browser || globalThis.chrome;
const action = api.action || api.browserAction;

action.onClicked.addListener(async (tab) => {
  if (!tab || typeof tab.id !== "number") return;

  let injected = false;
  let injectionError = "";
  try {
    if (api.scripting && typeof api.scripting.executeScript === "function") {
      await api.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["bridge/content.js"]
      });
      injected = true;
    } else {
      injectionError = "API de injeção de scripts indisponível neste navegador.";
    }
  } catch (error) {
    injectionError = String(error && error.message || error);
  }

  const url = api.runtime.getURL("bridge/app.html") +
    "?siapTabId=" + encodeURIComponent(tab.id) +
    "&bridgeInjection=" + (injected ? "ok" : "failed") +
    (injectionError ? "&bridgeInjectionError=" + encodeURIComponent(injectionError) : "");

  await api.tabs.create({ url });
});
