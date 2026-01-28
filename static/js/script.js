// ===== VARIABEL GLOBAL =====
let selectedConversion = null;
let selectedFile = null;
let uploadedFilename = null;
let currentResult = null;
let isProcessing = false;

// ===== FUNGSI UTILITAS =====
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function showError(message) {
    Swal.fire({
        icon: 'error',
        title: 'Terjadi Kesalahan',
        text: message,
        confirmButtonColor: '#4a00e0'
    });
}

function showSuccess(message) {
    Swal.fire({
        icon: 'success',
        title: 'Berhasil',
        text: message,
        confirmButtonColor: '#4a00e0'
    });
}

function showInfo(message) {
    Swal.fire({
        icon: 'info',
        title: 'Informasi',
        text: message,
        confirmButtonColor: '#4a00e0'
    });
}

function showLoading(message) {
    Swal.fire({
        title: message,
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });
}

// ===== FUNGSI PEMILIHAN KONVERSI =====
document.querySelectorAll('.conversion-option').forEach(option => {
    option.addEventListener('click', function() {
        // Hapus kelas active dari semua opsi
        document.querySelectorAll('.conversion-option').forEach(opt => {
            opt.classList.remove('active');
        });
        
        // Tambahkan kelas active ke opsi yang dipilih
        this.classList.add('active');
        
        // Simpan pilihan konversi
        selectedConversion = this.getAttribute('data-conversion');
        
        // Tampilkan informasi konversi yang dipilih
        updateConversionInfo();
        
        // Update petunjuk format file
        updateFormatInfo();
    });
});

function updateConversionInfo() {
    const conversionInfo = document.getElementById('selectedConversion');
    let fromName = '', toName = '';
    
    switch(selectedConversion) {
        case 'docx_to_pdf':
            fromName = 'DOCX';
            toName = 'PDF';
            break;
        case 'docx_to_image':
            fromName = 'DOCX';
            toName = 'PNG/JPG';
            break;
        case 'pdf_to_image':
            fromName = 'PDF';
            toName = 'PNG/JPG';
            break;
        case 'pdf_to_docx':
            fromName = 'PDF';
            toName = 'DOCX';
            break;
    }
    
    let formatSelectionHTML = '';
    if (selectedConversion && selectedConversion.includes('_to_image')) {
        formatSelectionHTML = `
            <div class="format-selection">
                <label><i class="fas fa-image"></i> Pilih Format Output:</label>
                <div class="format-options">
                    <label>
                        <input type="radio" name="outputFormat" value="png" checked>
                        PNG (Kualitas Tinggi)
                    </label>
                    <label>
                        <input type="radio" name="outputFormat" value="jpg">
                        JPG (Ukuran Kecil)
                    </label>
                </div>
                <div class="format-hint">
                    PNG: Kualitas lebih baik, ukuran file lebih besar<br>
                    JPG: Ukuran lebih kecil, kualitas sedikit berkurang
                </div>
            </div>
        `;
    }
    
    conversionInfo.innerHTML = `
        <div style="background-color: #f0f7ff; padding: 15px; border-radius: 10px; margin-top: 15px;">
            <h3 style="color: #4a00e0; margin-bottom: 5px;">Konversi yang Dipilih:</h3>
            <p style="font-size: 1.1rem;"><strong>${fromName} → ${toName}</strong></p>
            <p style="color: #666; font-size: 0.9rem; margin-top: 5px;">Unggah file ${fromName} Anda untuk dikonversi ke ${toName}</p>
        </div>
        ${formatSelectionHTML}
    `;
}

function updateFormatInfo() {
    const formatInfo = document.getElementById('formatInfo');
    const fileType = selectedConversion ? selectedConversion.split('_to_')[0] : '';
    
    if (fileType) {
        formatInfo.textContent = `Format yang didukung: .${fileType} (Maks. 10MB)`;
    } else {
        formatInfo.textContent = 'Format yang didukung: .docx, .pdf, .png, .jpg (Maks. 10MB)';
    }
}

// ===== FUNGSI UPLOAD FILE KE SERVER =====
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const selectedFileDiv = document.getElementById('selectedFile');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const browseBtn = document.getElementById('browseBtn');

// Klik area upload
uploadArea.addEventListener('click', (e) => {
    if (e.target !== browseBtn) {
        fileInput.click();
    }
});

// Klik tombol browse
browseBtn.addEventListener('click', () => {
    fileInput.click();
});

// Tangani perubahan file input
fileInput.addEventListener('change', function(e) {
    if (this.files && this.files[0]) {
        handleFileSelection(this.files[0]);
    }
});

