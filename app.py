import os
import uuid
import tempfile
from flask import Flask, render_template, request, send_file, jsonify, send_from_directory
from werkzeug.utils import secure_filename
from docx2pdf import convert as docx_to_pdf_convert
from pdf2docx import Converter as PdfToDocxConverter
from pdf2image import convert_from_path
from PIL import Image
import pythoncom
import subprocess
import io
import zipfile
import mammoth
import fitz  # PyMuPDF
import sys

app = Flask(__name__)
app.secret_key = 'biuconvert-secret-key-2023'
app.config['MAX_CONTENT_LENGTH'] = 10 * 1024 * 1024  # 10MB max file size

# Konfigurasi folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads')
CONVERTED_FOLDER = os.path.join(BASE_DIR, 'converted')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(CONVERTED_FOLDER, exist_ok=True)

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['CONVERTED_FOLDER'] = CONVERTED_FOLDER

# Cek apakah Poppler tersedia
POPPLER_PATH = None

# Untuk Windows
if os.name == 'nt':
    possible_paths = [
        r'C:\Program Files\poppler\Library\bin',
        r'C:\Program Files\poppler\bin',
        r'C:\poppler\bin',
    ]
    for path in possible_paths:
        if os.path.exists(path):
            POPPLER_PATH = path
            break

# Untuk Linux
elif os.path.exists('/usr/bin'):
    POPPLER_PATH = '/usr/bin'

# Untuk Mac
elif os.path.exists('/usr/local/bin'):
    POPPLER_PATH = '/usr/local/bin'

def allowed_file(filename, file_type):
    """Cek apakah file diperbolehkan"""
    if '.' not in filename:
        return False
    
    ext = filename.rsplit('.', 1)[1].lower()
    
    allowed_extensions = {
        'docx': ['docx'],
        'pdf': ['pdf'],
    }
    
    if file_type in allowed_extensions:
        return ext in allowed_extensions[file_type]
    
    return False

def get_unique_filename(filename):
    """Generate nama file unik untuk menghindari konflik"""
    ext = filename.rsplit('.', 1)[1].lower()
    unique_id = str(uuid.uuid4())[:8]
    return f"{unique_id}_{secure_filename(filename)}"

def convert_docx_to_images(docx_path, output_format='png'):
    """Konversi DOCX ke gambar"""
    try:
        print(f"Starting DOCX to image conversion: {docx_path}")
        
        # Method 1: Coba konversi DOCX ke PDF dulu, lalu ke gambar
        try:
            # Convert DOCX to PDF
            temp_pdf = os.path.join(tempfile.gettempdir(), f"temp_{uuid.uuid4()}.pdf")
            
            print("Converting DOCX to PDF...")
            pythoncom.CoInitialize()
            docx_to_pdf_convert(docx_path, temp_pdf)
            pythoncom.CoUninitialize()
            print("DOCX to PDF conversion completed")
            
            # Convert PDF to images
            print("Converting PDF to images...")
            images = convert_pdf_to_images(temp_pdf, output_format)
            
            # Cleanup
            if os.path.exists(temp_pdf):
                os.remove(temp_pdf)
                
            return images
            
        except Exception as pdf_error:
            print(f"PDF conversion failed: {pdf_error}")
            
            # Method 2: Coba menggunakan PyMuPDF langsung dari DOCX (setelah konversi ke PDF)
            try:
                # Gunakan subprocess untuk konversi DOCX ke PDF dengan LibreOffice
                temp_pdf = os.path.join(tempfile.gettempdir(), f"temp_{uuid.uuid4()}.pdf")
                
                # Coba konversi dengan libreoffice jika tersedia
                try:
                    subprocess.run([
                        'libreoffice', '--headless', '--convert-to', 'pdf',
                        '--outdir', tempfile.gettempdir(), docx_path
                    ], check=True, capture_output=True)
                    
                    # Cari file PDF yang dihasilkan
                    pdf_files = [f for f in os.listdir(tempfile.gettempdir()) 
                                if f.endswith('.pdf') and f.startswith(os.path.basename(docx_path).replace('.docx', ''))]
                    
                    if pdf_files:
                        temp_pdf = os.path.join(tempfile.gettempdir(), pdf_files[0])
                        images = convert_pdf_to_images(temp_pdf, output_format)
                        
                        # Cleanup
                        if os.path.exists(temp_pdf):
                            os.remove(temp_pdf)
                            
                        return images
                except:
                    pass
                    
            except Exception as fallback_error:
                print(f"Fallback conversion failed: {fallback_error}")
                raise Exception(f"Semua metode konversi gagal: {str(pdf_error)}")
                
    except Exception as e:
        raise Exception(f"Gagal mengonversi DOCX ke gambar: {str(e)}")

