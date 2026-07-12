/**
 * MBK Studio — Script Service
 * Uses Groq free tier (LLaMA 3.3 70B) to generate full story scripts
 * with proper three-act structure, hooks, and scene breakdowns.
 */

const axios = require("axios");
require("dotenv").config();

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * Generate multiple hook options for a story idea.
 * Hooks are rated for curiosity and tension.
 */
async function generateHooks(storyIdea, genre, count = 3) {
  const genreContext = getGenreContext(genre);

  const prompt = `You are a master storyteller and YouTube content strategist specialising in ${genreContext} storytelling.

A creator wants to make a video about: "${storyIdea}"

Generate ${count} different OPENING HOOKS for this story. Each hook must:
- Be under 60 words
- Open mid-action or with a shocking statement or burning question
- Create immediate curiosity that CANNOT be resolved without watching
- Match the ${genreContext} tone perfectly
- NOT start with "In a world where..." or generic openers
- The hook complements the thumbnail — it does NOT repeat what the thumbnail shows

Return ONLY a JSON array with this exact format:
[
  {
    "id": 1,
    "hook": "hook text here",
    "curiosityScore": 8,
    "rationale": "why this works (one sentence)"
  }
]`;

  const response = await callGroq(prompt, 0.9, 800);
  return parseJSON(response);
}

/**
 * Generate a full story script from an idea and selected hook.
 * Returns the script divided into scenes with image prompts.
 */
async function generateScript(storyIdea, hook, genre, targetMinutes = 6) {
  const genreContext = getGenreContext(genre);
  const sceneCount = Math.round((targetMinutes * 60) / 16); // ~16s per scene avg

  const prompt = `You are a master ${genreContext} storyteller creating a YouTube narration script.

Story idea: "${storyIdea}"
Opening hook: "${hook}"
Target duration: ${targetMinutes} minutes
Scene count: approximately ${sceneCount} scenes

Write a complete narrated story script. Requirements:
1. START with the hook verbatim
2. Three-act structure: Hook & Setup (20%) → Rising Action & Build (60%) → Climax & Resolution (20%)
3. Vary pacing — mix short punchy sentences with longer atmospheric ones
4. Each scene should be 15–20 seconds of narration when read aloud
5. Build tension gradually — do NOT peak too early
6. End with either a cliffhanger or satisfying resolution (your choice based on story)
7. Write for the EAR — this will be spoken aloud, so write conversationally

Return ONLY a JSON object with this exact format:
{
  "title": "suggested video title (curiosity-driven, under 60 chars)",
  "totalScenes": ${sceneCount},
  "acts": {
    "hook_setup": [1, ${Math.round(sceneCount * 0.2)}],
    "rising_action": [${Math.round(sceneCount * 0.2) + 1}, ${Math.round(sceneCount * 0.8)}],
    "climax_resolution": [${Math.round(sceneCount * 0.8) + 1}, ${sceneCount}]
  },
  "scenes": [
    {
      "id": 1,
      "act": "hook_setup",
      "narration": "narration text for this scene",
      "mood": "atmospheric|tense|calm|action|revelation",
      "imagePrompt": "detailed visual prompt for AI image generation, ${genreContext} style",
      "motionHint": "zoom_in|zoom_out|pan_right|pan_left|pan_up|drift",
      "sfxHint": "wind|heartbeat|thunder|none|footsteps|crowd"
    }
  ]
}`;

  const response = await callGroq(prompt, 0.85, 4000);
  return parseJSON(response);
}

/**
 * Generate an SEO package (title, description, tags, chapters) for a completed video.
 */
