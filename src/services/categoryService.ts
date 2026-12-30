import { supabase, isLiveSupabaseConfigured } from '../lib/supabase';
import { Category } from '../types/database';

export async function fetchCategories(): Promise<Category[]> {
  if (!isLiveSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, description')
    .order('name', { ascending: true });
  if (error) throw error;
  return (data || []) as Category[];
}

export async function createCategory(input: Omit<Category, 'id'>): Promise<Category> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('categories')
    .insert({ name: input.name.trim(), description: input.description || null })
    .select('id, name, description')
    .single();
  if (error) throw error;
  return data as Category;
}

export async function updateCategory(id: string, updates: Partial<Category>): Promise<Category> {
  if (!isLiveSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase
    .from('categories')
    .update({
      ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
      ...(updates.description !== undefined ? { description: updates.description } : {}),
    })
    .eq('id', id)
    .select('id, name, description')
    .single();
  if (error) throw error;
  return data as Category;
}

export async function deleteCategory(id: string): Promise<void> {
  if (!isLiveSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw error;
}
