import { useEffect, useMemo, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { useTranslation } from 'react-i18next';
import { BigButton } from '../../ui/BigButton';
import { resizeAvatar } from './resizeAvatar';

/** Frame a new profile photo: drag to move, pinch or slide to zoom, inside a round frame. */
export function AvatarCropper({
  file,
  onDone,
  onCancel,
}: {
  file: File;
  onDone(dataUrl: string): void;
  onCancel(): void;
}) {
  const { t } = useTranslation();
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function done() {
    if (!area) return;
    setBusy(true);
    try {
      onDone(await resizeAvatar(file, 256, area));
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="avatar-cropper">
      <div className="crop-area">
        <Cropper
          image={url}
          crop={crop}
          zoom={zoom}
          maxZoom={4}
          aspect={1}
          cropShape="round"
          showGrid={false}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_, px) => setArea(px)}
        />
      </div>
      <p className="hint">{t('members.cropHint')}</p>
      <label className="zoom-slider">
        <span aria-hidden="true">🔍</span>
        <input
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={zoom}
          aria-label={t('members.zoom')}
          onChange={(e) => setZoom(Number(e.target.value))}
        />
      </label>
      {failed && <span className="field-error">{t('common.error')}</span>}
      <div className="button-row">
        <BigButton icon="✅" disabled={!area || busy} onClick={() => void done()}>
          {t('members.usePhoto')}
        </BigButton>
        <BigButton variant="secondary" onClick={onCancel}>
          {t('common.cancel')}
        </BigButton>
      </div>
    </div>
  );
}