// Drag and drop
['dragover', 'dragenter'].forEach(event => {
    uploadArea.addEventListener(event, (e) => {
        e.preventDefault();
        uploadArea.classList.add('drag-over');
    });
});

['dragleave', 'dragend'].forEach(event => {
    uploadArea.addEventListener(event, () => {
        uploadArea.classList.remove('drag-over');
    });
});

uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileSelection(e.dataTransfer.files[0]);
    }
});

async function handleFileSelection(file) {
    // Validasi ukuran file
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
        showError('File terlalu besar. Maksimal ukuran file adalah 10MB.');
        return;
    }
    
    // Validasi konversi yang dipilih
    if (!selectedConversion) {
        showError('Pilih jenis konversi terlebih dahulu sebelum mengunggah file.');
        return;
    }
    
    // Validasi format file
    const fileType = selectedConversion.split('_to_')[0];
    const fileExtension = file.name.split('.').pop().toLowerCase();
    
    const allowedExtensions = {
        'docx': ['docx'],
        'pdf': ['pdf']
    };
    
    if (!allowedExtensions[fileType] || !allowedExtensions[fileType].includes(fileExtension)) {
        showError(`Format file tidak valid. Harap unggah file dengan format .${fileType}`);
        return;
    }
    
    // Tampilkan loading
    showLoading('Mengunggah file...');
    
    try {
        // Kirim file ke server menggunakan FormData
        const formData = new FormData();
        formData.append('file', file);
        formData.append('conversion_type', selectedConversion);
        
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        Swal.close();
        
        if (result.success) {
            // Simpan file yang dipilih
            selectedFile = file;
            uploadedFilename = result.filename;
            
            // Tampilkan informasi file
            fileName.textContent = result.original_name || file.name;
            fileSize.textContent = formatFileSize(result.file_size || file.size);
            selectedFileDiv.style.display = 'flex';
            
            showSuccess('File berhasil diunggah. File siap untuk dikonversi.');
            
        } else {
            throw new Error(result.error || 'Gagal mengunggah file');
        }
        
    } catch (error) {
        Swal.close();
        showError('Gagal mengunggah file: ' + error.message);
    }
}

// ===== FUNGSI KONVERSI FILE =====
document.getElementById('convertNowBtn').addEventListener('click', async function() {
    // Validasi
    if (!selectedConversion) {
        showError('Pilih jenis konversi terlebih dahulu.');
        return;
    }
    
    if (!selectedFile || !uploadedFilename) {
        showError('Unggah file terlebih dahulu.');
        return;
    }
    
    if (isProcessing) {
        showError('Sedang memproses konversi, harap tunggu...');
        return;
    }
    
    // Ambil format output
    let outputFormat = 'png';
    if (selectedConversion.includes('_to_image')) {
        const formatRadio = document.querySelector('input[name="outputFormat"]:checked');
        if (formatRadio) {
            outputFormat = formatRadio.value;
        }
    }
    
    // Tampilkan bagian proses
    document.getElementById('processingSection').style.display = 'block';
    document.getElementById('convertNowBtn').disabled = true;
    document.getElementById('resetBtn').disabled = true;
    isProcessing = true;
    
    // Reset progress bar
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');
    progressBar.style.width = '0%';
    progressText.textContent = '0% selesai';
    
    try {
        // Kirim permintaan konversi ke server
        const response = await fetch('/convert', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                filename: uploadedFilename,
                conversion_type: selectedConversion,
                output_format: outputFormat
            })
        });
        
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.error || 'Gagal mengonversi file');
        }
        
        // Update progress bar berdasarkan respon server
        let progress = 0;
        const progressInterval = setInterval(() => {
            progress += Math.random() * 15;
            if (progress > 100) progress = 100;
            
            progressBar.style.width = `${progress}%`;
            progressText.textContent = `${Math.round(progress)}% selesai`;
            
            if (progress >= 100) {
                clearInterval(progressInterval);
                
                // Tunggu sebentar sebelum menampilkan hasil
                setTimeout(() => {
                    document.getElementById('processingSection').style.display = 'none';
                    showResult(result, outputFormat);
                    resetProcessingState();
                }, 500);
            }
        }, 200);
        
    } catch (error) {
        document.getElementById('processingSection').style.display = 'none';
        resetProcessingState();
        showError('Gagal mengonversi file: ' + error.message);
    }
});

function resetProcessingState() {
    document.getElementById('convertNowBtn').disabled = false;
    document.getElementById('resetBtn').disabled = false;
    isProcessing = false;
}

