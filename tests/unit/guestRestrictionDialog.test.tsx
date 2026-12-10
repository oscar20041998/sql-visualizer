import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { getT } from '@/lib/i18n';
import LockedFeatureNotice from '@/components/ui/LockedFeatureNotice';

const { pushMock, replaceMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}));

describe('guest restriction dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens a contextual, keyboard-dismissible dialog from a locked feature notice', () => {
    render(<LockedFeatureNotice t={getT('en')} featureName="AI SQL Explainer" />);

    fireEvent.click(screen.getByRole('button', { name: 'See access options' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AI SQL Explainer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create a free account' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue exploring' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('routes account actions to registration or sign-in and lets guests continue exploring', () => {
    const { rerender } = render(<LockedFeatureNotice t={getT('en')} featureName="AI Optimize" />);

    fireEvent.click(screen.getByRole('button', { name: 'See access options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create a free account' }));
    expect(pushMock).toHaveBeenLastCalledWith('/login?mode=register');

    rerender(<LockedFeatureNotice t={getT('en')} featureName="AI Optimize" />);
    fireEvent.click(screen.getByRole('button', { name: 'See access options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(pushMock).toHaveBeenLastCalledWith('/login');

    rerender(<LockedFeatureNotice t={getT('en')} featureName="AI Optimize" />);
    fireEvent.click(screen.getByRole('button', { name: 'See access options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue exploring' }));
    expect(replaceMock).toHaveBeenLastCalledWith('/query-input');
  });
});
