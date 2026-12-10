// Service worker: coordinates start/stop. The offscreen document is the real recorder
// and the source of truth (the worker can be put to sleep mid-call).
const log = (...a) => console.log("[MeetRec/bg]", ...a);

async function hasOffscreen() {
  return await chrome.offscreen.hasDocument();
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["USER_MEDIA"],
    justification: "Record the active Google Meet tab with MediaRecorder."
  });
}

async function offscreenRecording() {
  if (!(await hasOffscreen())) return false;
  try {
    const s = await chrome.runtime.sendMessage({ target: "offscreen", type: "state" });
    return !!(s && s.recording);
  } catch (e) { return false; }
}

async function startRecording(tabId) {
  if (await offscreenRecording()) return { ok: false, error: "Already recording. Click Stop first." };
  if (tabId == null) return { ok: false, error: "No tab to record." };

  const tab = await chrome.tabs.get(tabId);
  if (!/^https:\/\/meet\.google\.com\//.test(tab.url || "")) {
    return { ok: false, error: "Open a Google Meet tab, then start." };
  }

  let streamId;
  try {
    streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  } catch (e) {
    log("getMediaStreamId failed", e);
    return { ok: false, error: "Could not capture the tab. Click the toolbar icon on the Meet tab, then Start." };
  }

  await ensureOffscreen();
  const o = await chrome.storage.local.get(["includeMic", "askWhereToSave", "subfolder"]);
  const resp = await chrome.runtime.sendMessage({
    target: "offscreen",
    type: "start",
    streamId,
    includeMic: o.includeMic !== false,
    askWhereToSave: !!o.askWhereToSave,
    subfolder: (o.subfolder || "MeetRecordings").replace(/^\/+|\/+$/g, "")
  });

  if (resp && resp.ok) {
    await chrome.storage.local.set({ recordingTabId: tabId });
    badge(true);
    tell(tabId, true);
    log("recording started on tab", tabId);
  } else {
    log("offscreen start failed", resp);
  }
  return resp || { ok: false, error: "The recorder did not respond." };
}

async function stopRecording() {
  if (!(await hasOffscreen())) { badge(false); return { ok: false, error: "Nothing is recording." }; }
  let resp;
  try {
    resp = await chrome.runtime.sendMessage({ target: "offscreen", type: "stop" });
  } catch (e) {
    resp = { ok: false, error: String(e && e.message || e) };
  }
  const { recordingTabId } = await chrome.storage.local.get("recordingTabId");
  if (recordingTabId != null) tell(recordingTabId, false);
  await chrome.storage.local.remove("recordingTabId");
  badge(false);
  log("stop requested", resp);
  return resp || { ok: true };
}

function badge(on) {
  chrome.action.setBadgeText({ text: on ? "REC" : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#d00000" });
}

function tell(tabId, on) {
  chrome.tabs.sendMessage(tabId, { type: "rec-state", on }).catch(() => {});
}

// If the recorded tab closes, stop so the file is still saved.
chrome.tabs.onRemoved.addListener(async (id) => {
  const { recordingTabId } = await chrome.storage.local.get("recordingTabId");
  if (id === recordingTabId) stopRecording();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target === "offscreen") return; // for the offscreen document, not us

  (async () => {
    if (msg.type === "start") {
      let tabId = msg.tabId ?? sender.tab?.id;
      if (tabId == null) {
        const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
        tabId = t?.id;
      }
      sendResponse(await startRecording(tabId));

    } else if (msg.type === "stop") {
      sendResponse(await stopRecording());

    } else if (msg.type === "status") {
      const rec = await offscreenRecording();
      const { lastSave } = await chrome.storage.local.get("lastSave");
      sendResponse({ recording: rec, lastSave: lastSave || null });

    } else if (msg.type === "save-result") {
      // Reported by the offscreen recorder after it tries to save.
      chrome.storage.local.set({ lastSave: { ok: msg.ok, error: msg.error, filename: msg.filename, at: Date.now() } });
      log("save-result", msg);

    } else if (msg.type === "do-download") {
      // Fallback path: the offscreen handed us a data URL to download.
      chrome.downloads.download({ url: msg.url, filename: msg.filename, saveAs: msg.saveAs }, (id) => {
        const err = chrome.runtime.lastError;
        chrome.storage.local.set({
          lastSave: err ? { ok: false, error: err.message, at: Date.now() }
                        : { ok: true, filename: msg.filename, at: Date.now() }
        });
        log("fallback download", err ? err.message : "ok id " + id);
      });

    } else {
      sendResponse({ ok: true });
    }
  })();
  return true; // async response
});
