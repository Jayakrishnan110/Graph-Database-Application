import type { ReactNode } from 'react';
import { cn } from '@/lib/design';

/** Single source of truth for page gutters and maximum width. */
export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>{children}</div>;
}

export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Container className={cn('py-8', className)}>
      <div className="animate-fade-in">{children}</div>
    </Container>
  );
}
