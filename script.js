// 1. PWA & Mobile App Installation for Google Chrome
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
const FIREBASE_DB_URL = "https://firebaseio.com";

let currentUser = localStorage.getItem('havix_user') || '';
let selectedTarget = 'ALL'; // 'ALL' for Group Chat, or specific contact name
let renderedIds = new Set();
let isFirstLoad = true;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

const loginBox = document.getElementById('login-box');
const chatBox = document.getElementById('chat-box');
const currentUserDisplay = document.getElementById('current-user-display');
const messagesContainer = document.getElementById('messages-container');
const contactSelect = document.getElementById('contact-select');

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

function getCurrentTime() {
    const now = new Date();
    return now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
}

// Register current user in Firebase contacts list
async function registerUserInFirebase(name) {
    if (!name) return;
    const safeKey = name.replace(/[.#$\[\]\/]/g, '_');
    try {
        await fetch(`${FIREBASE_DB_URL}/users/${safeKey}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, lastSeen: Date.now() })
        });
    } catch (err) {
        console.error("User registration error:", err);
    }
}

// Load available HAVIX contacts into the dropdown
async function loadContactsFromFirebase() {
    if (!currentUser || !contactSelect) return;
    try {
        const response = await fetch(`${FIREBASE_DB_URL}/users.json`);
        const data = await response.json();
        const previousValue = contactSelect.value || 'ALL';

        contactSelect.innerHTML = '<option value="ALL">🌍 Group Chat (Everyone)</option>';
        if (data) {
            Object.values(data).forEach((user) => {
                if (user && user.name && user.name !== currentUser) {
                    const opt = document.createElement('option');
                    opt.value = user.name;
                    opt.textContent = `👤 ${user.name}`;
                    contactSelect.appendChild(opt);
                }
            });
        }
        contactSelect.value = previousValue;
        if (!contactSelect.value) contactSelect.value = 'ALL';
    } catch (err) {
        console.error("Contacts load error:", err);
    }
}

function selectChatTarget() {
    selectedTarget = contactSelect.value;
    renderedIds.clear();
    isFirstLoad = true;
    messagesContainer.innerHTML = '';
    loadMessagesFromFirebase();
}

function updateUI() {
    if (currentUser) {
        loginBox.style.display = 'none';
        chatBox.style.display = 'block';
        currentUserDisplay.textContent = currentUser;
        registerUserInFirebase(currentUser);
        loadContactsFromFirebase();
        renderedIds.clear();
        isFirstLoad = true;
        messagesContainer.innerHTML = '';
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
    renderedIds.clear();
    updateUI();
}

// Pick phone contact on Android Google Chrome & open WhatsApp with +257 support
async function invitePhoneContacts() {
    const appUrl = "https://github.io";
    const message = encodeURIComponent("Hello! Join me on HAVIX Live Chat here: " + appUrl);

    if ('contacts' in navigator && 'ContactsManager' in window) {
        try {
            const contacts = await navigator.contacts.select(['name', 'tel'], { multiple: false });
            if (contacts.length > 0 && contacts[0].tel && contacts[0].tel.length > 0) {
                let phone = contacts[0].tel[0].replace(/\D/g, '');
                if (phone.length === 8) {
                    phone = "257" + phone;
                }
                window.open(`https://wa.me{phone}?text=${message}`, "_blank");
                return;
            }
        } catch (err) {
            console.log("Contact picker cancelled:", err);
        }
    }
    window.open(`https://wa.me{message}`, "_blank");
}

function shareOnWhatsApp() {
    invitePhoneContacts();
}

// Render a single message bubble without wiping existing audio/messages
function appendMessageBubble(id, msg) {
    if (renderedIds.has(id)) return;
    renderedIds.add(id);

    // Remove empty placeholder if present
    const placeholder = document.getElementById('empty-chat-placeholder');
    if (placeholder) placeholder.remove();

    const div = document.createElement('div');
    const isMine = msg.sender === currentUser;
    div.className = isMine ? 'msg-bubble msg-mine' : 'msg-bubble msg-other';

    let contentHtml = '';
    if (msg.type === 'image' && msg.media) {
        contentHtml = `<img src="${msg.media}" alt="Shared photo" class="chat-img">`;
    } else if (msg.type === 'audio' && msg.media) {
        contentHtml = `<audio controls preload="metadata" src="${msg.media}" class="chat-audio"></audio>`;
    } else {
        contentHtml = `<p>${msg.text || ''}</p>`;
    }

    const recipientTag = (msg.to && msg.to !== 'ALL') ? ` → ${msg.to}` : '';
    div.innerHTML = `<strong>${msg.sender}${recipientTag}</strong>${contentHtml}<span class="msg-time">${msg.time}</span>`;
    messagesContainer.appendChild(div);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Push message to Firebase and show immediately
async function pushPayloadToFirebase(payload) {
    const tempId = 'local_' + Date.now() + '_' + Math.random();
    appendMessageBubble(tempId, payload);

    try {
        const res = await fetch(`${FIREBASE_DB_URL}/messages.json`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const saved = await res.json();
        if (saved && saved.name) {
            renderedIds.add(saved.name);
        }
    } catch (err) {
        console.error("Failed to send message:", err);
    }
}

// Send text message
async function sendMessage(event) {
    event.preventDefault();
    const msgInput = document.getElementById('message-input');
    const text = msgInput.value.trim();
    if (!text) return;

    msgInput.value = '';
    await pushPayloadToFirebase({
        sender: currentUser,
        to: selectedTarget,
        type: 'text',
        text: text,
        time: getCurrentTime(),
        timestamp: Date.now()
    });
}

// Compress and send image
function sendImage(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = async function () {
            const canvas = document.createElement('canvas');
            const maxWidth = 450;
            const scale = Math.min(1, maxWidth / img.width);
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;

            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.6);

            await pushPayloadToFirebase({
                sender: currentUser,
                to: selectedTarget,
                type: 'image',
                media: compressedDataUrl,
                time: getCurrentTime(),
                timestamp: Date.now()
            });
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    event.target.value = '';
}

// Record and send voice message
async function toggleVoiceRecording() {
    const voiceBtn = document.getElementById('voice-btn');

    if (!isRecording) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
            mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
            audioChunks = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) audioChunks.push(e.data);
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
                const reader = new FileReader();