def convert_pdf_to_images(pdf_path, output_format='png', dpi=150):
    """Konversi PDF ke gambar"""
    try:
        print(f"Starting PDF to image conversion: {pdf_path}")
        
        image_paths = []
        
        try:
            # Coba menggunakan pdf2image dengan poppler
            if POPPLER_PATH and os.path.exists(POPPLER_PATH):
                print(f"Using poppler at: {POPPLER_PATH}")
                images = convert_from_path(
                    pdf_path,
                    dpi=dpi,
                    poppler_path=POPPLER_PATH,
                    fmt=output_format,
                    output_folder=app.config['CONVERTED_FOLDER'],
                    paths_only=True
                )
                image_paths = list(images)
            else:
                print("Poppler not found, using PyMuPDF fallback")
                raise Exception("Poppler not available")
                
        except Exception as e:
            print(f"pdf2image failed: {e}, using PyMuPDF fallback")
            
            # Fallback: menggunakan PyMuPDF
            pdf_document = fitz.open(pdf_path)
            
            for page_num in range(len(pdf_document)):
                page = pdf_document.load_page(page_num)
                zoom = dpi / 72
                mat = fitz.Matrix(zoom, zoom)
                pix = page.get_pixmap(matrix=mat)
                
                img_filename = f"page_{page_num + 1}.{output_format}"
                img_path = os.path.join(app.config['CONVERTED_FOLDER'], img_filename)
                
                if output_format.lower() in ['jpg', 'jpeg']:
                    pix.save(img_path, "JPEG", quality=95)
                else:
                    pix.save(img_path, "PNG")
                
                image_paths.append(img_path)
            
            pdf_document.close()
        
        print(f"PDF conversion completed. Generated {len(image_paths)} images")
        return image_paths
        
    except Exception as e:
        raise Exception(f"Gagal mengonversi PDF ke gambar: {str(e)}")


@app.route('/')
def index():
    """Halaman utama"""
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_file():
    """Handle upload file"""
    print("Upload endpoint hit")
    
    if 'file' not in request.files:
        return jsonify({'error': 'Tidak ada file yang diunggah'}), 400
    
    file = request.files['file']
    conversion_type = request.form.get('conversion_type', '')
    
    if file.filename == '':
        return jsonify({'error': 'Tidak ada file yang dipilih'}), 400
    
    if not conversion_type:
        return jsonify({'error': 'Jenis konversi tidak ditentukan'}), 400
    
    # Tentukan tipe file berdasarkan konversi
    file_type = conversion_type.split('_to_')[0]
    
    if not allowed_file(file.filename, file_type):
        return jsonify({'error': f'Format file tidak didukung. Harap unggah file .{file_type}'}), 400
    
    try:
        # Simpan file
        filename = secure_filename(file.filename)
        unique_filename = get_unique_filename(filename)
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_filename)
        
        print(f"Saving file to: {filepath}")
        file.save(filepath)
        
        file_size = os.path.getsize(filepath)
        print(f"File saved successfully. Size: {file_size} bytes")
        
        return jsonify({
            'success': True,
            'filename': unique_filename,
            'original_name': filename,
            'file_size': file_size
        })
        
    except Exception as e:
        print(f"Upload error: {str(e)}")
        return jsonify({'error': f'Gagal menyimpan file: {str(e)}'}), 500

