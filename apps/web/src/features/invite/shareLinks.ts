/** The token travels in the URL fragment, which browsers never send to servers or logs. */
export const buildInviteLink = (origin: string, memberId: string, token: string) =>
  `${origin}/join/${memberId}#t=${token}`;

export const gmailComposeUrl = (to: string, subject: string, body: string) =>
  `https://mail.google.com/mail/?${new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body })}`;

export const whatsappUrl = (text: string, phone?: string) =>
  `https://wa.me/${phone ? phone.replace(/\D/g, '') : ''}?text=${encodeURIComponent(text)}`;
