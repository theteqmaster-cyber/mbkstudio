/**
 * MBK Studio — Server Entry Point
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");

const apiRouter = require("./src/routes/api");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// ── Static Files ──
app.use(express.static(path.join(__dirname, "public")));

// ── Ensure Workspace Dirs ──
["workspace/projects", "workspace/temp", "workspace/exports"].forEach((dir) => {
  fs.mkdirSync(path.join(__dirname, dir), { recursive: true });
});

// ── API Routes ──
app.use("/api", apiRouter);

// ── SPA Fallback ──
app.get("/{*path}", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ── Global Error Handler ──
app.use((err, req, res, next) => {
  console.error("❌ Unhandled error:", err.message);
  console.error(err.stack);
  res.status(500).json({ error: err.message || "Internal server error" });
});

// ── Catch unhandled promise rejections ──
process.on("unhandledRejection", (reason) => {
  console.error("❌ Unhandled Rejection:", reason);
});

// ── Start ──
app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════╗`);
  console.log(`║          MBK Studio v1.0             ║`);
  console.log(`║   AI Storytelling Production Suite   ║`);
  console.log(`╠══════════════════════════════════════╣`);
  console.log(`║  Running at: http://localhost:${PORT}   ║`);
  console.log(`╚══════════════════════════════════════╝\n`);
});