@app.route('/convert', methods=['POST'])
def convert_file():
    """Handle konversi file"""
    print("Convert endpoint hit")
    
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Data tidak valid'}), 400
            
        filename = data.get('filename')
        conversion_type = data.get('conversion_type')
        output_format = data.get('output_format', 'png')
        
        if not filename or not conversion_type:
            return jsonify({'error': 'Data tidak lengkap'}), 400
        
        input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        
        if not os.path.exists(input_path):
            return jsonify({'error': 'File tidak ditemukan'}), 404
        
        print(f"Converting file: {filename}, type: {conversion_type}, format: {output_format}")
        
        # Generate nama file output
        original_name = filename.split('_', 1)[1] if '_' in filename else filename
        name_without_ext = os.path.splitext(original_name)[0]
        
        if conversion_type == 'docx_to_pdf':
            print("Starting DOCX to PDF conversion")
            output_filename = f"{name_without_ext}_converted.pdf"
            output_path = os.path.join(app.config['CONVERTED_FOLDER'], output_filename)
            
            # Konversi DOCX ke PDF
            pythoncom.CoInitialize()
            docx_to_pdf_convert(input_path, output_path)
            pythoncom.CoUninitialize()
            
            print("DOCX to PDF conversion completed")
            
            return jsonify({
                'success': True,
                'converted_file': output_filename,
                'conversion_type': conversion_type
            })
            
        elif conversion_type == 'docx_to_image':
            print("Starting DOCX to image conversion")
            
            # Konversi DOCX ke gambar
            image_paths = convert_docx_to_images(input_path, output_format)
            output_filenames = [os.path.basename(path) for path in image_paths]
            
            print(f"DOCX to image conversion completed. Generated {len(output_filenames)} images")
            
            return jsonify({
                'success': True,
                'converted_files': output_filenames,
                'conversion_type': conversion_type,
                'output_format': output_format,
                'page_count': len(output_filenames)
            })
            
        elif conversion_type == 'pdf_to_image':
            print("Starting PDF to image conversion")
            
            # Konversi PDF ke gambar
            image_paths = convert_pdf_to_images(input_path, output_format)
            output_filenames = [os.path.basename(path) for path in image_paths]
            
            print(f"PDF to image conversion completed. Generated {len(output_filenames)} images")
            
            return jsonify({
                'success': True,
                'converted_files': output_filenames,
                'conversion_type': conversion_type,
                'output_format': output_format,
                'page_count': len(output_filenames)
            })
            
        elif conversion_type == 'pdf_to_docx':
            print("Starting PDF to DOCX conversion")
            output_filename = f"{name_without_ext}_converted.docx"
            output_path = os.path.join(app.config['CONVERTED_FOLDER'], output_filename)
            
            # Konversi PDF ke DOCX
            converter = PdfToDocxConverter(input_path)
            converter.convert(output_path)
            converter.close()
            
            print("PDF to DOCX conversion completed")
            
            return jsonify({
                'success': True,
                'converted_file': output_filename,
                'conversion_type': conversion_type
            })
            
        else:
            return jsonify({'error': 'Jenis konversi tidak valid'}), 400
        
    except Exception as e:
        print(f"Conversion error: {str(e)}")
        import traceback
        traceback.print_exc()
        
        return jsonify({'error': f'Gagal mengonversi file: {str(e)}'}), 500

@app.route('/download/<filename>')
def download_file(filename):
    """Download file hasil konversi"""
    print(f"Download request for: {filename}")
    
    try:
        file_path = os.path.join(app.config['CONVERTED_FOLDER'], filename)
        
        if not os.path.exists(file_path):
            return jsonify({'error': 'File tidak ditemukan'}), 404
        
        print(f"Sending file: {file_path}")
        return send_file(file_path, as_attachment=True)
        
    except Exception as e:
        print(f"Download error: {str(e)}")
        return jsonify({'error': f'Gagal mengunduh file: {str(e)}'}), 500

@app.route('/preview/<filename>')
def preview_file(filename):
    """Preview file gambar"""
    try:
        file_path = os.path.join(app.config['CONVERTED_FOLDER'], filename)
        
        if not os.path.exists(file_path):
            return jsonify({'error': 'File tidak ditemukan'}), 404
        
        # Tentukan MIME type berdasarkan ekstensi
        ext = filename.lower().split('.')[-1]
        mime_types = {
            'png': 'image/png',
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'gif': 'image/gif',
            'bmp': 'image/bmp'
        }
        
        mime_type = mime_types.get(ext, 'application/octet-stream')
        
        return send_file(file_path, mimetype=mime_type)
        
    except Exception as e:
        return jsonify({'error': f'Gagal memuat preview: {str(e)}'}), 500
    
