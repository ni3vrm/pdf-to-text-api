const PLATFORMS = ['Gmail', 'Google Chat', 'Outlook', 'Teams'];
const FEATURES = {
  Gmail: ['LIVE: Email Brief, Batch Summary, Action Items, Draft Reply, Tone Analysis, Thread Summary'],
  'Google Chat': ['LIVE: Group Chat Summary, Action Item Extraction, One-click Reply'],
  Outlook: ['LIVE: Email Brief, Batch Summary, Draft Reply', 'PHASE 2: Calendar Briefing, Meeting Transcripts, Action Tracker'],
  Teams: ['LIVE: Channel/Chat Summary, Action Item Extraction, One-click Teams Ping', 'PHASE 2: Meeting Transcripts, Full Graph API Integration']
};

init();

function init() {
  chrome.storage.local.get(['ansrApiKey', 'ansrPlatform'], async (res) => {
    document.getElementById('apiKey').value = res.ansrApiKey || '';
    const detected = await detectPlatform();
    renderPlatforms(res.ansrPlatform || detected || 'Gmail');
  });

  document.getElementById('saveKey').addEventListener('click', () => {
    const key = document.getElementById('apiKey').value.trim();
    chrome.runtime.sendMessage({ type: 'ANSR_SET_KEY', key }, () => window.close());
  });
}

function detectPlatform() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const url = tabs?.[0]?.url || '';
      if (url.includes('mail.google.com')) return resolve('Gmail');
      if (url.includes('chat.google.com')) return resolve('Google Chat');
      if (url.includes('outlook.office')) return resolve('Outlook');
      if (url.includes('teams.microsoft.com')) return resolve('Teams');
      resolve('Gmail');
    });
  });
}

function renderPlatforms(active) {
  const wrap = document.getElementById('platformButtons');
  wrap.innerHTML = '';
  PLATFORMS.forEach((p) => {
    const btn = document.createElement('button');
    btn.className = `ansr-pill ${p === active ? 'active' : ''}`;
    btn.textContent = p;
    btn.onclick = () => {
      chrome.storage.local.set({ ansrPlatform: p });
      renderPlatforms(p);
    };
    wrap.appendChild(btn);
  });
  document.getElementById('featureStatus').innerHTML = FEATURES[active].map((f) => `<div class="ansr-feature-row">${badge(f)} ${f}</div>`).join('');
}

function badge(feature) {
  if (feature.startsWith('LIVE')) return '<span class="ansr-badge live">LIVE</span>';
  if (feature.startsWith('PHASE 2')) return '<span class="ansr-badge phase2">PHASE 2</span>';
  return '<span class="ansr-badge phase3">PHASE 3</span>';
}
