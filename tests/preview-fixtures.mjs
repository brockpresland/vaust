const draft = { id: 101, type: 'page', title: 'Saved draft', permalink: '/draft/', fields: {} };
const published = { id: 102, type: 'post', title: 'Published post', permalink: '/post/', fields: {} };

export const content = {
  draft,
  updatedDraft: { ...draft, title: 'Draft saved in place' },
  published,
  editorAutosave: { id: 201, parentId: 102, authorId: 1, title: 'Editor autosave' },
  otherAutosave: { id: 202, parentId: 102, authorId: 2, title: 'Other editor autosave' },
  reviewer: { id: 3, canEditParent: false },
};

export const previewCases = [
  { name: 'saved draft', outcome: 'ok', content: draft, version: { kind: 'draft' }, publicStatus: 404 },
  {
    name: 'editor autosave',
    outcome: 'ok',
    content: { ...published, title: 'Editor autosave' },
    version: { kind: 'autosave', revisionId: 201 },
    publicStatus: 200,
  },
  { name: 'draft saved in place', outcome: 'ok', content: content.updatedDraft, version: { kind: 'draft' }, publicStatus: 404 },
  { name: 'missing autosave', outcome: 'unavailable' },
  { name: 'another user’s autosave', outcome: 'unavailable' },
  { name: 'autosave belongs to a different post', outcome: 'unavailable' },
  { name: 'signed out', outcome: 'denied' },
  { name: 'reviewer lacks permission', outcome: 'denied' },
  { name: 'expired preview session', outcome: 'denied' },
  { name: 'permission revoked after launch', outcome: 'denied' },
  { name: 'logout after launch', outcome: 'denied' },
  { name: 'cross-origin preview read', outcome: 'denied' },
];

export const handoffCases = [
  'tampered code',
  'replayed code',
  'expired code',
  'wrong browser',
  'unconfigured callback',
  'invalid launch nonce',
];