@app.route('/download_zip', methods=['POST'])
def download_zip():
    """Download multiple files sebagai zip"""
    try:
        # Debug: log request
        print(f"Download ZIP request received")
        print(f"Request data: {request.data}")
        
        # Cek content type
        if request.content_type == 'application/json':
            data = request.get_json()
            if not data:
                return jsonify({'error': 'Data tidak valid'}), 400
        else:
            # Coba parse sebagai form data
            data = request.form.to_dict()
            if not data:
                return jsonify({'error': 'Data tidak valid'}), 400
        
        filenames = data.get('filenames', [])
        zip_name = data.get('zip_name', f'converted_images_{uuid.uuid4()[:8]}.zip')
        
        print(f"Filenames to zip: {filenames}")
        print(f"Zip name: {zip_name}")
        
        if not filenames:
            return jsonify({'error': 'Tidak ada file untuk didownload'}), 400
        
        # Pastikan folder converted ada
        if not os.path.exists(app.config['CONVERTED_FOLDER']):
            print(f"Converted folder not found: {app.config['CONVERTED_FOLDER']}")
            return jsonify({'error': 'Folder converted tidak ditemukan'}), 500
        
        # Buat file zip di memory
        import zipfile
        import io
        
        memory_file = io.BytesIO()
        files_added = 0
        
        with zipfile.ZipFile(memory_file, 'w', zipfile.ZIP_DEFLATED) as zf:
            for filename in filenames:
                file_path = os.path.join(app.config['CONVERTED_FOLDER'], filename)
                if os.path.exists(file_path):
                    print(f"Adding file to zip: {filename}")
                    # Tambahkan file ke zip
                    zf.write(file_path, arcname=filename)
                    files_added += 1
                else:
                    print(f"File not found, skipping: {file_path}")
        
        memory_file.seek(0)
        
        if files_added == 0:
            print("No files were added to the ZIP")
            return jsonify({'error': 'Tidak ada file yang valid untuk ditambahkan ke ZIP'}), 400
        
        print(f"ZIP created successfully with {files_added} files")
        
        # Kirim file ZIP sebagai response BINARY, bukan JSON
        return send_file(
            memory_file,
            as_attachment=True,
            download_name=zip_name,
            mimetype='application/zip'
        )
        
    except Exception as e:
        print(f"Error creating ZIP: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': f'Gagal membuat ZIP: {str(e)}'}), 500

# Endpoint baru untuk download ZIP via GET (lebih sederhana)
@app.route('/download_images_zip', methods=['GET'])
def download_images_zip():
    """Download images as ZIP via GET request"""
    try:
        # Dapatkan parameter dari query string
        filenames_str = request.args.get('filenames', '')
        zip_name = request.args.get('zip_name', f'converted_images.zip')
        
        if not filenames_str:
            return jsonify({'error': 'Tidak ada file yang ditentukan'}), 400
        
        # Parse filenames
        import json
        try:
            filenames = json.loads(filenames_str)
        except:
            return jsonify({'error': 'Format filenames tidak valid'}), 400
        
        if not filenames or not isinstance(filenames, list):
            return jsonify({'error': 'Daftar file tidak valid'}), 400
        
        # Buat ZIP file
        import zipfile
        import io
        
        memory_file = io.BytesIO()
        files_added = 0
        
        with zipfile.ZipFile(memory_file, 'w', zipfile.ZIP_DEFLATED) as zf:
            for filename in filenames:
                if not filename or not isinstance(filename, str):
                    continue
                    
                # Bersihkan nama file
                clean_filename = secure_filename(filename.strip())
                if not clean_filename:
                    continue
                    
                file_path = os.path.join(app.config['CONVERTED_FOLDER'], clean_filename)
                if os.path.exists(file_path) and os.path.isfile(file_path):
                    try:
                        zf.write(file_path, arcname=clean_filename)
                        files_added += 1
                    except Exception as e:
                        print(f"Error adding {clean_filename} to ZIP: {e}")
        
        if files_added == 0:
            return jsonify({'error': 'Tidak ada file yang berhasil ditambahkan ke ZIP'}), 404
        
        memory_file.seek(0)
        
        # Kirim file ZIP
        return send_file(
            memory_file,
            as_attachment=True,
            download_name=zip_name,
            mimetype='application/zip'
        )
        
    except Exception as e:
        print(f"Error in download_images_zip: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': f'Gagal membuat ZIP: {str(e)}'}), 500
    
@app.route('/check_poppler')
def check_poppler():
    """Cek status Poppler"""
    return jsonify({
        'poppler_available': POPPLER_PATH is not None,
        'poppler_path': POPPLER_PATH,
        'python_version': sys.version
    })

if __name__ == '__main__':
    print("=" * 50)
    print("BiuConvert - Document Converter")
    print("=" * 50)
    print(f"Upload folder: {UPLOAD_FOLDER}")
    print(f"Converted folder: {CONVERTED_FOLDER}")
    print(f"Poppler path: {POPPLER_PATH}")
    print(f"Python version: {sys.version}")
    print("=" * 50)
    print("Server berjalan di http://localhost:5000")
    print("=" * 50)
    
    # Cek dependencies
    try:
        import pdf2image
        print("✓ pdf2image tersedia")
    except ImportError:
        print("✗ pdf2image tidak tersedia")
    
    try:
        import fitz
        print("✓ PyMuPDF tersedia")
    except ImportError:
        print("✗ PyMuPDF tidak tersedia")
    
    try:
        import mammoth
        print("✓ mammoth tersedia")
    except ImportError:
        print("✗ mammoth tidak tersedia")
    
    app.run(debug=True, port=5000, threaded=True)