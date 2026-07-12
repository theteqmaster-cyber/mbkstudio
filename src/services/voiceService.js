/**
 * MBK Studio — Voice Service
 * Uses Microsoft Edge TTS (completely free, no API key) to generate
 * high-quality narration audio for each scene.
 */

const { execFile, exec } = require("child_process");
const path = require("path");
const fs = require("fs");
const { promisify } = require("util");
require("dotenv").config();

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

/**
 * Generate narration audio for a single scene.
 * Returns the path to the generated MP3 file.
 */
async function generateNarration(text, voiceConfig, outputPath) {
  const { name, rate, pitch } = voiceConfig;

  // Sanitise text for command line
  const sanitised = text
    .replace(/"/g, '\\"')
    .replace(/\n/g, " ")
    .replace(/[^\x20-\x7E]/g, ""); // remove non-ASCII

  const command = [
    "edge-tts",
    `--voice="${name}"`,
    `--rate="${rate || "+0%"}"`,
    `--pitch="${pitch || "+0Hz"}"`,
    `--text="${sanitised}"`,
    `--write-media="${outputPath}"`,
  ].join(" ");

  await execAsync(command);

  // Verify file was created
  if (!fs.existsSync(outputPath)) {
    throw new Error(`Edge TTS failed to generate audio at ${outputPath}`);
  }

  // Get audio duration
  const duration = await getAudioDuration(outputPath);
  return { path: outputPath, duration };
}

/**
 * Generate narration for all scenes in a project.
 * Returns array of { sceneId, path, duration } objects.
 */
async function generateAllNarration(scenes, voiceConfig, projectDir) {
  const audioDir = path.join(projectDir, "audio");
  fs.mkdirSync(audioDir, { recursive: true });

  const results = [];

  for (const scene of scenes) {
    const outputPath = path.join(audioDir, `scene_${scene.id}.mp3`);
    console.log(`🎙️  Generating narration for scene ${scene.id}...`);

    try {
      const result = await generateNarration(
        scene.narration,
        voiceConfig,
        outputPath
      );
      results.push({
        sceneId: scene.id,
        path: result.path,
        duration: result.duration,
        status: "ok",
      });
    } catch (err) {
      console.error(`Failed narration for scene ${scene.id}: ${err.message}`);
      results.push({
        sceneId: scene.id,
        path: null,
        duration: 16,
        status: "error",
        error: err.message,
      });
    }
  }

  return results;
}

/**
 * Get available Edge TTS voices
 */
async function listVoices() {
  try {
    const { stdout } = await execAsync("edge-tts --list-voices");
    return stdout;
  } catch {
    return null;
  }
}

/**
 * Get audio file duration in seconds using ffprobe
 */
async function getAudioDuration(filePath) {
  try {
    const { stdout } = await execAsync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`
    );
    return parseFloat(stdout.trim()) || 16;
  } catch {
    return 16; // fallback duration
  }
}

module.exports = { generateNarration, generateAllNarration, listVoices };
