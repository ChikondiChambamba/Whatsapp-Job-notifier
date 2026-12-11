import { describe, expect, it } from 'vitest';
import { isRepost, repostKey, textSimilarity } from './reposts.js';

describe('reposts', () => {
  it('normalises titles for grouping', () => {
    expect(repostKey('VACANCY ANNOUNCEMENT\nPOSITION: QUANTITY SURVEYOR (2 POSITIONS) – RE-ADVERTISED')).toBe(
      'quantity surveyor',
    );
    expect(repostKey('Hi')).toBeNull();
  });

  it('scores identical and unrelated texts', () => {
    expect(textSimilarity('apply for the software developer role today', 'apply for the software developer role today')).toBe(1);
    expect(textSimilarity('software developer in Lilongwe', 'rooms to rent in Zomba')).toBe(0);
  });

  it('recognises a forwarded copy but not a different vacancy with the same title', () => {
    const original =
      'POSITION: Town Planning Officer\nZomba City Council invites applications. Duties include zoning, building plan approval and site inspections across Zomba.';
    const forwarded = `${original}\nFollow Malawi Jobs channel for more.`;
    const otherCouncil =
      'POSITION: Town Planning Officer\nBlantyre City Council seeks a planner to manage development control, enforcement and land use records in Blantyre.';

    expect(isRepost(forwarded, [original])).toBe(true);
    expect(isRepost(otherCouncil, [original])).toBe(false);
  });
});
