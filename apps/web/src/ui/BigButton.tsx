import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  children: ReactNode;
}

export function BigButton({ icon, variant = 'primary', children, className = '', ...rest }: Props) {
  return (
    <button type="button" className={`big-button ${variant} ${className}`} {...rest}>
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}
