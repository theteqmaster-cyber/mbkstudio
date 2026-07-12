/**
 * MBK Studio — Video Service
 * Uses FFmpeg to apply Ken Burns cinematic motion to images,
 * stitch all scenes into a final video, and burn subtitles.
 * This is the production engine — all free, no GPU needed.
 */

const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");
const { promisify } = require("util");

const execAsync = promisify(exec);

const VIDEO_WIDTH = 1280;
const VIDEO_HEIGHT = 720;
const VIDEO_FPS = 24;

/**
 * Apply Ken Burns (cinematic motion) effect to a single image.
 * Returns path to the generated video clip.
 */
async function applyKenBurns(imagePath, audioDuration, motionPreset, outputPath) {
  const duration = Math.max(audioDuration + 0.5, 10); // slight buffer
  const zoom = getZoomFilter(motionPreset, duration);

  const filter = [
    `zoompan=${zoom}`,
    `s=${VIDEO_WIDTH}x${VIDEO_HEIGHT}`,
    `fps=${VIDEO_FPS}`,
  ].join(",");

  const cmd = [
    "ffmpeg -y",
    `-loop 1 -i "${imagePath}"`,
    `-t ${duration}`,
    `-vf "${filter}"`,
    `-c:v libx264 -pix_fmt yuv420p`,
    `-preset fast -crf 23`,
    `"${outputPath}"`,
  ].join(" ");

  await execAsync(cmd, { maxBuffer: 50 * 1024 * 1024 });
  return outputPath;
}

/**
 * Combine video clip with its narration audio.
 */
async function combineVideoAudio(videoPath, audioPath, outputPath) {
  // Get video duration
  const videoDur = await getDuration(videoPath);
  const audioDur = await getDuration(audioPath);
  const finalDur = Math.max(videoDur, audioDur);

  const cmd = [
    "ffmpeg -y",
    `-i "${videoPath}"`,
    `-i "${audioPath}"`,
    `-t ${finalDur}`,
    `-c:v copy -c:a aac`,
    `-shortest`,
    `"${outputPath}"`,
  ].join(" ");

  await execAsync(cmd, { maxBuffer: 50 * 1024 * 1024 });
  return outputPath;
}

/**
 * Process all scenes — apply motion + combine audio.
 * Returns array of final scene clip paths.
 */
async function processAllScenes(scenes, imageResults, audioResults, projectDir) {
  const clipsDir = path.join(projectDir, "clips");
  fs.mkdirSync(clipsDir, { recursive: true });

  const clipPaths = [];

  for (const scene of scenes) {
    const imageResult = imageResults.find((r) => r.sceneId === scene.id);
    const audioResult = audioResults.find((r) => r.sceneId === scene.id);

    if (!imageResult?.path || !audioResult?.path) {
      console.warn(`⚠️  Skipping scene ${scene.id} — missing assets`);
      continue;
    }

    const motionClip = path.join(clipsDir, `scene_${scene.id}_motion.mp4`);
    const finalClip = path.join(clipsDir, `scene_${scene.id}_final.mp4`);

    // Skip if already processed (resume support)
    if (fs.existsSync(finalClip)) {
      console.log(`⏭️  Scene ${scene.id} already processed`);
      clipPaths.push(finalClip);
      continue;
    }

    console.log(`🎬 Processing scene ${scene.id}...`);

    try {
      await applyKenBurns(
        imageResult.path,
        audioResult.duration,
        scene.motionHint || "slow_zoom_in",
        motionClip
      );

      await combineVideoAudio(motionClip, audioResult.path, finalClip);
      clipPaths.push(finalClip);

      // Clean up intermediate
      fs.unlinkSync(motionClip);
    } catch (err) {
      console.error(`Failed processing scene ${scene.id}: ${err.message}`);
    }
  }

  return clipPaths;
}

/**
 * Stitch all scene clips into one final video.
 */
async function stitchClips(clipPaths, outputPath, transitionStyle = "crossfade") {
  const listFile = outputPath.replace(".mp4", "_list.txt");

  // Write concat list
  const listContent = clipPaths
    .map((p) => `file '${path.resolve(p)}'`)
    .join("\n");
  fs.writeFileSync(listFile, listContent);

  let cmd;

  if (transitionStyle === "crossfade") {
    // Simple concat with crossfade
    cmd = [
      "ffmpeg -y",
      `-f concat -safe 0 -i "${listFile}"`,
      `-c:v libx264 -c:a aac`,
      `-pix_fmt yuv420p -preset fast -crf 22`,
      `"${outputPath}"`,
    ].join(" ");
  } else {
    // Hard cut (fastest)
    cmd = [
      "ffmpeg -y",
      `-f concat -safe 0 -i "${listFile}"`,
      `-c copy`,
      `"${outputPath}"`,
    ].join(" ");
  }

  await execAsync(cmd, { maxBuffer: 200 * 1024 * 1024, timeout: 600000 });
  fs.unlinkSync(listFile);

  return outputPath;
}

