(() => {
  const state = {
    open: false,
    platform: detectPlatform(),
    cache: {},
    url: location.href,
    actionItems: []
  };

  bootstrap();

  function bootstrap() {
    injectTrigger();
    observeDom();
    setInterval(checkUrlChange, 800);
  }

  function detectPlatform() {
    const url = location.href;
    if (url.includes('mail.google.com')) return 'gmail';
    if (url.includes('chat.google.com')) return 'gchat';
    if (url.includes('outlook.office')) return 'outlook';
    if (url.includes('teams.microsoft.com')) return 'teams';
    return 'unknown';
  }

  function injectTrigger() {
    if (document.getElementById('ansr-trigger')) return;
    const btn = document.createElement('button');
    btn.id = 'ansr-trigger';
    btn.innerHTML = '<span class="ansr-logo">A</span><span>CoS</span>';
    btn.onclick = togglePanel;
    document.body.appendChild(btn);
  }

  function togglePanel() {
    state.open = !state.open;
    let panel = document.getElementById('ansr-panel');
    if (!panel) panel = renderPanel();
    panel.classList.toggle('open', state.open);
  }

  function renderPanel() {
    const panel = document.createElement('aside');
    panel.id = 'ansr-panel';
    panel.innerHTML = `<div class="ansr-head"><div><span class="ansr-logo">A</span> ANSR Chief of Staff</div><button id="ansr-close">✕</button></div>
      <div class="ansr-platform">${state.platform.toUpperCase()}</div>
      <div id="ansr-tabs"></div><div id="ansr-body"></div>`;
    document.body.appendChild(panel);
    panel.querySelector('#ansr-close').onclick = togglePanel;
    renderTabs();
    return panel;
  }

  function renderTabs() {
    const tabMap = {
      gmail: ['Brief', 'Batch', 'Actions', 'Draft', 'More'],
      gchat: ['Summary', 'Actions', 'Reply'],
      outlook: ['Brief', 'Batch', 'Draft', 'Calendar'],
      teams: ['Summary', 'Actions', 'Ping', 'Meetings']
    };
    const tabs = tabMap[state.platform] || ['Brief'];
    const tabsEl = document.getElementById('ansr-tabs');
    tabsEl.innerHTML = tabs.map((t, i) => `<button class="ansr-tab ${i===0?'active':''}" data-tab="${t}">${t}</button>`).join('');
    tabsEl.querySelectorAll('.ansr-tab').forEach((b) => b.onclick = () => setTab(b.dataset.tab, b));
    setTab(tabs[0], tabsEl.querySelector('.ansr-tab'));
  }

  function setTab(tab, el) {
    document.querySelectorAll('.ansr-tab').forEach((x) => x.classList.remove('active'));
    el?.classList.add('active');
    const body = document.getElementById('ansr-body');
    if (['Calendar', 'Meetings'].includes(tab)) {
      body.innerHTML = comingSoon(tab);
      return;
    }
    if (tab === 'Brief') return renderBrief();
    if (tab === 'Batch') return renderBatch();
    if (tab === 'Actions') return renderActions();
    if (tab === 'Draft') return renderDraft();
    if (tab === 'Summary') return renderConversationSummary();
    if (tab === 'Reply' || tab === 'Ping') return renderReplyTab();
    if (tab === 'More') return renderMore();
  }

  async function renderBrief() {
    const body = document.getElementById('ansr-body');
    const key = location.href;
    if (state.cache[key]?.brief) return drawBrief(state.cache[key].brief);
    const email = readEmailFromDom();
    if (!email.body) return (body.innerHTML = manualFallback('Analyze Email'));
    body.innerHTML = '<div class="ansr-loading">Analyzing email...</div>';
    try {
      const result = await callClaude(emailPrompt(email));
      const parsed = safeJson(result.raw);
      state.cache[key] = state.cache[key] || {};
      state.cache[key].brief = parsed;
      state.actionItems = parsed.actionItems || [];
      drawBrief(parsed);
    } catch (e) {
      showError(e.message, renderBrief);
    }
  }

  function drawBrief(data) {
    const body = document.getElementById('ansr-body');
    const pClass = `prio-${(data.priority || 'FYI').toLowerCase()}`;
    body.innerHTML = `<div class="ansr-row"><span class="ansr-badge ${pClass}">${data.priority}</span><span class="ansr-badge">${data.tone}</span></div>
      <div class="ansr-card"><h4>Summary</h4><p>${data.summary || ''}</p></div>
      <div class="ansr-card action"><h4>Recommended Action</h4><p>${data.recommendedAction || ''}</p></div>
      <div class="ansr-card"><h4>Key Points</h4><ul>${(data.keyPoints || []).map((k) => `<li>${k}</li>`).join('')}</ul></div>`;
  }

  function renderBatch() { document.getElementById('ansr-body').innerHTML = '<div class="ansr-card"><div class="ansr-row"><button class="ansr-pill active">Today</button><button class="ansr-pill">Last 2 Days</button><button class="ansr-pill">Last 3 Days</button><button class="ansr-pill">Last 5 Days</button></div><button id="ansr-batch" class="ansr-btn-gold">Summarize All</button><div id="ansr-batch-out"></div></div>'; document.getElementById('ansr-batch').onclick = runBatch; }

  async function runBatch() {
    const out = document.getElementById('ansr-batch-out');
    const emails = readInboxList();
    out.innerHTML = `<div class="ansr-loading">Reading ${emails.length} emails...</div>`;
    const prompt = `Here are ${emails.length} emails from the last 2 days. ${emails.map((e) => `From:${e.sender}|Subject:${e.subject}|Preview:${e.preview}`).join('\n')}`;
    try {
      const result = await callClaude({ system: 'You are summarizing emails for a CXO. Be concise and executive-grade.', user: prompt });
      out.innerHTML = `<pre class="ansr-pre">${result.raw}</pre>`;
    } catch (e) { showError(e.message, runBatch); }
  }

  function renderActions() { const b = document.getElementById('ansr-body'); b.innerHTML = `<div>${(state.actionItems || []).map((a, i)=>`<label class='ansr-task'><input type='checkbox'> ${a.task || 'Task'} <small>${a.owner||''} ${a.due||''}</small> <button class='ansr-ghost' data-i='${i}'>↗ Follow-up</button></label>`).join('')}</div><div class='ansr-card'><h4>Send Follow-up Message</h4><input id='ansr-rec-email' placeholder='Recipient email'><input id='ansr-rec-name' placeholder='Recipient name'><button id='ansr-gen' class='ansr-btn-gold'>✦ Generate Message</button><textarea id='ansr-msg'></textarea><div class='ansr-row'><button id='ansr-open-teams' class='ansr-pill'>🟦 Open in Teams</button><button id='ansr-open-chat' class='ansr-pill'>💬 Open in Google Chat</button></div><p>Message copied — paste with Cmd+V</p></div>`; bindActions(); }

  function bindActions(){ document.getElementById('ansr-gen')?.addEventListener('click', async ()=>{ const name=document.getElementById('ansr-rec-name').value||'there'; const r=await callClaude({system:'Draft a brief follow-up Teams/Chat message on behalf of a senior executive. 3-4 sentences max. Start with \"Hi [name],\" — direct, warm, professional. End with a clear ask. Return ONLY the message text.', user:`Name: ${name}`}); document.getElementById('ansr-msg').value=r.raw;}); document.getElementById('ansr-open-teams')?.addEventListener('click', ()=>{ const e=encodeURIComponent(document.getElementById('ansr-rec-email').value); const m=encodeURIComponent(document.getElementById('ansr-msg').value); window.open(`https://teams.microsoft.com/l/chat/0/0?users=${e}&message=${m}`,'_blank');}); document.getElementById('ansr-open-chat')?.addEventListener('click', async ()=>{ await navigator.clipboard.writeText(document.getElementById('ansr-msg').value); window.open('https://chat.google.com','_blank');}); }

  function renderDraft(){ document.getElementById('ansr-body').innerHTML = `<div class='ansr-card'><div id='ansr-tones' class='ansr-row'><button class='ansr-pill active'>Executive</button><button class='ansr-pill'>Concise</button><button class='ansr-pill'>Warm</button></div><div id='ansr-draft-text' class='ansr-edit' contenteditable='true'></div><button id='ansr-copy' class='ansr-btn-gold'>Copy Draft</button><button id='ansr-re' class='ansr-ghost'>↻ Regenerate</button><small>Review before sending · Draft only · Not auto-sent</small></div>`; document.getElementById('ansr-copy').onclick=()=>navigator.clipboard.writeText(document.getElementById('ansr-draft-text').innerText);}
  function renderConversationSummary(){ document.getElementById('ansr-body').innerHTML='<button id="ansr-sum" class="ansr-btn-gold">Summarize Visible Messages</button><div id="ansr-sum-out"></div>'; document.getElementById('ansr-sum').onclick=async()=>{const msgs=readMessages(); const out=document.getElementById('ansr-sum-out'); out.innerHTML=`<div class='ansr-loading'>Captured ${msgs.length} messages...</div>`; const r=await callClaude({system:'You are an AI Chief of Staff summarizing a conversation for a CXO.', user:`Messages:\n${msgs.map(m=>`${m.sender}: ${m.text}`).join('\n')}`}); out.innerHTML=`<pre class='ansr-pre'>${r.raw}</pre>`;};}
  function renderReplyTab(){ document.getElementById('ansr-body').innerHTML='<div class="ansr-card">Use Actions tab to generate and open follow-up.</div>'; }
  function renderMore(){ document.getElementById('ansr-body').innerHTML='<div class="ansr-card"><button class="ansr-pill">Thread Summary</button><button class="ansr-pill">Tone Analysis</button><p>Choose a tool to analyze the current thread with executive-grade insights.</p></div>'; }
  function comingSoon(tab){return `<div class='ansr-card'><h3>${tab} · Phase 2 Roadmap</h3><p>Q3: Pilot workflow</p><p>Q4: AI enrichment + integrations</p><p>Q1: Production rollout</p></div>`;}

  function readEmailFromDom(){ const subject = document.querySelector('h2,h1,[data-thread-perm-id]')?.textContent?.trim() || ''; const sender = document.querySelector('[email],[data-hovercard-id]')?.textContent?.trim() || ''; const body = document.querySelector('[role="listitem"] div[dir],.a3s,div[data-ad-preview]')?.textContent?.trim() || ''; return {subject,sender,body,time:new Date().toISOString()}; }
  function readInboxList(){ return [...document.querySelectorAll('tr,[role="row"],.lvw')].slice(0,25).map((r)=>({sender:r.innerText.split('\n')[0]||'Unknown',subject:r.innerText.split('\n')[1]||'No subject',preview:r.innerText.slice(0,140)})); }
  function readMessages(){ const sels=['[data-tid="message-body"]','.fui-ChatMessageContent','[class*="messageBody"]','[class*="chatMessage"]','[data-message-id]','.GDhqjd','[class*="message"]']; const nodes=[...new Set(sels.flatMap((s)=>[...document.querySelectorAll(s)]))].slice(0,80); return nodes.map((n)=>({sender:n.closest('[data-tid]')?.querySelector('[data-tid="sender-name"]')?.textContent||'Participant',text:n.textContent.trim()})).filter((m)=>m.text); }

  function emailPrompt(email){ return {system:'You are an AI Chief of Staff for a CXO-level executive at a global enterprise. Analyze this email and respond ONLY with valid JSON, no markdown, no code fences: {"priority":"URGENT|ACTION|FYI|LOW","priorityReason":"one sentence","summary":"2-3 sentences","recommendedAction":"one clear sentence with timing","keyPoints":["point1","point2","point3"],"actionItems":[{"task":"...","owner":"...","due":"..."}],"tone":"Urgent|Neutral|Positive|Negative|Formal","draft":"complete reply in executive voice, 3-4 sentences, no subject line"}', user:`Subject:${email.subject}\nSender:${email.sender}\nBody:${email.body}`}; }
  function safeJson(t){ try{return JSON.parse(t);}catch{return {priority:'FYI',tone:'Neutral',summary:t,recommendedAction:'Review manually.',keyPoints:[],actionItems:[]};}}
  function callClaude(payload){ return new Promise((resolve,reject)=>{ chrome.runtime.sendMessage({type:'ANSR_CALL_CLAUDE',payload},(res)=>{ if(chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message)); if(!res?.ok){ if((res?.error||'').startsWith('RATE_LIMIT:')) return reject(new Error('Too many requests — wait 30 seconds')); return reject(new Error(res?.error || 'Unknown API error')); } resolve(res.data); }); }); }
  function manualFallback(label){ return `<div class='ansr-card'><h4>Could not read from page</h4><input placeholder='Subject'><textarea placeholder='Paste email body'></textarea><button class='ansr-btn-gold'>${label}</button></div>`; }
  function showError(message, retry){ const b=document.getElementById('ansr-body'); b.innerHTML=`<div class='ansr-card'><p>${message}</p><button id='ansr-retry' class='ansr-btn-gold'>Retry</button><a href='https://console.anthropic.com' target='_blank'>Get API key</a></div>`; document.getElementById('ansr-retry').onclick=retry; }
  function checkUrlChange(){ if (location.href !== state.url) { state.url = location.href; state.cache = {}; injectTrigger(); }}
  function observeDom(){ new MutationObserver(() => { if (!document.getElementById('ansr-trigger')) injectTrigger(); }).observe(document.body, { childList: true, subtree: true }); }
})();
