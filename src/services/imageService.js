/**
 * MBK Studio — Image Service
 * Uses Pollinations.ai (100% free, no API key, no rate limits) to generate
 * cinematic images for each story scene.
 */

const axios = require("axios");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const POLLINATIONS_URL =
  process.env.POLLINATIONS_IMAGE_URL || "https://image.pollinations.ai/prompt";

// Image dimensions — cinematic 16:9
const IMAGE_WIDTH = 1280;
const IMAGE_HEIGHT = 720;

/**
 * Generate a single scene image.
 * Returns the local path of the saved image.
 */
async function generateSceneImage(
  imagePrompt,
  genreStyle,
  outputPath,
  seed = null
) {
  const fullPrompt = buildPrompt(imagePrompt, genreStyle);
  const encodedPrompt = encodeURIComponent(fullPrompt);
  const seedParam = seed ? `&seed=${seed}` : `&seed=${Math.floor(Math.random() * 999999)}`;

  const url = `${POLLINATIONS_URL}/${encodedPrompt}?width=${IMAGE_WIDTH}&height=${IMAGE_HEIGHT}&model=flux${seedParam}&nologo=true&enhance=true`;

  console.log(`🎨 Generating image for: "${imagePrompt.substring(0, 50)}..."`);

  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 60000,
    headers: {
      "User-Agent": "MBKStudio/1.0",
    },
  });

  fs.writeFileSync(outputPath, response.data);

  if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size < 1000) {
    throw new Error(`Image generation failed or returned empty file`);
  }

  return outputPath;
}

/**
 * Generate images for all scenes in a project.
 * Uses a consistent seed strategy for visual style coherence.
 */
async function generateAllImages(scenes, genreStyle, projectDir) {
  const imagesDir = path.join(projectDir, "images");
  fs.mkdirSync(imagesDir, { recursive: true });

  // Use a base seed for visual consistency across the project
  const baseSeed = Math.floor(Math.random() * 100000);
  const results = [];

  for (const scene of scenes) {
    const outputPath = path.join(imagesDir, `scene_${scene.id}.jpg`);

    // Skip if already generated (resume support)
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 1000) {
      console.log(`⏭️  Scene ${scene.id} image already exists, skipping`);
      results.push({ sceneId: scene.id, path: outputPath, status: "cached" });
      continue;
    }

    try {
      // Add small delay to avoid hammering the API
      await delay(800);

      await generateSceneImage(
        scene.imagePrompt,
        genreStyle,
        outputPath,
        baseSeed + scene.id
      );

      results.push({ sceneId: scene.id, path: outputPath, status: "ok" });
    } catch (err) {
      console.error(`Failed image for scene ${scene.id}: ${err.message}`);

      // Retry once with a different seed
      try {
        await delay(2000);
        await generateSceneImage(
          scene.imagePrompt,
          genreStyle,
          outputPath,
          Math.floor(Math.random() * 999999)
        );
        results.push({ sceneId: scene.id, path: outputPath, status: "retry_ok" });
      } catch (retryErr) {
        results.push({
          sceneId: scene.id,
          path: null,
          status: "error",
          error: retryErr.message,
        });
      }
    }
  }

  return results;
}

/**
 * Generate thumbnail images (3 variations)
 */
async function generateThumbnails(thumbnailConcepts, projectDir) {
  const thumbDir = path.join(projectDir, "thumbnails");
  fs.mkdirSync(thumbDir, { recursive: true });

  const results = [];

  for (const concept of thumbnailConcepts) {
    const outputPath = path.join(thumbDir, `thumbnail_${concept.id}.jpg`);
    try {
      await delay(800);
      const url = `${POLLINATIONS_URL}/${encodeURIComponent(concept.imagePrompt)}?width=1280&height=720&model=flux&nologo=true&enhance=true`;
      const response = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 60000,
      });
      fs.writeFileSync(outputPath, response.data);
      results.push({ id: concept.id, path: outputPath, concept, status: "ok" });
    } catch (err) {
      results.push({ id: concept.id, path: null, status: "error", error: err.message });
    }
  }

  return results;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildPrompt(scenePrompt, genreStyle) {
  const styleAppend = genreStyle
    ? `, ${genreStyle}, 8k ultra detailed, cinematic composition, professional photography`
    : ", 8k ultra detailed, cinematic composition";
  return `${scenePrompt}${styleAppend}`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { generateSceneImage, generateAllImages, generateThumbnails };
