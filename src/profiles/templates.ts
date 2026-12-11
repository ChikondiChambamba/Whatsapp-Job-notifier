import { createHash } from 'node:crypto';
import { LEGACY_PROFILE_ID, LEGACY_PROFILE_NAME } from '../services/migrations.js';
import type { SettingsStore } from '../services/settingsStore.js';
import { JOB_VACANCY_GROUPS } from './jobVacancyRules.js';
import { profileSchema, type Profile } from './types.js';

export interface ProfileTemplate {
  id: string;
  name: string;
  description: string;
  build: (overrides?: Partial<Profile>) => Profile;
}

/** Tech and civil engineering vacancies, from the original hard-coded rules. */
function buildJobVacancies(overrides: Partial<Profile> = {}): Profile {
  return profileSchema.parse({
    id: LEGACY_PROFILE_ID,
    name: LEGACY_PROFILE_NAME,
    // Role words must be in the title, so a role plus one supporting signal is enough.
    threshold: 3,
    groups: JOB_VACANCY_GROUPS.map((group) => ({ ...group, terms: [...group.terms] })),
    // Not needed: role words must be in the title, so list posts headed by
    // another profession do not match.
    listPostFilter: { enabled: false, minListItems: 3, minExcludedHits: 2, penalty: 4 },
    ...overrides,
  });
}

function buildBlank(overrides: Partial<Profile> = {}): Profile {
  return profileSchema.parse({
    id: 'new-profile',
    name: 'New alert',
    threshold: 2,
    groups: [
      { id: 'must', label: 'What I am looking for', weight: 2, terms: [], required: true },
      { id: 'bonus', label: 'Nice to have', weight: 1, terms: [] },
      { id: 'exclude', label: 'Ignore messages with', weight: -3, terms: [], maxCountedHits: 3 },
    ],
    ...overrides,
  });
}

export const PROFILE_TEMPLATES: ProfileTemplate[] = [
  {
    id: 'job-vacancies',
    name: 'Job vacancies (tech & civil engineering)',
    description: 'Vacancy posts for software/IT and civil engineering roles, ignoring job seekers.',
    build: buildJobVacancies,
  },
  {
    id: 'blank',
    name: 'Start from scratch',
    description: 'Empty keyword lists to fill in yourself.',
    build: buildBlank,
  },
];

export function getTemplate(id: string): ProfileTemplate | undefined {
  return PROFILE_TEMPLATES.find((template) => template.id === id);
}

/**
 * Fingerprints of earlier versions of the Job vacancies word lists. A saved
 * profile that still matches one exactly was never edited, so it is safe to
 * move it to the current version.
 */
const OUTDATED_JOB_TEMPLATES = new Set([
  // v1: role and skill words matched anywhere in the post (until 0.1.2).
  '1a49c380eeb3800e71466eeb1c6b01c0a6a59eb35c9824fa42291bcc927f682d',
]);

export function groupsFingerprint(groups: Profile['groups']): string {
  const shape = groups.map((g) => [g.id, g.weight, g.required, g.maxCountedHits, g.terms]);
  return createHash('sha256').update(JSON.stringify(shape)).digest('hex');
}

/**
 * Upgrade saved profiles that are unedited copies of an older Job vacancies
 * template. Everything the user chose (name, chats, delivery, AI) is kept.
 * Returns the ids of upgraded profiles.
 */
export function upgradeTemplateProfiles(settings: Pick<SettingsStore, 'listProfiles' | 'saveProfile'>): string[] {
  const current = buildJobVacancies();
  const upgraded: string[] = [];
  for (const profile of settings.listProfiles()) {
    if (!OUTDATED_JOB_TEMPLATES.has(groupsFingerprint(profile.groups))) {
      continue;
    }
    settings.saveProfile({
      ...profile,
      groups: current.groups,
      listPostFilter: current.listPostFilter,
      // Only move the threshold if it was still the old default.
      threshold: profile.threshold === 4 ? current.threshold : profile.threshold,
    });
    upgraded.push(profile.id);
  }
  return upgraded;
}