async function generateSEOPackage(title, script, genre) {
  const genreContext = getGenreContext(genre);
  const scenes = script.scenes || [];
  const chapterTimestamps = generateChapterTimestamps(scenes);

  const narrationSummary = scenes
    .slice(0, 5)
    .map((s) => s.narration)
    .join(" ")
    .substring(0, 500);

  const prompt = `You are a YouTube SEO expert specialising in ${genreContext} content.

Video title: "${title}"
Story summary: "${narrationSummary}..."
Genre: ${genreContext}

Generate a complete YouTube SEO package. Return ONLY a JSON object:
{
  "optimizedTitle": "SEO-optimised title under 60 chars, high curiosity, no clickbait",
  "description": "Full YouTube description (200-300 words). Start with a compelling hook sentence. Include what the video is about. Mention it uses AI storytelling. End with subscribe CTA. No timestamps here.",
  "tags": ["tag1", "tag2", ...15 relevant tags...],
  "hashtags": ["#hashtag1", "#hashtag2", ...5 hashtags...]
}`;

  const response = await callGroq(prompt, 0.7, 1500);
  const seoData = parseJSON(response);

  // Add chapter timestamps
  seoData.chapters = chapterTimestamps;
  seoData.fullDescription =
    seoData.description +
    "\n\n📖 CHAPTERS:\n" +
    chapterTimestamps
      .map((c) => `${c.timestamp} ${c.label}`)
      .join("\n") +
    "\n\n" +
    seoData.hashtags.join(" ");

  return seoData;
}

/**
 * Generate a thumbnail concept for a story
 */
async function generateThumbnailConcept(title, genre, hook) {
  const genreContext = getGenreContext(genre);

  const prompt = `You are a YouTube thumbnail designer for ${genreContext} content.

Video: "${title}"
Hook: "${hook}"

Design 3 thumbnail concepts. Rules:
- Each must create CURIOSITY without giving away the story
- Maximum 4 words of text overlay
- Single powerful focal image
- Mobile readable
- Complements (not repeats) the title

Return ONLY a JSON array:
[
  {
    "id": 1,
    "imagePrompt": "detailed image generation prompt for the thumbnail visual",
    "textOverlay": "max 4 words",
    "colorScheme": "describe the dominant colors",
    "emotionalTrigger": "fear|curiosity|wonder|shock|intrigue"
  }
]`;

  const response = await callGroq(prompt, 0.9, 1000);
  return parseJSON(response);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGenreContext(genre) {
  const map = {
    dark_horror: "dark horror",
    epic_fantasy: "epic fantasy",
    scifi_future: "sci-fi",
    true_crime: "true crime",
    mythological: "mythological",
    custom: "creative",
  };
  return map[genre] || "creative";
}

function generateChapterTimestamps(scenes) {
  const chapters = [];
  let elapsed = 0;

  scenes.forEach((scene, i) => {
    const wordsPerMin = 140;
    const words = scene.narration.split(" ").length;
    const duration = (words / wordsPerMin) * 60;

    if (i === 0 || scene.act !== scenes[i - 1]?.act) {
      const mins = Math.floor(elapsed / 60);
      const secs = Math.floor(elapsed % 60);
      chapters.push({
        timestamp: `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`,
        label: formatActLabel(scene.act),
        sceneId: scene.id,
      });
    }
    elapsed += duration;
  });

  return chapters;
}

function formatActLabel(act) {
  const labels = {
    hook_setup: "The Beginning",
    rising_action: "The Story Unfolds",
    climax_resolution: "The Revelation",
  };
  return labels[act] || act;
}

async function callGroq(prompt, temperature = 0.8, maxTokens = 2000) {
  const response = await axios.post(
    GROQ_API_URL,
    {
      model: process.env.GROQ_LLM_MODEL || "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature,
      max_tokens: maxTokens,
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      timeout: 60000,
    }
  );
  return response.data.choices[0].message.content;
}

function parseJSON(text) {
  // Extract JSON from markdown code blocks if present
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonText = jsonMatch ? jsonMatch[1] : text;
  try {
    return JSON.parse(jsonText.trim());
  } catch (e) {
    // Try to find raw JSON object/array
    const objMatch = jsonText.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (objMatch) return JSON.parse(objMatch[1]);
    throw new Error(`Failed to parse LLM JSON response: ${e.message}`);
  }
}

module.exports = {
  generateHooks,
  generateScript,
  generateSEOPackage,
  generateThumbnailConcept,
};
