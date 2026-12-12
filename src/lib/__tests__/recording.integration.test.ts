import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

// Opt-in live regression: run only with a temporary Treasurer session.
// All fixtures are labelled and their IDs are written for exact-ID cleanup.
const suite = process.env.RECORDING_TEST_SESSION ? describe : describe.skip;

suite('financial recording with a temporary authenticated account', () => {
  it('records decimal payments and concurrent pledge payments without losing progress', async () => {
    const session = JSON.parse(readFileSync(process.env.RECORDING_TEST_SESSION || '', 'utf8'));
    const env = readFileSync('.env', 'utf8');
    const value = (key: string) => env.match(new RegExp(`^${key}=["']?([^"'\\n]+)`, 'm'))?.[1] || '';
    const client = createClient(value('VITE_SUPABASE_URL'), value('VITE_SUPABASE_PUBLISHABLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${session.session.access_token}` } },
    });
    const memberId = process.env.RECORDING_TEST_MEMBER;
    if (!memberId) throw new Error('A temporary manually registered member is required');
    const { data: categories, error: categoryError } = await client.from('payment_categories').select('id').eq('is_active', true).limit(1);
    expect(categoryError).toBeNull();
    const category = categories?.[0];
    if (!category) throw new Error('An active category is required');
    const tag = process.env.RECORDING_TEST_TAG || 'Recording regression';
    const { data: payment, error } = await client.from('payments').insert({
      user_id: memberId, category_id: category.id, amount: 125.50,
      payment_date: new Date().toISOString().slice(0, 10), payment_method: 'cash',
      description: tag, recorded_by: session.user_id,
    }).select('id,amount').single();
    expect(error).toBeNull();
    expect(Number(payment?.amount)).toBe(125.50);
    const { data: pledge, error: pledgeError } = await client.from('pledges').insert({
      user_id: memberId, category_id: category.id, amount: 300,
      fulfilled_amount: 0, status: 'pending', description: tag,
    }).select('id').single();
    expect(pledgeError).toBeNull();
    if (!pledge) throw new Error('Pledge fixture was not created');
    const results = await Promise.all([100.25, 199.75].map(amount => client.rpc('record_pledge_payment', {
      _pledge_id: pledge.id, _amount: amount, _payment_method: 'cash', _description: tag,
    })));
    results.forEach(result => expect(result.error).toBeNull());
    const { data: saved } = await client.from('pledges').select('fulfilled_amount,status').eq('id', pledge.id).single();
    expect(Number(saved?.fulfilled_amount)).toBe(300);
    expect(saved?.status).toBe('fulfilled');
    const { count: before } = await client.from('payments').select('id', { count: 'exact', head: true }).eq('user_id', memberId);
    const rejected = await client.rpc('record_pledge_payment', {
      _pledge_id: pledge.id, _amount: -5, _payment_method: 'cash', _description: tag,
    });
    expect(rejected.error).not.toBeNull();
    const { count: after } = await client.from('payments').select('id', { count: 'exact', head: true }).eq('user_id', memberId);
    expect(after).toBe(before);
    expect(after).toBe(3);
  }, 30000);
});