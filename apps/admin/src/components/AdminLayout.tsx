'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/auth-store';
import {
  AdminNotification,
  NotificationCategory,
  useNotificationStore,
} from '@/lib/notifications-store';
import { SOUND_TONE_LABELS, SoundTone } from '@/lib/sound';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Users,
  Bike,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronRight,
  Flame,
  Bell,
  BellOff,
  Volume2,
  VolumeX,
  Check,
  CheckCheck,
  Trash2,
  RefreshCw,
  Package,
  ChefHat,
  AlertTriangle,
  FileSpreadsheet,
  Play,
  Sparkles,
} from 'lucide-react';

interface AdminLayoutProps {
  children: React.ReactNode;
}

function formatRelativeTime(isoDate: string): string {
  try {
    const diffSec = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
    if (Number.isNaN(diffSec) || diffSec < 45) return 'Justo ahora';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `Hace ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `Hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return `Hace ${days} d`;
  } catch {
    return 'Reciente';
  }
}

function getCategoryVisual(category: NotificationCategory) {
  switch (category) {
    case 'NEW_ORDER':
      return {
        icon: ChefHat,
        bg: 'bg-[#ffdf9e]',
        text: 'text-[#765800]',
      };
    case 'READY_DISPATCH':
      return {
        icon: Package,
        bg: 'bg-[#d4e3ff]',
        text: 'text-[#005dac]',
      };
    case 'IN_ROUTE':
      return {
        icon: Bike,
        bg: 'bg-emerald-100',
        text: 'text-emerald-800',
      };
    case 'DELIVERED':
      return {
        icon: Check,
        bg: 'bg-emerald-100',
        text: 'text-emerald-700',
      };
    case 'LOW_STOCK':
    case 'CANCELLED':
      return {
        icon: AlertTriangle,
        bg: 'bg-[#ffdad6]',
        text: 'text-[#b7131a]',
      };
    case 'SYSTEM':
    default:
      return {
        icon: FileSpreadsheet,
        bg: 'bg-[#d4e3ff]',
        text: 'text-[#005dac]',
      };
  }
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isInitialized, isLoading, initialize, logout } = useAuthStore();
  const {
    notifications,
    soundEnabled,
    volume,
    tone,
    isPlayingPreview,
    isSyncing,
    startRealtime,
    syncNow,
    setSoundEnabled,
    setVolume,
    setTone,
    playTestSound,
    triggerSampleNotification,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    clearAllNotifications,
  } = useNotificationStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [soundOpen, setSoundOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'ALL' | 'UNREAD'>('ALL');
  const [soundToast, setSoundToast] = useState<string | null>(null);

  const desktopActionsRef = useRef<HTMLDivElement>(null);
  const mobileActionsRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleNotifications =
    notifTab === 'UNREAD' ? notifications.filter((n) => !n.read) : notifications;

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (isInitialized && !isLoading && (!isAuthenticated || user?.role !== 'ADMIN')) {
      router.replace('/login');
    }
  }, [isInitialized, isLoading, isAuthenticated, user, router]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'ADMIN') {
      startRealtime();
    }
  }, [isAuthenticated, user, startRealtime]);

  // Cerrar menús emergentes al hacer clic fuera o presionar Escape
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inDesktop = desktopActionsRef.current?.contains(target);
      const inMobile = mobileActionsRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setNotifOpen(false);
        setSoundOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        setSoundOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const showQuickAudioFeedback = (msg: string) => {
    setSoundToast(msg);
    setTimeout(() => {
      setSoundToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Al tocar el icono de bocinita: emite el sonido de prueba inmediatamente y despliega el control de audio
  const handleSpeakerClick = () => {
    // Disparar primero la reproducción en el mismo ciclo síncrono del clic (requerido por macOS / Safari)
    const playback = playTestSound();
    setNotifOpen(false);
    setSoundOpen((prev) => !prev);

    void playback.then((played) => {
      if (played) {
        showQuickAudioFeedback(
          soundEnabled
            ? `Sonido reproducido: ${SOUND_TONE_LABELS[tone].label}`
            : 'Vista previa reproducida (alertas actualmente silenciadas)'
        );
      } else {
        showQuickAudioFeedback('Audio bloqueado por el navegador; revisa el permiso de sonido de la pestaña.');
      }
    });
  };

  const handleBellClick = () => {
    setSoundOpen(false);
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen) {
      void syncNow(true);
    }
  };

  const handleNotificationItemClick = (item: AdminNotification) => {
    markAsRead(item.id);
    setNotifOpen(false);
    if (item.href && item.href !== pathname) {
      router.push(item.href);
    }
  };

  const handleLogout = async () => {
    useNotificationStore.getState().stopRealtime();
    await logout();
    router.replace('/login');
  };

  if (!isInitialized || (!isAuthenticated && isLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fcf9f8] transition-opacity duration-200">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#005dac] flex items-center justify-center text-white shadow-md animate-pulse">
            <Flame className="w-6 h-6 text-[#ffc107]" />
          </div>
          <div className="text-center">
            <h2 className="text-sm font-bold text-[#1b1c1c]">BautistaGo</h2>
            <p className="text-[11px] text-[#717783] mt-0.5">Cargando sesión...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== 'ADMIN') {
    return null;
  }

  const navItems = [
    {
      name: 'Tablero Analítico',
      href: '/dashboard',
      icon: LayoutDashboard,
      badge: 'KPIs en Vivo',
    },
    {
      name: 'Repartos Activos',
      href: '/deliveries',
      icon: Bike,
      badge: 'En Ruta',
    },
    {
      name: 'Catálogo & Precios',
      href: '/catalog',
      icon: UtensilsCrossed,
      badge: 'Cazo Activo',
    },
    {
      name: 'Personal & Reparto',
      href: '/staff',
      icon: Users,
      badge: 'RBAC',
    },
  ];

  const renderSoundPopover = () => (
    <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-[#e5e2e1] p-4 z-50 animate-fade-in">
      <div className="flex items-center justify-between pb-3 border-b border-[#f0eded]">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              soundEnabled ? 'bg-[#d4e3ff] text-[#005dac]' : 'bg-[#ffdad6] text-[#b7131a]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-[#1b1c1c]">Sonido de Alertas</h3>
            <p className="text-[10px] text-[#717783]">
              {soundEnabled ? 'Activo para nuevas comandas' : 'Alertas sonoras en silencio'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          role="switch"
          aria-checked={soundEnabled}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
            soundEnabled ? 'bg-[#005dac]' : 'bg-[#c1c6d4]'
          }`}
          title={soundEnabled ? 'Silenciar alertas' : 'Activar alertas'}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
              soundEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Selector de volumen */}
      <div className="py-3 border-b border-[#f0eded]">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#414752] mb-1.5">
          <span>Volumen de notificación</span>
          <span className="text-[#005dac]">{Math.round(volume * 100)}%</span>
        </div>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={Math.round(volume * 100)}
          onChange={(e) => setVolume(Number(e.target.value) / 100)}
          className="w-full accent-[#005dac] cursor-pointer h-1.5 bg-[#f0eded] rounded-lg"
        />
      </div>

      {/* Selector de timbre */}
      <div className="py-3 space-y-1.5 border-b border-[#f0eded]">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#717783] mb-1">
          Tono de aviso
        </p>
        {(['chime', 'executive', 'urgent'] as SoundTone[]).map((toneKey) => {
          const isSelected = tone === toneKey;
          const info = SOUND_TONE_LABELS[toneKey];
          return (
            <button
              key={toneKey}
              type="button"
              onClick={() => setTone(toneKey)}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#d4e3ff]/50 border border-[#005dac]/40'
                  : 'hover:bg-[#f6f3f2] border border-transparent'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#1b1c1c]">{info.label}</p>
                <p className="text-[10px] text-[#717783]">{info.description}</p>
              </div>
              {isSelected && <Check className="w-4 h-4 text-[#005dac] flex-shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Botones de prueba */}
      <div className="pt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            void playTestSound().then((played) => {
              if (played) {
                showQuickAudioFeedback(`Probando: ${SOUND_TONE_LABELS[tone].label}`);
              }
            });
          }}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#005dac] hover:bg-[#1976d2] text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Probar sonido</span>
        </button>

        <button
          type="button"
          onClick={() => {
            void triggerSampleNotification().then(() => {
              showQuickAudioFeedback('Alerta de prueba enviada a la campanita');
            });
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#f6f3f2] hover:bg-[#e5e2e1] text-[#1b1c1c] text-xs font-bold transition-all cursor-pointer active:scale-95"
          title="Generar una notificación de prueba con sonido"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#005dac]" />
          <span>Simular aviso</span>
        </button>
      </div>
    </div>
  );

  const renderNotificationsPopover = () => (
    <div className="absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-2xl border border-[#e5e2e1] overflow-hidden z-50 animate-fade-in">
      {/* Encabezado */}
      <div className="p-4 border-b border-[#f0eded] bg-[#fcf9f8]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#1b1c1c]">Notificaciones</h3>
            {unreadCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-[#ffdad6] text-[#b7131a] text-[10px] font-extrabold">
                {unreadCount} {unreadCount === 1 ? 'nueva' : 'nuevas'}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                Al día
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void syncNow(false)}
              className="p-1.5 rounded-lg text-[#717783] hover:text-[#005dac] hover:bg-white transition-colors cursor-pointer"
              title="Sincronizar notificaciones"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-[#005dac]' : ''}`} />
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-[#005dac] hover:bg-white transition-colors cursor-pointer"
                title="Marcar todas como leídas"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Leer todas</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearAllNotifications}
                className="p-1.5 rounded-lg text-[#717783] hover:text-[#b7131a] hover:bg-white transition-colors cursor-pointer"
                title="Limpiar bandeja"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Pestañas */}
        <div className="flex items-center gap-1.5 mt-3 bg-[#f0eded] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setNotifTab('ALL')}
            className={`flex-1 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              notifTab === 'ALL'
                ? 'bg-white text-[#1b1c1c] shadow-xs'
                : 'text-[#717783] hover:text-[#1b1c1c]'
            }`}
          >
            Todas ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setNotifTab('UNREAD')}
            className={`flex-1 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              notifTab === 'UNREAD'
                ? 'bg-white text-[#005dac] shadow-xs'
                : 'text-[#717783] hover:text-[#1b1c1c]'
            }`}
          >
            Nuevas ({unreadCount})
          </button>
        </div>
      </div>

      {/* Lista o Estado Vacío */}
      <div className="max-h-80 overflow-y-auto divide-y divide-[#f0eded]">
        {visibleNotifications.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#f6f3f2] text-[#717783] flex items-center justify-center mx-auto mb-3">
              <BellOff className="w-5 h-5" />
            </div>
            <p className="text-xs font-extrabold text-[#1b1c1c]">
              No hay ninguna notificación nueva
            </p>
            <p className="text-[11px] text-[#717783] mt-1 leading-relaxed max-w-xs mx-auto">
              {notifTab === 'UNREAD' && notifications.length > 0
                ? 'Ya revisaste todos los avisos recientes. Cambia a «Todas» para ver el historial.'
                : 'Te avisaremos aquí cuando ingresen comandas al cazo, repartos en ruta o alertas de stock.'}
            </p>
          </div>
        ) : (
          visibleNotifications.map((item) => {
            const visual = getCategoryVisual(item.category);
            const ItemIcon = visual.icon;
            return (
              <div
                key={item.id}
                onClick={() => handleNotificationItemClick(item)}
                className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                  item.read ? 'bg-white hover:bg-[#f6f3f2]/70' : 'bg-[#d4e3ff]/20 hover:bg-[#d4e3ff]/35'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl ${visual.bg} ${visual.text} flex items-center justify-center flex-shrink-0 mt-0.5`}
                >
                  <ItemIcon className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-xs leading-snug ${
                        item.read ? 'font-semibold text-[#414752]' : 'font-extrabold text-[#1b1c1c]'
                      }`}
                    >
                      {item.title}
                    </p>
                    <span className="text-[10px] text-[#717783] whitespace-nowrap flex-shrink-0">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#717783] mt-0.5 leading-snug">{item.message}</p>
                </div>

                <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
                  {!item.read && (
                    <span
                      className="w-2 h-2 rounded-full bg-[#005dac]"
                      title="Sin leer"
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissNotification(item.id);
                    }}
                    className="p-1 rounded-md text-[#717783] hover:text-[#b7131a] hover:bg-[#ffdad6]/40 transition-colors cursor-pointer"
                    title="Descartar notificación"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pie del panel */}
      <div className="px-4 py-2.5 bg-[#f6f3f2] border-t border-[#e5e2e1] flex items-center justify-between text-[11px]">
        <span className="text-[#717783] flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
          Monitoreo operativo activo
        </span>
        <Link
          href="/deliveries"
          onClick={() => setNotifOpen(false)}
          className="font-bold text-[#005dac] hover:underline"
        >
          Ver comandas →
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#fcf9f8] text-[#1b1c1c] font-sans antialiased">
      {/* Feedback flotante de prueba de sonido */}
      {soundToast && (
        <div className="fixed top-20 right-6 z-50 bg-[#1b1c1c] text-white px-3.5 py-2 rounded-xl shadow-xl border border-[#414752] flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <Volume2 className="w-4 h-4 text-[#ffc107] animate-pulse" />
          <span>{soundToast}</span>
        </div>
      )}
      {/* SIDEBAR DESKTOP */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 bg-[#f6f3f2] border-r border-[#e5e2e1] fixed inset-y-0 z-50 justify-between shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div className="flex flex-col flex-1 min-h-0">
          {/* Header Profile / Brand */}
          <div className="px-6 pt-6 pb-5 border-b border-[#e5e2e1]/80">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#005dac] flex items-center justify-center text-white shadow-md shadow-[#005dac]/25 flex-shrink-0">
                <Flame className="w-6 h-6 text-[#ffc107]" />
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-lg tracking-tight text-[#1b1c1c]">
                    Bautista<span className="text-[#005dac]">Go</span>
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-3 text-[11px] text-[#414752] flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Matriz Centro • San Miguel de Allende</span>
            </div>
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
            <div className="px-3 pb-2 text-[10px] font-extrabold tracking-wider text-[#717783] uppercase">
              Operación y Reportes
            </div>

            {navItems.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl font-medium text-xs transition-all ${
                    isActive
                      ? 'bg-[#005dac] text-white shadow-md shadow-[#005dac]/25 font-bold'
                      : 'text-[#414752] hover:bg-white hover:text-[#1b1c1c]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#717783]'}`} />
                    <span>{item.name}</span>
                  </div>
                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[#e5e2e1] text-[#414752]'
                    }`}
                  >
                    {item.badge}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User Card & Logout bottom */}
        <div className="p-4 border-t border-[#e5e2e1] bg-white">
          <div className="flex items-center justify-between p-2 rounded-xl bg-[#f6f3f2] mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#d4e3ff] text-[#001c3a] font-bold flex items-center justify-center text-xs flex-shrink-0">
                {user?.name?.charAt(0).toUpperCase() || 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1b1c1c] truncate">{user?.name}</p>
                <p className="text-[10px] text-[#717783] truncate">{user?.email}</p>
              </div>
            </div>
            <ShieldCheck className="w-4 h-4 text-[#005dac] flex-shrink-0" />
          </div>

          <button
            onClick={handleLogout}
            type="button"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-[#b7131a] hover:bg-[#ffdad6]/40 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* TOP DESKTOP HEADER BAR */}
      <header className="hidden lg:flex fixed top-0 right-0 left-72 h-16 bg-white border-b border-[#e5e2e1] z-40 px-8 items-center justify-between shadow-xs">
        <div className="flex items-center gap-2 text-xs text-[#717783]">
          <span className="font-bold text-[#1b1c1c]">Panel de Control</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span>
            Sesión Activa • Administrador
          </span>
        </div>

        <div className="flex items-center gap-3" ref={desktopActionsRef}>
          <div className="relative">
            <button
              type="button"
              onClick={handleSpeakerClick}
              className={`p-2 rounded-lg transition-all cursor-pointer relative ${
                isPlayingPreview
                  ? 'bg-[#d4e3ff] text-[#005dac] ring-2 ring-[#005dac]/30 scale-105'
                  : soundOpen
                  ? 'bg-[#f6f3f2] text-[#005dac]'
                  : soundEnabled
                  ? 'text-[#717783] hover:text-[#005dac] hover:bg-[#f6f3f2]'
                  : 'text-[#b7131a] bg-[#ffdad6]/40 hover:bg-[#ffdad6]/70'
              }`}
              title={
                soundEnabled
                  ? 'Tocar para probar sonido y configurar alertas'
                  : 'Alertas silenciadas (tocar para probar o activar)'
              }
              aria-label="Control y prueba de sonido"
            >
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              {soundEnabled && (
                <span className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 ring-1 ring-white"></span>
              )}
            </button>
            {soundOpen && renderSoundPopover()}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={handleBellClick}
              className={`p-2 rounded-lg transition-colors cursor-pointer relative ${
                notifOpen
                  ? 'bg-[#f6f3f2] text-[#005dac]'
                  : 'text-[#717783] hover:text-[#005dac] hover:bg-[#f6f3f2]'
              }`}
              title={
                unreadCount > 0
                  ? `${unreadCount} notificaciones nuevas`
                  : 'Sin notificaciones nuevas'
              }
              aria-label="Abrir notificaciones"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#b7131a] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {notifOpen && renderNotificationsPopover()}
          </div>

          <div className="h-6 w-px bg-[#e5e2e1] mx-1"></div>

          <div className="flex items-center gap-2.5 pl-1">
            <div className="w-8 h-8 rounded-lg bg-[#005dac] flex items-center justify-center text-white shadow-xs flex-shrink-0">
              <Flame className="w-4 h-4 text-[#ffc107]" />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs font-extrabold text-[#1b1c1c] leading-tight">
                Bautista<span className="text-[#005dac]">Go</span>
              </span>
              <span className="text-[10px] text-[#717783]">{user?.name || 'Administrador'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* MOBILE HEADER & DRAWER */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-40 bg-white border-b border-[#e5e2e1] px-4 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#005dac] flex items-center justify-center text-white">
            <Flame className="w-5 h-5 text-[#ffc107]" />
          </div>
          <div>
            <span className="font-extrabold text-base tracking-tight text-[#1b1c1c]">
              Bautista<span className="text-[#005dac]">Go</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 relative" ref={mobileActionsRef}>
          <button
            type="button"
            onClick={handleSpeakerClick}
            className={`p-2 rounded-lg transition-colors ${
              soundEnabled ? 'text-[#414752] hover:bg-[#f6f3f2]' : 'text-[#b7131a] bg-[#ffdad6]/40'
            }`}
            aria-label="Probar y configurar sonido"
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={handleBellClick}
            className="p-2 rounded-lg text-[#414752] hover:bg-[#f6f3f2] relative"
            aria-label="Ver notificaciones"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#b7131a] text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-[#414752] hover:bg-[#f6f3f2]"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          {soundOpen && renderSoundPopover()}
          {notifOpen && renderNotificationsPopover()}
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-white h-full flex flex-col shadow-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#e5e2e1]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#005dac] flex items-center justify-center text-white">
                  <Flame className="w-5 h-5 text-[#ffc107]" />
                </div>
                <span className="font-extrabold text-base text-[#1b1c1c]">BautistaGo</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 rounded-lg text-[#717783] hover:bg-[#f6f3f2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 py-6 space-y-2">
              {navItems.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3.5 py-3 rounded-xl font-medium text-xs ${
                      isActive ? 'bg-[#005dac] text-white font-bold' : 'text-[#414752] hover:bg-[#f6f3f2]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.name}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 opacity-50" />
                  </Link>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-[#e5e2e1]">
              <div className="text-xs text-[#717783] mb-3">
                Conectado como <strong className="text-[#1b1c1c]">{user?.name}</strong>
              </div>
              <button
                onClick={handleLogout}
                type="button"
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-[#b7131a] bg-[#ffdad6]/40 rounded-xl"
              >
                <LogOut className="w-4 h-4" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col lg:pl-72 min-h-screen pt-14 lg:pt-16">
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          <div className="animate-fade-in w-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
