import React from 'react';
import { useApp } from '../context/AppContext';
import { Avatar } from './Avatar';

interface ShellHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
}

export function ShellHeader({ title, subtitle, badge }: ShellHeaderProps) {
  const { profile } = useApp();

  return (
    <header className="shell-header">
      <div className="shell-header__left">
        {profile && (
          <Avatar name={profile.displayName} seed={profile.id} size="header" ring />
        )}
        <div className="shell-header__titles">
          <div className="shell-header__title-row">
            <h1 className="shell-header__title">{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="shell-header__subtitle">{subtitle}</p>}
        </div>
      </div>

      <span className="shell-header__brand">lingo-call</span>
    </header>
  );
}
