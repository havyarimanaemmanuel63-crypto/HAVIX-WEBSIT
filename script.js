import { initializeApp } from "https://gstatic.com";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp } from "https://gstatic.com";

const firebaseConfig = {
    apiKey: "VOTRE_API_KEY",
    authDomain: "VOTRE_PROJECT_://firebaseapp.com",
    projectId: "VOTRE_PROJECT_ID",
    storageBucket: "VOTRE_PROJECT_://appspot.com",
    messagingSenderId: "VOTRE_SENDER_ID",
    appId: "VOTRE_APP_ID"
};

let db = null;
if (firebaseConfig.apiKey && firebaseConfig.apiKey !== "VOTRE_API_KEY") {
    try { db = getFirestore(initializeApp(firebaseConfig)); } catch (e) { console.error(e); }
}

let currentUser = localStorage.getItem("havix_user") || "Utilisateur HAVIX";
let currentChatId = "ALL";
let currentFilter = "ALL";
let contacts = JSON.parse(localStorage.getItem("havix_contacts") || '[{"id":"ALL","name":"Groupe HAVIX (Tous)","group":true,"favorite":true,"unread":0}]');
let localMessages = JSON.parse(localStorage.getItem("havix_messages") || "[]");
let mediaRecorder = null;
let audioChunks = [];

const myNameLabel = document.getElementById("my-name-label");
if (myNameLabel) myNameLabel.textContent = currentUser;

window.openModal = (id) => { const el = document.getElementById(id); if (el) el.style.display = "flex"; };
window.closeModal = (id) => { const el = document.getElementById(id); if (el) el.style.display = "none"; };
window.toggleMenu = () => { const m = document.getElementById("dropdown-menu"); if (m) m.style.display = m.style.display === "block" ? "none" : "block"; };

window.menuAction = (action) => {
    const m = document.getElementById("dropdown-menu");
    if (m) m.style.display = "none";
    if (action === "new_contact") window.openModal("contact-modal");
    if (action === "rename") {
        const name = prompt("Entrez votre nom :", currentUser);
        if (name && name.trim()) { currentUser = name.trim(); localStorage.setItem("havix_user", currentUser); if (myNameLabel) myNameLabel.textContent = currentUser; }
    }
    if (action === "mark_read") { contacts.forEach(c => c.unread = 0); window.renderContactList(); }
    if (action === "broadcast") window.openChat("ALL", "Diffusion HAVIX");
};

window.inviteViaWhatsApp = () => {
    const text = encodeURIComponent("Rejoins-moi sur HAVIX : " + window.location.href);
    window.open("https://wa.me" + text, "_blank");
};

window.startCall = (isVideo = true) => {
    window.openChat(currentChatId, document.getElementById("active-chat-title")?.textContent || "Groupe HAVIX (Tous)");
    const box = document.getElementById("call-container");
    const frame = document.getElementById("call-frame");
    if (box && frame) {
        const room = "HAVIX_" + currentChatId.replace(/[^a-zA-Z0-9]/g, "");
        frame.src = "https://jit.si" + room + (isVideo ? "" : "#config.startWithVideoMuted=true");
        box.style.display = "block";
    }
};

window.endCall = () => {
    const box = document.getElementById("call-container");
    const frame = document.getElementById("call-frame");
    if (frame) frame.src = "";
    if (box) box.style.display = "none";
};
window.saveContact = () => {
    const n = document.getElementById("new-contact-name");
    const p = document.getElementById("new-contact-phone");
    if (!n || !n.value.trim()) return alert("Veuillez entrer un nom.");
    contacts.push({ id: (p && p.value.trim()) || "user_" + Date.now(), name: n.value.trim(), phone: p ? p.value.trim() : "", group: false, favorite: false, unread: 0 });
    localStorage.setItem("havix_contacts", JSON.stringify(contacts));
    n.value = ""; if (p) p.value = "";
    window.closeModal("contact-modal");
    window.renderContactList();
};

window.setFilter = (filter, btn) => {
    currentFilter = filter;
    document.querySelectorAll(".pill").forEach(p => p.classList.remove("active"));
    if (btn) btn.classList.add("active");
    window.renderContactList();
};

window.renderContactList = () => {
    const list = document.getElementById("chat-list");
    if (!list) return;
    const search = (document.getElementById("search-input")?.value || "").toLowerCase();
    list.innerHTML = "";
    contacts.filter(c => c.name.toLowerCase().includes(search)).filter(c => {
        if (currentFilter === "UNREAD") return c.unread > 0;
        if (currentFilter === "FAVORITES") return c.favorite;
        if (currentFilter === "GROUPS") return c.group;
        return true;
    }).forEach(c => {
        const div = document.createElement("div");
        div.className = "chat-item";
        div.style.cssText = "display:flex;align-items:center;gap:12px;padding:12px;cursor:pointer;border-bottom:1px solid #f0f2f5;";
        div.innerHTML = `<div class="avatar">${c.name.charAt(0).toUpperCase()}</div><div style="flex:1;"><div style="font-weight:600;">${c.name}</div><div style="font-size:0.8rem;color:#667781;">Cliquez pour discuter</div></div>`;
        div.onclick = () => window.openChat(c.id, c.name);
        list.appendChild(div);
    });
};

