/**
 * Your settings in the Nimiq Pay style (`theme="nimiq-pay"`), behind your
 * identicon in the bar. From the owner's Figma design ("📱 Widget · Nimiq
 * Pay", Flow 6: 6.1 Settings, 6.2 Log out?, 6.3 Settings in Nimiq Pay).
 *
 * The same settings as Settings.tsx, by the same rules: you on top, as
 * others see you; the name, which saves itself (`useAutoName`); posting
 * anonymously; and Log out where the widget signed in itself. Inside Nimiq
 * Pay the wallet is the app's, so instead of Log out one quiet line says
 * which wallet you use.
 */
import { NAME_MAX, type Me } from '@pleasenobugs/core';
import type { Translate } from '../i18n.js';
import { Face } from './Face.js';
import { AnonFace, PayHeader } from './Pay.js';
import { useAutoName } from './Settings.js';
import { Sheet } from './Sheets.js';
import * as N from './nimiq-icons.js';

export function PaySettings({
  t,
  me,
  faceUrl,
  names,
  anon,
  canLogOut,
  onAnon,
  onName,
  onLogOut,
  onBack,
  onClose,
}: {
  t: Translate;
  me: Me;
  faceUrl?: (code: string) => string;
  /** Whether this board lets anybody show a name. Without it every post is anonymous. */
  names: boolean;
  anon: boolean;
  canLogOut: boolean;
  onAnon: (anon: boolean) => void;
  /** Resolves whether the name was saved. */
  onName: (name: string) => Promise<boolean>;
  onLogOut: () => void;
  onBack: () => void;
  onClose?: () => void;
}) {
  const { name, type, saved, save, savedName } = useAutoName(me, onName);
  const hidden = anon || !names;
  const src = me.face && faceUrl ? faceUrl(me.face) || undefined : undefined;
  // A name typed and not saved yet is saved on the way out, whichever way.
  const leave = (then: () => void) => void save().then(then);

  return (
    <>
      <PayHeader
        title={t('settings.title')}
        sub={t('pay.settingsSub')}
        t={t}
        onBack={() => leave(onBack)}
        onClose={onClose ? () => leave(onClose) : undefined}
      />
      <div class="scroll pay-settings">
        <div class="pay-settings__who">
          {hidden ? <AnonFace size={64} /> : <Face code={me.face} src={src} size={64} />}
          <strong class="pay-settings__name">{hidden ? t('board.anon') : savedName || me.short || ''}</strong>
          {!hidden && savedName && me.short && <span class="pay-settings__address">{me.short}</span>}
          {!names && <span class="pay-settings__off">{t('settings.namesOff')}</span>}
        </div>

        {names && (
          <>
            <label class={`pay-form__field${anon ? ' pay-form__field--off' : ''}`}>
              <span class="pay-settings__label">
                <span class="pay-filter__label">{t('settings.name')}</span>
                {saved && (
                  <span class="pay-settings__saved" role="status">
                    <N.Check size={14} />
                    {t('settings.saved')}
                  </span>
                )}
              </span>
              <input
                class="pay-input"
                value={name}
                maxLength={NAME_MAX}
                disabled={anon}
                placeholder={t('board.namePlaceholder')}
                onInput={(e) => type((e.target as HTMLInputElement).value)}
                onBlur={() => void save()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void save();
                }}
              />
            </label>
            <div class="pay-setting">
              <span class="pay-setting__text" id="pnb-pay-set-anon">
                <strong>{t('settings.anon')}</strong>
                <span>{t('pay.anonNote')}</span>
              </span>
              <button
                type="button"
                role="switch"
                class="switch"
                aria-checked={anon}
                aria-labelledby="pnb-pay-set-anon"
                onClick={() => onAnon(!anon)}
              />
            </div>
          </>
        )}

        {canLogOut ? (
          <button type="button" class="pay-setting pay-setting--button" onClick={onLogOut}>
            <span class="pay-setting__icon">
              <N.LogOut size={20} />
            </span>
            <span class="pay-setting__text">
              <strong>{t('settings.logOut')}</strong>
              <span>{t('pay.logOutNote')}</span>
            </span>
            <N.ChevronRight size={20} />
          </button>
        ) : (
          <p class="pay-settings__wallet">{t('pay.inNimiqPay')}</p>
        )}
      </div>
    </>
  );
}

/** Log out?, as a Nimiq Pay modal: one red button, and Stay signed in in words. */
export function PayLogOutSheet({ t, onConfirm, onClose }: { t: Translate; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet label={t('settings.logOutTitle')} onClose={onClose} pay>
      <PayHeader title={t('settings.logOutTitle')} sub={t('pay.logOutSub')} t={t} onClose={onClose} />
      <div class="pay-actions">
        <button type="button" class="pay-button pay-button--big pay-button--danger" onClick={onConfirm}>
          {t('settings.logOut')}
        </button>
        <button type="button" class="pay-button--text" onClick={onClose}>
          {t('pay.staySignedIn')}
        </button>
      </div>
    </Sheet>
  );
}
