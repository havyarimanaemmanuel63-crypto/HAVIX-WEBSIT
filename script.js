import { initializeApp } from "https://gstatic.com";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp } from "https://gstatic.com";

// ⚠️ REMPLACEZ PAR VOTRE CONFIGURATION FIREBASE
const firebaseConfig = {
    apiKey: "VOTRE_API_KEY",
    authDomain: "VOTRE_://firebaseapp.com",
    projectId: "VOTRE_PROJECT_ID",
    storageBucket: "VOTRE_://appspot.com",
    messagingSenderId: "VOTRE_SENDER_ID",
    appId: "VOTRE_APP_ID"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let currentUser = localStorage.getItem("havix_user") || "Utilisateur HAVIX";
let currentChatId = "ALL";
let currentFilter = "ALL";
let contacts = JSON.parse(localStorage.getItem("havix_contacts") || '[{"id":"ALL","name":"Groupe HAVIX (Tous)","group":true,"favorite":true,"unread":0}]');
let mediaRecorder = null;
let audioChunks = [];

document.getElementById("my-name-label").textContent = currentUser;

// --- GESTION DES MODALES ET MENUS ---
window.openModal = function(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = "flex";
};

window.closeModal = function(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
};

window.toggleMenu = function() {
    const menu = document.getElementById("dropdown-menu");
    if (!menu) return;
    menu.style.display = (menu.style.display === "block") ? "none" : "block";
};

window.menuAction = function(action) {
    document.getElementById("dropdown-menu").style.display = "none";
    if (action === "new_contact") window.openModal("contact-modal");
    if (action === "rename") {
        const name = prompt("Entrez votre nom :", currentUser);
        if (name && name.trim()) {
            currentUser = name.trim();
            localStorage.setItem("havix_user", currentUser);
            document.getElementById("my-name-label").textContent = currentUser;
        }
    }
    if (action === "mark_read") {
        contacts.forEach(c => c.unread = 0);
        window.renderContactList();
    }
    if (action === "broadcast") window.openChat("ALL", "Diffusion HAVIX");
};

// --- CONTACTS & FILTRES ---
window.saveContact = function() {
    const name = document.getElementById("new-contact-name").value.trim();
    const phone = document.getElementById("new-contact-phone").value.trim();
    if (!name) return alert("Veuillez entrer un nom.");
    const newContact = { id: phone || "user_" + Date.now(), name, phone, group: false, favorite: false, unread: 0 };
    contacts.push(newContact);
    localStorage.setItem("havix_contacts", JSON.stringify(contacts));
    document.getElementById("new-contact-name").value = "";
    document.getElementById("new-contact-phone").value = "";
    window.closeModal("contact-modal");
    window.renderContactList();
};

window.setFilter = function(filter, btn) {
    currentFilter = filter;
    document.querySelectorAll(".pill").forEach(p => p.classList.remove("active"));
    if (btn) btn.classList.add("active");
    window.renderContactList();
};

window.renderContactList = function() {
    const list = document.getElementById("chat-list");
    const search = (document.getElementById("search-input")?.value || "").toLowerCase();
    list.innerHTML = "";

    contacts
        .filter(c => c.name.toLowerCase().includes(search))
        .filter(c => {
            if (currentFilter === "UNREAD") return c.unread > 0;
            if (currentFilter === "FAVORITES") return c.favorite;
            if (currentFilter === "GROUPS") return c.group;
            return true;
        })
        .forEach(c => {
            const div = document.createElement("div");
            div.className = "chat-item";
            div.style.cssText = "display:flex; align-items:center; gap:12px; padding:12px; cursor:pointer; border-bottom:1px solid #f0f2f5;";
            div.innerHTML = `
                <div class="avatar">${c.name.charAt(0).toUpperCase()}</div>
                <div style="flex:1;">
                    <div style="font-weight:600;">${c.name}</div>
                    <div style="font-size:0.8rem; color:#667781;">Cliquez pour discuter</div>
                </div>
            `;
            div.onclick = () => window.openChat(c.id, c.name);
            list.appendChild(div);
        });
};

// --- DISCUSSION & MESSAGES FIREBASE ---
window.openChat = function(chatId, title) {
    currentChatId = chatId;
    document.getElementById("welcome-screen").style.display = "none";
    document.getElementById("active-chat").style.display = "flex";
    document.getElementById("active-chat-title").textContent = title;
    document.getElementById("active-avatar").textContent = title.charAt(0).toUpperCase();
    document.getElementById("app-shell").classList.add("chat-open");
    listenMessages();
};

window.closeMobileChat = function() {
    document.getElementById("app-shell").classList.remove("chat-open");
    document.getElementById("active-chat").style.display = "none";
    document.getElementById("welcome-screen").style.display = "flex";
};

function listenMessages() {
    const container = document.getElementById("messages-container");
    const q = query(collection(db, "messages"), orderBy("createdAt", "asc"));
    onSnapshot(q, (snapshot) => {
        container.innerHTML = "";
        snapshot.forEach((doc) => {
            const msg = doc.data();
            if (msg.chatId && msg.chatId !== currentChatId && currentChatId !== "ALL") return;
            const isMe = msg.sender === currentUser;
            const bubble = document.createElement("div");
            bubble.style.cssText = `max-width:75%; padding:8px 12px; margin:6px; border-radius:8px; align-self:${isMe ? "flex-end" : "flex-start"}; background:${isMe ? "#d9fdd3" : "#ffffff"}; box-shadow:0 1px 1px rgba(0,0,0,0.1);`;
            bubble.innerHTML = `<div style="font-size:0.72rem; font-weight:bold; color:#008069;">${msg.sender}</div><div>${msg.content}</div>`;
            container.appendChild(bubble);
        });
        container.scrollTop = container.scrollHeight;
    });
}

window.sendMessage = async function() {
    const input = document.getElementById("message-input");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    await addDoc(collection(db, "messages"), {
        chatId: currentChatId,
        sender: currentUser,
        content: text,
        type: "text",
        createdAt: serverTimestamp()
    });
};

// --- STICKERS, DOCUMENTS, IMAGES & VOCAL ---
window.toggleStickers = function() {
    const panel = document.getElementById("sticker-panel");
    panel.style.display = (panel.style.display === "flex") ? "none" : "flex";
};

window.sendSticker = async function(emoji) {
    document.getElementById("sticker-panel").style.display = "none";
    await addDoc(collection(db, "messages"), {
        chatId: currentChatId,
        sender: currentUser,
        content: `<span style="font-size:2rem;">${emoji}</span>`,
        type: "sticker",
        createdAt: serverTimestamp()
    });
};

window.quickSendDocument = function() {
    window.openChat("ALL", "Groupe HAVIX (Tous)");
    document.getElementById("doc-input").click();
};

window.sendDocument = async function(event) {
    const file = event.target.files[0];
    if (!file) return;
    await addDoc(collection(db, "messages"), {
        chatId: currentChatId,
        sender: currentUser,
        content: `📄 Document : <strong>${file.name}</strong>`,
        type: "document",
        createdAt: serverTimestamp()
    });
};

window.sendImage = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        await addDoc(collection(db, "messages"), {
            chatId: currentChatId,
            sender: currentUser,
            content: `<img src="${e.target.result}" style="max-width:220px; border-radius:8px;">`,
            type: "image",
            createdAt: serverTimestamp()
        });
    };
    reader.readAsDataURL(file);
};