// ===== FUNGSI DOWNLOAD ZIP YANG DIPERBAIKI =====
async function downloadZipFiles(filenames) {
    try {
        showInfo('Menyiapkan file ZIP...');
        
        // Encode filenames untuk URL
        const encodedFilenames = encodeURIComponent(JSON.stringify(filenames));
        const zipName = `converted_images_${Date.now()}.zip`;
        
        // Gunakan endpoint GET yang lebih sederhana
        const response = await fetch(`/download_images_zip?filenames=${encodedFilenames}&zip_name=${zipName}`);
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('Server error:', errorText);
            throw new Error(`HTTP ${response.status}: Gagal membuat ZIP`);
        }
        
        // Download file ZIP menggunakan blob
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = zipName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        showSuccess('File ZIP berhasil diunduh!');
        
    } catch (error) {
        console.error('Download ZIP error:', error);
        
        // Fallback: coba metode POST
        try {
            await downloadZipViaPost(filenames);
        } catch (postError) {
            showError('Gagal mengunduh ZIP: ' + error.message);
        }
    }
}

// Fallback method menggunakan POST
async function downloadZipViaPost(filenames) {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/download_zip';
    form.style.display = 'none';
    
    // Tambahkan input untuk filenames
    const filenamesInput = document.createElement('input');
    filenamesInput.type = 'hidden';
    filenamesInput.name = 'filenames';
    filenamesInput.value = JSON.stringify(filenames);
    form.appendChild(filenamesInput);
    
    // Tambahkan input untuk zip_name
    const zipNameInput = document.createElement('input');
    zipNameInput.type = 'hidden';
    zipNameInput.name = 'zip_name';
    zipNameInput.value = `converted_images_${Date.now()}.zip`;
    form.appendChild(zipNameInput);
    
    // Tambahkan form ke document dan submit
    document.body.appendChild(form);
    form.submit();
    document.body.removeChild(form);
}

// ===== FUNGSI PREVIEW GAMBAR =====
function showImagePreview(imageFiles) {
    const modal = document.getElementById('imagePreviewModal');
    const modalImages = document.getElementById('modalImages');
    
    // Kosongkan konten modal
    modalImages.innerHTML = '';
    
    // Load dan tampilkan gambar
    imageFiles.forEach((file, index) => {
        const imgItem = document.createElement('div');
        imgItem.className = 'modal-image-item';
        
        // Buat placeholder jika gambar gagal dimuat
        const placeholderSVG = `data:image/svg+xml;charset=UTF-8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150"><rect width="200" height="150" fill="%23f0f0f0"/><text x="100" y="75" font-family="Arial" font-size="14" fill="%234a00e0" text-anchor="middle" dominant-baseline="middle">Preview Halaman ${index + 1}</text></svg>`;
        
        imgItem.innerHTML = `
            <img src="/preview/${file}" 
                 alt="Halaman ${index + 1}" 
                 onerror="this.onerror=null; this.src='${placeholderSVG}';">
            <span>${file}</span>
            <small style="color: #888; display: block; margin-top: 5px;">Halaman ${index + 1}</small>
        `;
        modalImages.appendChild(imgItem);
    });
    
    modal.style.display = 'block';
}

