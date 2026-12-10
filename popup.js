const $ = (s) => document.querySelector(s);

async function refresh() {
  const st = await chrome.runtime.sendMessage({ type: "status" });
  const rec = !!(st && st.recording);
  $("#btn").textContent = rec ? "■ Stop recording" : "● Start recording";
  $("#btn").dataset.rec = rec ? "1" : "0";
  $("#status").textContent = rec ? "Recording this call…" : "Idle";

  const last = st && st.lastSave;
  const el = $("#last");
  if (!last) { el.textContent = ""; el.className = ""; }
  else if (last.ok) {
    el.textContent = "Saved (" + (last.audioNote || "audio") + "): Downloads\\" + (last.filename || "").replace(/\//g, "\\");
    el.className = "ok";
  } else {
    el.textContent = "Last attempt: " + (last.error || "failed");
    el.className = "err";
  }
}

$("#btn").onclick = async () => {
  const rec = $("#btn").dataset.rec === "1";
  $("#status").textContent = rec ? "Stopping…" : "Starting…";
  const r = await chrome.runtime.sendMessage({ type: rec ? "stop" : "start" });
  if (r && r.error) $("#status").textContent = r.error;
  setTimeout(refresh, 400);
};

// One-time microphone permission: a popup can't hold the prompt (Chrome throws
// NotAllowedError), so open a real extension tab that requests it and remembers it.
$("#mic").onclick = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("mic.html") });
  window.close();
};

// Settings
chrome.storage.local.get(["includeMic", "askWhereToSave", "subfolder"]).then((v) => {
  $("#includeMic").checked = v.includeMic !== false; // default on
  $("#askWhereToSave").checked = !!v.askWhereToSave;
  $("#subfolder").value = v.subfolder || "MeetRecordings";
});
$("#includeMic").onchange = (e) => chrome.storage.local.set({ includeMic: e.target.checked });
$("#askWhereToSave").onchange = (e) => chrome.storage.local.set({ askWhereToSave: e.target.checked });
$("#subfolder").onchange = (e) => chrome.storage.local.set({ subfolder: e.target.value.trim() || "MeetRecordings" });

refresh();
setInterval(refresh, 1500);
