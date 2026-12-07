<script lang="ts">
  import { Avatar } from '@electionsutah/design-system';
  import { personImageFor } from './lib/entity-images';
  import { personAvatarColors } from './lib/person-avatar';

  export let personId: string | undefined;
  /** Size class from the surrounding layout: detail-avatar, card-avatar, mini-avatar, or none (search). */
  export let className = '';
  export let tag: 'span' | 'div' = 'span';

  $: colors = personAvatarColors(personId);
  $: photo = personId ? personImageFor(personId) : undefined;
</script>

<Avatar src={photo?.src} background={colors.background} foreground={colors.foreground} {className} {tag} />
