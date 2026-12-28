import React, { useEffect, useRef, useState } from 'react';
import { supabase, isLiveSupabaseConfigured } from '../../lib/supabase';
import { cloud } from '../../lib/cloud';
import { dataStore } from '../../lib/dataStore';

type Phase = 'loading' | 'signin' | 'empty' | 'ready';
const LINKED_KEY = 'ayesh_phones_cloud_linked';
const TERMINAL_KEY = 'ayesh_phones_terminal_code';

/** Without cloud settings the app runs as before. With them, saving needs a working connection. */
export const CloudGate: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  isLiveSupabaseConfigured ? <Connected>{children}</Connected> : <>{children}</>;

const Connected: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [phase, setPhase] = useState<Phase>('loading');
  const [online, setOnline] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [terminal, setTerminal] = useState(localStorage.getItem(TERMINAL_KEY) || '');
  const started = useRef(false);

  const fail = (e: any) => setError(e?.message || String(e));

  const start = async () => {
    try {
      const { data } = await supabase!.auth.getSession();
      if (!data.session || !localStorage.getItem(TERMINAL_KEY)) return setPhase('signin');
      if (await cloud.isCloudEmpty()) return setPhase('empty');
      await cloud.adoptCloud();
      localStorage.setItem(LINKED_KEY, '1');
      dataStore.attachCloud(cloud);
      setError('');
      setPhase('ready');
    } catch (e) {
      fail(e);
      setTimeout(start, 5000);
    }
  };

  useEffect(() => {
    cloud.onRejected = (reason) =>
      window.alert(`Not saved: another PC already used this stock (${reason.replace(/.*OUT_OF_STOCK\s*/, '')}).\nThe sale or change was cancelled. Do not hand over the item or any printed bill for it.`);
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
  }, []);

  useEffect(() => {
    if (phase !== 'ready') return;
    const tick = async () => {
      try {
        if (await cloud.sync()) dataStore.refreshFromCloud();
        // pull() succeeded, so the connection works
        setOnline(true);
      } catch (e) {
        console.warn('Cloud sync failed:', e);
        setOnline(false);
      }
    };
    const channel = supabase!
      .channel('records_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, tick)
      .subscribe();
    const timer = setInterval(tick, 5000);
    const stop = dataStore.subscribe(() => { if (cloud.pending > 0) tick(); });
    const lost = () => setOnline(false);
    window.addEventListener('offline', lost);
    window.addEventListener('online', tick);
    return () => {
      clearInterval(timer);
      stop();
      supabase!.removeChannel(channel);
      window.removeEventListener('offline', lost);
      window.removeEventListener('online', tick);
    };
  }, [phase]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = terminal.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,3}$/.test(code)) return setError('PC code must be 1-3 letters or digits (example: A)');
    setBusy(true);
    setError('');
    const { error: authError } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (authError) return fail(authError);
    localStorage.setItem(TERMINAL_KEY, code);
    setPhase('loading');
    start();
  };

  const upload = async () => {
    setBusy(true);
    try {
      dataStore.attachCloud(cloud);
      await cloud.uploadAll();
      localStorage.setItem(LINKED_KEY, '1');
      setPhase('ready');
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  };

  const panel = (body: React.ReactNode) => (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-900/95 p-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-800 space-y-3">
        {body}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
  const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 select-text';
  const button = 'w-full rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white disabled:opacity-50';

  if (phase === 'loading') return panel(<p className="font-bold">Connecting to the cloud database…</p>);
  if (phase === 'signin') {
    return panel(
      <form onSubmit={signIn} className="space-y-3">
        <h2 className="text-lg font-bold">Connect this PC to the cloud</h2>
        {!localStorage.getItem(LINKED_KEY) && (
          <p className="text-sm">If the cloud already has data, it replaces the data on this PC. Take a backup first.</p>
        )}
        <input className={input} type="email" placeholder="Shop cloud email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className={input} type="password" placeholder="Cloud password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <input className={input} placeholder="PC code (PC 1 = A, PC 2 = B, PC 3 = C)" value={terminal} onChange={(e) => setTerminal(e.target.value)} required />
        <button className={button} disabled={busy}>Connect</button>
      </form>
    );
  }
  if (phase === 'empty') {
    return panel(
      <>
        <h2 className="text-lg font-bold">The cloud database is empty</h2>
        <p className="text-sm">Press this button only on the PC that holds the real shop data.</p>
        <button className={button} disabled={busy} onClick={upload}>Upload this PC's data to the cloud</button>
      </>
    );
  }
  return (
    <>
      {children}
      {!online && panel(<p className="font-bold">No internet / cloud connection. Saving is paused until the connection returns.</p>)}
    </>
  );
};
