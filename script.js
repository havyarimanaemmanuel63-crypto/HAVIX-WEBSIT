const DB = "https://firebaseio.com";
const SITE_URL = "https://havix-chat.web.app";

let me = localStorage.getItem('havix_user') || ("Emmanuel_" + Math.floor(10 + Math.random() * 89));
localStorage.setItem('havix_user', me);

let target = null;
let filter = 'ALL';
let users = [];
let shown = new Set();
let stars = new Set(JSON.parse(localStorage.getItem('havix_starred') || '[]'));
let contacts = JSON.parse(localStorage.getItem('havix_my_contacts') || '[]');
let rec = null;
let chunks = [];
let isRec = false;

const lbl = document.getElementById('my-name-label');
if (lbl) lbl.textContent = me;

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
    else if (a === 'broadcast') openChat('ALL', 'HAVIX Group (All)');
    else if (a === 'linked') alert("HAVIX Link:\n" + SITE_URL);
    else if (a === 'starred') {
        filter = 'STARRED';
        if (!target) openChat('ALL', 'Starred ⭐');
        else reloadMessages();
    } else if (a === 'mark_read') {
        filter = 'ALL';
        reloadMessages();
        alert("All marked as read ✅");
    } else if (a === 'rename') {
        const n = prompt("Your name:", me);
        if (n && n.trim()) {
            me = n.trim();
            localStorage.setItem('havix_user', me);
            if (lbl) lbl.textContent = me;
            regUser(me);
        }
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
    try {
        await fetch(`${DB}/users/${k}.json`, {
            method: 'PUT',
            body: JSON.stringify({ name: n, lastSeen: Date.now() })
        });
    } catch (e) {}
}
async function saveContact() {
    const nameInput = document.getElementById('new-contact-name');
    const phoneInput = document.getElementById('new-contact-phone');
    const name = nameInput.value.trim();
    let phone = phoneInput.value.trim().replace(/\D/g, '');

    if (!name) return alert("Please enter a name.");
    if (phone.length === 8) phone = "257" + phone;

    contacts = contacts.filter(c => c.name.toLowerCase() !== name.toLowerCase());
    contacts.push({ name, phone });
    localStorage.setItem('havix_my_contacts', JSON.stringify(contacts));

    await regUser(name);
    nameInput.value = '';
    phoneInput.value = '';
    closeModal('contact-modal');
    await loadUsers();
    openChat(name, name);

    if (phone && confirm(`Contact "${name}" added! Invite via WhatsApp?`)) {
        window.open("https://wa.me" + phone + "?text=" + encodeURIComponent("Join me on HAVIX: " + SITE_URL), "_blank");
    }
}

async function loadUsers() {
    try {
        const res = await fetch(`${DB}/users.json`);
        const d = await res.json();
        const m = new Map();
        const now = Date.now();

        contacts.forEach(c => {
            if (c.name !== me) m.set(c.name.toLowerCase(), { name: c.name, online: false });
        });

        if (d) {
            Object.values(d).forEach(u => {
                if (u && u.name && u.name !== me) {
                    m.set(u.name.toLowerCase(), { name: u.name, online: (now - (u.lastSeen || 0)) < 15000 });
                }
            });
        }

        users = Array.from(m.values());
        renderList();
    } catch (e) {}
}

function renderList() {
    const list = document.getElementById('chat-list');
    if (!list) return;
    const q = (document.getElementById('search-input')?.value || '').toLowerCase();
    list.innerHTML = '';

    if ('havix group all'.includes(q)) {
        const g = document.createElement('div');
        g.className = 'chat-item' + (target === 'ALL' ? ' active' : '');
        g.onclick = () => openChat('ALL', 'HAVIX Group (All)');
        g.innerHTML = `<div class="avatar" style="background:#008069;">📢</div><div class="chat-info"><div class="chat-top"><span class="chat-name">HAVIX Group (All)</span><span class="chat-time" style="color:#008069;">🟢 Live</span></div><div class="chat-preview">Community discussion</div></div>`;
        list.appendChild(g);
    }

    if (filter === 'GROUPS') return;

    users.filter(u => u.name.toLowerCase().includes(q)).forEach(u => {
        const item = document.createElement('div');
        item.className = 'chat-item' + (target === u.name ? ' active' : '');
        item.onclick = () => openChat(u.name, u.name);
        item.innerHTML = `<div class="avatar">${u.name[0].toUpperCase()}</div><div class="chat-info"><div class="chat-top"><span class="chat-name">${u.name}</span><span class="chat-time">${u.online ? '🟢 Online' : 'HAVIX'}</span></div><div class="chat-preview">Chat with ${u.name}</div></div>`;
        list.appendChild(item);
    });
}

function openChat(t, title) {
    target = t;
    const welcome = document.getElementById('welcome-screen');
    const active = document.getElementById('active-chat');
    if (welcome) welcome.style.display = 'none';
    if (active) active.style.display = 'flex';
    document.getElementById('active-chat-title').textContent = title;
    document.getElementById('active-avatar').textContent = (t === 'ALL') ? '📢' : title[0].toUpperCase();
    document.getElementById('app-shell')?.classList.add('chat-open');
    renderList();
    reloadMessages();
}

