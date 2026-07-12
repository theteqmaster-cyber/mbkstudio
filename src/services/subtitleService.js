/**
 * MBK Studio — Subtitle Service
 * Uses Groq Whisper API (free tier) to transcribe narration audio
 * and generate perfectly synced SRT subtitle files.
 */

const axios = require("axios");
const fs = require("fs");
const path = require("path");
const FormData = require("form-data");
require("dotenv").config();

/**
 * Transcribe a full audio file using Groq Whisper and return SRT content.
 * Groq Whisper is extremely fast (runs on their custom hardware, free tier).
 */
async function transcribeToSRT(audioPath, outputSrtPath) {
  console.log("📝 Transcribing narration with Groq Whisper...");

  const formData = new FormData();
  formData.append("file", fs.createReadStream(audioPath));
  formData.append(
    "model",
    process.env.GROQ_WHISPER_MODEL || "whisper-large-v3-turbo"
  );
  formData.append("response_format", "verbose_json");
  formData.append("timestamp_granularities[]", "word");

  const response = await axios.post(
    "https://api.groq.com/openai/v1/audio/transcriptions",
    formData,
    {
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        ...formData.getHeaders(),
      },
      timeout: 120000,
      maxBodyLength: Infinity,
    }
  );

  const data = response.data;
  const srtContent = convertToSRT(data);
  fs.writeFileSync(outputSrtPath, srtContent, "utf8");

  console.log(`✅ Subtitles saved to ${path.basename(outputSrtPath)}`);
  return { srtPath: outputSrtPath, wordCount: data.words?.length || 0 };
}

/**
 * Merge all scene audio files into one combined narration track,
 * then transcribe the whole thing for perfectly aligned subtitles.
 */
async function generateSubtitlesFromSceneAudio(audioResults, projectDir) {
  const { exec } = require("child_process");
  const { promisify } = require("util");
  const execAsync = promisify(exec);

  const mergedAudioPath = path.join(projectDir, "audio", "narration_full.mp3");
  const srtPath = path.join(projectDir, "subtitles.srt");

  // Build concat list for all scene audio files
  const validAudio = audioResults.filter((r) => r.path && r.status !== "error");

  if (validAudio.length === 0) {
    throw new Error("No valid audio files to transcribe");
  }

  const listFile = path.join(projectDir, "audio", "concat_list.txt");
  const listContent = validAudio
    .map((r) => `file '${path.resolve(r.path)}'`)
    .join("\n");
  fs.writeFileSync(listFile, listContent);

  // Merge all narration audio into one file
  await execAsync(
    `ffmpeg -y -f concat -safe 0 -i "${listFile}" -c copy "${mergedAudioPath}"`,
    { maxBuffer: 100 * 1024 * 1024 }
  );

  fs.unlinkSync(listFile);

  // Transcribe merged audio
  const result = await transcribeToSRT(mergedAudioPath, srtPath);
  return result;
}

// ─── SRT Formatting ───────────────────────────────────────────────────────────

function convertToSRT(whisperData) {
  const segments = whisperData.segments || [];

  if (segments.length === 0) {
    // Fallback: create from full text
    return createBasicSRT(whisperData.text || "");
  }

  // Group words into readable subtitle chunks (max 8 words or 4 seconds)
  const chunks = groupIntoSubtitles(segments);

  return chunks
    .map((chunk, i) => {
      const start = formatTime(chunk.start);
      const end = formatTime(chunk.end);
      return `${i + 1}\n${start} --> ${end}\n${chunk.text}\n`;
    })
    .join("\n");
}

function groupIntoSubtitles(segments) {
  const chunks = [];
  let current = { text: "", start: 0, end: 0, wordCount: 0 };

  for (const segment of segments) {
    const words = segment.text.trim();
    const wordCount = words.split(" ").length;

    if (
      current.wordCount + wordCount > 8 ||
      segment.start - current.end > 0.5
    ) {
      if (current.text) {
        chunks.push({ ...current });
      }
      current = {
        text: words,
        start: segment.start,
        end: segment.end,
        wordCount,
      };
    } else {
      current.text += (current.text ? " " : "") + words;
      current.end = segment.end;
      current.wordCount += wordCount;
    }
  }

  if (current.text) chunks.push(current);
  return chunks;
}

function createBasicSRT(text) {
  // Very basic fallback — just one entry
  return `1\n00:00:00,000 --> 00:05:59,000\n${text.substring(0, 200)}\n`;
}

function formatTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.round((seconds % 1) * 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function pad(n, len = 2) {
  return String(n).padStart(len, "0");
}

module.exports = { transcribeToSRT, generateSubtitlesFromSceneAudio };
