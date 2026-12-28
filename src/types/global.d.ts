/// <reference types="vite/client" />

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
  isMaximized?: () => Promise<boolean>;
  onMaximizedChange?: (callback: (isMaximized: boolean) => void) => () => void;
  printReceipt: (options?: { silent?: boolean; deviceName?: string; pageSize?: string }) => Promise<boolean>;
  printHtml?: (params: { html: string; silent?: boolean; deviceName?: string; pageSize?: string; openInBrowser?: boolean; defaultName?: string }) => Promise<boolean>;
  saveInvoicePdf?: (params: { html: string; defaultName: string }) => Promise<{ success: boolean; path?: string; error?: string }>;
  openExternal: (url: string) => Promise<void>;
  saveBackupFile: (data: string, defaultName: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  saveLocalDatabase?: (data: string) => Promise<{ success: boolean; error?: string }>;
  loadLocalDatabase?: () => Promise<{ success: boolean; data?: string; error?: string }>;
  broadcastSnapshot?: (snapshot: any) => void;
  getDiskStorageInfo?: () => Promise<DiskStorageInfo>;
  getPendingMobileExpenses?: () => Promise<any[]>;
  onRemoteExpense?: (callback: (expense: any) => void) => () => void;
  onRemoteRefresh?: (callback: () => void) => () => void;
  getLocalServerInfo?: () => Promise<{ ip: string; port: number; url: string }>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

