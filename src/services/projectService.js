/**
 * MBK Studio — Project Service
 * Manages project state, progress tracking, and the full production pipeline.
 * Each project has a unique ID and tracks progress through all stages.
 */

const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
require("dotenv").config();

// Always resolve as absolute path from this file's location
const PROJECTS_DIR = path.resolve(
  process.env.PROJECTS_DIR
    ? process.env.PROJECTS_DIR
    : path.join(__dirname, "../../workspace/projects")
);

// Ensure it exists at startup
fs.mkdirSync(PROJECTS_DIR, { recursive: true });

/**
 * Create a new project directory and initial state file.
 */
function createProject(storyIdea, genre, title = null) {
  const id = uuidv4();
  const projectDir = path.join(PROJECTS_DIR, id);
  fs.mkdirSync(projectDir, { recursive: true });

  const project = {
    id,
    title: title || `Untitled — ${storyIdea.substring(0, 40)}`,
    storyIdea,
    genre,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: "created",
    progress: {
      hooks: "pending",
      script: "pending",
      voice: "pending",
      images: "pending",
      video: "pending",
      subtitles: "pending",
      assembly: "pending",
      export: "pending",
    },
    data: {
      hooks: null,
      selectedHook: null,
      script: null,
      audioResults: null,
      imageResults: null,
      clipPaths: null,
      srtPath: null,
      exportPath: null,
      shortPath: null,
      seoPackage: null,
      thumbnails: null,
    },
    settings: {
      voiceConfig: null,
      targetMinutes: 6,
      musicVolume: 0.15,
      subtitleStyle: null,
      motionPreset: null,
    },
  };

  saveProject(project);
  return project;
}

/**
 * Load a project by ID.
 */
function loadProject(projectId) {
  const projectFile = path.join(PROJECTS_DIR, projectId, "project.json");
  if (!fs.existsSync(projectFile)) {
    throw new Error(`Project ${projectId} not found`);
  }
  return JSON.parse(fs.readFileSync(projectFile, "utf8"));
}

/**
 * Save project state to disk.
 */
function saveProject(project) {
  const projectDir = path.join(PROJECTS_DIR, project.id);
  fs.mkdirSync(projectDir, { recursive: true });
  project.updatedAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(projectDir, "project.json"),
    JSON.stringify(project, null, 2)
  );
}

/**
 * Update a specific field in a project.
 */
function updateProject(projectId, updates) {
  const project = loadProject(projectId);
  // Merge top-level keys; for 'data' and 'settings' merge one level deep
  const updated = { ...project };
  for (const key of Object.keys(updates)) {
    if (updates[key] && typeof updates[key] === 'object' && !Array.isArray(updates[key]) && (key === 'data' || key === 'settings' || key === 'progress')) {
      updated[key] = { ...project[key], ...updates[key] };
    } else {
      updated[key] = updates[key];
    }
  }
  saveProject(updated);
  return updated;
}

/**
 * Update a stage's progress status.
 */
function setStageStatus(projectId, stage, status, data = null) {
  const project = loadProject(projectId);
  project.progress[stage] = status;
  if (data !== null) {
    project.data[stage] = data;
  }
  project.status = computeOverallStatus(project.progress);
  saveProject(project);
  return project;
}

/**
 * List all projects (newest first).
 */
function listProjects() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];

  return fs
    .readdirSync(PROJECTS_DIR)
    .filter((id) => {
      const pf = path.join(PROJECTS_DIR, id, "project.json");
      return fs.existsSync(pf);
    })
    .map((id) => {
      try {
        const project = loadProject(id);
        return {
          id: project.id,
          title: project.title,
          genre: project.genre,
          status: project.status,
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          exportPath: project.data?.exportPath || null,
          shortPath: project.data?.shortPath || null,
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

/**
 * Delete a project and all its files.
 */
function deleteProject(projectId) {
  const projectDir = path.join(PROJECTS_DIR, projectId);
  if (fs.existsSync(projectDir)) {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
}

/**
 * Get the project directory path.
 */
function getProjectDir(projectId) {
  return path.join(PROJECTS_DIR, projectId);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeOverallStatus(progress) {
  const stages = Object.values(progress);
  if (stages.every((s) => s === "done")) return "completed";
  if (stages.some((s) => s === "error")) return "error";
  if (stages.some((s) => s === "running")) return "processing";
  if (stages.some((s) => s === "done")) return "in_progress";
  return "created";
}

function deepMerge(target, source) {
  const result = { ...target };
  for (const key in source) {
    if (
      source[key] &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key])
    ) {
      result[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

module.exports = {
  createProject,
  loadProject,
  saveProject,
  updateProject,
  setStageStatus,
  listProjects,
  deleteProject,
  getProjectDir,
};