// ===== FUNGSI TAMPILAN HASIL =====
function showResult(result, format = 'png') {
    const resultSection = document.getElementById('resultSection');
    const resultTitle = document.getElementById('resultTitle');
    const resultMessage = document.getElementById('resultMessage');
    const resultButtons = document.getElementById('resultButtons');
    const imagePreviews = document.getElementById('imagePreviews');
    
    resultTitle.textContent = 'Konversi Berhasil!';
    
    if (result.converted_files) {
        // Konversi ke gambar
        const pageCount = result.page_count || result.converted_files.length;
        resultMessage.innerHTML = `
            File telah berhasil dikonversi menjadi ${pageCount} gambar.<br>
            Format: <strong>${format.toUpperCase()}</strong> | 
            Halaman: <strong>${pageCount}</strong>
        `;
        
        // Tampilkan preview gambar
        imagePreviews.innerHTML = result.converted_files.slice(0, 4).map((file, index) => `
            <div class="preview-item">
                <div class="preview-icon">
                    <i class="fas fa-file-image"></i>
                </div>
                <div class="preview-text">${file.split('_').pop()}</div>
                <small style="color: #888; display: block; margin-top: 5px;">Halaman ${index + 1}</small>
            </div>
        `).join('');
        
        if (result.converted_files.length > 4) {
            imagePreviews.innerHTML += `
                <div class="preview-item">
                    <div class="preview-icon">
                        <span style="font-size: 1.2rem; font-weight: bold; color: #4a00e0;">+${result.converted_files.length - 4}</span>
                    </div>
                    <div class="preview-text">Lainnya</div>
                </div>
            `;
        }
        
        imagePreviews.style.display = 'grid';
        
        // Tombol untuk multiple files
        resultButtons.innerHTML = `
            <button class="result-btn download-btn" id="downloadZipBtn">
                <i class="fas fa-file-archive"></i> Unduh ZIP (Semua Gambar)
            </button>
            <button class="result-btn" id="previewImagesBtn" style="background: linear-gradient(to right, #4a00e0, #8e2de2);">
                <i class="fas fa-eye"></i> Preview Gambar
            </button>
            <button class="result-btn new-conversion-btn" id="newConversionBtn">
                <i class="fas fa-sync-alt"></i> Konversi Baru
            </button>
        `;
        
        // Setup event listeners untuk tombol ZIP
        const downloadZipBtn = document.getElementById('downloadZipBtn');
        downloadZipBtn.addEventListener('click', async () => {
            await downloadZipFiles(result.converted_files);
        });
        
        // Setup event listeners untuk preview
        const previewImagesBtn = document.getElementById('previewImagesBtn');
        previewImagesBtn.addEventListener('click', () => {
            showImagePreview(result.converted_files);
        });
        
    } else {
        // Single file conversion (PDF atau DOCX)
        resultMessage.textContent = 'File Anda telah berhasil dikonversi. Silakan unduh hasilnya.';
        imagePreviews.style.display = 'none';
        
        const extension = result.converted_file.split('.').pop().toUpperCase();
        resultButtons.innerHTML = `
            <button class="result-btn download-btn" id="downloadSingleBtn">
                <i class="fas fa-download"></i> Unduh ${extension}
            </button>
            <button class="result-btn new-conversion-btn" id="newConversionBtn">
                <i class="fas fa-sync-alt"></i> Konversi Baru
            </button>
        `;
        
        // Handle download single file
        const downloadSingleBtn = document.getElementById('downloadSingleBtn');
        downloadSingleBtn.addEventListener('click', () => {
            window.location.href = `/download/${result.converted_file}`;
        });
    }
    
    // Tombol konversi baru
    const newConversionBtn = document.getElementById('newConversionBtn');
    newConversionBtn.addEventListener('click', () => {
        resetAll();
    });
    
    resultSection.style.display = 'block';
}

// ===== TOMBOL RESET =====
document.getElementById('resetBtn').addEventListener('click', function() {
    resetAll();
});

function resetAll() {
    // Konfirmasi reset
    Swal.fire({
        title: 'Reset Konversi?',
        text: 'Semua pilihan dan file akan dihapus.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#4a00e0',
        cancelButtonColor: '#ff7e5f',
        confirmButtonText: 'Ya, Reset',
        cancelButtonText: 'Batal'
    }).then((result) => {
        if (result.isConfirmed) {
            // Reset semua pilihan
            document.querySelectorAll('.conversion-option').forEach(opt => {
                opt.classList.remove('active');
            });
            
            selectedConversion = null;
            selectedFile = null;
            uploadedFilename = null;
            currentResult = null;
            selectedFileDiv.style.display = 'none';
            fileInput.value = '';
            
            // Reset informasi
            document.getElementById('selectedConversion').innerHTML = '';
            updateFormatInfo();
            
            // Sembunyikan bagian hasil
            document.getElementById('resultSection').style.display = 'none';
            document.getElementById('processingSection').style.display = 'none';
            document.getElementById('convertNowBtn').disabled = false;
            document.getElementById('resetBtn').disabled = false;
            isProcessing = false;
            
            // Tutup modal jika terbuka
            document.getElementById('imagePreviewModal').style.display = 'none';
            
            // Reset progress bar
            document.getElementById('progressBar').style.width = '0%';
            document.getElementById('progressText').textContent = '0% selesai';
            
            showInfo('Semua pilihan telah direset.');
        }
    });
}

// ===== MODAL FUNCTIONALITY =====
document.getElementById('closeModal').addEventListener('click', () => {
    document.getElementById('imagePreviewModal').style.display = 'none';
});

window.addEventListener('click', (e) => {
    if (e.target === document.getElementById('imagePreviewModal')) {
        document.getElementById('imagePreviewModal').style.display = 'none';
    }
});

// ===== INISIALISASI =====
window.addEventListener('DOMContentLoaded', () => {
    // Pilih opsi pertama secara default
    const firstOption = document.querySelector('.conversion-option');
    if (firstOption) {
        firstOption.click();
    }
    
    // Cek jika ada parameter URL untuk auto-select
    const urlParams = new URLSearchParams(window.location.search);
    const autoSelect = urlParams.get('select');
    
    if (autoSelect) {
        const option = document.querySelector(`[data-conversion="${autoSelect}"]`);
        if (option) {
            option.click();
        }
    }
    
    // Cek status server
    checkServerStatus();
});

