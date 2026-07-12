/**
 * MBK Studio — API Routes
 * All backend endpoints for the studio pipeline.
 */

const express = require("express");
const path = require("path");
const fs = require("fs");
const router = express.Router();

const scriptService = require("../services/scriptService");
const voiceService = require("../services/voiceService");
const imageService = require("../services/imageService");
const videoService = require("../services/videoService");
const subtitleService = require("../services/subtitleService");
const projectService = require("../services/projectService");
const { GENRES, AVAILABLE_VOICES } = require("../config/genres");

// Wrap async route handlers so errors propagate to Express error middleware
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);


// ─── Config Endpoints ─────────────────────────────────────────────────────────

router.get("/genres", (req, res) => {
  const genres = Object.entries(GENRES).map(([id, g]) => ({
    id,
    label: g.label,
    icon: g.icon,
    description: g.description,
  }));
  res.json({ genres });
});

router.get("/voices", (req, res) => {
  res.json({ voices: AVAILABLE_VOICES });
});

// ─── Project Endpoints ────────────────────────────────────────────────────────

router.get("/projects", (req, res) => {
  try {
    const projects = projectService.listProjects();
    res.json({ projects });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/projects/:id", (req, res) => {
  try {
    const project = projectService.loadProject(req.params.id);
    res.json({ project });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

router.delete("/projects/:id", (req, res) => {
  try {
    projectService.deleteProject(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Step 1: Generate Hooks ───────────────────────────────────────────────────

router.post("/generate/hooks", asyncHandler(async (req, res) => {
  const { storyIdea, genre } = req.body;

  if (!storyIdea || !genre) {
    return res.status(400).json({ error: "storyIdea and genre are required" });
  }

  const hooks = await scriptService.generateHooks(storyIdea, genre, 3);
  res.json({ hooks });
}));

// ─── Step 2: Generate Full Script ─────────────────────────────────────────────

router.post("/generate/script", asyncHandler(async (req, res) => {
  const { storyIdea, selectedHook, genre, targetMinutes = 6, projectId } = req.body;

  if (!storyIdea || !selectedHook || !genre) {
    return res.status(400).json({ error: "storyIdea, selectedHook, and genre are required" });
  }

  // Create or load project
  let project;
  if (projectId) {
    try { project = projectService.loadProject(projectId); }
    catch { project = projectService.createProject(storyIdea, genre); }
  } else {
    project = projectService.createProject(storyIdea, genre);
  }

  projectService.setStageStatus(project.id, "script", "running");

  const script = await scriptService.generateScript(
    storyIdea, selectedHook, genre, targetMinutes
  );

  projectService.updateProject(project.id, {
    title: script.title || project.title,
    data: { selectedHook, script },
    settings: { targetMinutes },
  });
  projectService.setStageStatus(project.id, "hooks", "done");
  projectService.setStageStatus(project.id, "script", "done");

  res.json({ projectId: project.id, script });
}));


// ─── Step 3–7: Full Production Pipeline (with SSE progress) ──────────────────

router.post("/produce/:projectId", async (req, res) => {
  const { projectId } = req.params;

  try {
    projectService.loadProject(projectId); // Validate exists
  } catch {
    return res.status(404).json({ error: "Project not found" });
  }

  // Start async production — respond immediately
  res.json({ message: "Production started", projectId });

  // Run pipeline in background
  runProductionPipeline(projectId).catch((err) => {
    console.error(`Production pipeline failed for ${projectId}:`, err);
    projectService.updateProject(projectId, { status: "error" });
  });
});

// ─── SSE Progress Stream ──────────────────────────────────────────────────────

router.get("/progress/:projectId", (req, res) => {
  const { projectId } = req.params;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");

  const sendProgress = () => {
    try {
      const project = projectService.loadProject(projectId);
      const data = JSON.stringify({
        status: project.status,
        progress: project.progress,
        title: project.title,
        exportPath: project.data?.exportPath
          ? `/exports/${projectId}/${path.basename(project.data.exportPath)}`
          : null,
        shortPath: project.data?.shortPath
          ? `/exports/${projectId}/${path.basename(project.data.shortPath)}`
          : null,
      });
      res.write(`data: ${data}\n\n`);

      if (project.status === "completed" || project.status === "error") {
        clearInterval(interval);
        res.end();
      }
    } catch (err) {
      clearInterval(interval);
      res.end();
    }
  };

  sendProgress();
  const interval = setInterval(sendProgress, 2000);

  req.on("close", () => clearInterval(interval));
});

// ─── File Serving ─────────────────────────────────────────────────────────────

router.get("/exports/:projectId/:filename", (req, res) => {
  const { projectId, filename } = req.params;
  const exportsDir = path.join(
    process.env.PROJECTS_DIR || "./workspace/projects",
    projectId,
    "exports"
  );
  const filePath = path.join(exportsDir, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }

  res.download(filePath);
});

router.get("/assets/:projectId/:type/:filename", (req, res) => {
  const { projectId, type, filename } = req.params;
  const projectDir = path.join(
    process.env.PROJECTS_DIR || "./workspace/projects",
    projectId
  );
  const filePath = path.join(projectDir, type, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "Asset not found" });
  }

  res.sendFile(path.resolve(filePath));
});

// ─── SEO & Thumbnails ─────────────────────────────────────────────────────────

router.post("/generate/seo/:projectId", async (req, res) => {
  try {
    const project = projectService.loadProject(req.params.projectId);
    const seo = await scriptService.generateSEOPackage(
      project.title,
      project.data.script,
      project.genre
    );
    projectService.updateProject(project.id, { data: { seoPackage: seo } });
    res.json({ seo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/generate/thumbnails/:projectId", async (req, res) => {
  try {
    const project = projectService.loadProject(req.params.projectId);
    const concepts = await scriptService.generateThumbnailConcept(
      project.title,
      project.genre,
      project.data.selectedHook
    );

    const projectDir = projectService.getProjectDir(project.id);
    const thumbnails = await imageService.generateThumbnails(concepts, projectDir);

    projectService.updateProject(project.id, {
      data: { thumbnails: thumbnails.map((t) => ({ ...t, path: undefined })) },
    });

    res.json({
      thumbnails: thumbnails.map((t) => ({
        id: t.id,
        url: t.path
          ? `/api/assets/${project.id}/thumbnails/${path.basename(t.path)}`
          : null,
        concept: t.concept,
        status: t.status,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Production Pipeline ──────────────────────────────────────────────────────

async function runProductionPipeline(projectId) {
  const project = projectService.loadProject(projectId);
  const genre = GENRES[project.genre] || GENRES.dark_horror;
  const projectDir = projectService.getProjectDir(projectId);
  const exportsDir = path.join(projectDir, "exports");
  fs.mkdirSync(exportsDir, { recursive: true });

  const scenes = project.data.script?.scenes;
  if (!scenes || scenes.length === 0) {
    throw new Error("No scenes found in project script");
  }

  const voiceConfig =
    project.settings.voiceConfig || genre.voice;

  // ── Stage 1: Voice Generation ──
  projectService.setStageStatus(projectId, "voice", "running");
  console.log(`\n🎙️  [${project.title}] Generating narration...`);
  const audioResults = await voiceService.generateAllNarration(
    scenes,
    voiceConfig,
    projectDir
  );
  projectService.setStageStatus(projectId, "voice", "done");

  // ── Stage 2: Image Generation ──
  projectService.setStageStatus(projectId, "images", "running");
  console.log(`\n🎨 [${project.title}] Generating images...`);
  const imageResults = await imageService.generateAllImages(
    scenes,
    genre.imageStyle,
    projectDir
  );
  projectService.setStageStatus(projectId, "images", "done");

  // ── Stage 3: Video Clips ──
  projectService.setStageStatus(projectId, "video", "running");
  console.log(`\n🎬 [${project.title}] Processing video clips...`);
  const clipPaths = await videoService.processAllScenes(
    scenes,
    imageResults,
    audioResults,
    projectDir
  );

  if (clipPaths.length === 0) {
    throw new Error("No video clips were successfully processed");
  }

  // Stitch clips
  const stitchedPath = path.join(projectDir, "stitched.mp4");
  await videoService.stitchClips(clipPaths, stitchedPath, genre.transitionStyle);
  projectService.setStageStatus(projectId, "video", "done");

  // ── Stage 4: Music Mix ──
  const musicPath = getMusicPath(project.genre);
  const musicedPath = path.join(projectDir, "with_music.mp4");
  await videoService.addBackgroundMusic(
    stitchedPath,
    musicPath,
    musicedPath,
    project.settings.musicVolume || 0.15
  );

  // ── Stage 5: Subtitles ──
  projectService.setStageStatus(projectId, "subtitles", "running");
  console.log(`\n📝 [${project.title}] Generating subtitles...`);
  let srtPath = null;

  try {
    if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY !== "your_groq_api_key_here") {
      const subtitleResult = await subtitleService.generateSubtitlesFromSceneAudio(
        audioResults,
        projectDir
      );
      srtPath = subtitleResult.srtPath;
    } else {
      console.log("⚠️  No Groq key — skipping Whisper subtitles");
    }
    projectService.setStageStatus(projectId, "subtitles", "done");
  } catch (err) {
    console.error("Subtitle generation failed:", err.message);
    projectService.setStageStatus(projectId, "subtitles", "error");
  }

  // ── Stage 6: Final Assembly ──
  projectService.setStageStatus(projectId, "assembly", "running");
  console.log(`\n🔧 [${project.title}] Final assembly...`);

  const safeTitle = project.title.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 40);
  const finalPath = path.join(exportsDir, `${safeTitle}_final.mp4`);
  const shortPath = path.join(exportsDir, `${safeTitle}_short.mp4`);

  if (srtPath && fs.existsSync(srtPath)) {
    await videoService.burnSubtitles(
      musicedPath,
      srtPath,
      finalPath,
      genre.subtitleStyle
    );
  } else {
    fs.copyFileSync(musicedPath, finalPath);
  }

  // Extract Short
  try {
    await videoService.extractShort(finalPath, scenes, shortPath);
  } catch (err) {
    console.error("Shorts extraction failed:", err.message);
  }

  projectService.setStageStatus(projectId, "assembly", "done");

  // ── Stage 7: Export Complete ──
  projectService.updateProject(projectId, {
    status: "completed",
    progress: Object.fromEntries(
      Object.keys(project.progress).map((k) => [k, "done"])
    ),
    data: {
      audioResults,
      imageResults,
      clipPaths,
      srtPath,
      exportPath: finalPath,
      shortPath: fs.existsSync(shortPath) ? shortPath : null,
    },
  });

  projectService.setStageStatus(projectId, "export", "done");
  console.log(`\n✅ [${project.title}] Production complete!`);
  console.log(`   📹 Video: ${finalPath}`);
  if (fs.existsSync(shortPath)) {
    console.log(`   📱 Short: ${shortPath}`);
  }
}

function getMusicPath(genre) {
  const musicDir = path.join(__dirname, "../../public/assets/sounds");
  const genreFile = path.join(musicDir, `${genre}.mp3`);
  const defaultFile = path.join(musicDir, "default.mp3");

  if (fs.existsSync(genreFile)) return genreFile;
  if (fs.existsSync(defaultFile)) return defaultFile;
  return null;
}

module.exports = router;
