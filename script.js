// 1. PWA & Kw-installa application kuri telefone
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

// 2. Kubika umunywanyi n'ubutumwa muri telefone (localStorage)
let currentUser = localStorage.getItem('havix_user') || '';
let messages = JSON.parse(localStorage.getItem('havix_messages')) || [
    { sender: 'HAVIX System', text: 'Murakaza neza kuri HAVIX! Andika ubutumwa bwawe bwa mbere.', time: '20:55' }
];

const loginBox = document.getElementById('login-box');
const chatBox = document.getElementById('chat-box');
const currentUserDisplay = document.getElementById('current-user-display');
const messagesContainer = document.getElementById('messages-container');

function updateUI() {
    if (currentUser) {
        loginBox.style.display = 'none';
        chatBox.style.display = 'block';
        currentUserDisplay.textContent = currentUser;
        renderMessages();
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

function sendMessage(event) {
    event.preventDefault();
    const msgInput = document.getElementById('message-input');
    const text = msgInput.value.trim();
    if (!text) return;

    const now = new Date();
    const time = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    messages.push({ sender: currentUser, text: text, time: time });
    localStorage.setItem('havix_messages', JSON.stringify(messages));

    msgInput.value = '';
    renderMessages();
}

function renderMessages() {
    messagesContainer.innerHTML = '';
    messages.forEach((msg) => {
        const div = document.createElement('div');
        const isMine = msg.sender === currentUser;
        div.className = isMine ? 'msg-bubble msg-mine' : 'msg-bubble msg-other';
        div.innerHTML = `<strong>${msg.sender}</strong><p>${msg.text}</p><span class="msg-time">${msg.time}</span>`;
        messagesContainer.appendChild(div);
    });
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Tangura kwerekana urupapuro rugezweho
updateUI();
