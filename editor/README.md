# Local Decap editor proof of concept

Run from the repository root, on Node.js 20 or later:

```sh
npm install                 # site dependencies, if needed
npm run editor:install      # isolated editor dependencies; first setup only
npm run editor
```

Open **http://127.0.0.1:8080**. If Decap shows a login screen, choose the local
repository login; no GitHub account or credentials are needed. The
Editor explicitly uses Decap's local proxy backend, so it never falls back to a
hosted email/password login when the proxy is starting or unavailable. The companion
site is **http://127.0.0.1:5174**. Ctrl+C stops the editor, the Decap proxy,
and this companion site. An existing site on port 5173 is left running.

Choose **People** or **Filing records**, search for an entry, then select it.
For town or county social accounts, choose **Places** and search for its name.
Select **Override** beside a platform, paste its full account URL, and Publish.
Use **Clear** to suppress an imported account or **Use imported value** to restore
it. Only that platform changes; other social and reference links remain intact.
**Offices**, **Parties**, and **Places** also expose Email, Phone, and repeatable
Addresses fields under the shared `contact` object. Contacts start empty when
the entity's enrichment source has none; candidate filing contacts are not
inferred to be office, party, or town contacts. These values are stored in the
entity's shared data for downstream consumers; adding contact cards to those
public detail pages is separate from this schema/editor setup.
The **Open on the local site** link lets you check the saved result. Existing
towns and counties are included; creating new places is outside this editor's scope.
Each field shows its imported value and offers three modes:

- **Use imported value:** follow the repository's source data and future imports.
- **Override:** use the value you enter, preserving other fields.
- **Clear:** intentionally use an empty value, even when the source has one.

Click **Publish** at the top to save. In this local setup, Publish writes to the
local repository; it does not commit, push, or deploy. The footer confirms when
the canonical override file has been written. The companion site updates through
Vite; the public site changes only after the usual build and deployment.

For a date found in a declaration PDF, open its **Filing record**, choose
**Override** beside **Filing date**, and enter the date. This saves `filingDate`,
which supplies `event.date` for the timeline’s **Filed** date badge. For a
consolidated candidacy, edit the declaration record (status **Filed**).
Use **Filing source URL** to retain the PDF evidence. **Filing update date** is
separate metadata and does not set the timeline date.
Saving a filing with any overrides automatically sets **Filing update date**
(`lastUpdated`) to today in the editor machine’s local timezone. This also
applies to explicit clears. Restoring every field to its imported value does
not add an automatic date override.
Filing list titles and form headings identify declarations, primary results,
general-election results, and status records. **Candidacy source records** links
the records grouped on the public timeline, with a separate **View source** link
for each. The same source URLs appear in the expanded entity JSON.
Person forms list **Connected filings** with the election year, office, and
record type. Filing forms link back through **Connected people**, identifying
the candidate and any running mate. These links open the corresponding editor
entry; save your changes before navigating away.
Connected-entry links reload the editor document so Decap opens the destination
draft instead of retaining the previous form. Collection browsing uses a cached
title-only index; full imported values, relationships, and overrides are fetched
only for the opened entry. Saving invalidates that collection’s index, and
regeneration replaces all indexes. The normal unsaved-change warning remains
active when following these links.

## Data and persistence

### Schema screen

Open **Schema** in the menu bar or visit `http://127.0.0.1:8080/schema`.
Contents and Schema share ELUT’s theme. `elut-theme.mjs` reads design tokens
and font declarations directly from `src/app.css`; `elut.css` applies those
tokens to the editor. The dark menu uses the site’s white logo and salmon rule,
with Noto Sans controls, Source Serif headings, blue actions, and warm surfaces.
No separate font downloads or copied token definitions are maintained.
Inspect each collection's field paths, types, record counts, storage, and
relationships. Edit collection/field labels, use the arrow buttons to reorder
fields, and edit select options one per line. **Save schema** persists the changes
in `src/data/editor-schema.json`. Return to Contents (or reload an existing editor
tab) to load the new forms. Settings survive editor restarts and are also used by
the site's override validation. Option values used by source records or saved
overrides cannot be removed. Concurrent schema edits are rejected until reloaded.
Restore a collection's defaults with its reset button, then Save schema.

The screen describes fields exposed by the editor, plus key relationships. It is
not a complete replacement for the TypeScript entity model: field names, types,
entity relationships, and migrations remain code changes.

`src/data/editor-overrides.json` is the durable, Git-tracked source of manual
changes. Its `people` and `filings` maps contain only explicitly overridden
fields. Contact paths such as `contact.email` merge into the imported contact
object. Person website/social edits use the canonical `links` list; filing
records keep their historical contact website/social fields. Empty strings and arrays mean clear; removing a key restores inheritance.
The file starts empty; the proof of concept ships no sample changes to real data.

