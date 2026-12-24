import type { ComponentPropsWithoutRef } from 'react';

type Props = ComponentPropsWithoutRef<'button'> & {
  variant?: 'default' | 'primary' | 'cancel';
  pressed?: boolean;
};

export function Button({ variant = 'default', pressed, className, ...props }: Props) {
  const classes = [variant === 'default' ? '' : variant, className].filter(Boolean).join(' ');
  return <button type="button" aria-pressed={pressed} className={classes || undefined} {...props} />;
}
