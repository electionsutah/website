import { peopleIdentity } from '../../src/lib/people-identity';

const slugsById = new Map(Object.entries(peopleIdentity).flatMap(([slug, entry]) =>
  [entry.id, ...(entry.retiredIds ?? [])].map(id => [id, slug] as const)
));

export default function (request: Request) {
  const url = new URL(request.url);
  const id = url.pathname.replace(/^\/id\/people\//, '').replace(/\/$/, '');
  const slug = slugsById.get(id);
  if (!slug) return new Response('Person ID not found', { status: 404 });
  return Response.redirect(new URL(`/people/${encodeURIComponent(slug)}/`, url), 303);
}

export const config = { path: '/id/people/:id' };
