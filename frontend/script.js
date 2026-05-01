const urlInput = document.getElementById('video-url');
const fetchBtn = document.getElementById('fetch-btn');
const loader = document.getElementById('loader');
const errorMessage = document.getElementById('error-message');
const videoInfo = document.getElementById('video-info');
const thumbnail = document.getElementById('video-thumbnail');
const title = document.getElementById('video-title');
const qualitySelect = document.getElementById('quality-select');
const downloadBtn = document.getElementById('download-btn');
const downloadLoader = document.getElementById('download-loader');

let currentVideoUrl = '';

fetchBtn.addEventListener('click', async () => {
    const url = urlInput.value.trim();
    if (!url) {
        showError('Пожалуйста, введите ссылку на видео.');
        return;
    }

    // Reset UI
    hideError();
    videoInfo.classList.add('hidden');
    loader.classList.remove('hidden');
    fetchBtn.disabled = true;

    try {
        const response = await fetch('/api/info', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        });

        if (!response.ok) {
            let errorMsg = 'Не удалось получить информацию о видео.';
            try {
                const errData = await response.json();
                if (errData.detail) errorMsg = errData.detail;
            } catch (e) {}
            throw new Error(errorMsg);
        }

        const data = await response.json();
        
        // Populate UI
        currentVideoUrl = url;
        title.textContent = data.title;
        thumbnail.src = data.thumbnail || 'data:image/svg+xml;charset=UTF-8,%3Csvg%20width%3D%22200%22%20height%3D%22150%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20150%22%20preserveAspectRatio%3D%22none%22%3E%3Cdefs%3E%3Cstyle%20type%3D%22text%2Fcss%22%3E%23holder_18e1b6f9f30%20text%20%7B%20fill%3A%23999%3Bfont-weight%3Anormal%3Bfont-family%3AHelvetica%2C%20monospace%3Bfont-size%3A10pt%20%7D%20%3C%2Fstyle%3E%3C%2Fdefs%3E%3Cg%20id%3D%22holder_18e1b6f9f30%22%3E%3Crect%20width%3D%22200%22%20height%3D%22150%22%20fill%3D%22%23eee%22%3E%3C%2Frect%3E%3Cg%3E%3Ctext%20x%3D%2274.5%22%20y%3D%2279.5%22%3ENo%20Image%3C%2Ftext%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fsvg%3E';
        
        qualitySelect.innerHTML = '';
        data.formats.forEach(format => {
            const option = document.createElement('option');
            option.value = format.id;
            option.textContent = format.label;
            qualitySelect.appendChild(option);
        });

        // Show info
        loader.classList.add('hidden');
        videoInfo.classList.remove('hidden');

    } catch (error) {
        loader.classList.add('hidden');
        showError(error.message);
    } finally {
        fetchBtn.disabled = false;
    }
});

downloadBtn.addEventListener('click', async () => {
    const formatId = qualitySelect.value;
    if (!formatId) return;

    downloadBtn.classList.add('hidden');
    downloadLoader.classList.remove('hidden');

    try {
        const response = await fetch('/api/download', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: currentVideoUrl, format_id: formatId })
        });

        if (!response.ok) {
            let errorMsg = 'Ошибка при скачивании видео.';
            try {
                const errData = await response.json();
                if (errData.detail) errorMsg = errData.detail;
            } catch (e) {}
            throw new Error(errorMsg);
        }

        // Handle file download
        const blob = await response.blob();
        
        // Try to get filename from Content-Disposition header if available
        let filename = 'video.mp4';
        const disposition = response.headers.get('Content-Disposition');
        if (disposition && disposition.indexOf('filename=') !== -1) {
            const filenameRegex = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/;
            const matches = filenameRegex.exec(disposition);
            if (matches != null && matches[1]) { 
                filename = decodeURIComponent(escape(matches[1].replace(/['"]/g, '')));
            }
        } else {
             // Fallback to title from UI
             filename = `${title.textContent.replace(/[^a-zA-Z0-9а-яА-ЯёЁ ]/g, '').trim()}.mp4`;
        }

        // Trigger file download in browser
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);

    } catch (error) {
        showError(error.message);
    } finally {
        downloadBtn.classList.remove('hidden');
        downloadLoader.classList.add('hidden');
    }
});

// Allow hitting Enter in input field
urlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        fetchBtn.click();
    }
});

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.classList.remove('hidden');
}

function hideError() {
    errorMessage.classList.add('hidden');
    errorMessage.textContent = '';
}
