import React from 'react';
import { useApp } from '../../context/AppContext';
import { LayoutDashboard, Building2, Briefcase, Settings, LogOut, X } from 'lucide-react';
import logoImg from '../../assets/logo.jpg';

export default function Sidebar() {
  const {
    activePage,
    navigateTo,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    metrics,
    currentUser,
    logout
  } = useApp();

  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      badge: null
    },
    {
      id: 'properties',
      label: 'Properties',
      icon: Building2,
      badge: metrics.totalApartments
    },
    {
      id: 'agencies',
      label: 'Agencies',
      icon: Briefcase,
      badge: metrics.activeAgencies
    }
  ];

  const userInitials = currentUser?.initials || 'AD';
  const userName = currentUser?.name || 'System Administrator';
  const userEmail = currentUser?.email || 'admin@beeproperty.com';
  const userRole = currentUser?.role || 'Super Admin';
  const roleBadge = userRole.toLowerCase().includes('admin') ? 'ADMIN' : userRole.toUpperCase();

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className={`sidebar-backdrop ${isMobileSidebarOpen ? 'open' : ''}`}
        onClick={() => setIsMobileSidebarOpen(false)}
      />

      <aside className={`sidebar sidebar-blue-theme ${isMobileSidebarOpen ? 'open' : ''}`}>
        {/* Brand Header */}
        <div className="sidebar-header">
          <div
            className="sidebar-logo-icon"
            style={{
              background: '#FFFFFF',
              padding: '2px',
              border: '1px solid rgba(147, 197, 253, 0.45)',
              overflow: 'hidden'
            }}
          >
            <img
              src={logoImg}
              alt="Bee Property Logo"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                borderRadius: 'calc(var(--radius-md) - 2px)'
              }}
            />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="sidebar-brand-name">Bee Property</div>
            <div className="sidebar-brand-subtitle">Admin Portal</div>
          </div>
          {isMobileSidebarOpen && (
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm sidebar-mobile-close"
              onClick={() => setIsMobileSidebarOpen(false)}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav className="sidebar-nav">
          <div className="sidebar-section-label">
            Navigation
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;

            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  navigateTo(item.id);
                  if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
                }}
              >
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.3 : 2}
                  className="nav-item-icon"
                  style={{ flexShrink: 0 }}
                />
                <span className="nav-item-label" style={{ flex: 1, textAlign: 'left' }}>
                  {item.label}
                </span>
                {item.badge !== null ? (
                  <span className={`nav-item-badge ${isActive ? 'active' : ''}`}>
                    {item.badge}
                  </span>
                ) : isActive ? (
                  <span className="nav-item-dot" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Settings + Admin Profile + Logout */}
        <div className="sidebar-footer">
          <button
            type="button"
            className={`nav-item ${activePage === 'settings' ? 'active' : ''}`}
            onClick={() => {
              navigateTo('settings');
              if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
            }}
            style={{ width: '100%', margin: 0 }}
          >
            <Settings
              size={18}
              strokeWidth={activePage === 'settings' ? 2.3 : 2}
              className="nav-item-icon"
              style={{ flexShrink: 0 }}
            />
            <span className="nav-item-label" style={{ flex: 1, textAlign: 'left' }}>
              Settings
            </span>
            {activePage === 'settings' && <span className="nav-item-dot" aria-hidden="true" />}
          </button>

          {/* Profile Card */}
          <div className="sidebar-profile-card">
            <div className="sidebar-profile-avatar">
              {userInitials}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="sidebar-profile-name">{userName}</div>
              <div className="sidebar-profile-email" title={userEmail}>{userEmail}</div>
            </div>
            <span className="sidebar-profile-badge" title={userRole}>
              {roleBadge}
            </span>
          </div>

          {/* Logout Button */}
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={() => {
              if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
              logout();
            }}
          >
            <LogOut size={16} strokeWidth={2.2} style={{ flexShrink: 0 }} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
