// DOM Elements
const fileInput = document.getElementById('file-upload');
const fileInputEmpty = document.getElementById('file-upload-empty');
const notebooksContainer = document.querySelector('.notebooks-container');
const emptyState = document.querySelector('.empty-state');
const uploadPreview = document.querySelector('.upload-preview');
const uploadList = document.querySelector('.upload-list');
const uploadProgress = document.querySelector('.upload-progress-container');
const progressBar = document.querySelector('.progress-bar');
const progressPercentage = document.querySelector('.progress-percentage');
const filesCount = document.querySelector('.files-count');
const uploadSpeed = document.querySelector('.upload-speed');

// State
let uploadQueue = [];
let currentFiles = [];

// Initialize empty state
// File upload handling
async function uploadFiles() {
    if (currentFiles.length === 0) return;

    uploadPreview.style.display = 'none';
    uploadProgress.style.display = 'block';
    
    const formData = new FormData();
    currentFiles.forEach(file => {
        formData.append('file', file);  // Make sure to use 'file' as the field name
    });

    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const result = await response.json();
        console.log('Upload result:', result);  // Debug log
        
        showToast('Files uploaded successfully!', 'success');
        result.files.forEach(file => addNewCard(file));
        updateEmptyState();
    } catch (error) {
        console.error('Upload error:', error);
        showToast('Upload failed: ' + error.message, 'error');
    } finally {
        uploadProgress.style.display = 'none';
        currentFiles = [];
    }
}

// Update the event listeners
document.querySelector('.confirm-upload').addEventListener('click', () => {
    uploadFiles();
});

// Replace simulateUpload with uploadFiles in any other event listeners
fileInput.addEventListener('change', (e) => {
    handleFileSelect(e.target.files);
});

fileInputEmpty.addEventListener('change', (e) => {
    handleFileSelect(e.target.files);
});
function updateEmptyState() {
    if (notebooksContainer.children.length === 1 && notebooksContainer.children[0].classList.contains('empty-state')) {
        emptyState.style.display = 'flex';
    } else {
        emptyState.style.display = 'none';
    }
}

// View switching functionality
const viewButtons = document.querySelectorAll('.view-btn');
viewButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        viewButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const viewType = btn.dataset.view;
        notebooksContainer.className = `notebooks-container ${viewType}-view`;
    });
});

