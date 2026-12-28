import { contextBridge, ipcRenderer } from 'electron';

export interface DiskStorageInfo {
  exists: boolean;
  sizeBytes: number;
  lastModified?: string;
  backupCount: number;
  dbPath: string;
}

export interface ElectronAPI {
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (isMaximized: boolean) => void) => () => void;
  printReceipt: (options?: { silent?: boolean; deviceName?: string; pageSize?: string }) => Promise<boolean>;
  printHtml: (params: { html: string; silent?: boolean; deviceName?: string; pageSize?: string; openInBrowser?: boolean; defaultName?: string }) => Promise<boolean>;
  saveInvoicePdf: (params: { html: string; defaultName: string }) => Promise<{ success: boolean; path?: string; error?: string }>;
  openExternal: (url: string) => Promise<void>;
  saveBackupFile: (data: string, defaultName: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  saveLocalDatabase: (data: string) => Promise<{ success: boolean; error?: string }>;
  loadLocalDatabase: () => Promise<{ success: boolean; data?: string; error?: string }>;
  getDiskStorageInfo: () => Promise<DiskStorageInfo>;
  onRemoteExpense: (callback: (expense: any) => void) => () => void;
  onRemoteRefresh: (callback: () => void) => () => void;
  broadcastSnapshot: (snapshot: any) => void;
  getLocalServerInfo: () => Promise<{ ip: string; port: number; url: string }>;
  getPendingMobileExpenses: () => Promise<any[]>;
}

const electronAPI: ElectronAPI = {
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChange: (callback: (isMaximized: boolean) => void) => {
    const handler = (_event: any, isMax: boolean) => callback(isMax);
    ipcRenderer.on('window:maximized-change', handler);
    return () => {
      ipcRenderer.removeListener('window:maximized-change', handler);
    };
  },
  printReceipt: (options) => ipcRenderer.invoke('print:receipt', options),
  printHtml: (params) => ipcRenderer.invoke('print:html', params),
  saveInvoicePdf: (params) => ipcRenderer.invoke('invoice:save-pdf', params),
  openExternal: (url: string) => ipcRenderer.invoke('open:external', url),
  saveBackupFile: (data, defaultName) => ipcRenderer.invoke('backup:save', { data, defaultName }),
  saveLocalDatabase: (data: string) => ipcRenderer.invoke('db:save-snapshot', data),
  loadLocalDatabase: () => ipcRenderer.invoke('db:load-snapshot'),
  getDiskStorageInfo: () => ipcRenderer.invoke('db:get-status'),
  onRemoteExpense: (callback: (expense: any) => void) => {
    const handler = (_event: any, exp: any) => callback(exp);
    ipcRenderer.on('sync:remote-expense', handler);
    return () => {
      ipcRenderer.removeListener('sync:remote-expense', handler);
    };
  },
  onRemoteRefresh: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('sync:remote-refresh', handler);
    return () => {
      ipcRenderer.removeListener('sync:remote-refresh', handler);
    };
  },
  broadcastSnapshot: (snapshot: any) => ipcRenderer.send('sync:broadcast-snapshot', snapshot),
  getLocalServerInfo: () => ipcRenderer.invoke('get:local-server-info'),
  getPendingMobileExpenses: () => ipcRenderer.invoke('sync:get-pending-expenses'),
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