async function checkServerStatus() {
    try {
        const response = await fetch('/check_poppler');
        const result = await response.json();
        
        if (!result.poppler_available) {
            console.warn('Poppler tidak tersedia. Konversi PDF ke gambar mungkin tidak optimal.');
        }
    } catch (error) {
        console.error('Tidak dapat terhubung ke server:', error);
    }
}

// ===== KEYBOARD SHORTCUTS =====
document.addEventListener('keydown', (e) => {
    // Ctrl + R untuk reset
    if (e.ctrlKey && e.key === 'r') {
        e.preventDefault();
        document.getElementById('resetBtn').click();
    }
    
    // Esc untuk tutup modal
    if (e.key === 'Escape') {
        document.getElementById('imagePreviewModal').style.display = 'none';
    }
});

// ===== ERROR HANDLING GLOBAL =====
window.addEventListener('error', function(event) {
    console.error('Error terjadi:', event.error);
    showError('Terjadi kesalahan: ' + event.message);
});

// ===== VALIDASI REAL-TIME =====
document.getElementById('fileInput').addEventListener('change', function(e) {
    if (this.files && this.files[0]) {
        const file = this.files[0];
        const maxSize = 10 * 1024 * 1024;
        
        if (file.size > maxSize) {
            showError('File terlalu besar. Maksimal ukuran file adalah 10MB.');
            this.value = ''; // Reset input file
            selectedFileDiv.style.display = 'none';
        }
    }
});

// ===== PROGRESS BAR ANIMATION =====
function simulateProgress() {
    let progress = 0;
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');
    
    return setInterval(() => {
        progress += Math.random() * 10;
        if (progress > 95) progress = 95;
        
        progressBar.style.width = `${progress}%`;
        progressText.textContent = `${Math.round(progress)}% selesai`;
    }, 200);
}

// ===== UTILITY FUNCTIONS =====
function getFileExtension(filename) {
    return filename.split('.').pop().toLowerCase();
}

function getFileNameWithoutExtension(filename) {
    return filename.split('.').slice(0, -1).join('.');
}

// ===== AUTO-SCROLL TO RESULT =====
function scrollToResult() {
    const resultSection = document.getElementById('resultSection');
    if (resultSection) {
        resultSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// ===== COPY TO CLIPBOARD (optional) =====
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showSuccess('Teks berhasil disalin ke clipboard');
    }).catch(err => {
        console.error('Gagal menyalin teks: ', err);
    });
}

// ===== SESSION STORAGE (optional) =====
function saveToSessionStorage(key, value) {
    try {
        sessionStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.error('Gagal menyimpan ke session storage:', e);
    }
}

function loadFromSessionStorage(key) {
    try {
        const data = sessionStorage.getItem(key);
        return data ? JSON.parse(data) : null;
    } catch (e) {
        console.error('Gagal memuat dari session storage:', e);
        return null;
    }
}

// ===== FILE VALIDATION =====
function validateFile(file, allowedExtensions) {
    const extension = getFileExtension(file.name);
    return allowedExtensions.includes(extension.toLowerCase());
}

// ===== FORMAT DATE =====
function formatDate(date) {
    return new Date(date).toLocaleString('id-ID', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// ===== DEBOUNCE FUNCTION =====
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// ===== THROTTLE FUNCTION =====
function throttle(func, limit) {
    let inThrottle;
    return function() {
        const args = arguments;
        const context = this;
        if (!inThrottle) {
            func.apply(context, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

// ===== DARK MODE SUPPORT (optional) =====
function toggleDarkMode() {
    document.body.classList.toggle('dark-mode');
    const isDarkMode = document.body.classList.contains('dark-mode');
    localStorage.setItem('darkMode', isDarkMode);
}

// Inisialisasi dark mode dari localStorage
const savedDarkMode = localStorage.getItem('darkMode');
if (savedDarkMode === 'true') {
    document.body.classList.add('dark-mode');
}

// ===== RESPONSIVE CHECK =====
function checkResponsive() {
    const width = window.innerWidth;
    if (width < 768) {
        console.log('Mode mobile aktif');
        // Tambahkan logika untuk mobile di sini
    }
}

// Panggil saat resize dengan debounce
window.addEventListener('resize', debounce(checkResponsive, 250));

// ===== INITIAL LOAD =====
checkResponsive();