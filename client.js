// public/client.js
(() => {
  // state
  window.currentScreen = window.currentScreen || 0;
  window.userAge = window.userAge || 12;
  window.selectedPfp = window.selectedPfp || null;
  window.userData = window.userData || { name: '', age: 12, pfp: '', code: '' };

  const screens = [
    'logoScreen','aboutScreen','licenseScreen','profileScreen',
    'nameAgeScreen','pfpScreen','successScreen','userCodeScreen'
  ];
  const backgrounds = ['', 'purple', 'green', 'orange'];
  const cartoonAvatars = ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐸','🐵','🐔','🐧','🦄','🐲','👻'];

  function $id(id){ return document.getElementById(id); }

  // nextScreen - global (fixes error)
  window.nextScreen = function (target) {
    if (typeof target === 'string') {
      const idx = screens.indexOf(target);
      if (idx >= 0) window.currentScreen = idx;
    } else {
      window.currentScreen = Math.min(screens.length - 1, window.currentScreen + 1);
    }
    screens.forEach((id, i) => {
      const el = $id(id);
      if (!el) return;
      if (i === window.currentScreen) {
        el.classList.add('active');
        el.classList.remove('exit');
      } else {
        el.classList.remove('active');
      }
      if (i === window.currentScreen - 1 && el) el.classList.add('exit');
    });
    const bg = $id('animatedBg');
    if (bg) {
      bg.className = 'animated-bg ' + (backgrounds[window.currentScreen % backgrounds.length] || '');
    }
    if (screens[window.currentScreen] === 'successScreen') {
      const nameEl = $id('finalName');
      if (nameEl) nameEl.innerText = userData.name || ($id('nameInput') && $id('nameInput').value) || 'Friend';
      registerProfile().catch(err => console.error('registerProfile failed', err));
    }
  };

  window.acceptLicense = function () { nextScreen(); };
  window.declineLicense = function () { alert('You declined the license. Going back.'); nextScreen('logoScreen'); };

  window.changeAge = function (d) {
    userAge = Math.max(6, Math.min(120, (userAge || 12) + d));
    userData.age = userAge;
    const el = $id('ageDisplay'); if (el) el.innerText = userAge;
  };

  // render pfps
  function renderPfps() {
    const grid = $id('pfpGrid');
    if (!grid) return;
    grid.innerHTML = '';
    cartoonAvatars.forEach(av => {
      const div = document.createElement('div');
      div.className = 'pfp-option';
      div.innerText = av;
      div.onclick = () => {
        selectedPfp = av;
        userData.pfp = av;
        Array.from(grid.children).forEach(c => c.classList.remove('selected'));
        div.classList.add('selected');
        const nextBtn = $id('pfpNext');
        if (nextBtn) nextBtn.disabled = false;
      };
      grid.appendChild(div);
    });
  }

  function wireNameInput() {
    const nameEl = $id('nameInput');
    const nextBtn = $id('nameAgeNext');
    if (!nameEl || !nextBtn) return;
    nameEl.addEventListener('input', () => {
      if (nameEl.value.trim().length > 0) {
        nextBtn.disabled = false;
        userData.name = nameEl.value.trim();
      } else {
        nextBtn.disabled = true;
      }
    });
  }

  window.copyCode = function () {
    const code = userData.code || ($id('userCode') && $id('userCode').innerText);
    if (!code) return alert('No code yet.');
    navigator.clipboard?.writeText(code).then(()=> { alert('Copied: ' + code); });
  };

  window.addFriend = async function () {
    const input = $id('friendCodeInput');
    const result = $id('friendResult');
    if (!input || !result) return;
    const friendCode = input.value.trim().toUpperCase();
    if (!friendCode) return result.innerText = 'Enter a code.';
    result.innerText = 'Searching...';
    try {
      const res = await fetch('/api/add-friend', {
        method: 'POST',
        headers: {'content-type':'application/json'},
        body: JSON.stringify({ yourCode: userData.code, friendCode })
      });
      const j = await res.json();
      if (j.ok) result.innerText = `Added ${j.friend.name}!`;
      else result.innerText = j.error || 'Could not add friend.';
    } catch(err) {
      result.innerText = 'Error: ' + err.message;
    }
  };

  async function registerProfile() {
    const nameInput = $id('nameInput');
    if (nameInput) userData.name = userData.name || nameInput.value.trim();
    userData.age = userData.age || userAge;
    userData.pfp = userData.pfp || selectedPfp || '👤';
    if (!userData.name || !userData.pfp) {
      console.warn('profile incomplete, skipping register');
      return;
    }
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: {'content-type':'application/json'},
        body: JSON.stringify({ name: userData.name, age: userData.age, pfp: userData.pfp })
      });
      const j = await res.json();
      if (j.ok) {
        userData.code = j.user.code;
        const codeEl = $id('userCode');
        if (codeEl) codeEl.innerText = userData.code;
        localStorage.setItem('lp_user', JSON.stringify(j.user));
      } else {
        console.error('register failed', j);
      }
    } catch (err) {
      console.error('registerProfile error', err);
    }
  }

  // Socket + chat
  let socket = null;
  window.startChat = function () {
    if (!userData.code) {
      const saved = localStorage.getItem('lp_user');
      if (saved) userData = JSON.parse(saved);
      if (!userData.code) return alert('Complete setup first to get a code.');
    }
    if (!socket) {
      socket = io();
      socket.on('connect', () => {
        socket.emit('identify', { code: userData.code });
      });
      socket.on('publicMessage', m => { renderChatMessage(m); });
      socket.on('privateMessage', m => { renderChatMessage(m, true); });
      socket.on('userOnline', ({ code }) => { /* optionally show status */ });
    }
    showChatPanel();
  };

  function showChatPanel() {
    if ($id('lpChatPanel')) return;
    const panel = document.createElement('div');
    panel.id = 'lpChatPanel';
    Object.assign(panel.style, {
      position: 'fixed', right: '18px', bottom: '18px', width: '360px',
      height: '460px', background: 'rgba(10,20,30,0.95)', color:'#fff',
      borderRadius: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.6)', zIndex: 9999,
      display: 'flex', flexDirection: 'column', overflow: 'hidden'
    });
    panel.innerHTML = `
      <div style="padding:10px; background:linear-gradient(90deg,#07324a,#0d47a1); font-weight:700; display:flex; align-items:center; gap:8px;">
        <div style="font-size:20px">${userData.pfp || '👤'}</div>
        <div style="flex:1">Public Chat</div>
        <button id="lpCloseChat" style="background:transparent;border:0;color:#fff;cursor:pointer">✕</button>
      </div>
      <div id="lpMessages" style="flex:1; padding:10px; overflow:auto; font-size:14px; background:transparent"></div>
      <div style="padding:8px; display:flex; gap:8px;">
        <input id="lpMsgInput" style="flex:1; padding:10px; border-radius:8px; border:0; outline:none;" placeholder="Say something..." />
        <button id="lpSendBtn" style="padding:10px 12px; border-radius:8px; border:0; background:#00c853; cursor:pointer;">Send</button>
      </div>`;
    document.body.appendChild(panel);
    $id('lpCloseChat').onclick = () => panel.remove();
    $id('lpSendBtn').onclick = sendPublic;
    $id('lpMsgInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendPublic(); });

    // load last messages from db.json (if any)
    fetch('/db.json').then(r=>r.json()).then(db => {
      (db.messages || []).slice(-200).forEach(renderChatMessage);
    }).catch(()=>{});
  }

  function sendPublic() {
    const input = $id('lpMsgInput');
    if (!input || !input.value.trim()) return;
    const text = input.value.trim();
    if (!socket) return alert('Socket not connected');
    socket.emit('publicMessage', { text });
    input.value = '';
  }

  function renderChatMessage(m, isPrivate = false) {
    const box = $id('lpMessages');
    if (!box) return;
    const div = document.createElement('div');
    div.style.marginBottom = '8px';
    div.style.padding = '8px';
    div.style.borderRadius = '8px';
    div.style.background = m.from === userData.code ? 'rgba(0,200,83,0.12)' : 'rgba(255,255,255,0.02)';
    const fromName = (m.from && m.from === userData.code) ? 'You' : (m.from || 'anon');
    const textHtml = escapeHtml(m.text);
    div.innerHTML = `<div style="font-weight:700; font-size:13px">${fromName}${isPrivate ? ' (private)' : ''}</div>
                     <div style="margin-top:4px; white-space:pre-wrap">${textHtml}</div>`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  // Init wiring
  document.addEventListener('DOMContentLoaded', () => {
    renderPfps();
    wireNameInput();
    const saved = localStorage.getItem('lp_user');
    if (saved) {
      try { userData = JSON.parse(saved); }
      catch(e){}
      if (userData && userData.name) {
        const n = $id('nameInput'); if (n) { n.value = userData.name; $id('nameAgeNext') && ($id('nameAgeNext').disabled = false); }
        const ad = $id('ageDisplay'); if (ad) { ad.innerText = userData.age || userAge; }
        // mark selected pfp if present
        if (userData.pfp) {
          const grid = $id('pfpGrid');
          if (grid) {
            Array.from(grid.children).forEach(c => { if (c.innerText === userData.pfp) c.classList.add('selected'); });
          }
        }
        const codeEl = $id('userCode'); if (codeEl && userData.code) codeEl.innerText = userData.code;
      }
    } else {
      const ad = $id('ageDisplay'); if (ad) ad.innerText = userAge;
    }
  });
})();