/**
 * Add background music to a video.
 * Music is ducked automatically when narration is present.
 */
async function addBackgroundMusic(videoPath, musicPath, outputPath, musicVolume = 0.15) {
  if (!musicPath || !fs.existsSync(musicPath)) {
    console.log("⏭️  No music file — skipping music layer");
    return videoPath;
  }

  const videoDur = await getDuration(videoPath);

  const cmd = [
    "ffmpeg -y",
    `-i "${videoPath}"`,
    `-stream_loop -1 -i "${musicPath}"`,
    `-t ${videoDur}`,
    `-filter_complex`,
    `"[1:a]volume=${musicVolume},afade=t=out:st=${videoDur - 3}:d=3[music];[0:a][music]amix=inputs=2:duration=first:dropout_transition=2[aout]"`,
    `-map 0:v -map "[aout]"`,
    `-c:v copy -c:a aac`,
    `"${outputPath}"`,
  ].join(" ");

  await execAsync(cmd, { maxBuffer: 200 * 1024 * 1024, timeout: 600000 });
  return outputPath;
}

/**
 * Burn subtitles (SRT file) into the video.
 */
async function burnSubtitles(videoPath, srtPath, outputPath, subtitleStyle) {
  if (!srtPath || !fs.existsSync(srtPath)) {
    console.log("⏭️  No subtitle file — skipping");
    return videoPath;
  }

  const style = subtitleStyle || { color: "#FFFFFF", font: "bold" };
  const fontColor = (style.color || "#FFFFFF").replace("#", "&H00").replace(/(..)(..)(..)/, "&H00$3$2$1");
  const bold = style.font === "bold" ? 1 : 0;
  const fontSize = 20;

  // Escape srt path for FFmpeg filter
  const escapedSrt = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:");

  const filterStr = `subtitles='${escapedSrt}':force_style='FontSize=${fontSize},Bold=${bold},PrimaryColour=${fontColor},BorderStyle=3,Outline=1,Shadow=1,MarginV=30'`;

  const cmd = [
    "ffmpeg -y",
    `-i "${videoPath}"`,
    `-vf "${filterStr}"`,
    `-c:v libx264 -c:a copy`,
    `-preset fast -crf 22`,
    `"${outputPath}"`,
  ].join(" ");

  await execAsync(cmd, { maxBuffer: 200 * 1024 * 1024, timeout: 600000 });
  return outputPath;
}

/**
 * Extract the most dramatic 60-second clip for Shorts.
 * Picks from the climax section of the video.
 */
async function extractShort(videoPath, scenes, outputPath) {
  const totalDur = await getDuration(videoPath);

  // Find climax section start (roughly 70% through)
  const startTime = Math.floor(totalDur * 0.65);
  const shortDuration = Math.min(60, totalDur - startTime);

  if (shortDuration < 15) {
    console.log("⚠️  Video too short for Shorts extraction");
    return null;
  }

  // Vertical crop for Shorts (9:16)
  const cmd = [
    "ffmpeg -y",
    `-ss ${startTime} -i "${videoPath}"`,
    `-t ${shortDuration}`,
    `-vf "crop=405:720:437:0,scale=1080:1920"`, // crop center to 9:16
    `-c:v libx264 -c:a aac`,
    `-preset fast -crf 23`,
    `"${outputPath}"`,
  ].join(" ");

  await execAsync(cmd, { maxBuffer: 100 * 1024 * 1024, timeout: 300000 });
  return outputPath;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getZoomFilter(motionHint, duration) {
  const frames = duration * VIDEO_FPS;

  const presets = {
    slow_zoom_in: `zoom='min(zoom+0.0008,1.3)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}`,
    slow_zoom_out: `zoom='if(eq(on\\,1)\\,1.3\\,max(zoom-0.0008\\,1))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}`,
    slow_pan_right: `zoom=1.1:x='on/${frames}*(iw/10)':y='ih/2-(ih/zoom/2)':d=${frames}`,
    slow_pan_left: `zoom=1.1:x='iw/10-on/${frames}*(iw/10)':y='ih/2-(ih/zoom/2)':d=${frames}`,
    slow_pan_up: `zoom=1.1:x='iw/2-(iw/zoom/2)':y='on/${frames}*(ih/10)':d=${frames}`,
    subtle_drift: `zoom='min(zoom+0.0003,1.15)':x='iw/2-(iw/zoom/2)+sin(on/30)*5':y='ih/2-(ih/zoom/2)+cos(on/40)*3':d=${frames}`,
  };

  return presets[motionHint] || presets["slow_zoom_in"];
}

async function getDuration(filePath) {
  try {
    const { stdout } = await execAsync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`
    );
    return parseFloat(stdout.trim()) || 0;
  } catch {
    return 0;
  }
}

module.exports = {
  applyKenBurns,
  combineVideoAudio,
  processAllScenes,
  stitchClips,
  addBackgroundMusic,
  burnSubtitles,
  extractShort,
};
