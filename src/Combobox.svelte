<script lang="ts">
  import { Combobox as SharedCombobox } from '@electionsutah/design-system';
  import { rankByTitle } from './lib/search';
  export let id: string;
  export let label: string;
  export let value = '';
  export let valueLabel = '';
  export let options: { value: string; label: string; description?: string; searchText?: string }[] = [];
  /** Prefer visible option labels over matches found only in supporting metadata. */
  export let rankLabelMatches = false;
  export let placeholder = 'Type to search…';
  export let clearable = true;
  export let itemLabel = 'district';
  export let itemsLabel = 'districts';
  export let hint = 'Type a district number or candidate name.';
  export let emptyMessage = 'No matching districts in this view. Try another number or name.';
  export let onSelect: (value: string) => void;
</script>
<SharedCombobox {id} {label} {value} {valueLabel} {options} {rankLabelMatches}
  {placeholder} {clearable} {itemLabel} {itemsLabel} {hint} {emptyMessage} {onSelect}
  rankOptions={(items, query) => rankByTitle(items, query.split(/\s+/).filter(Boolean), option => option.label.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim())} />