On startup, `workspace.mjs` reads the site's shared entity library and creates
Decap documents for every existing person and filing under ignored
`editor/.workspace/content/`. Profile baselines come from
`src/data/person-enrichment.json`, falling back to archived contact information.
Filing baselines include historical, current, and local candidates and resolved
source documents. Source snapshots and record identities are read only.

The official Decap filesystem proxy runs against **only that generated workspace**.
The editor validates saves, sends them through Decap, and atomically persists
the override map before acknowledging success. A rejected save leaves canonical
content unchanged. Source JSON/YAML files are never rewritten by the editor.
All three servers bind to `127.0.0.1`. The Decap browser bundle is served from the
installed package, so normal editing needs no CDN or external CMS service.

The site applies filing changes before constructing person, office, party, and
place indexes. Corrected city/county values rebuild place relationships. Profile
changes merge with enrichment data in the person view. Official results and vote
totals are outside this proof of concept. Dataset freshness continues to use the
imported timestamps rather than the date of a manual edit.

Stop and restart `npm run editor` after running an importer or updating source
files: this refreshes Decap's source snapshots and adds newly imported records
while retaining saved overrides. `npm run editor:prepare` can regenerate the
workspace while the editor is stopped. The workspace can be deleted and rebuilt
from source data and the tracked override file.

## Current scope

Every collection now exposes its complete source/entity snapshot for inspection.
Offices, Parties, Places, and People share website, Wikipedia, Wikidata, and all
supported social-platform inputs, plus an **All links and source metadata** JSON
list for multiple accounts/resources and per-link evidence. A platform override
takes precedence over that list for its platform; clearing suppresses it and
inheritance restores imported values. Filings expose the full contact-platform set.

Names can be edited without changing stable IDs or URLs. Filings can be reassigned
to existing people, running mates, offices, parties, places, and election years;
reference inputs offer existing names/IDs. Office place associations and a city's
parent county can also be changed. Saved structural edits rebuild the shared
relationship lists and counts. Unknown references, empty required associations,
self running mates, and invalid parent counties are rejected. IDs and derived
aggregate lists remain read only. Keep source facts and identity corrections
distinct when editing: original imported files remain unchanged.

Additional content controls include office resources and descriptions, party
description/display metadata, and place summary, population, dates, and references.

- People: biography, priorities, resource links, provenance, verification date,
  and contact fields.
- Filings: status, election type, location, source, update date, and contacts.
- Resources use repeatable label, description, and URL inputs.
- Addresses have repeatable label/address inputs and are saved under `contact.address`
  as a list of `{label, value}` objects. Existing single-address strings still work.
- Changing stable IDs and creating/deleting records remain outside
  this editor's scope. Entity names and the associations described above are editable.
- Existing IDs are derived from imported names and office/party labels. If an
  upstream import changes those identifiers, startup reports orphaned overrides
  and preserves them for manual review; it does not guess a new identity.
- This is a single-user local editor. Do not run two editor instances against
  the same checkout or edit the override JSON externally during a save.

Optional ports:

```sh
EDITOR_PORT=8090 EDITOR_PROXY_PORT=8091 EDITOR_SITE_PORT=5175 npm run editor
```

The editor's dependencies and lockfile are separate in this directory. Decap
currently emits upstream React peer dependency warnings during installation;
its dependencies are excluded from the public site's dependency manifest.

## Verification

```sh
npm run check:editor
npm run check
npm run build
```

`check:editor` uses the real Decap proxy and real repository records in an isolated
temporary workspace. It checks saves, regeneration, override precedence,
inheritance, explicit clears, contact merging, location relationships, and input
validation without editing repository source data or saved overrides.

