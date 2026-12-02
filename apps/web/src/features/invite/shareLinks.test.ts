import { describe, expect, it } from 'vitest';
import { buildInviteLink, gmailComposeUrl, whatsappUrl } from './shareLinks';

describe('shareLinks', () => {
  it('invite link carries the token in the fragment', () => {
    expect(buildInviteLink('https://fc.web.app', 'm1', 'TOKEN_abc-123')).toBe(
      'https://fc.web.app/join/m1#t=TOKEN_abc-123',
    );
  });

  it('whatsapp URL encodes Cyrillic and works with or without a phone', () => {
    expect(whatsappUrl('Привет, Аня!')).toBe(`https://wa.me/?text=${encodeURIComponent('Привет, Аня!')}`);
    expect(whatsappUrl('hi', '+972 (50) 123-4567')).toBe('https://wa.me/972501234567?text=hi');
  });

  it('gmail compose URL fills recipient, subject and body', () => {
    const url = new URL(gmailComposeUrl('a@b.com', 'Тема', 'Текст & ссылка'));
    expect(url.origin + url.pathname).toBe('https://mail.google.com/mail/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      view: 'cm',
      fs: '1',
      to: 'a@b.com',
      su: 'Тема',
      body: 'Текст & ссылка',
    });
  });
});
