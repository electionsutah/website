import registry from '../data/identity/people.json';

export const peopleIdentity: Readonly<Record<string, { id: string; previousSlugs?: string[]; retiredIds?: string[] }>> = registry;

export function personIdentityUrl(siteUrl: string, slug: string) {
  const entry = Object.hasOwn(peopleIdentity, slug) ? peopleIdentity[slug] : undefined;
  return entry ? `${siteUrl}/id/people/${entry.id}` : undefined;
}
