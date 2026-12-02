const DB = "https://firebaseio.com";
let me = localStorage.getItem('havix_user') || ("Emmanuel_" + Math.floor(10 + Math.random() * 89));
localStorage.setItem('havix_user', me);

let target = null, filter = 'ALL', users = [], shown = new Set();
let stars = new Set(JSON.parse(localStorage.getItem('havix_starred') || '[]'));
let contacts = JSON.parse(localStorage.getItem('havix_my_contacts') || '[]');
let rec = null, chunks = [], isRec = false;

const lbl = document.getElementById('my-name-label');
if (lbl) lbl.textContent = me;

function toggleMenu() {
    const m = document.getElementById('dropdown-menu');
    if (m) m.style.display = (m.style.display === 'flex') ? 'none' : 'flex';
}
function openModal(id) { document.getElementById(id).style.display = 'flex'; }
function closeModal(id) { document.getElementById(id).style.display = 'none'; }

function menuAction(a) {
    toggleMenu();
    if (a === 'new_contact') openModal('contact-modal');
    else if (a === 'broadcast') openChat('ALL', 'Groupe HAVIX (Tous)');
    else if (a === 'linked') alert("Lien HAVIX :\nhttps://github.io");
    else if (a === 'starred') { filter = 'STARRED'; if (!target) openChat('ALL', 'Favoris ⭐'); else reloadMessages(); }
    else if (a === 'mark_read') { filter = 'ALL'; reloadMessages(); alert("Tout est lu ✅"); }
    else if (a === 'rename') {
        const n = prompt("Votre nom :", me);
        if (n && n.trim()) { me = n.trim(); localStorage.setItem('havix_user', me); if (lbl) lbl.textContent = me; regUser(me); }
    }
}

function setFilter(f, btn) {
    filter = f;
    document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderList();
}

async function regUser(n) {
    const k = n.toLowerCase().replace(/[^a-z0-9]/g, '_');
    try { await fetch(`${DB}/users/${k}.json`, { method: 'PUT', body: JSON.stringify({ name: n, lastSeen: Date.now() }) }); } catch (e) {}
}

async function saveContact() {
    const name = document.getElementById('new-contact-name').value.trim();
    let phone = document.getElementById('new-contact-phone').value.trim().replace(/\D/g, '');
    if (!name) return alert("Entrez un nom.");
    if (phone.length === 8) phone = "257" + phone;
    contacts = contacts.filter(c => c.name.toLowerCase() !== name.toLowerCase());
    contacts.push({ name, phone });
    localStorage.setItem('havix_my_contacts', JSON.stringify(contacts));
    await regUser(name);
    document.getElementById('new-contact-name').value = '';
    document.getElementById('new-contact-phone').value = '';
    closeModal('contact-modal');
    await loadUsers();
    openChat(name, name);
    if (phone && confirm(`Contact "${name}" ajouté ! L'inviter sur WhatsApp ?`)) {
        window.open(`https://wa.me{phone}?text=${encodeURIComponent("Rejoins-moi sur HAVIX : https://github.io")}`, "_blank");
    }
}

async function loadUsers() {
    try {
        const d = await (await fetch(`${DB}/users.json`)).json();
        const m = new Map();
        contacts.forEach(c => { if (c.name !== me) m.set(c.name.toLowerCase(), c.name); });
        if (d) Object.values(d).forEach(u => { if (u && u.name && u.name !== me) m.set(u.name.toLowerCase(), u.name); });
        users = Array.from(m.values());
        renderList();
    } catch (e) {}
}

function renderList() {
    const list = document.getElementById('chat-list');
    if (!list) return;
    const q = (document.getElementById('search-input')?.value || '').toLowerCase();
    list.innerHTML = '';
    if ('groupe havix tous'.includes(q)) {
        const g = document.createElement('div');
        g.className = 'chat-item' + (target === 'ALL' ? ' active' : '');
        g.onclick = () => openChat('ALL', 'Groupe HAVIX (Tous)');
        g.innerHTML = `<div class="avatar" style="background:#008069;">📢</div><div class="chat-info"><div class="chat-top"><span class="chat-name">Groupe HAVIX (Tous)</span><span class="chat-time">Direct</span></div><div class="chat-preview">Discussion communautaire</div></div>`;
        list.appendChild(g);
    }
    if (filter === 'GROUPS') return;
    users.filter(n => n.toLowerCase().includes(q)).forEach(n => {
        const item = document.createElement('div');
        item.className = 'chat-item' + (target === n ? ' active' : '');
        item.onclick = () => openChat(n, n);
        item.innerHTML = `<div class="avatar">${n[0].toUpperCase()}</div><div class="chat-info"><div class="chat-top"><span class="chat-name">${n}</span><span class="chat-time">HAVIX</span></div><div class="chat-preview">Discuter avec ${n}</div></div>`;
        list.appendChild(item);
    });
}
const renderContactList = renderList;

