<script lang="ts">
  import { EvidencePopover } from '@electionsutah/design-system';
  import type { Contest } from './lib/results';
  import { Icon } from '@electionsutah/design-system';
  export let contest: Contest;
  export let context: string;
  $: evidence = contest.certification ?? contest.outcomeEvidence;
  $: popoverId = `result-certification-${context}-${contest.id}`;
</script>

{#if evidence}
  <div class="result-certification">
    <button class="place-election-toggle" popovertarget={popoverId} aria-label={`Certification evidence for ${contest.name}`}><Icon name="info" /><span>{contest.certification ? 'Certified vote totals' : 'Published winner'}</span></button>
    <EvidencePopover id={popoverId} title="Certification evidence" closeLabel="Close certification evidence">
      <p>{evidence.scope}</p>
      <p>Document certified {evidence.certifiedOn}. Page {evidence.sourcePage}.</p>
      {#if !contest.certification}<p>Vote totals retain the API publication’s official or unofficial status.</p>{/if}
      <a href={`${evidence.source}#page=${evidence.sourcePage}`} target="_blank" rel="noreferrer">Certified canvass <Icon name="arrow_outward" /><span class="sr-only"> (opens in new tab)</span></a>
      <p><a href={contest.source} target="_blank" rel="noreferrer">Original results publication <Icon name="arrow_outward" /><span class="sr-only"> (opens in new tab)</span></a></p>
    </EvidencePopover>
  </div>
{/if}

<style>
  .result-certification{margin-top:var(--space-3);font-size:var(--text-xs)}
  .place-election-toggle{display:inline-flex;align-items:center;gap:var(--space-2);padding:0}
</style>
