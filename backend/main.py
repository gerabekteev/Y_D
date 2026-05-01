from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from starlette.background import BackgroundTask
import yt_dlp
import os
import uuid
import traceback

app = FastAPI()

# Create a temporary directory for downloads
DOWNLOAD_DIR = "downloads"
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

class VideoRequest(BaseModel):
    url: str

class DownloadRequest(BaseModel):
    url: str
    format_id: str

def cleanup_file(filepath: str):
    try:
        if os.path.exists(filepath):
            os.remove(filepath)
            print(f"Cleaned up file: {filepath}")
    except Exception as e:
        print(f"Error removing file {filepath}: {e}")

@app.post("/api/info")
async def get_video_info(request: VideoRequest):
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(request.url, download=False)
            
            title = info.get('title', 'Unknown Title')
            thumbnail = info.get('thumbnail')
            
            usable_formats = []
            seen_resolutions = set()
            
            # Formats are typically worst to best, so reversed gives best to worst
            for f in reversed(info.get('formats', [])):
                # Look for formats that have both video and audio
                if f.get('vcodec') != 'none' and f.get('acodec') != 'none':
                    height = f.get('height')
                    if height:
                        res_label = f"{height}p"
                        if res_label not in seen_resolutions:
                            seen_resolutions.add(res_label)
                            usable_formats.append({
                                'id': f['format_id'],
                                'label': f"{res_label} ({f.get('ext', 'mp4')})"
                            })
            
            # If no formats with both V and A were found, provide a fallback "best"
            if not usable_formats:
                usable_formats = [{'id': 'best', 'label': 'Best Quality (Auto)'}]
            
            return {
                "title": title,
                "thumbnail": thumbnail,
                "formats": usable_formats
            }
    except Exception as e:
        print(traceback.format_exc())
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/download")
async def download_video(request: DownloadRequest):
    filename_id = str(uuid.uuid4())
    output_template = os.path.join(DOWNLOAD_DIR, f"{filename_id}.%(ext)s")
    
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
        'format': request.format_id,
        'outtmpl': output_template
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(request.url, download=True)
            expected_filename = ydl.prepare_filename(info)
            
            if not os.path.exists(expected_filename):
                 # Fallback to search for the file if yt-dlp changed the extension
                 for file in os.listdir(DOWNLOAD_DIR):
                     if file.startswith(filename_id):
                         expected_filename = os.path.join(DOWNLOAD_DIR, file)
                         break

            if not os.path.exists(expected_filename):
                raise Exception("Downloaded file not found on server")

            task = BackgroundTask(cleanup_file, expected_filename)
            
            # Create a clean filename for the downloaded file
            clean_title = "".join([c for c in info.get('title', 'video') if c.isalpha() or c.isdigit() or c==' ']).rstrip()
            if not clean_title:
                clean_title = "video"
            download_name = f"{clean_title}.{expected_filename.split('.')[-1]}"
            
            return FileResponse(
                path=expected_filename, 
                filename=download_name, 
                media_type='application/octet-stream', 
                background=task
            )

    except Exception as e:
        print(traceback.format_exc())
        raise HTTPException(status_code=400, detail=str(e))

# Mount the frontend directory to serve the static HTML/CSS/JS files
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