// File type helpers
function getFileIcon(type) {
    const icons = {
        'image': '🖼️',
        'video': '🎥',
        'audio': '🎵',
        'application/pdf': '📄',
        'application/msword': '📝',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '📝',
        'application/vnd.ms-excel': '📊',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '📊',
        'application/vnd.ms-powerpoint': '📯',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation': '📯',
        'text/plain': '📝',
        'application/zip': '📦',
        'application/x-rar-compressed': '📦'
    };

    for (let key in icons) {
        if (type.includes(key)) return icons[key];
    }
    return '📄';
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// File upload handling
function handleFileSelect(files) {
    uploadQueue = Array.from(files);
    currentFiles = uploadQueue;
    showUploadPreview();
}

function showUploadPreview() {
    uploadPreview.style.display = 'block';
    uploadList.innerHTML = '';

    currentFiles.forEach((file, index) => {
        const item = document.createElement('div');
        item.className = 'upload-item animate__animated animate__fadeIn';
        item.innerHTML = `
            <span class="upload-item-icon">${getFileIcon(file.type)}</span>
            <div class="upload-item-info">
                <div class="upload-item-name">${file.name}</div>
                <div class="upload-item-size">${formatFileSize(file.size)}</div>
            </div>
            <button class="remove-file" data-index="${index}">×</button>
        `;
        uploadList.appendChild(item);
    });
}

// Upload simulation
function simulateUpload() {
    if (currentFiles.length === 0) return;

    uploadPreview.style.display = 'none';
    uploadProgress.style.display = 'block';
    let progress = 0;
    let filesProcessed = 0;

    const totalFiles = currentFiles.length;
    filesCount.textContent = `0/${totalFiles} files`;

    const interval = setInterval(() => {
        progress += Math.random() * 5;
        
        if (progress >= 100) {
            filesProcessed++;
            if (filesProcessed === totalFiles) {
                clearInterval(interval);
                finishUpload();
            } else {
                progress = 0;
            }
        }

        progressBar.style.width = `${progress}%`;
        progressPercentage.textContent = `${Math.round(progress)}%`;
        filesCount.textContent = `${filesProcessed}/${totalFiles} files`;
        uploadSpeed.textContent = `${(Math.random() * 5).toFixed(1)} MB/s`;
    }, 100);
}

function finishUpload() {
    setTimeout(() => {
        uploadProgress.style.display = 'none';
        currentFiles.forEach(file => addNewCard(file));
        currentFiles = [];
        showToast('Files uploaded successfully!', 'success');
        updateEmptyState();
    }, 500);
}

// Card creation
function addNewCard(file) {
    const card = document.createElement('div');
    card.className = 'notebook-card animate__animated animate__fadeIn';
    
    card.innerHTML = `
        <div class="card-icon">${getFileIcon(file.type)}</div>
        <div class="card-content">
            <h3 class="card-title">${file.name}</h3>
            <div class="card-meta">
                <span>${new Date().toLocaleDateString()}</span>
                <span>•</span>
                <span>${formatFileSize(file.size)}</span>
            </div>
        </div>
        <button class="more-btn">⋮</button>
    `;

    if (emptyState) {
        emptyState.remove();
    }
    notebooksContainer.insertBefore(card, notebooksContainer.firstChild);
    addCardHoverEffect(card);
    card.addEventListener('click', () => {
        openFileViewer(file.name, file.type);
    });
}

// Card hover effect
function addCardHoverEffect(card) {
    card.addEventListener('mouseenter', () => {
        card.style.transform = 'translateY(-4px)';
        card.style.boxShadow = '0 6px 12px rgba(0, 0, 0, 0.3)';
    });
    
    card.addEventListener('mouseleave', () => {
        card.style.transform = 'translateY(0)';
        card.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.2)';
    });
}
document.getElementById('aiAssistantBtn').addEventListener('click', function() {
    // Replace with your document processor app URL
    const aiAssistantUrl = 'http://localhost:5000';  // or your deployed URL
    window.open(aiAssistantUrl, '_blank');
});

// Toast notifications
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type} animate__animated animate__fadeInRight`;
    toast.textContent = message;
    document.querySelector('.toast-container').appendChild(toast);

    setTimeout(() => {
        toast.classList.replace('animate__fadeInRight', 'animate__fadeOutRight');
        setTimeout(() => toast.remove(), 500);
    }, 3000);
}

// Event listeners
fileInput.addEventListener('change', (e) => handleFileSelect(e.target.files));
fileInputEmpty.addEventListener('change', (e) => handleFileSelect(e.target.files));

document.querySelector('.upload-close').addEventListener('click', () => {
    uploadPreview.style.display = 'none';
    currentFiles = [];
});

document.querySelector('.cancel-upload').addEventListener('click', () => {
    uploadPreview.style.display = 'none';
    currentFiles = [];
});

document.querySelector('.confirm-upload').addEventListener('click', () => {
    if (currentFiles.length > 0) {
        simulateUpload();
    }
});

// Drag and drop handling
const dropZone = document.body;

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');
    handleFileSelect(e.dataTransfer.files);
});

// Sort functionality
document.querySelector('.dropdown').addEventListener('change', (e) => {
    const cards = Array.from(notebooksContainer.querySelectorAll('.notebook-card'));
    const method = e.target.value;

    cards.sort((a, b) => {
        switch (method) {
            case 'Title':
                return a.querySelector('.card-title').textContent.localeCompare(
                    b.querySelector('.card-title').textContent
                );
            case 'Size':
                const sizeA = a.querySelector('.card-meta').textContent.match(/(\d+\.?\d*) (KB|MB|GB)/);
                const sizeB = b.querySelector('.card-meta').textContent.match(/(\d+\.?\d*) (KB|MB|GB)/);
                return parseFloat(sizeB[1]) - parseFloat(sizeA[1]);
            default:
                return 0;
        }
    });

    cards.forEach(card => notebooksContainer.appendChild(card));
});
function openFileViewer(filename, fileType) {
    const viewerUrl = `/view/${filename}?type=${encodeURIComponent(fileType)}&name=${encodeURIComponent(filename)}`;
    window.open(viewerUrl, '_blank');
}

document.getElementById('vNoteBtn').addEventListener('click', function() {
    window.location.href = '/vnote';
});
// Initialize
updateEmptyState();