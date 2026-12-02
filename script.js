let me = localStorage.getItem('havix_user') || ("Emmanuel_" + Math.floor(10 + Math.random() * 89));
localStorage.setItem('havix_user', me);

let target = null;
let filter = 'ALL';
let contacts = JSON.parse(localStorage.getItem('havix_my_contacts') || '[]');
let messages = JSON.parse(localStorage.getItem('havix_messages') || '[]');
let rec = null, chunks = [], isRec = false;

const APP_URL = window.location.href;

document.addEventListener('DOMContentLoaded', () => {
    const lbl = document.getElementById('my-name-label');
    if (lbl) lbl.textContent = me;
    renderList();
});

function toggleMenu() {
    const m = document.getElementById('dropdown-menu');
    if (m) m.style.display = (m.style.display === 'flex') ? 'none' : 'flex';
}

function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'flex';
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
}

function menuAction(a) {
    toggleMenu();
    if (a === 'new_contact') openModal('contact-modal');
    else if (a === 'broadcast') openChat('ALL', 'Groupe HAVIX (Tous)');
    else if (a === 'linked') alert("Lien HAVIX :\n" + APP_URL);
    else if (a === 'starred') {
        filter = 'STARRED';
        if (!target) openChat('ALL', 'Favoris ⭐');
        else reloadMessages();
    }
    else if (a === 'mark_read') {
        filter = 'ALL';
        reloadMessages();
        alert("Tout est lu ✅");
    }
    else if (a === 'rename') {
        const n = prompt("Votre nom :", me);
        if (n && n.trim()) {
            me = n.trim();
            localStorage.setItem('havix_user', me);
            const lbl = document.getElementById('my-name-label');
            if (lbl) lbl.textContent = me;
        }
    }
}

function setFilter(f, btn) {
    filter = f;
    document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderList();
}

