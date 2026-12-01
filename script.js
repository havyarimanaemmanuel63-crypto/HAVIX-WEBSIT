// 1. PWA & Mobile App Installation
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

// 2. Real-time Connection with Firebase Realtime Database
const FIREBASE_DB_URL = "https://havix-chat-default-rtdb.firebaseio.com";

let currentUser = localStorage.getItem('havix_user') || '';
let lastMessageCount = 0;

const loginBox = document.getElementById('login-box');
const chatBox = document.getElementById('chat-box');
const currentUserDisplay = document.getElementById('current-user-display');
const messagesContainer = document.getElementById('messages-container');

// Notification sound for incoming messages
function playNotificationSound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
    } catch (e) {}
}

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
    lastMessageCount = 0;
    updateUI();
}

// Share HAVIX link via WhatsApp
function shareOnWhatsApp() {
    const appUrl = "https://github.io";
    const text = encodeURIComponent("Welcome to HAVIX! Join our mobile chat here: " + appUrl);
    window.open("https://wa.me" + text, "_blank");
}

// Send message to Firebase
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

// Load live messages from Firebase
async function loadMessagesFromFirebase() {
    if (!currentUser) return;
    try {
        const response = await fetch(`${FIREBASE_DB_URL}/messages.json`);
        const data = await response.json();

        if (!data) {
            messagesContainer.innerHTML = '<div class="msg-bubble msg-other"><strong>HAVIX</strong><p>Welcome! Write the first message in the group.</p></div>';
            return;
        }

        const msgList = Object.values(data).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

        // Play notification sound when another user sends a new message
        if (lastMessageCount > 0 && msgList.length > lastMessageCount) {
            const newest = msgList[msgList.length - 1];
            if (newest.sender !== currentUser) {
                playNotificationSound();
            }
        }
        lastMessageCount = msgList.length;

        messagesContainer.innerHTML = '';
        msgList.forEach((msg) => {
            const div = document.createElement('div');
            const isMine = msg.sender === currentUser;
            div.className = isMine ? 'msg-bubble msg-mine' : 'msg-bubble msg-other';
            div.innerHTML = `<strong>${msg.sender}</strong><p>${msg.text}</p><span class="msg-time">${msg.time}</span>`;
            messagesContainer.appendChild(div);
        });
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    } catch (error) {
        console.error("Firebase Error:", error);
    }
}

setInterval(() => {
    if (currentUser) loadMessagesFromFirebase();
}, 3000);

updateUI();
