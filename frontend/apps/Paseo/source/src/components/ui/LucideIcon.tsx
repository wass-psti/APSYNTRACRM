import { createElement, type SVGProps } from 'react';
import { lucideNodes, lucideSemanticIconName } from '../../../../../../lucide-icons.js';

type LucideIconProps = {
  name: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
  label?: string;
};

export function LucideIcon({
  name,
  size = 18,
  strokeWidth = 1.8,
  className,
  label,
}: LucideIconProps) {
  const canonicalName = lucideSemanticIconName(name);
  const nodes = lucideNodes(name);

  if (!canonicalName || nodes.length === 0) return null;

  const children = nodes.map(([tag, attributes], index) =>
    createElement(tag, { ...attributes, key: index } as SVGProps<SVGElement>)
  );

  return (
    <svg
      className={['pdl-lucide-icon', className].filter(Boolean).join(' ')}
      data-lucide={canonicalName}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  );
}
