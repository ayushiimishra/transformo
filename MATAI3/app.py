from flask import Flask, request, jsonify, render_template, Response, redirect
from werkzeug.utils import secure_filename
import os
import threading
import time
import fitz  # PyMuPDF
import pytesseract
from pdf2image import convert_from_path
from PIL import Image
import docx2txt
import pypandoc
import multiprocessing
from concurrent.futures import ThreadPoolExecutor, as_completed
from langchain.llms import Ollama
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain.embeddings import GPT4AllEmbeddings
from langchain.vectorstores import Chroma
from langchain.chains import RetrievalQA
import gc
import magic  # python-magic for file type detection
import mammoth

app = Flask(__name__)
# Global variables
document_databases = {}
processing_status = {}
active_document = None
# Expanded file configurations
UPLOAD_FOLDER = 'uploads'
DB_FOLDER = 'databases'
TEXT_FOLDER = 'extracted_text'


app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB limit
ALLOWED_EXTENSIONS = {
    'pdf', 'doc', 'docx', 'txt', 'rtf', 'ppt', 'pptx',
    'xls', 'xlsx', 'png', 'jpg', 'jpeg', 'tiff', 'bmp',
    'md', 'html', 'odt'
}
# Create necessary directories
for folder in [UPLOAD_FOLDER, DB_FOLDER, TEXT_FOLDER]:
    os.makedirs(folder, exist_ok=True)

# Global variables
llm = Ollama(model="llama2", temperature=0.5)
document_databases = {}
processing_status = {}
active_document = None
def extract_text_from_pdf(pdf_path):
    """Extract text from machine-readable PDF."""
    try:
        doc = fitz.open(pdf_path)
        text_content = []
        total_pages = doc.page_count
        
        for page_num in range(total_pages):
            page = doc[page_num]
            text = page.get_text()
            text_content.append(text)
            
        doc.close()
        return "\n\n".join(text_content)
    except Exception as e:
        raise Exception(f"PDF text extraction failed: {str(e)}")
def fast_text_extract(pdf_path):
    """Quick check for machine-readable text in PDF."""
    try:
        doc = fitz.open(pdf_path)
        # Only check first 2 pages to save time
        sample_text = ""
        for page_num in range(min(2, doc.page_count)):
            sample_text += doc[page_num].get_text()
        doc.close()
        return len(sample_text.strip()) > 100
    except Exception as e:
        print(f"Error in fast_text_extract: {str(e)}")
        return False
 

def parallel_ocr_processing(pdf_path, filename):
    """Process PDF pages with OCR in parallel."""
    try:
        # Convert PDF to images
        images = convert_from_path(
            pdf_path,
            dpi=200,
            thread_count=4,
            grayscale=True
        )
        
        text_contents = []
        total_pages = len(images)
        
        for i, image in enumerate(images):
            # Update processing status
            processing_status[filename] = f'OCR Processing: {i+1}/{total_pages}'
            
            # Optimize image for OCR
            image = image.convert('L')
            
            # Fast OCR settings
            custom_config = '--oem 3 --psm 6 -c textord_min_linesize=3'
            text = pytesseract.image_to_string(image, config=custom_config)
            text_contents.append(text)
            
            # Clean up memory
            del image
            gc.collect()
        
        return "\n\n".join(text_contents)
    except Exception as e:
        raise Exception(f"OCR processing failed: {str(e)}")
def get_file_type(filepath):
    """Detect file type using python-magic."""
    mime = magic.Magic(mime=True)
    file_type = mime.from_file(filepath)
    return file_type

def process_image(filepath):
    """Extract text from image files."""
    try:
        image = Image.open(filepath)
        # Convert to RGB if necessary
        if image.mode != 'RGB':
            image = image.convert('RGB')
        # Optimize image for OCR
        image = image.resize((int(image.size[0] * 0.5), int(image.size[1] * 0.5)))
        custom_config = '--oem 3 --psm 6'
        text = pytesseract.image_to_string(image, config=custom_config)
        return text.strip()
    except Exception as e:
        raise Exception(f"Image processing failed: {str(e)}")

def process_doc(filepath):
    """Process Microsoft Word documents."""
    try:
        if filepath.endswith('.docx'):
            return docx2txt.process(filepath)
        else:  # For older .doc files
            return mammoth.extract_raw_text(filepath).value
    except Exception as e:
        raise Exception(f"Doc processing failed: {str(e)}")

def process_spreadsheet(filepath):
    """Process Excel files using pandas."""
    try:
        import pandas as pd
        df = pd.read_excel(filepath)
        return df.to_string()
    except Exception as e:
        raise Exception(f"Spreadsheet processing failed: {str(e)}")

def process_presentation(filepath):
    """Process PowerPoint files."""
    try:
        return pypandoc.convert_file(filepath, 'plain', format='pptx')
    except Exception as e:
        raise Exception(f"Presentation processing failed: {str(e)}")

def process_text_file(filepath):
    """Process plain text files."""
    try:
        with open(filepath, 'r', encoding='utf-8') as file:
            return file.read()
    except UnicodeDecodeError:
        # Try different encodings if UTF-8 fails
        try:
            with open(filepath, 'r', encoding='latin-1') as file:
                return file.read()
        except Exception as e:
            raise Exception(f"Text file processing failed: {str(e)}")

