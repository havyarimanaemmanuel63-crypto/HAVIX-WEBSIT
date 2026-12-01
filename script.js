// 1. PWA Installation
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js');
}

let deferredPrompt;
const installBtn = document.getElementById('installBtn');

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'block';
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

// 2. Firebase Connection & State
const FIREBASE_DB_URL = "https://firebaseio.com";

let currentUser = localStorage.getItem('havix_user') || '';
let selectedTarget = 'ALL';
let showStarredOnly = false;
let starredIds = new Set(JSON.parse(localStorage.getItem('havix_starred') || '[]'));
let mySavedContacts = JSON.parse(localStorage.getItem('havix_my_contacts') || '[]');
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

// 3-Dots Menu Toggle & Actions
function toggleMainMenu() {
    const menu = document.getElementById('main-dropdown-menu');
    menu.style.display = (menu.style.display === 'none' || menu.style.display === '') ? 'flex' : 'none';
}

document.addEventListener('click', (e) => {
    const menu = document.getElementById('main-dropdown-menu');
    const btn = document.getElementById('menu-dots-btn');
    if (menu && btn && !menu.contains(e.target) && e.target !== btn) {
        menu.style.display = 'none';
    }
});

function menuAction(action) {
    toggleMainMenu();
    if (action === 'new_contact') {
        openAddContactBox();
    } else if (action === 'broadcast') {
        if (contactSelect) {
            contactSelect.value = 'ALL';
            selectChatTarget();
        }
        alert("Nouvelle diffusion active : votre message sera envoyé à tous les membres du groupe HAVIX.");
    } else if (action === 'linked_devices') {
        const url = "https://github.io";
        alert("Appareils connectés :\nOuvrez ce lien sur votre ordinateur ou téléphone pour synchroniser vos messages en direct :\n" + url);
    } else if (action === 'starred') {
        showStarredOnly = true;
        document.getElementById('filter-banner').style.display = 'flex';
        reloadChatView();
    } else if (action === 'mark_read') {
        showStarredOnly = false;
        document.getElementById('filter-banner').style.display = 'none';
        reloadChatView();
        alert("Tous les messages sont marqués comme lus ✅");
    }
}

// Add Contact (+) Box Controls
function openAddContactBox() {
    if (!currentUser) {
        alert("Entrez d'abord votre nom et cliquez sur Join Chat.");
        return;
    }
    const box = document.getElementById('add-contact-box');
    if (box) {
        box.style.display = 'block';
        document.getElementById('new-contact-name').focus();
    }
}

function closeAddContactBox() {
    const box = document.getElementById('add-contact-box');
    if (box) box.style.display = 'none';
}

async function saveNewContact() {
    const nameInput = document.getElementById('new-contact-name');
    const phoneInput = document.getElementById('new-contact-phone');
    const name = nameInput.value.trim();
    let phone = phoneInput.value.trim().replace(/\D/g, '');

    if (!name) {
        alert("Veuillez entrer le nom du contact.");
        return;
    }
    if (phone.length === 8) {
        phone = "257" + phone;
    }

    // Save locally and in Firebase
    mySavedContacts = mySavedContacts.filter(c => c.name.toLowerCase() !== name.toLowerCase());
    mySavedContacts.push({ name: name, phone: phone });
    localStorage.setItem('havix_my_contacts', JSON.stringify(mySavedContacts));

    await registerUserInFirebase(name);

    nameInput.value = '';
    phoneInput.value = '';
    closeAddContactBox();

    await loadContactsFromFirebase();
    contactSelect.value = name;
    selectChatTarget();

    if (phone) {
        const appUrl = "https://github.io";
        const msg = encodeURIComponent(`Bonjour ${name}, rejoins-moi sur HAVIX Live Chat : ${appUrl}`);
        if (confirm(`Contact "${name}" ajouté ! Voulez-vous aussi lui envoyer le lien HAVIX sur WhatsApp ?`)) {
            window.open(`https://wa.me{phone}?text=${msg}`, "_blank");
        }
    }
}

function clearStarFilter() {
    showStarredOnly = false;
    document.getElementById('filter-banner').style.display = 'none';
    reloadChatView();
}

function toggleStarMessage(msgId, btnElement) {
    if (starredIds.has(msgId)) {
        starredIds.delete(msgId);
        btnElement.textContent = '☆';
    } else {
        starredIds.add(msgId);
        btnElement.textContent = '⭐';
    }
    localStorage.setItem('havix_starred', JSON.stringify(Array.from(starredIds)));
}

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

async function registerUserInFirebase(name) {
    if (!name) return;
    const safeKey = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    try {
        await fetch(`${FIREBASE_DB_URL}/users/${safeKey}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, lastSeen: Date.now() })
        });
    } catch (err) {}
}

async function loadContactsFromFirebase() {
    if (!currentUser || !contactSelect) return;
    try {
        const response = await fetch(`${FIREBASE_DB_URL}/users.json`);
        const data = await response.json();
        const previousValue = contactSelect.value || 'ALL';

        const namesMap = new Map();
        mySavedContacts.forEach(c => {
            if (c.name && c.name !== currentUser) namesMap.set(c.name.toLowerCase(), c.name);
        });
        if (data) {
            Object.values(data).forEach((user) => {
                if (user && user.name && user.name !== currentUser) {
                    namesMap.set(user.name.toLowerCase(), user.name);
                }
            });
        }

        contactSelect.innerHTML = '<option value="ALL">📢 Nouvelle diffusion / Groupe (Tous)</option>';
        namesMap.forEach((displayName) => {
            const opt = document.createElement('option');
            opt.value = displayName;
            opt.textContent = `👤 ${displayName}`;
            contactSelect.appendChild(opt);
        });

        contactSelect.value = previousValue;
        if (!contactSelect.value) contactSelect.value = 'ALL';
    } catch (err) {}
}

function reloadChatView() {
    renderedIds.clear();
    isFirstLoad = true;
    messagesContainer.innerHTML = '';
    loadMessagesFromFirebase();
}

function selectChatTarget() {
    selectedTarget = contactSelect.value;
    reloadChatView();
}

function updateUI() {
    if (currentUser) {
        loginBox.style.display = 'none';
        chatBox.style.display = 'block';
        currentUserDisplay.textContent = currentUser;
        registerUserInFirebase(currentUser);
        loadContactsFromFirebase();
        reloadChatView();
    } else {
        loginBox.style.display = 'block';
        chatBox.style.display = 'none';
    }
}

function loginUser() {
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
        } catch (err) {}
    }
    window.open(`https://wa.me{message}`, "_blank");
}

function appendMessageBubble(id, msg) {
    if (renderedIds.has(id)) return;
    renderedIds.add(id);

    const placeholder = document.getElementById('empty-chat-placeholder');
    if (placeholder) placeholder.remove();

    const div = document.createElement('div');
    const isMine = msg.sender === currentUser;
    div.className = isMine ? 'msg-bubble msg-mine' : 'msg-bubble msg-other';

    let contentHtml = '';
    if (msg.type === 'image' && msg.media) {
