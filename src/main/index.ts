// ═══════════════════════════════════════════════════════════════
// JTAC Simulator — Electron Main Process
// Handles window management, database, IPC, and AI integration
// ═══════════════════════════════════════════════════════════════

import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env before anything else reads process.env
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

import { app, BrowserWindow } from 'electron';
import { initDatabase, getDatabase } from './db/database';
import { registerIpcHandlers } from './ipc/handlers';
import { loadConfig } from './config';

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    minWidth: 1280,
    minHeight: 720,
    title: 'JTAC Simulator',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ── Application Lifecycle ──

app.whenReady().then(async () => {
  console.log('═══════════════════════════════════════════');
  console.log('  JTAC Simulator v0.1.0');
  console.log('  Initializing...');
  console.log('═══════════════════════════════════════════');

  // Load application config (reads process.env, which dotenv has populated)
  const config = loadConfig();

  // Initialize SQLite database and seed data
  await initDatabase(config.dbPath, config.dataDir);
  console.log('  ✓ Database initialized');

  // Register IPC handlers with config for LLM access
  registerIpcHandlers(config);
  console.log('  ✓ IPC handlers registered');

  // Log LLM status
  if (config.llm.cloud.apiKey) {
    console.log('  ✓ LLM API key loaded');
  } else {
    console.warn('  ⚠ No LLM_API_KEY set — AI responses will fail. Set it in .env');
  }

  // Create the main window
  createWindow();
  console.log('  ✓ Window created');
  console.log('═══════════════════════════════════════════');
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('before-quit', () => {
  const db = getDatabase();
  if (db) {
    db.close();
    console.log('  ✓ Database closed');
  }
});