window.toggleVoice = async function() {
    const btn = document.getElementById("voice-btn");
    if (!mediaRecorder || mediaRecorder.state === "inactive") {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
        mediaRecorder.onstop = async () => {
            const blob = new Blob(audioChunks, { type: "audio/webm" });
            const url = URL.createObjectURL(blob);
            await addDoc(collection(db, "messages"), {
                chatId: currentChatId,
                sender: currentUser,
                content: `<audio controls src="${url}"></audio>`,
                type: "audio",
                createdAt: serverTimestamp()
            });
        };
        mediaRecorder.start();
        btn.textContent = "⏹️";
    } else {
        mediaRecorder.stop();
        btn.textContent = "🎤";
    }
};

// --- APPELS VIDÉO / AUDIO & INVITATION ---
window.startCall = function(isVideo) {
    window.openChat(currentChatId, document.getElementById("active-chat-title").textContent);
    const container = document.getElementById("call-container");
    const frame = document.getElementById("call-frame");
    const roomName = "HAVIX_" + currentChatId.replace(/[^a-zA-Z0-9]/g, "");
    container.style.display = "block";
    document.getElementById("call-status").textContent = isVideo ? "📹 Appel vidéo en cours..." : "📞 Appel audio en cours...";
    frame.src = `https://jit.si{roomName}#config.startWithVideoMuted=${!isVideo}`;
};

window.endCall = function() {
    document.getElementById("call-frame").src = "";
    document.getElementById("call-container").style.display = "none";
};

