import { describe, expect, it, vi } from 'vitest';

vi.mock('../storage/library', () => ({ getRecord: vi.fn(), putRecord: vi.fn() }));
vi.mock('../storage/files', () => ({}));
vi.mock('lucide-react', () => ({ FileText: 'i', Table2: 'i', Presentation: 'i', Map: 'i' }));

const { documentStatus } = await import('../core/documentStore');

const doc = (o = {}) => ({ id: '1', module: 'doc', name: 'a.md', dirty: false, ref: null, ...o });

describe('documentStatus', () => {
  it('reports each state', () => {
    expect(documentStatus({ doc: null })).toBeNull();
    expect(documentStatus({ doc: doc(), saving: true }).key).toBe('status.saving');
    expect(documentStatus({ doc: doc({ dirty: true }) }).key).toBe('status.modified');
    expect(documentStatus({ doc: doc({ dirty: true }), draftAt: 1 }).key).toBe('status.draft');
    expect(documentStatus({ doc: doc({ ref: { provider: 'localFs' } }) }).key).toBe('status.on-disk');
    expect(documentStatus({ doc: doc(), lastSavedTo: 'download' }).key).toBe('status.downloaded');
    expect(documentStatus({ doc: doc() }).key).toBe('status.new');
    expect(documentStatus({ doc: doc({ origin: 'file' }) }).key).toBe('status.working-copy');
  });
});

const { suggestName } = await import('../core/documentStore');

describe('suggestName', () => {
  it('derives a file name from the first meaningful line', () => {
    expect(suggestName('# Meeting minutes\n\nText', 'md')).toBe('Meeting minutes.md');
    expect(suggestName('\n\n- [ ] Buy some **bread**', 'md')).toBe('Buy some bread.md');
    expect(suggestName('Budget 2027 : v1/v2 ?', 'md')).toBe('Budget 2027 v1 v2.md');
    expect(suggestName('', 'md')).toBeNull();
    expect(suggestName('---\n\n| a | b |', 'md')).toBeNull();
    expect(suggestName('x'.repeat(100), 'md')).toBe(`${'x'.repeat(60)}.md`);
  });
});
