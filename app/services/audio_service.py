import os
import re
import hashlib
from gtts import gTTS
from app.core.config import settings

class AudioService:
    def __init__(self):
        self.audio_dir = os.path.join(settings.UPLOAD_DIR, "audio")
        os.makedirs(self.audio_dir, exist_ok=True)
        
    def _strip_markdown(self, text: str) -> str:
        """Removes common markdown characters so TTS reads it naturally."""
        if not text:
            return ""
        # Remove markdown bold/italic
        text = re.sub(r'\*+', '', text)
        text = re.sub(r'_+', '', text)
        # Remove headers
        text = re.sub(r'#+\s*', '', text)
        # Remove code blocks
        text = re.sub(r'```.*?```', '', text, flags=re.DOTALL)
        text = re.sub(r'`', '', text)
        # Remove links
        text = re.sub(r'\[(.*?)\]\(.*?\)', r'\1', text)
        # Remove bullet points
        text = re.sub(r'^\s*-\s*', '', text, flags=re.MULTILINE)
        return text.strip()

    def generate_audio(self, text: str) -> str:
        """
        Generates TTS audio from the provided text and saves it to disk.
        Returns the absolute file path of the generated MP3.
        """
        clean_text = self._strip_markdown(text)
        
        if not clean_text:
            raise ValueError("No text provided to generate audio.")
            
        # Create a unique filename based on the text hash so we can cache it
        text_hash = hashlib.md5(clean_text.encode('utf-8')).hexdigest()
        filename = f"summary_{text_hash}.mp3"
        filepath = os.path.join(self.audio_dir, filename)
        
        # If it already exists, return the cached version
        if os.path.exists(filepath):
            return filepath
            
        # Generate and save audio
        tts = gTTS(text=clean_text, lang='en', slow=False)
        tts.save(filepath)
        
        return filepath

audio_service = AudioService()
