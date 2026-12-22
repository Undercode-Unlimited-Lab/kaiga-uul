chrome.action.onClicked.addListener(async (tab) => {
  const sidePanel = chrome.sidePanel as typeof chrome.sidePanel | undefined;
  if (sidePanel && tab.windowId !== undefined) {
    try {
      await sidePanel.open({ windowId: tab.windowId });
      return;
    } catch {
      // Fallback to a full extension tab on browsers with limited sidePanel support (e.g. Opera).
    }
  }
  await chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
});
