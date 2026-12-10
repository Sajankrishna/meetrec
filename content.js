// Shows a small control + a visible "Recording" badge while on a Meet call.
let host = null, btn = null, label = null, dot = null, recording = false;

function inMeeting() {
  return /\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i.test(location.pathname) ||
    !!document.querySelector('[aria-label*="Leave call" i]');
}

function makeUI() {
  if (host) return;
  host = document.createElement("div");
  host.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      .box{background:#111;color:#fff;border-radius:10px;padding:9px 11px;
           box-shadow:0 4px 16px rgba(0,0,0,.4);display:flex;gap:9px;align-items:center;
           font:13px system-ui,sans-serif}
      button{border:0;border-radius:8px;padding:7px 11px;cursor:pointer;font-weight:700}
      .rec{background:#d00000;color:#fff}.stop{background:#fff;color:#111}
      .dot{width:9px;height:9px;border-radius:50%;background:#d00000;display:none;animation:bl 1s infinite}
      .on .dot{display:inline-block}
      @keyframes bl{50%{opacity:.25}}
    </style>
    <div class="box" id="box"><span class="dot"></span><span id="lbl">Meet Recorder</span>
      <button id="b" class="rec">● Record</button></div>`;
  btn = root.getElementById("b");
  label = root.getElementById("lbl");
  dot = root.getElementById("box");
  btn.onclick = async () => {
    const r = await chrome.runtime.sendMessage({ type: recording ? "stop" : "start" });
    if (r && r.error) alert("Meet Recorder: " + r.error);
  };
  document.documentElement.appendChild(host);
}

chrome.runtime.onMessage.addListener((m) => {
  if (m.type !== "rec-state" || !btn) return;
  recording = m.on;
  btn.textContent = m.on ? "■ Stop" : "● Record";
  btn.className = m.on ? "stop" : "rec";
  label.textContent = m.on ? "Recording this call" : "Meet Recorder";
  dot.className = m.on ? "box on" : "box";
});

setInterval(() => { if (inMeeting()) makeUI(); }, 2000);
