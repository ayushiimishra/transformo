from flask import Flask, render_template, request, send_file, jsonify, send_from_directory, url_for, abort
import os
import shutil
from werkzeug.utils import secure_filename
import subprocess
import traceback
import tempfile
from PIL import Image, ImageDraw
import pytesseract
from pdf2image import convert_from_path
from docx import Document
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
import pandas as pd
from concurrent.futures import ThreadPoolExecutor, as_completed
import io
import mimetypes
from datetime import datetime

app = Flask(__name__)

# Configuration
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads')
ALLOWED_EXTENSIONS = {'txt', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'doc', 'docx', 
                     'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'rar', 'mp3', 'mp4'}

app.config.update(
    UPLOAD_FOLDER=UPLOAD_FOLDER,
    MAX_CONTENT_LENGTH=16 * 1024 * 1024 * 1024,  # 16GB max file size
    POPPLER_PATH=r"C:\poppler-24.07.0\Library\bin"
)

# Create uploads folder if it doesn't exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Constants
MAX_WORKERS = os.cpu_count()
CHUNK_SIZE = 10

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# OCR Processing Functions
def convert_to_png(input_file, output_file):
    try:
        subprocess.run(['pandoc', '-o', output_file, input_file], check=True)
        return True
    except subprocess.CalledProcessError as e:
        print(f"Error converting {input_file} to PNG: {e}")
        return False
    except Exception as e:
        print(f"Unexpected error in convert_to_png: {e}")
        return False

def perform_ocr(image):
    try:
        return pytesseract.image_to_string(image)
    except Exception as e:
        print(f"Error performing OCR: {e}")
        return ""

def process_image_chunk(chunk):
    text = ""
    for i, image in enumerate(chunk):
        text += f"--- Page/Slide {i + 1} ---\n\n{perform_ocr(image)}\n\n"
        image.close()
    return text

def process_images(images):
    chunks = [images[i:i + CHUNK_SIZE] for i in range(0, len(images), CHUNK_SIZE)]
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        results = list(executor.map(process_image_chunk, chunks))
    return "".join(results)

def process_pdf(input_file):
    try:
        with tempfile.TemporaryDirectory() as path:
            images = convert_from_path(input_file, output_folder=path, poppler_path=app.config['POPPLER_PATH'])
            return process_images(images)
    except Exception as e:
        print(f"Error processing PDF: {e}")
        return ""

def process_pptx(input_file):
    try:
        prs = Presentation(input_file)
        images = []
        for slide in prs.slides:
            img = Image.new('RGB', (prs.slide_width, prs.slide_height), color='white')
            draw = ImageDraw.Draw(img)
            for shape in slide.shapes:
                if hasattr(shape, 'text'):
                    draw.text((shape.left, shape.top), shape.text, fill='black')
            images.append(img)
        return process_images(images)
    except Exception as e:
        print(f"Error processing PPTX: {e}")
        return ""

def extract_text_from_file(file_path):
    try:
        with open(file_path, 'r', encoding='utf-8') as file:
            return file.read()
    except Exception as e:
        print(f"Error reading text file {file_path}: {e}")
        return ""

def extract_text_from_docx(file_path):
    try:
        doc = Document(file_path)
        return "\n".join([para.text for para in doc.paragraphs])
    except Exception as e:
        print(f"Error reading .docx file {file_path}: {e}")
        return ""

def extract_text_from_excel(file_path):
    try:
        with pd.ExcelFile(file_path) as xls:
            dfs = {sheet_name: pd.read_excel(xls, sheet_name) for sheet_name in xls.sheet_names}
        return "\n".join([f"\n--- Sheet: {sheet_name} ---\n{df.to_string(index=False)}\n" for sheet_name, df in dfs.items()])
    except Exception as e:
        print(f"Error reading Excel file {file_path}: {e}")
        return ""

def process_document(input_file):
    try:
        _, ext = os.path.splitext(input_file)
        ext = ext.lower()
        
        if ext == '.pdf':
            return process_pdf(input_file)
        elif ext == '.pptx':
            return process_pptx(input_file)
        elif ext in ['.png', '.jpg', '.jpeg', '.tiff', '.bmp']:
            with Image.open(input_file) as img:
                return perform_ocr(img)
        elif ext in ['.txt', '.csv', '.json', '.xml', '.yaml', '.yml', '.ini', '.toml', '.py', '.js', '.html', '.htm', '.css']:
            return extract_text_from_file(input_file)
        elif ext == '.docx':
            return extract_text_from_docx(input_file)
        elif ext in ['.xls', '.xlsx', '.ods']:
            return extract_text_from_excel(input_file)
        else:
            with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as temp_file:
                temp_png = temp_file.name
            if convert_to_png(input_file, temp_png):
                with Image.open(temp_png) as img:
                    return perform_ocr(img)
            else:
                return "Error: Unable to process the file"
    except Exception as e:
        print(f"Error processing document: {e}")
        print(traceback.format_exc())
        return "Error: Unable to process the document"

# Routes
@app.route('/')
def index():
    return render_template('index.html')
@app.route('/ai-assistant')
def redirect_to_assistant():
    return redirect('http://localhost:5000')

if __name__ == '__main__':
    app.run(port=5001)

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    
    files = request.files.getlist('file')
    uploaded_files = []
    
    for file in files:
        if file.filename == '':
            continue
            
        if file and allowed_file(file.filename):
            filename = secure_filename(file.filename)
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            filename = f"{timestamp}_{filename}"
            
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(filepath)
            
            # Process OCR if applicable
            ocr_text = process_document(filepath)
            if ocr_text:
                ocr_filename = f"ocr_{filename}.txt"
                ocr_filepath = os.path.join(app.config['UPLOAD_FOLDER'], ocr_filename)
                with open(ocr_filepath, 'w', encoding='utf-8') as f:
                    f.write(ocr_text)
            
            file_info = {
                'name': filename,
                'type': file.content_type or mimetypes.guess_type(filename)[0],
                'size': os.path.getsize(filepath),
                'path': f'/uploads/{filename}',
                'ocr_path': f'/uploads/{ocr_filename}' if ocr_text else None
            }
            uploaded_files.append(file_info)
        else:
            return jsonify({
                'error': f'File type not allowed for {file.filename}. Allowed types: {", ".join(ALLOWED_EXTENSIONS)}'
            }), 400

    return jsonify({
        'message': 'Files uploaded successfully',
        'files': uploaded_files
    })

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/view/<filename>')
def view_file(filename):
    file_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(file_path):
        return "File not found", 404
    
    file_type = mimetypes.guess_type(filename)[0] or 'application/octet-stream'
    file_url = f"{request.host_url.rstrip('/')}/uploads/{filename}"
    
    return render_template('viewer.html', 
                         filename=filename,
                         file_type=file_type,
                         file_path=file_url)

@app.route('/files', methods=['GET'])
def list_files():
    files = []
    for filename in os.listdir(app.config['UPLOAD_FOLDER']):
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        if os.path.isfile(filepath):
            files.append({
                'name': filename,
                'type': mimetypes.guess_type(filename)[0],
                'size': os.path.getsize(filepath),
                'path': f'/uploads/{filename}',
                'ocr_path': f'/uploads/ocr_{filename}.txt' if filename.startswith('ocr_') else None
            })
    return jsonify({'files': files})

@app.route('/vnote')
def vnote():
    return render_template('vnote.html')

if __name__ == '__main__':
     mimetypes.init()
    
