import { supabase } from './supabase';
import { CloudSync, Remote, Row } from './cloudSync';
import { dataStore } from './dataStore';

const remote: Remote = {
  async apply(opId, changes) {
    const { error } = await supabase!.rpc('apply_changes', { p_op: opId, p_changes: changes });
    if (error) throw error;
  },
  async pull(since) {
    const { data, error } = await supabase!
      .from('records')
      .select('collection,id,data,deleted,seq')
      .gt('seq', since)
      .order('seq')
      .limit(500);
    if (error) throw error;
    return (data || []) as Row[];
  },
};

export const cloud = new CloudSync(
  remote,
  () => dataStore.cloudCollections(),
  (name, docs) => dataStore.applyCloudCollection(name, docs),
  localStorage,
);
