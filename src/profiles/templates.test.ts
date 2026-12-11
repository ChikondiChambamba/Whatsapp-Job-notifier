import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { SettingsStore } from '../services/settingsStore.js';
import { getTemplate, groupsFingerprint, upgradeTemplateProfiles } from './templates.js';
import type { Profile } from './types.js';

const v1: Profile = JSON.parse(
  readFileSync(new URL('./fixtures/job-vacancies-v1.json', import.meta.url), 'utf8'),
);

describe('upgradeTemplateProfiles', () => {
  it('moves an unedited v1 job profile to the current lists and keeps user choices', () => {
    const store = new SettingsStore(new Database(':memory:'));
    store.saveProfile({
      ...v1,
      name: 'My jobs',
      enabled: false,
      alerts: { email: false, whatsappSelf: true },
      sources: { mode: 'selected', jids: ['g@g.us'] },
    });

    expect(upgradeTemplateProfiles(store)).toEqual(['job-vacancies']);

    const upgraded = store.getProfile('job-vacancies')!;
    const current = getTemplate('job-vacancies')!.build();
    expect(groupsFingerprint(upgraded.groups)).toBe(groupsFingerprint(current.groups));
    expect(upgraded).toMatchObject({
      name: 'My jobs',
      enabled: false,
      threshold: 3,
      alerts: { email: false, whatsappSelf: true },
      sources: { mode: 'selected', jids: ['g@g.us'] },
    });
    expect(upgradeTemplateProfiles(store)).toEqual([]);
  });

  it('keeps a custom threshold and leaves edited profiles alone', () => {
    const store = new SettingsStore(new Database(':memory:'));
    store.saveProfile({ ...v1, id: 'strict', threshold: 6 });
    const edited = { ...v1, id: 'edited', groups: v1.groups.map((g, i) => (i === 0 ? { ...g, terms: [...g.terms, 'my word'] } : g)) };
    store.saveProfile(edited);

    expect(upgradeTemplateProfiles(store)).toEqual(['strict']);
    expect(store.getProfile('strict')?.threshold).toBe(6);
    expect(store.getProfile('edited')?.groups[0]?.terms).toContain('my word');
  });
});
