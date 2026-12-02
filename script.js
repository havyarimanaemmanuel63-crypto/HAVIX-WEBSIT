const FIREBASE_DB_URL = "https://firebaseio.com";
let currentUser = localStorage.getItem('havix_user') || ("Emmanuel_" + Math.floor(10 + Math.random() * 89));
localStorage.setItem('havix_user', currentUser);

let selectedTarget = null;
let currentFilter = 'ALL';
let starredIds = new Set(JSON.parse(localStorage.getItem('havix_starred') || '[]'));
let savedContacts = JSON.parse(localStorage.getItem('havix_my_contacts') || '[]');
let allUsers = [];
let renderedIds = new Set();
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

document.getElementById('my-name-label').textContent = currentUser;

function toggleMenu() {
    const m = document.getElementById('dropdown-menu');
    m.style.display = (m.style.display === 'flex') ? 'none' : 'flex';
}

function openModal(id) { document.getElementById(id).style.display = 'flex'; }
function closeModal(id) { document.getElementById(id).style.display = 'none'; }

function menuAction(act) {
    toggleMenu();
    if (act === 'new_contact') openModal('contact-modal');
    else if (act === 'broadcast') openChat('ALL', 'Nouvelle diffusion / Groupe');
    else if (act === 'linked') alert("Appareils connectés :\nhttps://github.io");
    else if (act === 'starred') {
        currentFilter = 'STARRED';
        if (!selectedTarget) openChat('ALL', 'Messages importants ⭐');
        else reloadMessages();
    } else if (act === 'mark_read') {
        currentFilter = 'ALL';
        reloadMessages();
        alert("Tous les messages sont marqués comme lus ✅");
    } else if (act === 'rename') {
        const n = prompt("Votre nom :", currentUser);
        if (n && n.trim()) {
            currentUser = n.trim();
            localStorage.setItem('havix_user', currentUser);
            document.getElementById('my-name-label').textContent = currentUser;
            registerUser(currentUser);
        }
    }
}

function setFilter(filter, btn) {
    currentFilter = filter;
    document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderContactList();
}

