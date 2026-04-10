const chatMessages = document.getElementById('chat-messages');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const imgBtn = document.getElementById('img-btn');

function addMessage(text, sender) {
    const msgDiv = document.createElement('div');
    msgDiv.classList.add('message', sender);
    const textWithLinks = text.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    msgDiv.innerHTML = textWithLinks.replace(/\n/g, '<br>');
    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function sendMessage(msg) {
    if (!msg) return;
    addMessage(msg, 'user');
    userInput.value = '';

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: msg })
        });
        const data = await res.json();
        
        addMessage(data.response, 'bot');
        if (data.notification) {
            console.log('%c' + data.notification, 'color: #ff0000; font-weight: bold;');
        }
    } catch (e) {
        addMessage('Lo siento, hubo un problema con el servidor.', 'bot');
    }
}

sendBtn.addEventListener('click', () => sendMessage(userInput.value));
userInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage(userInput.value);
});
if (imgBtn) {
    imgBtn.addEventListener('click', () => sendMessage('[IMAGEN]'));
}
