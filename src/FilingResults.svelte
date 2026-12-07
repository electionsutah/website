<script lang="ts">
  import ResultCertification from './ResultCertification.svelte';
  import { onMount } from 'svelte';
  import TimelineDate from './TimelineDate.svelte';
  import CountUp from './CountUp.svelte';
  import { Icon } from '@electionsutah/design-system';
  import { revealVoteBar } from './lib/vote-animation';
  const formatPercent = (value: number) => `${value.toFixed(2)}%`;
  import { identityKey, type Filing } from './lib/entities';
  import { resultsForFiling } from './lib/filing-results';
  import type { FilingResult } from './lib/candidacy-history';
  import { resultPerson, personHref } from './lib/result-people';
  import { resultPartyHref } from './lib/result-links';
  import { color, count, updated, resultStanding, resultSource, resultSourceIsOfficial, type Snapshot, type Contest } from './lib/results';

  export let filing: Filing;
  export let navigate: (href: string) => void;
  export let onresult: ((result: FilingResult) => void) | undefined = undefined;
  function openCandidate(event: MouseEvent, href: string) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  }
  let snapshot: Snapshot | null = null;
  let failed = false;
  let contest: Contest | undefined;
  $: countScaled = contest?.totalBasis === 'listed named-candidate votes';
  $: barMaximum = contest ? (countScaled ? Math.max(0, ...contest.options.filter(option => option.votesPublished !== false).map(option => option.votes)) : contest.total) : 0;
  onMount(() => {
    let active = true;
    resultsForFiling(filing).then(result => { if (active && result) { snapshot = result.snapshot; contest = result.contest; onresult?.(result); } })
      .catch(() => { if (active) failed = true; });
    return () => { active = false; };
  });

</script>