function saveContact() {
    const nameInput = document.getElementById('new-contact-name');
    const phoneInput = document.getElementById('new-contact-phone');
    const name = nameInput.value.trim();
    let phone = phoneInput.value.trim().replace(/\D/g, '');

    if (!name) return alert("Entrez un nom.");
    if (phone.length === 8) phone = "257" + phone;

    contacts = contacts.filter(c => c.name.toLowerCase() !== name.toLowerCase());
    contacts.push({ name, phone, favorite: false });
    localStorage.setItem('havix_my_contacts', JSON.stringify(contacts));

    nameInput.value = '';
    phoneInput.value = '';
    closeModal('contact-modal');
    renderList();
    openChat(name, name);

    if (phone && confirm(`Contact "${name}" ajouté ! L'inviter sur WhatsApp ?`)) {
        window.open(`https://wa.me{phone}?text=${encodeURIComponent("Rejoins-moi sur HAVIX : " + APP_URL)}`, "_blank");
    }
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

    contacts
        .filter(c => c.name.toLowerCase().includes(q))
        .forEach(c => {
            const item = document.createElement('div');
            item.className = 'chat-item' + (target === c.name ? ' active' : '');
            item.onclick = () => openChat(c.name, c.name);
            item.innerHTML = `<div class="avatar">${c.name[0].toUpperCase()}</div><div class="chat-info"><div class="chat-top"><span class="chat-name">${c.name}</span><span class="chat-time">HAVIX</span></div><div class="chat-preview">Discuter avec ${c.name}</div></div>`;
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

function closeMobileChat() {
    document.getElementById('app-shell').classList.remove('chat-open');
}

function quickSendDocument() {
    if (!target) openChat('ALL', 'Groupe HAVIX (Tous)');
    document.getElementById('doc-input')?.click();
}

function inviteViaWhatsApp() {
    window.open(`https://wa.me{encodeURIComponent("Rejoins-moi sur HAVIX : " + APP_URL)}`, "_blank");
}

function getTime() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function pushMsg(msg) {
    messages.push(msg);
    localStorage.setItem('havix_messages', JSON.stringify(messages));
    reloadMessages();
}

function sendMessage() {
    const input = document.getElementById('message-input');
    const text = input.value.trim();
    if (!text) return;
    pushMsg({ sender: me, to: target || 'ALL', type: 'text', text: text, time: getTime() });
    input.value = '';
}

function reloadMessages() {
    const container = document.getElementById('messages-container');
    if (!container) return;
    container.innerHTML = '';

    const filtered = messages.filter(m => m.to === (target || 'ALL'));
    filtered.forEach(m => {
        const div = document.createElement('div');
        div.className = 'message ' + (m.sender === me ? 'sent' : 'received');
        let content = '';
        if (m.type === 'text' || m.type === 'sticker') content = `<div>${m.text}</div>`;
        else if (m.type === 'image') content = `<img src="${m.media}" style="max-width:200px; border-radius:8px;">`;
        else if (m.type === 'document') content = `<a href="${m.media}" download="${m.fileName}">📄 ${m.fileName}</a>`;
        else if (m.type === 'audio') content = `<audio controls src="${m.media}"></audio>`;

        div.innerHTML = `<small><strong>${m.sender}</strong></small>${content}<div style="font-size:0.7rem; text-align:right; opacity:0.7;">${m.time}</div>`;
        container.appendChild(div);
    });
    container.scrollTop = container.scrollHeight;
}

function toggleStickers() {
    const p = document.getElementById('sticker-panel');
    if (p) p.style.display = (p.style.display === 'flex') ? 'none' : 'flex';
}

function sendSticker(e) {
    document.getElementById('sticker-panel').style.display = 'none';
    pushMsg({ sender: me, to: target || 'ALL', type: 'sticker', text: e, time: getTime() });
}

function sendDocument(e) {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 2097152) { alert("Max 2 Mo"); e.target.value = ''; return; }
    const r = new FileReader();
    r.onload = ev => pushMsg({ sender: me, to: target || 'ALL', type: 'document', fileName: f.name, media: ev.target.result, time: getTime() });
    r.readAsDataURL(f);
    e.target.value = '';
}

function sendImage(e) {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas'), s = Math.min(1, 450 / img.width);
            c.width = img.width * s; c.height = img.height * s;
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            pushMsg({ sender: me, to: target || 'ALL', type: 'image', media: c.toDataURL('image/jpeg', 0.65), time: getTime() });
        };
        img.src = ev.target.result;
    };
    r.readAsDataURL(f);
    e.target.value = '';
}

async function toggleVoice() {
    const btn = document.getElementById('voice-btn');
    if (!isRec) {
        try {
            const st = await navigator.mediaDevices.getUserMedia({ audio: true });
            rec = new MediaRecorder(st);
            chunks = [];
            rec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
            rec.onstop = () => {
                const r = new FileReader();
                r.onloadend = () => pushMsg({ sender: me, to: target || 'ALL', type: 'audio', media: r.result, time: getTime() });
                r.readAsDataURL(new Blob(chunks, { type: 'audio/webm' }));
                st.getTracks().forEach(t => t.stop());
            };
            rec.start();
            isRec = true;
            btn.textContent = '⏹️';
            btn.classList.add('recording');
        } catch (e) { alert("Micro refusé"); }
    } else {
        rec.stop();
        isRec = false;
        btn.textContent = '🎤';
        btn.classList.remove('recording');
    }
}

function startCall(isVid) {
    if (!target) openChat('ALL', 'Groupe HAVIX (Tous)');
    const room = "HAVIX_" + (target || 'ALL').replace(/[^a-zA-Z0-9]/g, '');
    const container = document.getElementById('call-container');
    const frame = document.getElementById('call-frame');
    const status = document.getElementById('call-status');

    status.textContent = isVid ? "📹 Appel vidéo en cours..." : "📞 Appel audio en cours...";
    container.style.display = 'block';
    frame.src = `https://jit.si{room}#config.startWithVideoMuted=${!isVid}`;
}

function endCall() {
    const container = document.getElementById('call-container');
    const frame = document.getElementById('call-frame');
