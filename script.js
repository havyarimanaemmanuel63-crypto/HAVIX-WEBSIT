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
let knownMsgCount = null;

const lbl = document.getElementById('my-name-label');
if (lbl) lbl.textContent = me;

function playNotifySound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
    } catch (e) {}
}

async function deleteMessage(id) {
    if (!confirm("Delete this message for everyone?")) return;
    try {
        await fetch(`${DB}/messages/${id}.json`, {
            method: 'DELETE'
        });
        const row = document.getElementById('msg-' + id);
        if (row) row.remove();
        shown.delete(id);
    } catch (e) {
        alert("Failed to delete message.");
    }
}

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
                media: c.toDataURL('image/jpeg', 0.7),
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

async function toggleAudio() {
    const btn = document.getElementById('mic-btn');
    if (!isRec) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            rec = new MediaRecorder(stream);
            chunks = [];
            rec.ondataavailable = e => chunks.push(e.data);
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
                stream.getTracks().forEach(t => t.stop());
            };
            rec.start();
            isRec = true;
            if (btn) btn.textContent = '⏹️';
        } catch (err) {
            alert("Microphone access denied.");
        }
    } else {
        rec.stop();
        isRec = false;
        if (btn) btn.textContent = '🎤';
    }
}

function toggleStar(id) {
    if (stars.has(id)) stars.delete(id);
    else stars.add(id);
    localStorage.setItem('havix_starred', JSON.stringify([...stars]));
    reloadMessages();
}

function reloadMessages() {
    const box = document.getElementById('messages-area');
    if (box) box.innerHTML = '';
    shown.clear();
    loadMessages();
}

async function markAsRead(id) {
    try {
        await fetch(`${DB}/messages/${id}/read.json`, {
            method: 'PUT',
            body: JSON.stringify(true)
        });
    } catch (e) {}
}

async function loadMessages() {
    try {
        const res = await fetch(`${DB}/messages.json`);
        const data = await res.json();
        const entries = data ? Object.entries(data) : [];

        if (knownMsgCount !== null && entries.length > knownMsgCount) {
            const lastMsg = entries[entries.length - 1]?.[1];
            if (lastMsg && lastMsg.sender !== me) {
                playNotifySound();
            }
        }
        knownMsgCount = entries.length;

        if (!target) return;
        const box = document.getElementById('messages-area');
        if (!box) return;

        const activeIds = new Set(entries.map(([id]) => id));
        shown.forEach(oldId => {
            if (!activeIds.has(oldId)) {
                document.getElementById('msg-' + oldId)?.remove();
                shown.delete(oldId);
            }
        });

        entries.forEach(([id, m]) => {
            if (!m) return;
            const isGroup = (target === 'ALL' && m.to === 'ALL');
            const isDirect = (target !== 'ALL') && ((m.sender === me && m.to === target) || (m.sender === target && m.to === me));
            if (!isGroup && !isDirect) return;
            if (filter === 'STARRED' && !stars.has(id)) return;

            const isMe = (m.sender === me);
            if (!isMe && !m.read) markAsRead(id);

            const existingTick = document.getElementById('tick-' + id);
            if (existingTick) {
                if (m.read) existingTick.style.color = '#53bdeb';
                return;
            }
            if (shown.has(id)) return;
            shown.add(id);

            const row = document.createElement('div');
            row.id = 'msg-' + id;
            row.className = 'msg-row ' + (isMe ? 'sent' : 'received');

            let content = '';
            if (m.type === 'image') content = `<img src="${m.media}" style="max-width:220px;border-radius:8px;display:block;margin-bottom:4px;">`;
            else if (m.type === 'audio') content = `<audio controls src="${m.media}" style="max-width:220px;"></audio>`;
            else if (m.type === 'document') content = `<a href="${m.media}" download="${m.fileName || 'file'}" style="color:#008069;font-weight:bold;">📄 ${m.fileName || 'Document'}</a>`;
            else if (m.type === 'sticker') content = `<div style="font-size:2.4rem;">${m.text}</div>`;
            else content = `<div>${m.text || ''}</div>`;

            const senderLabel = (!isMe && target === 'ALL') ? `<div style="font-size:0.75rem;font-weight:bold;color:#008069;margin-bottom:2px;">${m.sender}</div>` : '';
            const tickHtml = isMe ? `<span id="tick-${id}" style="margin-left:4px;font-weight:bold;color:${m.read ? '#53bdeb' : '#8696a0'};">✓✓</span>` : '';
            const deleteBtn = isMe ? `<span onclick="deleteMessage('${id}')" title="Delete" style="cursor:pointer;margin-left:6px;font-size:0.8rem;">🗑️</span>` : '';
            const starIcon = stars.has(id) ? '⭐' : '☆';

            row.innerHTML = `<div class="bubble">${senderLabel}${content}<div class="msg-meta"><span onclick="toggleStar('${id}')" style="cursor:pointer;margin-right:6px;">${starIcon}</span><span>${m.time || ''}</span>${tickHtml}${deleteBtn}</div></div>`;
            box.appendChild(row);
            box.scrollTop = box.scrollHeight;
        });
    } catch (e) {}
}

window.toggleMenu = toggleMenu;
window.openModal = openModal;
window.closeModal = closeModal;
window.menuAction = menuAction;
window.setFilter = setFilter;
window.saveContact = saveContact;
window.openChat = openChat;
window.closeMobileChat = closeMobileChat;
window.inviteViaWhatsApp = inviteViaWhatsApp;
window.toggleStickers = toggleStickers;
window.sendMessage = sendMessage;
window.sendSticker = sendSticker;
window.sendDocument = sendDocument;
window.sendImage = sendImage;
window.toggleAudio = toggleAudio;
window.toggleStar = toggleStar;
window.deleteMessage = deleteMessage;
window.renderList = renderList;

document.getElementById('msg-input')?.addEventListener('keypress', e => {
    if (e.key === 'Enter') sendMessage();
});

regUser(me);
loadUsers();
setInterval(() => {
    regUser(me);
    loadUsers();
    loadMessages();
}, 2500);
