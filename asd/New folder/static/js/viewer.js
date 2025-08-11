// Initialize PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let currentPDF = null;
let currentPage = 1;
let currentZoom = 1.0;

// Hide loading indicator function
function hideLoading() {
    document.getElementById('loadingIndicator').style.display = 'none';
}

// Show specific viewer
function showViewer(viewerId) {
    const viewers = ['pdfViewer', 'imageViewer', 'textViewer', 'docViewer', 'videoViewer', 'audioViewer'];
    viewers.forEach(id => {
        document.getElementById(id).style.display = 'none';
    });
    document.getElementById(viewerId).style.display = 'block';
}

// Initialize the appropriate viewer based on file type
async function initializeViewer() {
    try {
        const response = await fetch(fileInfo.path);
        if (!response.ok) throw new Error('File not found');
        const blob = await response.blob();

        switch (fileInfo.type) {
            case 'application/pdf':
                await initPDFViewer(blob);
                break;
            case 'image/jpeg':
            case 'image/png':
            case 'image/gif':
            case 'image/webp':
                await initImageViewer(blob);
                break;
            case 'text/plain':
                await initTextViewer(blob);
                break;
            case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
            case 'application/msword':
                await initDocViewer(blob);
                break;
            case 'video/mp4':
            case 'video/webm':
                initVideoViewer(blob);
                break;
            case 'audio/mpeg':
            case 'audio/mp3':
            case 'audio/wav':
                initAudioViewer(blob);
                break;
            default:
                await initTextViewer(blob);
        }
        hideLoading();
    } catch (error) {
        console.error('Error:', error);
        alert('Error loading file: ' + error.message);
    }
}

// PDF Viewer
async function initPDFViewer(blob) {
    showViewer('pdfViewer');
    const arrayBuffer = await blob.arrayBuffer();
    currentPDF = await pdfjsLib.getDocument({data: arrayBuffer}).promise;
    
    document.getElementById('pageCount').textContent = currentPDF.numPages;
    document.getElementById('currentPage').textContent = currentPage;
    
    await renderPDFPage(currentPage);

    // Event listeners for PDF controls
    document.getElementById('prevPage').onclick = () => {
        if (currentPage > 1) renderPDFPage(--currentPage);
    };

    document.getElementById('nextPage').onclick = () => {
        if (currentPage < currentPDF.numPages) renderPDFPage(++currentPage);
    };

    document.getElementById('zoomIn').onclick = () => {
        currentZoom *= 1.2;
        renderPDFPage(currentPage);
    };

    document.getElementById('zoomOut').onclick = () => {
        currentZoom *= 0.8;
        renderPDFPage(currentPage);
    };
}

async function renderPDFPage(pageNumber) {
    const page = await currentPDF.getPage(pageNumber);
    const canvas = document.getElementById('pdfCanvas');
    const context = canvas.getContext('2d');
    
    const viewport = page.getViewport({scale: currentZoom});
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    
    await page.render({
        canvasContext: context,
        viewport: viewport
    }).promise;
    
    document.getElementById('currentPage').textContent = pageNumber;
    document.getElementById('zoomLevel').textContent = `${Math.round(currentZoom * 100)}%`;
}

// Image Viewer
async function initImageViewer(blob) {
    showViewer('imageViewer');
    const img = document.getElementById('imageContent');
    img.src = URL.createObjectURL(blob);
    
    let scale = 1;
    
    document.getElementById('zoomInImage').onclick = () => {
        scale *= 1.2;
        img.style.transform = `scale(${scale})`;
    };
    
    document.getElementById('zoomOutImage').onclick = () => {
        scale *= 0.8;
        img.style.transform = `scale(${scale})`;
    };
    
    document.getElementById('resetZoom').onclick = () => {
        scale = 1;
        img.style.transform = `scale(${scale})`;
    };
}

// Text Viewer
async function initTextViewer(blob) {
    showViewer('textViewer');
    const text = await blob.text();
    document.getElementById('textContent').textContent = text;
}

// Document Viewer (Word)
async function initDocViewer(blob) {
    showViewer('docViewer');
    const arrayBuffer = await blob.arrayBuffer();
    const docContainer = document.getElementById('docViewer');
    docx.renderAsync(arrayBuffer, docContainer);
}

// Video Viewer
function initVideoViewer(blob) {
    showViewer('videoViewer');
    const video = document.querySelector('#videoViewer video');
    video.src = URL.createObjectURL(blob);
}

// Audio Viewer
function initAudioViewer(blob) {
    showViewer('audioViewer');
    const audio = document.querySelector('#audioViewer audio');
    audio.src = URL.createObjectURL(blob);
}

// OCR Result Display
function showOCRResult(text) {
    // Remove existing OCR result if any
    const existingResult = document.querySelector('.ocr-result');
    if (existingResult) {
        existingResult.remove();
    }

    const ocrResult = document.createElement('div');
    ocrResult.className = 'ocr-result';
    ocrResult.innerHTML = `
        <button class="close-btn" onclick="this.parentElement.remove()">×</button>
        <h3>OCR Text</h3>
        <pre>${text}</pre>
    `;
    document.body.appendChild(ocrResult);
}

// Initialize OCR controls
function initializeOCRControls() {
    const viewOcrBtn = document.getElementById('viewOcr');
    const downloadOcrBtn = document.getElementById('downloadOcr');

    if (viewOcrBtn && fileInfo.ocrPath) {
        viewOcrBtn.addEventListener('click', async () => {
            try {
                const response = await fetch(fileInfo.ocrPath);
                if (!response.ok) throw new Error('Failed to load OCR text');
                const text = await response.text();
                showOCRResult(text);
            } catch (error) {
                console.error('Error loading OCR text:', error);
                alert('Failed to load OCR text');
            }
        });
    }

    if (downloadOcrBtn && fileInfo.ocrPath) {
        downloadOcrBtn.addEventListener('click', () => {
            window.location.href = fileInfo.ocrPath;
        });
    }
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (fileInfo.type === 'application/pdf') {
        if (e.key === 'ArrowLeft') {
            if (currentPage > 1) renderPDFPage(--currentPage);
        } else if (e.key === 'ArrowRight') {
            if (currentPage < currentPDF.numPages) renderPDFPage(++currentPage);
        }
    }
});

// Initialize viewer when page loads
document.addEventListener('DOMContentLoaded', () => {
    initializeViewer();
    initializeOCRControls();
});