function closeMobileChat() {
    document.getElementById('app-shell')?.classList.remove('chat-open');
}

function inviteViaWhatsApp() {
    window.open("https://wa.me" + encodeURIComponent("Join me on HAVIX: " + SITE_URL), "_blank");
}

function getTime() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function toggleStickers() {
    const p = document.getElementById('sticker-panel');
    if (p) p.style.display = (p.style.display === 'flex') ? 'none' : 'flex';
}

async function pushMsg(payload) {
    try {
        await fetch(`${DB}/messages.json`, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        await loadMessages();
    } catch (e) {
        alert("Network error sending message.");
    }
}

async function sendMessage() {
    const inp = document.getElementById('msg-input');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    await pushMsg({
        sender: me,
        to: target || 'ALL',
        type: 'text',
        text: txt,
        read: false,
        time: getTime(),
        timestamp: Date.now()
    });
}

async function sendSticker(e) {
    const p = document.getElementById('sticker-panel');
    if (p) p.style.display = 'none';
    await pushMsg({
        sender: me,
        to: target || 'ALL',
        type: 'sticker',
        text: e,
        read: false,
        time: getTime(),
        timestamp: Date.now()
    });
}

function sendDocument(e) {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 2097152) {
        alert("Max file size is 2 MB");
        e.target.value = '';
        return;
    }
    const r = new FileReader();
    r.onload = async ev => {
        await pushMsg({
            sender: me,
            to: target || 'ALL',
            type: 'document',
            fileName: f.name,
            media: ev.target.result,
            read: false,
            time: getTime(),
            timestamp: Date.now()
        });
    };
    r.readAsDataURL(f);
    e.target.value = '';
}
function sendImage(e) {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
        const img = new Image();
        img.onload = async () => {
            const c = document.createElement('canvas');
            const s = Math.min(1, 450 / img.width);
            c.width = img.width * s;
            c.height = img.height * s;
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            await pushMsg({
                sender: me,
                to: target || 'ALL',
                type: 'image',
                media: c.toDataURL('image/jpeg', 0.65),
                read: false,
                time: getTime(),
                timestamp: Date.now()
            });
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
            rec.ondataavailable = ev => { if (ev.data.size > 0) chunks.push(ev.data); };
            rec.onstop = () => {
                const blob = new Blob(chunks, { type: 'audio/webm' });
                const r = new FileReader();
                r.onload = async ev => {
                    await pushMsg({
                        sender: me,
                        to: target || 'ALL',
                        type: 'audio',
                        media: ev.target.result,
                        read: false,
                        time: getTime(),
                        timestamp: Date.now()
                    });
                };
                r.readAsDataURL(blob);
                st.getTracks().forEach(t => t.stop());
            };
            rec.start();
            isRec = true;
            btn.classList.add('recording');
        } catch (err) {
            alert("Microphone access denied.");
        }
    } else {
        rec.stop();
        isRec = false;
        btn.classList.remove('recording');
    }
}

function toggleStar(id) {
    if (stars.has(id)) stars.delete(id);
    else stars.add(id);
    localStorage.setItem('havix_starred', JSON.stringify(Array.from(stars)));
    reloadMessages();
}

function reloadMessages() {
    shown.clear();
    const box = document.getElementById('messages-box');
    if (box) box.innerHTML = '';
    loadMessages();
}

async function loadMessages() {
    if (!target) return;
    const box = document.getElementById('messages-box');
    if (!box) return;
    try {
        const res = await fetch(`${DB}/messages.json`);
        const data = await res.json();
        if (!data) return;

        Object.entries(data).forEach(([id, m]) => {
            if (!m || shown.has(id)) return;
            if (filter === 'STARRED' && !stars.has(id)) return;

            const isGroup = (target === 'ALL' && m.to === 'ALL');
            const isDirect = (target !== 'ALL' && ((m.sender === me && m.to === target) || (m.sender === target && m.to === me)));
            if (!isGroup && !isDirect) return;

            shown.add(id);
            const div = document.createElement('div');
            const isMe = (m.sender === me);
            div.className = 'msg ' + (isMe ? 'me' : 'them');

            let body = '';
            if (m.type === 'sticker') body = `<div style="font-size:2.4rem;">${m.text}</div>`;
            else if (m.type === 'image') body = `<img src="${m.media}" alt="Image">`;
            else if (m.type === 'audio') body = `<audio controls src="${m.media}"></audio>`;
            else if (m.type === 'document') body = `<a href="${m.media}" download="${m.fileName || 'file'}" style="color:#0284c7;font-weight:bold;">📄 ${m.fileName || 'Download Document'}</a>`;
            else body = `<div>${m.text || ''}</div>`;

            const senderTag = !isMe ? `<div class="msg-sender">${m.sender}</div>` : '';
            const starIcon = stars.has(id) ? '⭐' : '☆';

            div.innerHTML = `${senderTag}${body}<div class="msg-meta"><button class="star-btn" onclick="toggleStar('${id}')">${starIcon}</button><span>${m.time || ''}</span></div>`;
            box.appendChild(div);
            box.scrollTop = box.scrollHeight;
        });
    } catch (e) {}
}

regUser(me);
loadUsers();
setInterval(() => {
    regUser(me);
    loadUsers();
    loadMessages();
}, 2500);