References: [Decap local proxy](https://decapcms.org/docs/decap-proxy/),
[custom widgets](https://decapcms.org/docs/custom-widgets/),
[configuration](https://decapcms.org/docs/configuration-options/).

Editor icons use a local Material Symbols Outlined subset (Google, Apache 2.0),
including `ballot`, `archive`, `check_circle`, and `history`. Social fields reuse
the site's exact SVG assets in `public/icons/external/`, at the same 24px size
and original brand colors; see that directory's attribution and license files.

### Link and resource editing

People have one **Websites and social accounts** row list. It supplies both
profile contact cards and People directory cards. Imported profile contact links,
latest filing contact links when no profile exists, and verified enrichment links
are combined without repeating identical URLs. Distinct URLs are preserved.
Explicitly overriding or clearing the list replaces that imported set everywhere;
there is no hidden contact-link fallback.

Historical filing website/social values remain editable on Filings. Existing
person contact/platform overrides are converted into the canonical list when the
workspace is prepared, preserving other accounts and source metadata. The
conversion is persisted with the next save. Old directory platform overrides take
precedence if both legacy fields override the same platform.

Offices, parties, and places retain their directory platform shortcuts; those
shortcuts take precedence over matching directory link records.
Resources and directory/source link records use rows rather than JSON inputs.
Choose Override, then Add resource or Add link. Each row has named inputs and a
Remove button. Links include optional platform, label, description, source, and
verification date. Existing metadata is preserved when another value is changed.
A new or incomplete URL stays in the form draft and blocks saving until corrected
or removed. Filtering and collapsing sections preserve those drafts. Switching a
field back to Use imported value discards its draft, as with other fields.

Run `node editor/widget-check.mjs` to check structured row editing and recovery.

### Styling ownership

- `src/app.css` owns ELUT brand tokens and text fonts; `elut-theme.mjs` imports
  them and maps Decap's theme variables to those tokens.
- `editor/elut.css` owns shared editor appearance, the single Material Symbols
  font definition, and editor-specific icon/logo dimensions.
- `editor/editor.css` contains Decap layout and collection-icon adapters.
- `editor/schema.css` contains Schema layout and table/content formatting.

Use existing ELUT color, type, spacing, and touch-target tokens. Keep content-driven
breakpoints, table widths, reading widths, and other one-off layout constraints
local; introduce a named shared dimension when multiple components need it.

### Entity images and uploads

The Images section exposes person portraits, office photos, party logos, and place
photos and emblems (seal/logo/flag). Existing imported images are previewed. Choose
Override, then Choose image to use Decap’s media picker, or enter an existing
local image path or an HTTPS URL. Clear hides the image; Use imported value
restores it. Place photo clears also suppress the county fallback. Office photos
retain their existing geographic fallback until explicitly replaced or cleared.

The Media menu and Choose image buttons open the same folder-aware image picker.
Its Destination folder dropdown lists existing subfolders of `public/images/`,
including nested place/county folders. Uploads default to `public/images/uploads/`
and can be directed to any listed folder. Public URLs retain that folder path
(e.g. `/images/people/portrait.png`). Selecting an existing image opens its folder.
Original files remain in place and cannot be silently overwritten. Party logos
outside `images/` can still be previewed and referenced in their image field. Supported
uploads are PNG, JPEG, WebP, GIF, and AVIF, up to 10 MB. Existing SVG logos can still
be referenced by path or URL. Filename collisions cannot silently overwrite files,
and images assigned in saved overrides cannot be deleted through the library.
The picker offers Copy image URL when opened from Media, or Use image when opened
from a record. Uploads persist immediately; assigning an image to a record still requires Publish.

Photo/emblem title, creator, license, license URL, and source URL are editable.
Replacing an image clears the previous image’s credit fields; resetting its source
restores imported credits. New images without credit data do not claim Wikimedia
attribution. Party logos use the existing logo field and need no data migration.

Run `node editor/media-library-check.mjs` for folder selection and picker checks,
`node editor/media-check.mjs` for storage isolation and upload checks, and
`npm run check:editor` for image-field validation and override behavior.

### Research data across worktrees

When the repository’s default branch is checked out in another worktree, the
Editor follows a declared set of that worktree’s research inputs: reviewed and
newspaper candidate files, place election notes/profiles, and both source/public
municipal-results datasets. Application code is integrated explicitly rather than
automatically copied. It checks every two seconds, refreshes the
companion site, and regenerates Editor records/references after a change.
`EDITOR_RESEARCH_SOURCE` can explicitly select a different source checkout.
Deleted or prunable default-branch worktrees are ignored: the Editor uses the
current checkout's research inputs instead. It rechecks the source every two
seconds, so removing a temporary worktree does not leave synchronization pointing
at a stale path. Local research changes still regenerate records and references;
an explicitly configured source remains authoritative and reports errors if missing.

The last synchronized hashes live in ignored `.workspace` state. All declared inputs are
checked before any is copied; independent local edits stop synchronization and
show a status message. A first-time mismatch requires a reviewed synchronization.
Editor code, manual overrides, and other research files are never copied by this
process. The synchronized data remains uncommitted until its owning research
workflow commits it. Run `node editor/research-sync-check.mjs` to check the guards.

The pinned Decap 3.17.3 browser bundle is adapted at serve time by `decap-layout.mjs` so native collection controls render inside the sticky collection card. The adapter checks each render boundary exactly once and fails explicitly if an upstream bundle changes. Review this adapter when upgrading Decap; do not reparent React-owned controls with DOM mutation observers.

`popover-script.mjs` serves the design-system package's dependency-free popover action as a classic browser script. Do not transpile the site's re-export wrapper for this route: an ESM `export` in a deferred classic script prevents evidence widgets from mounting. `node editor/widget-check.mjs` checks that the delivered bridge registers its browser global.
