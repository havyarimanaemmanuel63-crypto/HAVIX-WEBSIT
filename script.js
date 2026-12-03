import { initializeApp } from "https://gstatic.com";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp } from "https://gstatic.com";

// =========================================================
// 1. PWA & INSTALLATION MOBILE
// =========================================================
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn("Service Worker non enregistré:", err);
    });
}

let deferredPrompt;
const installBtn = document.getElementById('installBtn');

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'inline-block';
});

if (installBtn) {
    installBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            deferredPrompt = null;
            installBtn.style.display = 'none';
        }
    });
}

// =========================================================
// 2. CONFIGURATION FIREBASE (AVEC MODE SECOURS LOCAL)
// =========================================================
// ⚠️ REMPLACEZ PAR VOTRE VRAIE CONFIGURATION FIREBASE QUAND VOUS L'AUREZ CRÉÉE
const firebaseConfig = {
    apiKey: "VOTRE_API_KEY",
    authDomain: "VOTRE_PROJECT_ID.firebaseapp.com",
    projectId: "VOTRE_PROJECT_ID",
    storageBucket: "VOTRE_PROJECT_ID.appspot.com",
    messagingSenderId: "VOTRE_SENDER_ID",
    appId: "VOTRE_APP_ID"
};

let db = null;
const isFirebaseConfigured = firebaseConfig.apiKey && firebaseConfig.apiKey !== "VOTRE_API_KEY";

if (isFirebaseConfigured) {
    try {
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);
    } catch (err) {
        console.error("Erreur initialisation Firebase :", err);
    }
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

// =========================================================
// 3. GESTION DES MODALES, MENUS & INVITATION WHATSAPP
// =========================================================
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
    const menu = document.getElementById("dropdown-menu");
    if (menu) menu.style.display = "none";

    if (action === "new_contact") window.openModal("contact-modal");
    if (action === "rename") {
        const name = prompt("Entrez votre nom :", currentUser);
        if (name && name.trim()) {
            currentUser = name.trim();
            localStorage.setItem("havix_user", currentUser);
            if (myNameLabel) myNameLabel.textContent = currentUser;
        }
    }
    if (action === "mark_read") {
        contacts.forEach(c => c.unread = 0);
        window.renderContactList();
    }
    if (action === "broadcast") window.openChat("ALL", "Diffusion HAVIX");
};

window.inviteViaWhatsApp = function() {
    const text = encodeURIComponent("Rejoins-moi sur HAVIX pour discuter et passer des appels : " + window.location.href);
    window.open(`https://wa.me{text}`, "_blank");
};

window.startCall = function(type = "audio") {
    alert(`Démarrage d'un appel ${type === "video" ? "vidéo" : "vocal"} sur HAVIX...`);
};

// =========================================================
// 4. CONTACTS & FILTRES
// =========================================================
window.saveContact = function() {
    const nameInput = document.getElementById("new-contact-name");
    const phoneInput = document.getElementById("new-contact-phone");
    const name = nameInput ? nameInput.value.trim() : "";
    const phone = phoneInput ? phoneInput.value.trim() : "";

    if (!name) return alert("Veuillez entrer un nom.");

    const newContact = {
        id: phone || "user_" + Date.now(),
        name,
        phone,
        group: false,
        favorite: false,
        unread: 0
    };
    contacts.push(newContact);
    localStorage.setItem("havix_contacts", JSON.stringify(contacts));

    if (nameInput) nameInput.value = "";
    if (phoneInput) phoneInput.value = "";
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
    if (!list) return;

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

// =========================================================
// 5. DISCUSSION & ENVOI DE MESSAGES (FIREBASE + LOCAL)
// =========================================================
window.openChat = function(chatId, title) {
    currentChatId = chatId;
    const welcome = document.getElementById("welcome-screen");
    const activeChat = document.getElementById("active-chat");
    const chatTitle = document.getElementById("active-chat-title");
    const activeAvatar = document.getElementById("active-avatar");
    const appShell = document.getElementById("app-shell");

    if (welcome) welcome.style.display = "none";
    if (activeChat) activeChat.style.display = "flex";
    if (chatTitle) chatTitle.textContent = title;
    if (activeAvatar) activeAvatar.textContent = title.charAt(0).toUpperCase();
    if (appShell) appShell.classList.add("chat-open");

    listenMessages();
};

window.closeMobileChat = function() {
    const appShell = document.getElementById("app-shell");
    const activeChat = document.getElementById("active-chat");
    const welcome = document.getElementById("welcome-screen");

    if (appShell) appShell.classList.remove("chat-open");
    if (activeChat) activeChat.style.display = "none";
    if (welcome) welcome.style.display = "flex";
};

function renderBubble(container, msg) {
    if (msg.chatId && msg.chatId !== currentChatId && currentChatId !== "ALL") return;
    const isMe = msg.sender === currentUser;
    const bubble = document.createElement("div");
    bubble.style.cssText = `max-width:75%; padding:8px 12px; margin:6px; border-radius:8px; align-self:${isMe ? "flex-end" : "flex-start"}; background:${isMe ? "#d9fdd3" : "#ffffff"}; box-shadow:0 1px 1px rgba(0,0,0,0.1);`;
    bubble.innerHTML = `<div style="font-size:0.72rem; font-weight:bold; color:#008069;">${msg.sender}</div><div>${msg.content}</div>`;
    container.appendChild(bubble);
}

function listenMessages() {
    const container = document.getElementById("messages-container");
    if (!container) return;

    if (db) {
        const q = query(collection(db, "messages"), orderBy("createdAt", "asc"));
        onSnapshot(q, (snapshot) => {
            container.innerHTML = "";
            snapshot.forEach((doc) => renderBubble(container, doc.data()));
            container.scrollTop = container.scrollHeight;
        });
    } else {
        container.innerHTML = "";
        localMessages.forEach((msg) => renderBubble(container, msg));
        container.scrollTop = container.scrollHeight;
    }
}

async function saveMessageData(payload) {
    if (db) {
        await addDoc(collection(db, "messages"), {
            ...payload,
            createdAt: serverTimestamp()
        });
    } else {
        localMessages.push({ ...payload, createdAt: Date.now() });
        localStorage.setItem("havix_messages", JSON.stringify(localMessages));
        listenMessages();
    }
}

window.sendMessage = async function() {
    const input = document.getElementById("message-input");
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    input.value = "";

    await saveMessageData({
        chatId: currentChatId,
        sender: currentUser,
        content: text,
        type: "text"
    });
};

// =========================================================
