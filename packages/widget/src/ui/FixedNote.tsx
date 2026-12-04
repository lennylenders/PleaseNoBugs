/**
 * "Your bug is fixed": a calm card in the kind's colour on top of the board,
 * for whoever reported it. Only a title and the version: the post itself is
 * one tap away. The whole card is the button; it goes away once seen, so it
 * has no close.
 *
 * With more than one, the newest lies on top and the others peek out from
 * under it, and the tap goes to Updates, where they are all explained.
 */
import type { Translate } from '../i18n.js';
import { bareVersion, type FixedNote as Note } from '../fixed.js';
import * as Icon from './icons.js';

export function FixedNote({ note, t, onOpen }: { note: Note; t: Translate; onOpen: () => void }) {
  const { kind, newest, posts } = note;
  const more = posts.length - 1;
  const title = t(kind === 'idea' ? 'news.idea' : 'news.bug');
  const version = newest.fix?.version ? t('news.version', { version: bareVersion(newest.fix.version) }) : '';
  const moreText = more > 0 ? t('news.more', { n: more }) : '';
  const go = t(more > 0 ? 'news.toUpdates' : 'news.toPost');
  return (
    <div class={`fixed fixed--${kind}${more ? ` fixed--under${Math.min(more, 2)}` : ''}`} role="status">
      {/* The ones under the newest, one edge each, two at most: the lowest first, so it lies under. */}
      {more > 1 && <span class="fixed__peek fixed__peek--2" aria-hidden="true" />}
      {more > 0 && <span class="fixed__peek" aria-hidden="true" />}
      <button type="button" class="fixed__card" onClick={onOpen}>
        <span class="fixed__glow" aria-hidden="true" />
        <span class="fixed__check" aria-hidden="true">
          {kind === 'idea' ? <Icon.Idea size={20} /> : <Icon.Done size={22} />}
        </span>
        <span class="fixed__text">
          <strong class="fixed__title">{title}</strong>
          {(version || moreText) && (
            <span class="fixed__meta">
              {version && <span class="fixed__version">{version}</span>}
              {moreText && <span class="fixed__more">{moreText}</span>}
            </span>
          )}
          {/* What the tap does, for a screen reader: the chevron says it to the eye. */}
          <span class="fixed__go">{go}</span>
        </span>
        <span class="fixed__open" aria-hidden="true">
          <Icon.Forward size={18} />
        </span>
      </button>
    </div>
  );
}