function openChat(t, title) {
    target = t;
    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('active-chat').style.display = 'flex';
    document.getElementById('active-chat-title').textContent = title;
    document.getElementById('active-avatar').textContent = (t === 'ALL') ? '📢' : title[0].toUpperCase();
    document.getElementById('app-shell').classList.add('chat-open');
    renderList();
    reloadMessages();
}
function closeMobileChat() { document.getElementById('app-shell').classList.remove('chat-open'); }
function quickSendDocument() { if (!target) openChat('ALL', 'Groupe HAVIX (Tous)'); document.getElementById('doc-input')?.click(); }
function inviteViaWhatsApp() { window.open(`https://wa.me{encodeURIComponent("Rejoins-moi sur HAVIX : https://github.io")}`, "_blank"); }
function getTime() { const d = new Date(); return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); }

function toggleStickers() { const p = document.getElementById('sticker-panel'); if (p) p.style.display = (p.style.display === 'flex') ? 'none' : 'flex'; }
async function sendSticker(e) { document.getElementById('sticker-panel').style.display = 'none'; await pushMsg({ sender: me, to: target || 'ALL', type: 'sticker', text: e, time: getTime(), timestamp: Date.now() }); }

function sendDocument(e) {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2097152) { alert("Max 2 Mo"); e.target.value = ''; return; }
    const r = new FileReader();
    r.onload = async ev => { await pushMsg({ sender: me, to: target || 'ALL', type: 'document', fileName: f.name, media: ev.target.result, time: getTime(), timestamp: Date.now() }); };
    r.readAsDataURL(f); e.target.value = '';
}

function sendImage(e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
        const img = new Image();
        img.onload = async () => {
            const c = document.createElement('canvas'), s = Math.min(1, 450 / img.width);
            c.width = img.width * s; c.height = img.height * s;
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            await pushMsg({ sender: me, to: target || 'ALL', type: 'image', media: c.toDataURL('image/jpeg', 0.65), time: getTime(), timestamp: Date.now() });
        };
        img.src = ev.target.result;
    };
    r.readAsDataURL(f); e.target.value = '';
}

async function toggleVoice() {
    const btn = document.getElementById('voice-btn');
    if (!isRec) {
        try {
            const st = await navigator.mediaDevices.getUserMedia({ audio: true });
            rec = new MediaRecorder(st); chunks = [];
            rec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
            rec.onstop = () => {
                const r = new FileReader();
                r.onloadend = async () => { await pushMsg({ sender: me, to: target || 'ALL', type: 'audio', media: r.result, time: getTime(), timestamp: Date.now() }); };
                r.readAsDataURL(new Blob(chunks, { type: 'audio/webm' }));
                st.getTracks().forEach(t => t.stop());
            };
            rec.start(); isRec = true; btn.textContent = '⏹️'; btn.classList.add('recording');
        } catch (e) { alert("Micro refusé"); }
    } else { rec.stop(); isRec = false; btn.textContent = '🎤'; btn.classList.remove('recording'); }
}

async function startCall(isVid) {
    if (!target) openChat('ALL', 'Groupe HAVIX (Tous)');
    const rm = (target === 'ALL') ? 'HAVIX-Group-Room' : 'HAVIX-' + [me, target].sort().join('').replace(/[^a-zA-Z0-9]/g, '');
    const url = `https://jit.si{rm}#config.startWithVideoMuted=${!isVid}`;
    openCallFrame(url, isVid);
    await pushMsg({ sender: me, to: target, type: 'call', isVideo: isVid, callUrl: url, time: getTime(), timestamp: Date.now() });
}
function openCallFrame(url, isVid) { document.getElementById('call-status').textContent = isVid ? '📹 Appel Vidéo...' : '📞 Appel Audio...'; document.getElementById('call-frame').src = url; document.getElementById('call-container').style.display = 'block'; }
function endCall() { document.getElementById('call-frame').src = ''; document.getElementById('call-container').style.display = 'none'; }

function toggleStar(id, btn) {
    if (stars.has(id)) { stars.delete(id); btn.textContent = '☆'; } else { stars.add(id); btn.textContent = '⭐'; }
    localStorage.setItem('havix_starred', JSON.stringify(Array.from(stars)));
}
async function deleteMessage(id, btn) {
    if (!confirm("Supprimer ce message ?")) return;
    btn.closest('.msg-bubble')?.remove();
    if (!id.startsWith('tmp_')) try { await fetch(`${DB}/messages/${id}.json`, { method: 'DELETE' }); } catch (e) {}
}

function appendBubble(id, m) {
    if (shown.has(id)) return; shown.add(id);
    const box = document.getElementById('messages-container'); if (!box) return;
    const div = document.createElement('div');
    const mine = (m.sender === me);
    div.className = mine ? 'msg-bubble msg-mine' : 'msg-bubble msg-other';
    let body = `<p>${m.text || ''}</p>`;