def process_document(filepath, filename):
    """Main document processing pipeline."""
    try:
        processing_status[filename] = 'checking_readability'
        
        # Determine file type
        file_extension = filename.lower().split('.')[-1]
        
        if file_extension == 'pdf':
            # Check if PDF is machine readable
            is_machine_readable = fast_text_extract(filepath)
            
            if is_machine_readable:
                text_content = extract_text_from_pdf(filepath)
            else:
                text_content = parallel_ocr_processing(filepath, filename)
        else:
            # For non-PDF files, use appropriate extraction method
            text_content = extract_text_from_file(filepath, filename)

        if not text_content or len(text_content.strip()) < 100:
            processing_status[filename] = 'error: No text could be extracted'
            return False

        # Save extracted text for debugging
        text_path = os.path.join(TEXT_FOLDER, f"{filename}.txt")
        with open(text_path, 'w', encoding='utf-8') as f:
            f.write(text_content)

        # Process text for LLM
        processing_status[filename] = 'processing_text'
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=50,
            length_function=len
        )
        texts = text_splitter.create_documents([text_content])

        # Create vector database
        processing_status[filename] = 'creating_database'
        db_path = os.path.join(DB_FOLDER, secure_filename(filename))
        embeddings = GPT4AllEmbeddings()
        db = Chroma(
            persist_directory=db_path,
            embedding_function=embeddings
        )

        # Process in batches
        batch_size = 50
        total_chunks = len(texts)
        for i in range(0, total_chunks, batch_size):
            batch = texts[i:i + batch_size]
            db.add_documents(documents=batch)
            progress = min(100, int((i + batch_size) / total_chunks * 100))
            processing_status[filename] = f'Creating database: {progress}%'

        document_databases[filename] = {
            'db': db,
            'path': db_path,
            'is_machine_readable': is_machine_readable if file_extension == 'pdf' else True,
            'type': file_extension
        }

        processing_status[filename] = 'completed'
        return True

    except Exception as e:
        error_msg = str(e)
        print(f"Error processing {filename}: {error_msg}")
        processing_status[filename] = f'error: {error_msg}'
        return False
    finally:
        gc.collect()

def extract_text_from_file(filepath, filename):
    """Extract text from various file types."""
    try:
        file_extension = filename.lower().split('.')[-1]
        
        if file_extension in ['png', 'jpg', 'jpeg', 'tiff', 'bmp']:
            # Process images with OCR
            image = Image.open(filepath)
            image = image.convert('L')  # Convert to grayscale
            text = pytesseract.image_to_string(image)
            return text
            
        elif file_extension in ['doc', 'docx']:
            return docx2txt.process(filepath)
            
        elif file_extension in ['txt', 'md', 'rtf']:
            with open(filepath, 'r', encoding='utf-8') as f:
                return f.read()
                
        elif file_extension in ['html']:
            from bs4 import BeautifulSoup
            with open(filepath, 'r', encoding='utf-8') as f:
                soup = BeautifulSoup(f.read(), 'html.parser')
                return soup.get_text()
                
        else:
            # Try using pandoc as fallback
            try:
                return pypandoc.convert_file(filepath, 'plain')
            except:
                raise Exception(f"Unsupported file type: {file_extension}")
                
    except Exception as e:
        raise Exception(f"Text extraction failed: {str(e)}")
@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
        
    if file and '.' in file.filename and \
       file.filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS:
        filename = secure_filename(file.filename)
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        
        # Save file in chunks
        chunk_size = 8192
        with open(filepath, 'wb') as f:
            while True:
                chunk = file.stream.read(chunk_size)
                if not chunk:
                    break
                f.write(chunk)
        
        # Start processing in background
        thread = threading.Thread(target=process_document, args=(filepath, filename))
        thread.start()
        
        return jsonify({
            'message': 'File upload started',
            'filename': filename
        })
    
    return jsonify({'error': 'Invalid file type'}), 400

# [Previous routes remain the same but use document_databases instead of pdf_databases]


@app.route('/')
def home():
    return render_template('index.html')




@app.route('/status/<filename>')
def get_status(filename):
    """Get processing status and readability info for a file."""
    status = processing_status.get(filename, 'not_found')
    is_readable = document_databases.get(filename, {}).get('is_machine_readable', None)
    
    return jsonify({
        'status': status,
        'active': filename == active_document,
        'is_machine_readable': is_readable
    })

@app.route('/select_pdf/<filename>', methods=['GET'])
def select_pdf(filename):
    """Select a document as active."""
    global active_document
    if filename in document_databases:
        active_document = filename
        return jsonify({'success': True})
    return jsonify({'error': 'Document not found'}), 404

@app.route('/pdfs')
def list_pdfs():
    """List all processed documents."""
    docs = [{
        'name': name,
        'status': processing_status.get(name, 'unknown'),
        'is_machine_readable': db_info.get('is_machine_readable', None),
        'type': db_info.get('type', 'unknown')
    } for name, db_info in document_databases.items()]
    
    return jsonify({
        'pdfs': docs,
        'active': active_document
    })

@app.route('/ask', methods=['POST'])
def ask_question():
    """Process a question about the active document."""
    global active_document
    
    if not active_document or active_document not in document_databases:
        return jsonify({'error': 'Please select a document first'}), 400
        
    data = request.json
    question = data.get('question')
    
    if not question:
        return jsonify({'error': 'No question provided'}), 400

    def generate_response():
        try:
            db = document_databases[active_document]['db']
            qa_chain = RetrievalQA.from_chain_type(
                llm=llm,
                chain_type="stuff",
                retriever=db.as_retriever(search_kwargs={"k": 3})
            )
            
            response = qa_chain.run(question)
            
            for char in response:
                time.sleep(0.01)
                yield char
                
        except Exception as e:
            yield f"Error: {str(e)}"
    
    return Response(generate_response(), mimetype='text/plain')


@app.route('/ai-assistant')
def redirect_to_assistant():
    # Redirect to your local AI assistant
    return redirect('http://localhost:5000')

# Your other existing routes...

if __name__ == '__main__':
    app.run(port=5000)  # Use a differ

    app.run(debug=True, threaded=True)