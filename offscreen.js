// Runs MediaRecorder (service workers can't). Captures the Meet tab, mixes in your mic,
// keeps the meeting audible to you, and saves a .webm on stop.
const log = (...a) => console.log("[MeetRec/offscreen]", ...a);

let recorder = null;
let chunks = [];
let ac = null;
let tabStream = null;
let micStream = null;
let passthru = null;
let startMsg = null;
let audioNote = "";

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target !== "offscreen") return;
  (async () => {
    try {
      if (msg.type === "start") { await start(msg); sendResponse({ ok: true }); }
      else if (msg.type === "stop") { await stop(); sendResponse({ ok: true }); }
      else if (msg.type === "state") { sendResponse({ recording: !!(recorder && recorder.state === "recording"), audioNote }); }
    } catch (e) {
      log("error", e);
      report({ ok: false, error: String(e && e.message || e) });
      sendResponse({ ok: false, error: String(e && e.message || e) });
    }
  })();
  return true;
});

async function start(msg) {
  startMsg = msg;
  chunks = [];

  tabStream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: msg.streamId } },
    video: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: msg.streamId } }
  });
  const tabAudio = tabStream.getAudioTracks();
  const tabVideo = tabStream.getVideoTracks();
  log("tab tracks -> audio:", tabAudio.length, "video:", tabVideo.length);

  // Try to mix tab audio + mic with Web Audio.
  let mixedAudio = null;
  let micOk = false;
  try {
    ac = new AudioContext();
    if (ac.state === "suspended") { try { await ac.resume(); } catch (e) {} }
    log("AudioContext state:", ac.state);

    if (ac.state === "running" && tabAudio.length) {
      const dest = ac.createMediaStreamDestination();

      const tabSrc = ac.createMediaStreamSource(new MediaStream(tabAudio));
      tabSrc.connect(dest);
      tabSrc.connect(ac.destination); // you keep hearing the meeting

      if (msg.includeMic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          ac.createMediaStreamSource(micStream).connect(dest);
          micOk = true;
        } catch (e) {
          log("mic blocked:", e && e.name);
        }
      }
      mixedAudio = dest.stream.getAudioTracks();
    }
  } catch (e) {
    log("WebAudio mixing failed:", e);
  }

  // Build the recording stream.
  let recordStream;
  if (mixedAudio && mixedAudio.length) {
    recordStream = new MediaStream([...tabVideo, ...mixedAudio]);
    audioNote = micOk ? "tab + mic" : "call audio (mic unavailable)";
  } else {
    // Fallback: record the tab directly so the partner's voice is still captured.
    recordStream = tabStream;
    audioNote = tabAudio.length ? "call audio only" : "NO audio track from the tab";
    // Best-effort: keep the meeting audible while the tab is captured.
    try { passthru = new Audio(); passthru.srcObject = tabStream; passthru.play().catch(() => {}); } catch (e) {}
  }
  log("recording:", audioNote, "| audio tracks:", recordStream.getAudioTracks().length);

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus" : "video/webm";

  recorder = new MediaRecorder(recordStream, { mimeType: mime });
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.onstop = () => save();
  recorder.onerror = (e) => report({ ok: false, error: "Recorder error: " + (e.error && e.error.name) });
  recorder.start(1000);

  const v = tabVideo[0];
  if (v) v.addEventListener("ended", () => stop());
}

async function stop() {
  if (recorder && recorder.state !== "inactive") recorder.stop(); // fires onstop -> save()
  for (const s of [tabStream, micStream]) if (s) s.getTracks().forEach((t) => t.stop());
  if (passthru) { try { passthru.pause(); } catch (e) {} passthru = null; }
  if (ac && ac.state !== "closed") { try { await ac.close(); } catch (e) {} }
  tabStream = micStream = ac = null;
}

function save() {
  try {
    if (!chunks.length) { report({ ok: false, error: "Nothing was captured (the recording was empty)." }); return; }
    const blob = new Blob(chunks, { type: "video/webm" });
    chunks = [];
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const folder = (startMsg && startMsg.subfolder) || "MeetRecordings";
    const filename = `${folder}/meet-${ts}.webm`;
    const saveAs = !!(startMsg && startMsg.askWhereToSave);
    log("saving", filename, Math.round(blob.size / 1024) + " KB", "|", audioNote);

    if (chrome.downloads && chrome.downloads.download) {
      const url = URL.createObjectURL(blob);
      chrome.downloads.download({ url, filename, saveAs }, (id) => {
        const err = chrome.runtime.lastError;
        if (err || id === undefined) {
          blobToDataURL(blob).then((dataUrl) =>
            chrome.runtime.sendMessage({ type: "do-download", url: dataUrl, filename, saveAs, audioNote }));
        } else {
          report({ ok: true, filename, audioNote });
        }
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      });
    } else {
      blobToDataURL(blob).then((dataUrl) =>
        chrome.runtime.sendMessage({ type: "do-download", url: dataUrl, filename, saveAs, audioNote }));
    }
  } catch (e) {
    report({ ok: false, error: String(e && e.message || e) });
  }
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

function report(x) {
  chrome.runtime.sendMessage({ type: "save-result", ...x }).catch(() => {});
}
