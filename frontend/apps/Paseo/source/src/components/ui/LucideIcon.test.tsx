import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LucideIcon } from './LucideIcon';

describe('Paseo shared Lucide adapter', () => {
  it('renders the canonical shared SVG geometry with consistent defaults', () => {
    const { container } = render(<LucideIcon name="search" size={18} />);
    const svg = container.querySelector('svg');

    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('data-lucide', 'search');
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('width', '18');
    expect(svg).toHaveAttribute('height', '18');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg?.querySelector('path')).not.toBeNull();
  });

  it('resolves shared semantic aliases and supports accessible labels', () => {
    const { container } = render(<LucideIcon name="close" label="Close dialog" size={16} />);
    const svg = container.querySelector('svg');

    expect(svg).toHaveAttribute('data-lucide', 'x');
    expect(svg).toHaveAttribute('role', 'img');
    expect(svg).toHaveAttribute('aria-label', 'Close dialog');
    expect(svg).not.toHaveAttribute('aria-hidden');
  });

  it('renders nothing for an unknown icon instead of emitting invalid markup', () => {
    const { container } = render(<LucideIcon name="not-a-lucide-icon" />);
    expect(container.querySelector('svg')).toBeNull();
  });
});