async function registerUser(name) {
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    try {
        await fetch(`${FIREBASE_DB_URL}/users/${key}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, lastSeen: Date.now() })
        });
    } catch (e) {}
}

async function saveContact() {
    const name = document.getElementById('new-contact-name').value.trim();
    let phone = document.getElementById('new-contact-phone').value.trim().replace(/\D/g, '');
    if (!name) return alert("Entrez un nom.");
    if (phone.length === 8) phone = "257" + phone;

    savedContacts = savedContacts.filter(c => c.name.toLowerCase() !== name.toLowerCase());
    savedContacts.push({ name, phone });
    localStorage.setItem('havix_my_contacts', JSON.stringify(savedContacts));
    await registerUser(name);

    document.getElementById('new-contact-name').value = '';
    document.getElementById('new-contact-phone').value = '';
    closeModal('contact-modal');
    await loadUsers();
    openChat(name, name);

    if (phone && confirm(`Contact "${name}" enregistré ! L'inviter sur WhatsApp ?`)) {
        const msg = encodeURIComponent(`Bonjour ${name}, rejoins-moi sur HAVIX : https://github.io`);
        window.open(`https://wa.me{phone}?text=${msg}`, "_blank");
    }
}

async function loadUsers() {
    try {
        const res = await fetch(`${FIREBASE_DB_URL}/users.json`);
        const data = await res.json();
        const map = new Map();
        savedContacts.forEach(c => { if (c.name !== currentUser) map.set(c.name.toLowerCase(), c.name); });
        if (data) Object.values(data).forEach(u => { if (u && u.name && u.name !== currentUser) map.set(u.name.toLowerCase(), u.name); });
        allUsers = Array.from(map.values());
        renderContactList();
    } catch (e) {}
}

function renderContactList() {
    const list = document.getElementById('chat-list');
    const q = document.getElementById('search-input').value.toLowerCase();
    list.innerHTML = '';

    if ('groupe havix tous'.includes(q)) {
        const grp = document.createElement('div');
        grp.className = 'chat-item' + (selectedTarget === 'ALL' ? ' active' : '');
        grp.onclick = () => openChat('ALL', 'Groupe HAVIX (Tous)');
        grp.innerHTML = `
            <div class="avatar" style="background:#008069;">📢</div>
            <div class="chat-info">
                <div class="chat-top"><span class="chat-name">Groupe HAVIX (Tous)</span><span class="chat-time">En direct</span></div>
                <div class="chat-preview">Diffusion et discussion communautaire</div>
            </div>
        `;
        list.appendChild(grp);
    }

    if (currentFilter === 'GROUPS') return;

    allUsers.filter(n => n.toLowerCase().includes(q)).forEach(name => {
        const item = document.createElement('div');
        item.className = 'chat-item' + (selectedTarget === name ? ' active' : '');
        item.onclick = () => openChat(name, name);
        item.innerHTML = `
            <div class="avatar">${name.charAt(0).toUpperCase()}</div>
            <div class="chat-info">
                <div class="chat-top"><span class="chat-name">${name}</span><span class="chat-time">HAVIX</span></div>
                <div class="chat-preview">Appuyez pour discuter avec ${name}</div>
            </div>
        `;
        list.appendChild(item);
    });
}

function openChat(target, title) {
    selectedTarget = target;
    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('active-chat').style.display = 'flex';
    document.getElementById('active-chat-title').textContent = title;
    document.getElementById('active-avatar').textContent = (target === 'ALL') ? '📢' : title.charAt(0).toUpperCase();
    document.getElementById('app-shell').classList.add('chat-open');
    renderContactList();
    reloadMessages();
}

function closeMobileChat() {
    document.getElementById('app-shell').classList.remove('chat-open');
}

function quickSendDocument() {
    if (!selectedTarget) openChat('ALL', 'Groupe HAVIX (Tous)');
    document.getElementById('doc-input').click();
}

function inviteViaWhatsApp() {
    const msg = encodeURIComponent("Bonjour ! Rejoins-moi sur HAVIX : https://github.io");
    window.open(`https://wa.me{msg}`, "_blank");
}

function getTime() {
    const d = new Date();
    return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}

function toggleStickers() {
    const p = document.getElementById('sticker-panel');
    p.style.display = (p.style.display === 'flex') ? 'none' : 'flex';
}

async function sendSticker(emoji) {
    document.getElementById('sticker-panel').style.display = 'none';
    await pushMsg({ sender: currentUser, to: selectedTarget || 'ALL', type: 'sticker', text: emoji, time: getTime(), timestamp: Date.now() });
}

function sendDocument(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
        alert("Ce document dépasse 2 Mo.");
        e.target.value = '';
        return;
    }
    const r = new FileReader();
    r.onload = async ev => {
        await pushMsg({ sender: currentUser, to: selectedTarget || 'ALL', type: 'document', fileName: file.name, media: ev.target.result, time: getTime(), timestamp: Date.now() });
    };
    r.readAsDataURL(file);
    e.target.value = '';
}

function sendImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = ev => {
        const img = new Image();
        img.onload = async () => {
            const c = document.createElement('canvas');
            const s = Math.min(1, 450 / img.width);
            c.width = img.width * s; c.height = img.height * s;
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            await pushMsg({ sender: currentUser, to: selectedTarget || 'ALL', type: 'image', media: c.toDataURL('image/jpeg', 0.65), time: getTime(), timestamp: Date.now() });
        };
        img.src = ev.target.result;
    };
    r.readAsDataURL(file);
    e.target.value = '';
}

async function toggleVoice() {
    const btn = document.getElementById('voice-btn');
    if (!isRecording) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];
            mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
            mediaRecorder.onstop = () => {
                const blob = new Blob(audioChunks, { type: 'audio/webm' });
                const r = new FileReader();
                r.onloadend = async () => {
                    await pushMsg({ sender: currentUser, to: selectedTarget || 'ALL', type: 'audio', media: r.result, time: getTime(), timestamp: Date.now() });
                };
                r.readAsDataURL(blob);
                stream.getTracks().forEach(t => t.stop());
            };
            mediaRecorder.start();
            isRecording = true;
            btn.textContent = '⏹️';
            btn.classList.add('recording');
        } catch (e) { alert("Micro non autorisé."); }
    } else {
        mediaRecorder.stop();
        isRecording = false;
        btn.textContent = '🎤';
        btn.classList.remove('recording');
    }
}

async function startCall(isVideo) {
    if (!selectedTarget) openChat('ALL', 'Groupe HAVIX (Tous)');
    const room = (selectedTarget === 'ALL') ? 'HAVIX-Group-Room' : 'HAVIX-' + [currentUser, selectedTarget].sort().join('').replace(/[^a-zA-Z0-9]/g, '');