{#if contest && snapshot}
  <section class="filing-results" class:general-election={(contest.electionType ?? 'general') === 'general'} aria-label={`${filing.year} ${contest.electionType ?? "general"} election results for ${filing.officeName}`}>
    <div class="mini-heading"><div class="mini-title"><TimelineDate value={contest.electionDate || snapshot.electionDate || filing.electionDate} /><h4>{contest.electionType === 'presidential-primary' ? 'Presidential primary' : contest.electionType === 'primary' ? 'Primary election' : 'General election'} results</h4></div><div class="mini-actions"><a href={resultSource(contest)} target="_blank" rel="noreferrer">{resultSourceIsOfficial(contest, snapshot) ? 'Official' : 'Unofficial'} <Icon name="arrow_outward" /><span class="sr-only"> results source (opens in new tab)</span></a></div></div>
    <ResultCertification {contest} context={`filing-${filing.recordId}`} />
    {#if contest.county}<p class="mini-scope">{snapshot.counties.find(county => county.id === contest?.county)?.name ?? contest.county} report{#if contest.city}{' · '}{contest.city}{/if}</p>{/if}
    {#if countScaled}<p class="mini-scale">Bars compare published vote counts; the leading candidate sets the scale.</p>{/if}
    <ul>
      {#each contest.options as option}
        {@const candidate = resultPerson(option.name, contest)}
        {@const partyHref = resultPartyHref(option.party)}
        {@const matching = candidate?.id === filing.personId || identityKey(option.name.split(', ')[0]) === identityKey(filing.name)}
        {@const standing = resultStanding(contest, option)}
        <li class:matching-result={matching}>
          {#if standing}<span class="winner-marker" title={standing}><Icon name="check_circle" /><span class="sr-only">{standing}</span></span>{/if}
          <div class="result-row-content">
          <div class="mini-label" class:matching={matching}>
            <span>{#if candidate}<a href={personHref(candidate)} onclick={(event) => openCandidate(event, personHref(candidate))}>{option.name}</a>{:else}{option.name}{/if}{#if option.party}<span class="mini-party-separator">{' - '}</span><span class="mini-party">{#if partyHref}<a href={partyHref} onclick={(event) => openCandidate(event, partyHref)}>{option.party}</a>{:else}{option.party}{/if}</span>{/if}</span>
            <div class="mini-totals">
              <small>{option.votesPublished === false ? 'Votes not published' : `${count(option.votes)} votes`}</small>
              {#if contest.votesPublished !== false && contest.optionTotalsReconcile !== false && contest.totalBasis !== 'listed named-candidate votes'}<strong>{#if contest.total}<CountUp value={option.votes / contest.total * 100} format={formatPercent} />{:else}—{/if}</strong>{/if}
            </div>
          </div>
          {#if contest.votesPublished !== false && contest.optionTotalsReconcile !== false && option.votesPublished !== false}<div class="mini-track" aria-hidden="true" style:--share={`${barMaximum ? option.votes / barMaximum * 100 : 0}%`}><div class="mini-fill" use:revealVoteBar={`${contest.id}:${option.name}:${option.votes}:${barMaximum}`} style:width="var(--share)" style:background={color(option)}></div></div>{/if}
          </div>
        </li>
      {/each}
    </ul>
    {#if contest.votesPublished === false}<p>Vote totals are not fully published for this contest.</p>{:else if !contest.total}<p>No votes reported.</p>{/if}
    {#if contest.optionTotalsReconcile === false}<p>Published option totals differ from the contest total. Percentages are withheld.</p>{/if}
    {#if contest.totalBasis === 'listed named-candidate votes'}<p>Published named-candidate votes shown; unnamed write-ins and other contests are outside this import. Percentages are withheld.</p>{/if}
    {#if contest.totalBasis === 'first-round votes'}<p>Ranked-choice election: first-round votes shown.</p>{/if}
    {#if (contest.seats ?? 1) > 1}<p>Vote for {contest.seats}. Shares are of votes cast, not voters.</p>{/if}
    {#if contest.reporting?.asOf || contest.asOf || snapshot.asOf}<p class="mini-source"><span>Updated {updated(contest.reporting?.asOf || contest.asOf || snapshot.asOf)}</span></p>{/if}
  </section>
{:else if failed}
  <p class="mini-unavailable">Election results could not be loaded.</p>
{/if}

<style>
  .filing-results{min-width:0;padding-top:var(--space-5);border-top:1px solid var(--color-rule)}
  @media(min-width:900px){.filing-results{padding-top:0;padding-left:var(--space-6);border-top:0;border-left:1px solid var(--color-rule)}}
  .mini-heading{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
  .mini-title{display:flex;align-items:center;gap:var(--space-3);min-width:0;flex:1}
  .mini-title :global(.timeline-date){flex:none}
  h4{margin:0;font:700 var(--text-xs) var(--font-sans);letter-spacing:.08em;text-transform:uppercase}
  .mini-actions,small,p{font-size:var(--text-xs);color:var(--color-muted)}
  .mini-actions{display:flex;align-items:baseline;gap:var(--space-3)}
  .mini-label a,.mini-actions a{color:var(--color-blue);text-decoration:underline;text-underline-offset:3px}
  ul{list-style:none;padding:0;margin:var(--space-4) 0;display:grid;gap:var(--space-3)}
  .matching-result{background:var(--color-blue-tint);padding:var(--space-3);margin-inline:calc(-1 * var(--space-3))}
  .general-election .matching-result{background:var(--color-general-election-highlight)}
  li{display:grid;grid-template-columns:24px minmax(0,1fr);align-items:center;gap:var(--space-3)}
  .winner-marker{grid-column:1;grid-row:1;display:flex;align-items:center;color:var(--color-success)}
  .result-row-content{grid-column:2;grid-row:1;min-width:0}
  .mini-label{display:flex;align-items:baseline;justify-content:space-between;gap:var(--space-3);font-size:var(--text-sm)}
  .mini-label span{overflow-wrap:anywhere}
  .mini-label strong{min-width:65px;font-size:var(--text-xl);line-height:1.1;white-space:nowrap;font-variant-numeric:tabular-nums}
  .mini-totals{display:flex;flex-shrink:0;align-items:baseline;justify-content:flex-end;gap:var(--space-2);text-align:right;font-variant-numeric:tabular-nums}
  .mini-totals small{white-space:nowrap;font-weight:400}
  .mini-party{font-weight:400;color:var(--color-muted)}
  .mini-party-separator{font-weight:400;color:var(--color-muted);text-decoration:none}
  .mini-party a{color:inherit;font-weight:400}
  .mini-scope{margin:var(--space-2) 0;color:var(--color-muted);font-size:var(--text-xs)}
  .mini-label.matching,.mini-label.matching .mini-party,.mini-label.matching a{font-weight:700}
  .mini-track{height:12px;background:var(--color-rule);margin:var(--space-1-5) 0 3px}
  .mini-fill{height:100%;transform-origin:left center;transform:scaleX(var(--vote-progress,1))}
  .mini-source{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--space-2);line-height:1.5;margin-bottom:0}
  .mini-unavailable{font-size:var(--text-sm);color:var(--color-muted)}
</style>