window.openChat = (chatId, title) => {
    currentChatId = chatId;
    document.getElementById("welcome-screen").style.display = "none";
    document.getElementById("active-chat").style.display = "flex";
    document.getElementById("active-chat-title").textContent = title;
    document.getElementById("active-avatar").textContent = title.charAt(0).toUpperCase();
    document.getElementById("app-shell").classList.add("chat-open");
    listenMessages();
};

window.closeMobileChat = () => {
    document.getElementById("app-shell").classList.remove("chat-open");
    document.getElementById("active-chat").style.display = "none";
    document.getElementById("welcome-screen").style.display = "flex";
};

function renderBubble(container, msg) {
    if (msg.chatId && msg.chatId !== currentChatId && currentChatId !== "ALL") return;
    const isMe = msg.sender === currentUser;
    const b = document.createElement("div");
    b.style.cssText = `max-width:75%;padding:8px 12px;margin:6px;border-radius:8px;align-self:${isMe ? "flex-end" : "flex-start"};background:${isMe ? "#d9fdd3" : "#ffffff"};box-shadow:0 1px 1px rgba(0,0,0,0.1);`;
    b.innerHTML = `<div style="font-size:0.72rem;font-weight:bold;color:#008069;">${msg.sender}</div><div>${msg.content}</div>`;
    container.appendChild(b);
}

function listenMessages() {
    const c = document.getElementById("messages-container");
    if (!c) return;
    if (db) {
        onSnapshot(query(collection(db, "messages"), orderBy("createdAt", "asc")), (snap) => {
            c.innerHTML = ""; snap.forEach(d => renderBubble(c, d.data())); c.scrollTop = c.scrollHeight;
        });
    } else {
        c.innerHTML = ""; localMessages.forEach(m => renderBubble(c, m)); c.scrollTop = c.scrollHeight;
    }
}

async function saveMessageData(payload) {
    if (db) { await addDoc(collection(db, "messages"), { ...payload, createdAt: serverTimestamp() }); }
    else { localMessages.push({ ...payload, createdAt: Date.now() }); localStorage.setItem("havix_messages", JSON.stringify(localMessages)); listenMessages(); }
}

window.sendMessage = async () => {
    const i = document.getElementById("message-input");
    if (!i || !i.value.trim()) return;
    const text = i.value.trim(); i.value = "";
    await saveMessageData({ chatId: currentChatId, sender: currentUser, content: text, type: "text" });
};

window.toggleStickers = () => { const p = document.getElementById("sticker-panel"); if (p) p.style.display = p.style.display === "flex" ? "none" : "flex"; };
window.sendSticker = async (e) => { document.getElementById("sticker-panel").style.display = "none"; await saveMessageData({ chatId: currentChatId, sender: currentUser, content: `<span style="font-size:2rem;">${e}</span>`, type: "sticker" }); };
window.quickSendDocument = () => { window.openChat("ALL", "Groupe HAVIX (Tous)"); document.getElementById("doc-input")?.click(); };
window.sendDocument = async (ev) => { const f = ev.target.files[0]; if (f) await saveMessageData({ chatId: currentChatId, sender: currentUser, content: `Document : <strong>${f.name}</strong>`, type: "document" }); };
window.sendImage = (ev) => { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = async (e) => { await saveMessageData({ chatId: currentChatId, sender: currentUser, content: `<img src="${e.target.result}" style="max-width:220px;border-radius:8px;">`, type: "image" }); }; r.readAsDataURL(f); };

window.toggleVoice = async () => {
    const btn = document.getElementById("voice-btn");
    if (mediaRecorder && mediaRecorder.state === "recording") { mediaRecorder.stop(); if (btn) btn.style.color = ""; return; }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream); audioChunks = [];
        mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
        mediaRecorder.onstop = () => {
            const r = new FileReader();
            r.onloadend = async () => { await saveMessageData({ chatId: currentChatId, sender: currentUser, content: `<audio controls src="${r.result}" style="max-width:200px;"></audio>`, type: "audio" }); };
            r.readAsDataURL(new Blob(audioChunks, { type: "audio/webm" }));
            stream.getTracks().forEach(t => t.stop());
        };
        mediaRecorder.start(); if (btn) btn.style.color = "red";
    } catch (err) { alert("Microphone indisponible : " + err.message); }
};

window.renderContactList();
