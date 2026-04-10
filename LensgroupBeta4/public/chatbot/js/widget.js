// Chatbot Widget Script - Lens Group Trujillo
(function() {
    // 1. Crear el contenedor principal del widget
    const widgetContainer = document.createElement('div');
    widgetContainer.className = 'chatbot-widget';
    document.body.appendChild(widgetContainer);

    // 2. Crear el botón flotante
    const button = document.createElement('div');
    button.className = 'chatbot-button';
    button.innerHTML = `
        <svg viewBox="0 0 24 24">
            <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
        </svg>
    `;
    widgetContainer.appendChild(button);

    // 3. Crear la ventana del chat
    const chatWindow = document.createElement('div');
    chatWindow.className = 'chatbot-window';
    chatWindow.innerHTML = `
        <div class="chatbot-header">
            <div class="logo">Lens Group 🕶️</div>
            <div class="chatbot-close">✖</div>
        </div>
        <div id="chatbot-msg-container" class="chatbot-messages">
            <div class="chatbot-message bot">¡Hola! Soy tu asistente de **Lens Group**. 😊 ¿En qué puedo ayudarte hoy?</div>
        </div>
        <div class="chatbot-input-area">
            <input type="text" id="chatbot-user-input" placeholder="Escribe tu mensaje..." autocomplete="off">
            <button id="chatbot-send-btn">Enviar</button>
        </div>
    `;
    widgetContainer.appendChild(chatWindow);

    // 4. Referencias a elementos
    const msgContainer = chatWindow.querySelector('#chatbot-msg-container');
    const userInput = chatWindow.querySelector('#chatbot-user-input');
    const sendBtn = chatWindow.querySelector('#chatbot-send-btn');
    const closeBtn = chatWindow.querySelector('.chatbot-close');

    // 5. Lógica de Mensajería
    function addMessage(text, sender) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `chatbot-message ${sender}`;
        const textWithLinks = text.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
        msgDiv.innerHTML = textWithLinks.replace(/\n/g, '<br>');
        msgContainer.appendChild(msgDiv);
        msgContainer.scrollTop = msgContainer.scrollHeight;
    }

    async function sendMessage(msg) {
        if (!msg.trim()) return;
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
        } catch (e) {
            addMessage('Lo siento, hubo un problema con el servidor.', 'bot');
        }
    }

    // 6. Event Listeners
    button.addEventListener('click', () => {
        const isVisible = chatWindow.style.display === 'flex';
        chatWindow.style.display = isVisible ? 'none' : 'flex';
    });

    closeBtn.addEventListener('click', () => {
        chatWindow.style.display = 'none';
    });

    sendBtn.addEventListener('click', () => sendMessage(userInput.value));
    userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage(userInput.value);
    });
})();
