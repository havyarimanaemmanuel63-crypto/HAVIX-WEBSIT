// 1. PWA & Installation mobile
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js');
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

// 2. Connexion en temps réel avec votre base Firebase Realtime Database
const FIREBASE_DB_URL = "https://firebaseio.com";

let currentUser = localStorage.getItem('havix_user') || '';
const loginBox = document.getElementById('login-box');
const chatBox = document.getElementById('chat-box');
const currentUserDisplay = document.getElementById('current-user-display');
const messagesContainer = document.getElementById('messages-container');

function updateUI() {
    if (currentUser) {
        loginBox.style.display = 'none';
        chatBox.style.display = 'block';
        currentUserDisplay.textContent = currentUser;
        loadMessagesFromFirebase();
    } else {
        loginBox.style.display = 'block';
        chatBox.style.display = 'none';
    }
}

function loginUser(event) {
    event.preventDefault();
    const usernameInput = document.getElementById('login-username').value.trim();
    if (usernameInput) {
        currentUser = usernameInput;
        localStorage.setItem('havix_user', currentUser);
        updateUI();
    }
}

function logoutUser() {
    localStorage.removeItem('havix_user');
    currentUser = '';
    updateUI();
}

// Envoyer un message vers Firebase
async function sendMessage(event) {
    event.preventDefault();
    const msgInput = document.getElementById('message-input');
    const text = msgInput.value.trim();
    if (!text) return;

    const now = new Date();
    const time = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    const newMsg = {
        sender: currentUser,
        text: text,
        time: time,
        timestamp: Date.now()
    };

    msgInput.value = '';

    await fetch(`${FIREBASE_DB_URL}/messages.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMsg)
    });

    loadMessagesFromFirebase();
}

// Lire les messages en direct depuis Firebase
async function loadMessagesFromFirebase() {
    if (!currentUser) return;
    try {
        const response = await fetch(`${FIREBASE_DB_URL}/messages.json`);
        const data = await response.json();
        messagesContainer.innerHTML = '';

        if (!data) {
            messagesContainer.innerHTML = '<div class="msg-bubble msg-other"><strong>HAVIX</strong><p>Bienvenue ! Écrivez le premier message du groupe.</p></div>';
            return;
        }

        const msgList = Object.values(data).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        msgList.forEach((msg) => {
            const div = document.createElement('div');
            const isMine = msg.sender === currentUser;
            div.className = isMine ? 'msg-bubble msg-mine' : 'msg-bubble msg-other';
            div.innerHTML = `<strong>${msg.sender}</strong><p>${msg.text}</p><span class="msg-time">${msg.time}</span>`;
            messagesContainer.appendChild(div);
        });
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    } catch (error) {
        console.error("Erreur Firebase:", error);
    }
}

// Actualisation automatique toutes les 3 secondes pour voir les messages en direct
setInterval(() => {
    if (currentUser) loadMessagesFromFirebase();
}, 3000);

updateUI();
