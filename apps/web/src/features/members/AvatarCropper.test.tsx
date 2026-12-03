import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../i18n';

const AREA = { x: 10, y: 20, width: 300, height: 300 };
function FakeCropper({
  onCropComplete,
  cropShape,
}: {
  onCropComplete(a: unknown, px: unknown): void;
  cropShape: string;
}) {
  useEffect(() => onCropComplete({}, AREA), [onCropComplete]);
  return <div data-testid="cropper" data-shape={cropShape} />;
}
vi.mock('react-easy-crop', () => ({ default: FakeCropper }));
const resizeAvatar = vi.fn(async () => 'data:image/webp;base64,AAA');
vi.mock('./resizeAvatar', () => ({ resizeAvatar }));
const { AvatarCropper } = await import('./AvatarCropper');

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

describe('AvatarCropper', () => {
  it('a round frame like WhatsApp; "Use photo" crops to what was framed', async () => {
    const onDone = vi.fn();
    const file = new File(['x'], 'p.jpg');
    render(<AvatarCropper file={file} onDone={onDone} onCancel={() => {}} />);
    expect(screen.getByTestId('cropper')).toHaveAttribute('data-shape', 'round');
    expect(screen.getByRole('slider', { name: /Приблизить/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Готово/ }));
    expect(resizeAvatar).toHaveBeenCalledWith(file, 256, AREA);
    expect(onDone).toHaveBeenCalledWith('data:image/webp;base64,AAA');
  });

  it('Cancel keeps the old photo', async () => {
    const onCancel = vi.fn();
    render(<AvatarCropper file={new File(['x'], 'p.jpg')} onDone={() => {}} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole('button', { name: /Отмена/ }));
    expect(onCancel).toHaveBeenCalled();
  });
});
