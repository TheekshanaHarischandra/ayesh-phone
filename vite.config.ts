import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

function mobileSyncVitePlugin() {
  const syncFile = path.resolve(__dirname, 'mobile_portal_sync.json');
  const snapshotFile = path.resolve(__dirname, 'mobile_portal_snapshot.json');
  return {
    name: 'mobile-sync-server',
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 200;
          res.end();
          return;
        }

        if (req.url === '/api/save-snapshot' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: any) => { body += chunk; });
          req.on('end', () => {
            try {
              fs.writeFileSync(snapshotFile, body, 'utf-8');
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: true, timestamp: Date.now() }));
            } catch (err: any) {
              res.statusCode = 400;
              res.end(JSON.stringify({ success: false, error: err.message }));
            }
          });
          return;
        }

        if (req.url === '/api/portal-data' && req.method === 'GET') {
          let data = {};
          if (fs.existsSync(snapshotFile)) {
            try { data = JSON.parse(fs.readFileSync(snapshotFile, 'utf-8')) || {}; } catch {}
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
          return;
        }

        if (req.url === '/api/add-expense' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: any) => { body += chunk; });
          req.on('end', () => {
            try {
              const exp = JSON.parse(body);
              let list: any[] = [];
              if (fs.existsSync(syncFile)) {
                try { list = JSON.parse(fs.readFileSync(syncFile, 'utf-8')) || []; } catch {}
              }
              if (!list.some((e: any) => e.id === exp.id)) {
                list.unshift(exp);
                fs.writeFileSync(syncFile, JSON.stringify(list, null, 2), 'utf-8');
              }
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: true, id: exp?.id }));
            } catch (err: any) {
              res.statusCode = 400;
              res.end(JSON.stringify({ success: false, error: err.message }));
            }
          });
          return;
        }

        if (req.url === '/api/pending-expenses' && req.method === 'GET') {
          let list: any[] = [];
          if (fs.existsSync(syncFile)) {
            try { list = JSON.parse(fs.readFileSync(syncFile, 'utf-8')) || []; } catch {}
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(list));
          return;
        }

        if (req.url === '/api/sync-ping') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, timestamp: Date.now() }));
          return;
        }

        next();
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, 'VITE_');
  return {
  define: {
    __SUPABASE_URL__: JSON.stringify(env.VITE_SUPABASE_URL || ''),
    __SUPABASE_ANON_KEY__: JSON.stringify(env.VITE_SUPABASE_ANON_KEY || ''),
  },
  plugins: [react(), mobileSyncVitePlugin()],
  base: './', // Important for Electron loading file://
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  };
});

