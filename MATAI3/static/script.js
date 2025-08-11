document.addEventListener('DOMContentLoaded', function() {
    const fileUpload = document.getElementById('file-upload');
    const fileList = document.getElementById('file-list');
    const chatContainer = document.getElementById('chat-container');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const promptBtns = document.querySelectorAll('.prompt-btn');
    const uploadProgress = document.getElementById('upload-progress');
    const progressFill = document.querySelector('.progress-fill');
    const progressText = document.querySelector('.progress-text');
    
    let activeFile = null;
    let isProcessing = false;
    const processingFiles = new Set();
    const MAX_RETRY_ATTEMPTS = 3;

    // Initialize welcome message
    function showWelcomeMessage() {
        chatContainer.innerHTML = `
            <div class="welcome-message">
                <i class="fas fa-robot"></i>
                <h2>Welcome to AI PDF Assistant</h2>
                <p>Upload a PDF to start the conversation</p>
            </div>
        `;
    }
    showWelcomeMessage();

    // Load existing PDFs
    async function loadPDFs() {
        try {
            const response = await fetch('/pdfs');
            const data = await response.json();
            
            if (response.ok && data.pdfs.length > 0) {
                data.pdfs.forEach(pdf => updateFileList(pdf, 'completed'));
                if (data.active) {
                    setActiveFile(data.active);
                }
            }
        } catch (error) {
            console.error('Error loading PDFs:', error);
        }
    }
    loadPDFs();

    // File list management
    function updateFileList(filename, status = 'processing') {
        let existingFile = document.querySelector(`[data-filename="${filename}"]`);
        
        if (!existingFile) {
            const fileItem = document.createElement('div');
            fileItem.className = 'file-item';
            fileItem.setAttribute('data-filename', filename);
            
            let statusText = status === 'completed' ? 'Ready' : 
                           status === 'processing' ? 'Processing...' : 'Error';
            let statusClass = status === 'completed' ? 'status-completed' : 
                            status === 'processing' ? 'status-processing' : 'status-error';
            
            fileItem.innerHTML = `
                <i class="fas fa-file-pdf"></i>
                <div class="file-info">
                    <span class="file-name">${filename}</span>
                    <span class="file-status">${statusText}</span>
                </div>
                <div class="status-indicator ${statusClass}"></div>
            `;
            
            fileItem.addEventListener('click', () => selectFile(filename));
            fileList.appendChild(fileItem);
            existingFile = fileItem;
        }

        // Update status if needed
        const statusIndicator = existingFile.querySelector('.status-indicator');
        const statusText = existingFile.querySelector('.file-status');
        
        if (status === 'completed') {
            statusIndicator.className = 'status-indicator status-completed';
            statusText.textContent = 'Ready';
            processingFiles.delete(filename);
        } else if (status.startsWith('error')) {
            statusIndicator.className = 'status-indicator status-error';
            statusText.textContent = 'Error';
            processingFiles.delete(filename);
        }
    }

    // File selection
    async function selectFile(filename) {
        if (processingFiles.has(filename)) {
            addMessage('This file is still processing. Please wait.', 'bot');
            return;
        }

        try {
            const response = await fetch(`/select_pdf/${filename}`);
            
            if (response.ok) {
                setActiveFile(filename);
                addMessage(`Switched to ${filename}. How can I help you?`, 'bot');
            } else {
                throw new Error('Failed to select file');
            }
        } catch (error) {
            addMessage('Error selecting file. Please try again.', 'bot');
        }
    }

    function setActiveFile(filename) {
        activeFile = filename;
        document.querySelectorAll('.file-item').forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('data-filename') === filename) {
                item.classList.add('active');
            }
        });
    }

    // File upload handling
    fileUpload.addEventListener('change', async function(e) {
        const file = e.target.files[0];
        if (!file) return;

        if (file.size > 50 * 1024 * 1024) {  // 50MB limit
            addMessage('File size exceeds 50MB limit. Please choose a smaller file.', 'bot');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        // Show upload progress
        uploadProgress.hidden = false;
        progressFill.style.width = '0%';
        progressText.textContent = 'Uploading...';

        try {
            const response = await fetch('/upload', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (response.ok) {
                processingFiles.add(file.name);
                updateFileList(file.name);
                addMessage(`Processing ${file.name}...`, 'bot');
                monitorProcessingStatus(file.name);
            } else {
                throw new Error(data.error || 'Upload failed');
            }
        } catch (error) {
            addMessage(`Error: ${error.message}`, 'bot');
            uploadProgress.hidden = true;
        }
    });

    // Monitor processing status
    async function monitorProcessingStatus(filename, attempt = 0) {
        try {
            const response = await fetch(`/status/${filename}`);
            const data = await response.json();
            
            if (data.status === 'completed') {
                updateFileList(filename, 'completed');
                progressFill.style.width = '100%';
                progressText.textContent = 'Complete!';
                setTimeout(() => {
                    uploadProgress.hidden = true;
                }, 1000);
                setActiveFile(filename);
                addMessage(`${filename} is ready! Ask me anything about it.`, 'bot');
            } else if (data.status.startsWith('error')) {
                updateFileList(filename, data.status);
                addMessage(`Error processing ${filename}: ${data.status}`, 'bot');
                uploadProgress.hidden = true;
            } else if (attempt < MAX_RETRY_ATTEMPTS) {
                // Continue monitoring
                progressFill.style.width = '90%';
                progressText.textContent = 'Processing...';
                setTimeout(() => monitorProcessingStatus(filename, attempt + 1), 1000);
            }
        } catch (error) {
            console.error('Error checking status:', error);
            if (attempt < MAX_RETRY_ATTEMPTS) {
                setTimeout(() => monitorProcessingStatus(filename, attempt + 1), 1000);
            }
        }
    }

    // Message handling
    async function sendMessage(message) {
        if (!activeFile) {
            addMessage('Please select a PDF first.', 'bot');
            return;
        }

        addMessage(message, 'user');
        disableInterface(true);

        try {
            const response = await fetch('/ask', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ question: message })
            });

            if (response.ok) {
                const messageDiv = document.createElement('div');
                messageDiv.className = 'message bot-message';
                chatContainer.appendChild(messageDiv);

                const reader = response.body.getReader();
                let messageContent = '';

                while (true) {
                    const {value, done} = await reader.read();
                    if (done) break;
                    
                    const text = new TextDecoder().decode(value);
                    messageContent += text;
                    messageDiv.textContent = messageContent;
                    chatContainer.scrollTop = chatContainer.scrollHeight;
                }
            } else {
                const data = await response.json();
                addMessage(`Error: ${data.error}`, 'bot');
            }
        } catch (error) {
            addMessage('Error getting response. Please try again.', 'bot');
        } finally {
            disableInterface(false);
        }
    }

    // Interface management
    function disableInterface(disabled) {
        chatInput.disabled = disabled;
        sendBtn.disabled = disabled;
        promptBtns.forEach(btn => btn.disabled = disabled);
    }

    // Event listeners
    promptBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (!btn.disabled) {
                const prompt = btn.getAttribute('data-prompt');
                sendMessage(prompt);
            }
        });
    });

    sendBtn.addEventListener('click', () => {
        const message = chatInput.value.trim();
        if (message) {
            sendMessage(message);
            chatInput.value = '';
        }
    });

    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            const message = chatInput.value.trim();
            if (message) {
                sendMessage(message);
                chatInput.value = '';
            }
        }
    });

    function addMessage(message, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}-message`;
        messageDiv.textContent = message;
        
        // Remove welcome message if it exists
        const welcomeMessage = chatContainer.querySelector('.welcome-message');
        if (welcomeMessage) {
            chatContainer.innerHTML = '';
        }
        
        chatContainer.appendChild(messageDiv);
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }
});
// Voice interaction features
class VoiceInteraction {
    constructor() {
        this.isListening = false;
        this.synthesis = window.speechSynthesis;
        this.recognition = null;
        this.initializeSpeechRecognition();
        
        // Voice settings
        this.voiceSettings = {
            rate: 1.0,
            pitch: 1.0,
            volume: 1.0,
            voice: null
        };
        
        // Initialize voice
        this.synthesis.onvoiceschanged = () => {
            const voices = this.synthesis.getVoices();
            this.voiceSettings.voice = voices.find(voice => voice.lang === 'en-US') || voices[0];
        };
    }

    initializeSpeechRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            this.recognition = new SpeechRecognition();
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            this.recognition.lang = 'en-US';

            this.setupRecognitionHandlers();
        } else {
            console.warn('Speech recognition not supported in this browser');
        }
    }

    setupRecognitionHandlers() {
        this.recognition.onstart = () => {
            this.isListening = true;
            this.updateMicrophoneUI(true);
        };

        this.recognition.onend = () => {
            this.isListening = false;
            this.updateMicrophoneUI(false);
        };

        this.recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            this.isListening = false;
            this.updateMicrophoneUI(false);
            this.handleRecognitionError(event.error);
        };

        this.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            document.getElementById('chat-input').value = transcript;
            this.stopListening();
        };
    }

    startListening() {
        if (!this.isListening && this.recognition) {
            try {
                this.recognition.start();
            } catch (error) {
                console.error('Failed to start speech recognition:', error);
            }
        }
    }

    stopListening() {
        if (this.isListening && this.recognition) {
            this.recognition.stop();
        }
    }

    updateMicrophoneUI(isListening) {
        const micButton = document.getElementById('voice-input-btn');
        const micIcon = micButton.querySelector('i');
        
        if (isListening) {
            micButton.classList.add('listening');
            micIcon.className = 'fas fa-microphone-slash';
            micButton.setAttribute('title', 'Stop listening');
        } else {
            micButton.classList.remove('listening');
            micIcon.className = 'fas fa-microphone';
            micButton.setAttribute('title', 'Start voice input');
        }
    }

    handleRecognitionError(error) {
        let message = 'An error occurred with voice recognition.';
        
        switch(error) {
            case 'no-speech':
                message = 'No speech was detected. Please try again.';
                break;
            case 'audio-capture':
                message = 'No microphone was found. Ensure your microphone is connected.';
                break;
            case 'not-allowed':
                message = 'Permission to use microphone was denied. Please check your browser settings.';
                break;
        }
        
        // Show error message to user
        const errorToast = document.createElement('div');
        errorToast.className = 'error-toast';
        errorToast.textContent = message;
        document.body.appendChild(errorToast);
        
        setTimeout(() => errorToast.remove(), 3000);
    }

    speak(text) {
        if (!this.synthesis) {
            console.warn('Speech synthesis not supported');
            return;
        }

        // Cancel any ongoing speech
        this.synthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.voice = this.voiceSettings.voice;
        utterance.rate = this.voiceSettings.rate;
        utterance.pitch = this.voiceSettings.pitch;
        utterance.volume = this.voiceSettings.volume;

        // Add visual feedback when speaking
        utterance.onstart = () => {
            this.addSpeakingIndicator();
        };

        utterance.onend = () => {
            this.removeSpeakingIndicator();
        };

        this.synthesis.speak(utterance);
    }

    addSpeakingIndicator() {
        const messages = document.querySelectorAll('.bot-message');
        const lastMessage = messages[messages.length - 1];
        if (lastMessage) {
            const indicator = document.createElement('div');
            indicator.className = 'speaking-indicator';
            indicator.innerHTML = '<i class="fas fa-volume-up"></i>';
            lastMessage.appendChild(indicator);
        }
    }

    removeSpeakingIndicator() {
        const indicators = document.querySelectorAll('.speaking-indicator');
        indicators.forEach(indicator => indicator.remove());
    }
}

// Initialize voice interaction when document is ready
document.addEventListener('DOMContentLoaded', function() {
    const voiceInteraction = new VoiceInteraction();

    // Add voice input button to UI
    const inputContainer = document.querySelector('.input-container');
    const voiceButton = document.createElement('button');
    voiceButton.id = 'voice-input-btn';
    voiceButton.innerHTML = '<i class="fas fa-microphone"></i>';
    voiceButton.setAttribute('title', 'Start voice input');
    inputContainer.insertBefore(voiceButton, document.getElementById('send-btn'));

    // Add voice output button to messages
    function addVoiceOutputButton(messageDiv) {
        if (messageDiv.classList.contains('bot-message')) {
            const speakButton = document.createElement('button');
            speakButton.className = 'speak-btn';
            speakButton.innerHTML = '<i class="fas fa-volume-up"></i>';
            speakButton.onclick = () => voiceInteraction.speak(messageDiv.textContent);
            messageDiv.appendChild(speakButton);
        }
    }

    // Override the existing addMessage function
    const originalAddMessage = window.addMessage;
    window.addMessage = function(message, sender) {
        const messageDiv = originalAddMessage(message, sender);
        if (sender === 'bot') {
            addVoiceOutputButton(messageDiv);
        }
        return messageDiv;
    };

    // Voice input button click handler
    voiceButton.addEventListener('click', () => {
        if (voiceInteraction.isListening) {
            voiceInteraction.stopListening();
        } else {
            voiceInteraction.startListening();
        }
    });

    // Add keyboard shortcut for voice input (Ctrl/Cmd + Shift + Space)
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'Space') {
            e.preventDefault();
            if (voiceInteraction.isListening) {
                voiceInteraction.stopListening();
            } else {
                voiceInteraction.startListening();
            }
        }
    });
});