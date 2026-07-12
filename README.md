# MBK Studio 🎬

> **Free AI Storytelling Production Suite** — from idea to upload-ready video in minutes.

Built for content creators who need a full production pipeline without expensive subscriptions. Script → Narration → Images → Video → Subtitles → Export, all automated.

---

## 🚀 Features

- **AI Script Generation** — Groq LLaMA 3.3 writes full multi-scene scripts with hooks, pacing, and SEO metadata
- **Hook Builder** — 3 AI-generated opening hooks with curiosity scores to maximise retention
- **Narrator Voice** — Microsoft Edge TTS (completely free, no API key, multiple voices)
- **Cinematic Images** — Pollinations.ai generates 1280×720 images for every scene (no API key, no limits)
- **Ken Burns Motion** — FFmpeg zoompan creates smooth cinematic movement from static images
- **Auto Subtitles** — Groq Whisper transcribes and burns accurate subtitles
- **Shorts Extraction** — Automatically cuts a vertical 9:16 60-second short from every video
- **SEO Package** — Optimised YouTube title, description, and tags generated for every video
- **Project Resume** — Interrupted productions can be resumed from where they stopped
- **6 Genre Presets** — Dark Horror, Epic Fantasy, Sci-Fi, True Crime, Mythological, Custom

---

## 🛠 Tech Stack

| Layer | Tool | Cost |
|---|---|---|
| Script / LLM | Groq (LLaMA 3.3 70B) | Free tier |
| Voice / TTS | Microsoft Edge TTS | Free |
| Images | Pollinations.ai | Free, no limits |
| Video Engine | FFmpeg | Open source |
| Subtitles | Groq Whisper | Free tier |
| Backend | Node.js + Express | — |

**Monthly cost: R0.00**

---

## ⚙️ Setup

### Prerequisites
- Node.js 18+
- FFmpeg installed (`sudo apt install ffmpeg`)
- edge-tts installed (`pip install edge-tts`)

### Install

```bash
git clone https://github.com/theteqmaster-cyber/mbkstudio.git
cd mbkstudio
npm install
```

### Configure

Copy the example env file and add your Groq key (free at [console.groq.com](https://console.groq.com)):

```bash
cp .env.example .env
# Edit .env and set GROQ_API_KEY=gsk_...
```

### Run

```bash
npm run dev
# Open http://localhost:3000
```

---

## 🎬 Production Pipeline

```
Idea → [Hook Builder] → [Script Writer] → [Voice Generator]
     → [Image Generator] → [Video Engine] → [Subtitle Burner]
     → [Final Export] + [Shorts Cut] + [SEO Package]
```

---

## 📁 Project Structure

```
mbkstudio/
├── server.js                    # Express entry point
├── src/
│   ├── config/genres.js         # Genre presets (voice, style, motion, subtitles)
│   └── services/
│       ├── scriptService.js     # Groq LLM — hooks, script, SEO
│       ├── voiceService.js      # Edge TTS narration
│       ├── imageService.js      # Pollinations.ai scene images
│       ├── videoService.js      # FFmpeg engine (Ken Burns, stitching, music)
│       ├── subtitleService.js   # Groq Whisper subtitles
│       └── projectService.js    # Project state & resume support
├── src/routes/api.js            # API endpoints + SSE progress streaming
└── public/
    ├── index.html               # 5-step studio wizard
    ├── css/main.css             # Premium dark UI
    └── js/app.js               # Frontend application
```

---

## 📄 License

MIT — build freely, keep creating.
