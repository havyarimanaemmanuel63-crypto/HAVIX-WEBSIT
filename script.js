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
let lastMessageCount = 0;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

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

function getCurrentTime() {
    const now = new Date();
    return now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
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

// Pick phone contact on Android Google Chrome & open WhatsApp with +257 support
async function invitePhoneContacts() {
    const appUrl = "https://github.io";
    const message = encodeURIComponent("Hello! Join me on HAVIX Live Chat here: " + appUrl);

    if ('contacts' in navigator && 'ContactsManager' in window) {
        try {
            const contacts = await navigator.contacts.select(['name', 'tel'], { multiple: false });
            if (contacts.length > 0 && contacts[0].tel && contacts[0].tel.length > 0) {
                let phone = contacts[0].tel[0].replace(/\D/g, '');
                // Automatically prepend Burundi country code (257) for 8-digit local numbers
                if (phone.length === 8) {
                    phone = "257" + phone;
                }
                window.open(`https://wa.me{phone}?text=${message}`, "_blank");
                return;
            }
        } catch (err) {
            console.log("Contact picker cancelled or unavailable:", err);
        }
    }
    // Fallback: open WhatsApp contact & group selector directly
    window.open(`https://wa.me{message}`, "_blank");
}

// Keep backward compatibility if shareOnWhatsApp is called
function shareOnWhatsApp() {
    invitePhoneContacts();
}

// Helper to push any message object to Firebase
async function pushPayloadToFirebase(payload) {
    await fetch(`${FIREBASE_DB_URL}/messages.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    loadMessagesFromFirebase();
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
        type: 'text',
        text: text,
        time: getCurrentTime(),
        timestamp: Date.now()
    });
}

// Compress and send image from phone camera or gallery
function sendImage(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const img = new Image();
        img.onload = async function () {
            const canvas = document.createElement('canvas');
            const maxWidth = 500;
            const scale = Math.min(1, maxWidth / img.width);
            canvas.width = img.width * scale;
            canvas.height = img.height * scale;

            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.65);

            await pushPayloadToFirebase({
                sender: currentUser,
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
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunks.push(e.data);
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                const reader = new FileReader();
                reader.onloadend = async () => {
                    await pushPayloadToFirebase({
                        sender: currentUser,
                        type: 'audio',
                        media: reader.result,
                        time: getCurrentTime(),
                        timestamp: Date.now()
                    });
                };
                reader.readAsDataURL(audioBlob);
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
            isRecording = true;
            voiceBtn.textContent = '⏹️';
            voiceBtn.classList.add('recording');
        } catch (err) {
            alert("Microphone access denied or unavailable on this browser.");
        }
    } else {
        mediaRecorder.stop();
        isRecording = false;
        voiceBtn.textContent = '🎤';
        voiceBtn.classList.remove('recording');
    }
}

// Load live messages (text, image, audio) from Firebase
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

            let contentHtml = '';
            if (msg.type === 'image' && msg.media) {
                contentHtml = `<img src="${msg.media}" alt="Shared photo" class="chat-img">`;
            } else if (msg.type === 'audio' && msg.media) {
                contentHtml = `<audio controls src="${msg.media}" class="chat-audio"></audio>`;
            } else {
                contentHtml = `<p>${msg.text || ''}</p>`;
            }

            div.innerHTML = `<strong>${msg.sender}</strong>${contentHtml}<span class="msg-time">${msg.time}</span>`;
            messagesContainer.appendChild(div);
        });
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    } catch (error) {
        console.error("Firebase Error:", error);
    }
}

// Auto-refresh every 3 seconds
setInterval(() => {
    if (currentUser) loadMessagesFromFirebase();
}, 3000);

updateUI();
