/**
 * Keeps the in-memory collections and the cloud "records" table the same.
 * Local edits are found by comparing with the last known copy and queued in a persisted outbox.
 * Stock and balances are sent as differences, so two PCs selling at once both count.
 */
export type Doc = Record<string, any> & { id: string };
export type Collections = Record<string, Doc[]>;

export interface Change {
  c: string;
  id: string;
  del?: boolean;
  data?: Record<string, any>;
  inc?: Record<string, number>;
}
export interface Row { collection: string; id: string; data: Doc; deleted: boolean; seq: number }
export interface Remote {
  apply(opId: string, changes: Change[]): Promise<void>;
  pull(sinceSeq: number): Promise<Row[]>; // ordered by seq, may be one page
}
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }

const COUNTERS: Record<string, string[]> = {
  products: ['quantity'],
  customers: ['credit_balance'],
  suppliers: ['credit_balance'],
};
const OUTBOX_KEY = 'ayesh_phones_cloud_outbox';

export class CloudSync {
  private shadow = new Map<string, string>();
  private cursor = 0;
  private running: Promise<unknown> = Promise.resolve();
  private rejected = new Set<string>();
  private needsReload = false;
  /** Called after the cloud refused a change and this PC was reset to the cloud copy. */
  onRejected: (reason: string) => void = () => {};
  private reason = '';

  constructor(
    private remote: Remote,
    private read: () => Collections,
    private write: (name: string, docs: Doc[]) => void,
    private storage: Store,
  ) {}

  private outbox(): { op: string; changes: Change[] }[] {
    return JSON.parse(this.storage.getItem(OUTBOX_KEY) || '[]');
  }

  get pending(): number {
    return this.outbox().length;
  }

  wasRejected(op: string): boolean {
    return this.rejected.has(op);
  }

  /** Queue everything that differs from the last known cloud copy. Call after each local save. */
  capture(): string | undefined {
    const changes: Change[] = [];
    const seen = new Set<string>();
    for (const [c, docs] of Object.entries(this.read())) {
      for (const doc of docs) {
        const key = `${c}/${doc.id}`;
        seen.add(key);
        const json = JSON.stringify(doc);
        const before = this.shadow.get(key);
        if (before === json) continue;
        this.shadow.set(key, json);
        const now = JSON.parse(json);
        if (before === undefined) {
          changes.push({ c, id: doc.id, data: now });
          continue;
        }
        const old = JSON.parse(before);
        const data: Record<string, any> = {};
        const inc: Record<string, number> = {};
        for (const field of new Set([...Object.keys(old), ...Object.keys(now)])) {
          if (JSON.stringify(old[field]) === JSON.stringify(now[field])) continue;
          if (COUNTERS[c]?.includes(field)) inc[field] = (Number(now[field]) || 0) - (Number(old[field]) || 0);
          else data[field] = now[field] ?? null;
        }
        changes.push({ c, id: doc.id, data, inc });
      }
    }
    for (const key of [...this.shadow.keys()]) {
      if (seen.has(key)) continue;
      this.shadow.delete(key);
      const slash = key.indexOf('/');
      changes.push({ c: key.slice(0, slash), id: key.slice(slash + 1), del: true });
    }
    if (changes.length === 0) return;
    const op = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    this.storage.setItem(OUTBOX_KEY, JSON.stringify([...this.outbox(), { op, changes }]));
    return op;
  }

  /** Send queued changes, then bring in what changed in the cloud. Calls run one at a time. */
  sync(): Promise<boolean> {
    const next = this.running.catch(() => {}).then(() => this.run());
    this.running = next;
    return next;
  }

  private async flush(): Promise<void> {
    for (let box = this.outbox(); box.length > 0; box = this.outbox()) {
      try {
        await this.remote.apply(box[0].op, box[0].changes);
      } catch (e: any) {
        if (!String(e?.message).includes('OUT_OF_STOCK')) throw e; // connection problem: retry later
        this.reason = String(e.message);
        this.rejected.add(box[0].op);
        this.needsReload = true;
      }
      this.storage.setItem(OUTBOX_KEY, JSON.stringify(this.outbox().filter((o) => o.op !== box[0].op)));
    }
  }

  private async run(): Promise<boolean> {
    let changed = false;
    for (;;) {
      await this.flush();
      if (this.needsReload) {
        await this.reload();
        this.needsReload = false;
        changed = true;
        this.onRejected(this.reason);
        continue;
      }
      const rows = await this.remote.pull(this.cursor);
      if (this.pending > 0) continue; // edited while pulling: send that first
      if (rows.length === 0) return changed;
      const all = this.read();
      const touched = new Set<string>();
      for (const row of rows) {
        this.cursor = Math.max(this.cursor, row.seq);
        const docs = all[row.collection];
        if (!docs) continue;
        const key = `${row.collection}/${row.id}`;
        const i = docs.findIndex((d) => d.id === row.id);
        if (row.deleted) {
          this.shadow.delete(key);
          if (i === -1) continue;
          docs.splice(i, 1);
        } else {
          const json = JSON.stringify(row.data);
          if (this.shadow.get(key) === json) continue;
          this.shadow.set(key, json);
          if (i === -1) docs.unshift(JSON.parse(json));
          else docs[i] = JSON.parse(json);
        }
        touched.add(row.collection);
        changed = true;
      }
      touched.forEach((name) => this.write(name, all[name]));
    }
  }

  /** First connection from this PC: the cloud copy replaces the local one. */
  async adoptCloud(): Promise<void> {
    await this.flush();
    await this.reload();
  }

  /** Replace this PC's copy with the cloud copy. */
  private async reload(): Promise<void> {
    const rows: Row[] = [];
    let since = 0;
    for (;;) {
      const page = await this.remote.pull(since);
      if (page.length === 0) break;
      rows.push(...page);
      since = page[page.length - 1].seq;
    }
    if (rows.length === 0) throw new Error('Cloud database is empty');
    const names = Object.keys(this.read());
    this.shadow.clear();
    for (const name of names) {
      const docs = rows.filter((r) => r.collection === name && !r.deleted).map((r) => JSON.parse(JSON.stringify(r.data)) as Doc);
      docs.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
      docs.forEach((d) => this.shadow.set(`${name}/${d.id}`, JSON.stringify(d)));
      this.write(name, docs);
    }
    this.cursor = since;
  }

  async isCloudEmpty(): Promise<boolean> {
    return (await this.remote.pull(0)).length === 0;
  }

  /** Upload this PC's data into an empty cloud database. */
  async uploadAll(): Promise<void> {
    if (!(await this.isCloudEmpty())) throw new Error('Cloud database already has data');
    this.shadow.clear();
    this.capture();
    await this.sync();
  }
}
