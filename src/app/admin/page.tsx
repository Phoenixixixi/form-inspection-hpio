'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  Trash2,
  QrCode,
  ListPlus,
  Thermometer,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Wrench,
  Sparkles,
  ArrowLeft,
  X,
  History,
  Lock,
  LogOut,
  ShieldCheck,
  Sun,
  Sunset,
  Droplets,
  Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';
import PrintableQrSticker from '@/components/PrintableQrSticker';

interface Station {
  id: string;
  name: string;
  code: string;
  location: string;
  rooms: Room[];
}

interface Room {
  id: string;
  station_id: string;
  name: string;
  location?: string | null;
  items: Item[];
}

interface Item {
  id: string;
  name: string;
  is_active: boolean;
}

export default function AdminDashboard() {
  // Authentication state
  const [authStatus, setAuthStatus] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
  const [adminUser, setAdminUser] = useState<{ id: string; email: string; name: string; role_id: string | null } | null>(null);
  const [loginEmail, setLoginEmail] = useState('admin@kcic.online');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);

  const [stations, setStations] = useState<Station[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals & Panels
  const [activeQrModal, setActiveQrModal] = useState<{ station: Station; room: Room } | null>(null);
  const [activeItemModal, setActiveItemModal] = useState<Room | null>(null);
  const [newItemName, setNewItemName] = useState('');

  // Form New Room
  const [isAddingRoom, setIsAddingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomLocation, setNewRoomLocation] = useState('');
  const [newRoomItems, setNewRoomItems] = useState<string[]>([]);
  const [customItemInput, setCustomItemInput] = useState('');

  // History inspection
  const [inspectionLogs, setInspectionLogs] = useState<any[]>([]);

  useEffect(() => {
    checkAdminSession();
  }, []);

  const checkAdminSession = async () => {
    try {
      setAuthStatus('checking');
      const res = await fetch('/api/admin/auth');
      const data = await res.json();
      if (data.success && data.authenticated && data.user) {
        setAuthStatus('authenticated');
        setAdminUser(data.user);
        await fetchStations();
      } else {
        setAuthStatus('unauthenticated');
        setIsLoading(false);
      }
    } catch {
      setAuthStatus('unauthenticated');
      setIsLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const email = loginEmail.trim();
    const password = loginPassword;

    if (!email || !password) {
      setLoginError('Email dan password wajib diisi');
      return;
    }

    try {
      setIsSubmittingLogin(true);
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (data.success && data.user) {
        setAuthStatus('authenticated');
        setAdminUser(data.user);
        setLoginPassword('');
        showNotification('success', `Berhasil login sebagai ${data.user.email}`);
        await fetchStations();
      } else {
        setLoginError(data.error || 'Login gagal. Periksa kembali email dan password.');
      }
    } catch (err: any) {
      setLoginError(err.message || 'Terjadi kesalahan sistem saat login');
    } finally {
      setIsSubmittingLogin(false);
    }
  };

  const handleAdminLogout = async () => {
    try {
      await fetch('/api/admin/auth', { method: 'DELETE' });
      setAuthStatus('unauthenticated');
      setAdminUser(null);
      setLoginPassword('');
      showNotification('success', 'Berhasil keluar dari Admin Panel');
    } catch (err) {
      console.error('Logout error', err);
    }
  };

  const fetchStations = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/stations');
      const data = await res.json();
      if (data.success && data.stations.length > 0) {
        setStations(data.stations);
        if (!selectedStationId) {
          setSelectedStationId(data.stations[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load stations', err);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedStation = stations.find((s) => s.id === selectedStationId) || stations[0];

  useEffect(() => {
    if (selectedStation?.id) {
      fetchLogs(selectedStation.id);
    }
  }, [selectedStation?.id]);

  const fetchLogs = async (stationId: string) => {
    try {
      const res = await fetch(`/api/inspections/history?station_id=${stationId}`);
      const data = await res.json();
      if (data.success) {
        setInspectionLogs(data.inspections || []);
      }
    } catch (err) {
      console.error('Failed to fetch logs', err);
    }
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  // Seed default rooms for station
  const handleSeedStation = async () => {
    if (!selectedStation) return;
    try {
      const res = await fetch('/api/admin/seed-station', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ station_id: selectedStation.id }),
      });
      const data = await res.json();
      if (data.success) {
        showNotification('success', data.message);
        await fetchStations();
      } else {
        showNotification('error', data.error);
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal generate template');
    }
  };

  // Create new room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStation || !newRoomName.trim()) return;

    try {
      const res = await fetch('/api/admin/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          station_id: selectedStation.id,
          name: newRoomName.trim(),
          location: newRoomLocation.trim() || undefined,
          initial_items: newRoomItems,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showNotification('success', `Ruangan "${newRoomName}" berhasil ditambahkan!`);
        setNewRoomName('');
        setNewRoomLocation('');
        setNewRoomItems([]);
        setIsAddingRoom(false);
        await fetchStations();
      } else {
        showNotification('error', data.error);
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal membuat ruangan');
    }
  };

  // Delete room
  const handleDeleteRoom = async (roomId: string, roomName: string) => {
    if (!confirm(`Hapus ruangan "${roomName}" beserta semua item di dalamnya?`)) return;

    try {
      const res = await fetch(`/api/admin/rooms/${roomId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showNotification('success', 'Ruangan berhasil dihapus');
        await fetchStations();
      } else {
        showNotification('error', data.error);
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal menghapus ruangan');
    }
  };

  // Add item to active room
  const handleAddItemToRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItemModal || !newItemName.trim()) return;

    try {
      const res = await fetch('/api/admin/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room_id: activeItemModal.id,
          name: newItemName.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setNewItemName('');
        await fetchStations();
        // Update activeItemModal state
        setActiveItemModal((prev) =>
          prev ? { ...prev, items: [...prev.items, data.item] } : null
        );
        showNotification('success', 'Item berhasil ditambahkan');
      } else {
        showNotification('error', data.error);
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal menambah item');
    }
  };

  // Delete item from room
  const handleDeleteItem = async (itemId: string) => {
    try {
      const res = await fetch(`/api/admin/items/${itemId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        await fetchStations();
        setActiveItemModal((prev) =>
          prev ? { ...prev, items: prev.items.filter((i) => i.id !== itemId) } : null
        );
        showNotification('success', 'Item berhasil dihapus');
      } else {
        showNotification('error', data.error);
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal menghapus item');
    }
  };

  // 1. Loading Screen
  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center p-4">
        <div className="astryx-card p-6 max-w-sm w-full text-center space-y-3 animate-astryx-in">
          <div className="w-10 h-10 border-4 border-[#E4E6EB] border-t-[#0866FF] rounded-full animate-spin mx-auto" />
          <h2 className="font-bold text-sm text-[#1C1E21]">Memeriksa Akses Admin...</h2>
          <p className="text-xs text-[#65676B]">Memverifikasi otentikasi administrator stasiun HPIO</p>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated Screen (Login Form)
  if (authStatus === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex flex-col justify-between p-4 sm:p-6">
        <header className="max-w-md mx-auto w-full flex items-center justify-between py-2">
          <Link
            href="/"
            className="astryx-btn astryx-btn-secondary text-xs px-3 py-1.5 rounded-full gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Mode Teknisi</span>
          </Link>
          <span className="text-[10px] font-semibold bg-[#E7F3FF] text-[#0866FF] px-2.5 py-1 rounded-full">
            KCIC HPIO Secure
          </span>
        </header>

        <div className="max-w-md mx-auto w-full my-auto">
          <div className="astryx-card p-6 sm:p-8 space-y-5 animate-astryx-in">
            <div className="border-b border-[#E4E6EB] pb-4 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#0866FF] mx-auto flex items-center justify-center text-white shadow-sm">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full bg-[#E7F3FF] text-[#0866FF] text-[10px] font-semibold px-2.5 py-0.5">
                  Portal Administrator
                </span>
                <h1 className="text-xl font-bold text-[#1C1E21] mt-1.5">
                  Login Admin Panel
                </h1>
                <p className="text-xs text-[#65676B] mt-1">
                  Masuk menggunakan akun admin KCIC untuk konfigurasi ruangan & anti-cheat QR
                </p>
              </div>
            </div>

            {loginError && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-[#B91C1C] text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#E41E3F] shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1E21] mb-1.5">
                  Email Administrator
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@kcic.online"
                  className="astryx-input text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1E21] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="astryx-input text-xs pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#65676B] hover:text-[#1C1E21]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmittingLogin}
                  className="w-full astryx-btn astryx-btn-primary py-3 text-xs gap-2"
                >
                  {isSubmittingLogin ? (
                    <span>Memverifikasi Akun...</span>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Masuk ke Admin Panel</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            <div className="p-3 bg-[#F7F8FA] border border-dashed border-[#DADDE1] rounded-xl text-center space-y-1.5">
              <span className="text-[10px] text-[#65676B] font-medium block">
                Akun Terdaftar di Database KCIC:
              </span>
              <button
                type="button"
                onClick={() => {
                  setLoginEmail('admin@kcic.online');
                  setLoginPassword('Admin123');
                }}
                className="astryx-btn text-[11px] font-mono font-semibold text-[#0866FF] bg-white border border-[#E4E6EB] hover:border-[#0866FF] px-3 py-1 rounded-lg inline-flex items-center gap-1.5"
              >
                <span>admin@kcic.online</span>
                <span className="text-[#DADDE1]">|</span>
                <span>Admin123</span>
                <span className="text-[10px] bg-[#E7F3FF] text-[#0866FF] font-sans px-1.5 py-0.5 rounded">Isi Form</span>
              </button>
            </div>
          </div>
        </div>

        <footer className="max-w-md mx-auto w-full text-center py-2 text-[11px] text-[#65676B]">
          KCIC HPIO Inspection System • Secure Authentication
        </footer>
      </div>
    );
  }

  // 3. Authenticated Admin Dashboard
  return (
    <div className="min-h-screen bg-[#F0F2F5] pb-16 print:min-h-0 print:bg-white print:p-0 print:pb-0">
      {/* Top Navigation */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#E4E6EB] px-4 py-3 sticky top-0 z-30 no-print">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="astryx-btn astryx-btn-secondary p-2 rounded-xl shrink-0"
              title="Kembali ke Mode Teknisi"
            >
              <ArrowLeft className="w-4 h-4 text-[#1C1E21]" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="bg-[#0866FF] text-white font-bold text-[10px] px-2 py-0.5 rounded-md">
                  ADMIN
                </span>
                <h1 className="font-bold text-sm sm:text-base text-[#1C1E21]">
                  IT Room & QR Generator
                </h1>
              </div>
              <p className="text-[11px] text-[#65676B] hidden sm:block">
                Setup Ruangan, Checklist Item & Cetak Anti-Cheat QR
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {adminUser && (
              <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-[#F2F4F7] border border-[#E4E6EB] rounded-full text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E8E3E] shrink-0" />
                <span className="font-medium text-[#1C1E21]">{adminUser.email}</span>
                <span className="text-[10px] bg-[#E7F3FF] text-[#0866FF] font-semibold px-1.5 py-0.5 rounded-full">
                  {adminUser.role_id || 'Superadmin'}
                </span>
              </div>
            )}
            <Link
              href="/"
              className="astryx-btn bg-[#E7F3FF] hover:bg-[#D8EAFF] text-[#0866FF] text-xs py-2 px-3 rounded-xl gap-1.5"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mode Teknisi</span>
            </Link>
            <button
              onClick={handleAdminLogout}
              className="astryx-btn astryx-btn-secondary text-xs py-2 px-3 rounded-xl gap-1.5"
              title="Keluar dari Admin Panel"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Notification Toast */}
      {notification && (
        <div className="fixed top-16 right-4 left-4 sm:left-auto sm:w-96 z-50 no-print animate-astryx-toast">
          <div
            className={`rounded-xl p-3 flex items-center gap-2 font-semibold text-xs shadow-lg border ${
              notification.type === 'success'
                ? 'bg-[#E6F4EA] border-[#A8DAB5] text-[#137333]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#E41E3F] shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
        </div>
      )}

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 no-print">
        {/* Station Selector Bar */}
        <div className="astryx-card p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#65676B] mb-1.5">
                Stasiun Kerja Aktif
              </label>
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#0866FF] shrink-0" />
                <select
                  value={selectedStationId}
                  onChange={(e) => setSelectedStationId(e.target.value)}
                  className="astryx-input text-sm font-semibold py-2"
                >
                  {stations.map((st) => (
                    <option key={st.id} value={st.id}>
                      [{st.code}] {st.name} — {st.location || 'Stasiun'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedStation && (
              <div className="flex items-center gap-2 pt-2 sm:pt-0">
                <button
                  type="button"
                  onClick={handleSeedStation}
                  className="astryx-btn astryx-btn-secondary text-xs py-2.5 px-3.5 gap-1.5"
                  title="Generate otomatis template ruangan standar"
                >
                  <Sparkles className="w-4 h-4 text-[#0866FF]" />
                  <span>Generate Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingRoom(true)}
                  className="astryx-btn astryx-btn-primary text-xs py-2.5 px-4 gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Ruangan</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Modal / Form Tambah Ruangan */}
        {isAddingRoom && (
          <div className="brutal-card-lg p-5 bg-white relative border-4 border-black">
            <button
              onClick={() => setIsAddingRoom(false)}
              className="absolute top-4 right-4 p-1.5 border-2 border-black bg-black text-white hover:bg-red-600"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="border-b-2 border-black pb-3 mb-4">
              <span className="brutal-badge bg-red-600 text-white text-[10px] mb-1">
                FORM BARU
              </span>
              <h2 className="text-lg font-black uppercase text-black">
                Tambah Ruangan di Stasiun {selectedStation?.name}
              </h2>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label className="block text-xs font-black uppercase mb-1">
                  Nama Ruangan *
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Datacenter Server Room, Station Area, UPS Room"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className="brutal-input text-sm"
                  required
                />
                {/* Suggestions / Chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="text-[11px] font-bold text-gray-500 mr-1 self-center">
                    Template Nama:
                  </span>
                  {[
                    'Datacenter Server Room',
                    'UPS & Battery Room',
                    'Telecom & Transmission Room',
                    'Station Area',
                  ].map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setNewRoomName(tpl)}
                      className={`text-[11px] font-black px-2 py-0.5 border border-black ${
                        tpl === 'Station Area'
                          ? 'bg-yellow-300 text-black'
                          : 'bg-white hover:bg-red-100 text-black'
                      }`}
                    >
                      {tpl}
                    </button>
                  ))}
                </div>

                {/* Info jika Station Area */}
                {newRoomName.trim().toLowerCase() === 'station area' && (
                  <div className="mt-2.5 bg-yellow-200 border-2 border-black p-2 text-xs font-black flex items-center gap-2">
                    <span className="bg-black text-yellow-300 px-1 py-0.5 text-[10px]">
                      ATURAN KHUSUS
                    </span>
                    <span>
                      Nama ruangan ini adalah <b>Station Area</b>: Parameter Suhu & Kelembapan otomatis di-skip pada form teknisi!
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-black uppercase mb-1">
                  Lokasi / Lantai (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Lantai 2 Sayap Timur"
                  value={newRoomLocation}
                  onChange={(e) => setNewRoomLocation(e.target.value)}
                  className="brutal-input text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-black uppercase mb-1">
                  Checklist Item Perangkat (Wajib Diinspeksi)
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    placeholder="Contoh: Rack Server 01, Switch Core, AC Presisi"
                    value={customItemInput}
                    onChange={(e) => setCustomItemInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (customItemInput.trim()) {
                          setNewRoomItems([...newRoomItems, customItemInput.trim()]);
                          setCustomItemInput('');
                        }
                      }
                    }}
                    className="brutal-input text-xs py-2"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customItemInput.trim()) {
                        setNewRoomItems([...newRoomItems, customItemInput.trim()]);
                        setCustomItemInput('');
                      }
                    }}
                    className="brutal-btn brutal-btn-black text-xs py-2 px-3"
                  >
                    Tambah
                  </button>
                </div>

                {/* Items Tag list */}
                {newRoomItems.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 p-2 bg-gray-100 border-2 border-black">
                    {newRoomItems.map((itm, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 bg-white border border-black px-2 py-0.5 text-xs font-black"
                      >
                        {itm}
                        <button
                          type="button"
                          onClick={() =>
                            setNewRoomItems(newRoomItems.filter((_, i) => i !== idx))
                          }
                          className="text-red-600 hover:text-black font-black"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] font-bold text-gray-400 italic">
                    Belum ada item ditambahkan. Anda juga bisa menambahkannya nanti.
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="brutal-btn brutal-btn-primary text-xs py-2.5 px-4"
                >
                  Simpan Ruangan & Generate QR
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingRoom(false)}
                  className="brutal-btn brutal-btn-secondary text-xs py-2.5 px-4"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        )}

        {/* List of Rooms */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b-3 border-black pb-2">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 bg-red-600 border border-black inline-block"></span>
              <h2 className="font-black text-sm tracking-wide uppercase text-black">
                Daftar Ruangan di Stasiun {selectedStation?.name} ({selectedStation?.rooms?.length || 0})
              </h2>
            </div>
            <span className="text-xs font-bold text-gray-500">
              Kode: <b className="text-black">{selectedStation?.code}</b>
            </span>
          </div>

          {isLoading ? (
            <div className="brutal-card p-8 text-center text-sm font-black">
              Memuat data stasiun & ruangan...
            </div>
          ) : !selectedStation?.rooms || selectedStation.rooms.length === 0 ? (
            <div className="brutal-card p-8 text-center bg-white space-y-3">
              <Building2 className="w-12 h-12 text-gray-400 mx-auto" />
              <h3 className="font-black text-base uppercase text-black">
                Belum Ada Ruangan Terdaftar
              </h3>
              <p className="text-xs font-semibold text-gray-500 max-w-md mx-auto">
                Stasiun ini belum memiliki ruangan inspeksi. Klik tombol di bawah untuk membuat ruangan standar secara instan!
              </p>
              <button
                onClick={handleSeedStation}
                className="brutal-btn brutal-btn-primary text-xs py-2 px-4 inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>Generate Template Ruangan Otomatis</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedStation.rooms.map((room) => {
                const isStationArea = room.name.trim().toLowerCase() === 'station area';
                const hasClimate = !isStationArea;

                return (
                  <div
                    key={room.id}
                    className="astryx-card p-5 flex flex-col justify-between hover:shadow-md transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="bg-[#F2F4F7] text-[#1C1E21] font-semibold text-[11px] px-2.5 py-0.5 rounded-md">
                          {selectedStation.code}
                        </span>
                        {hasClimate ? (
                          <span className="bg-[#E6F4EA] text-[#1E8E3E] font-semibold text-[11px] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                            <Thermometer className="w-3 h-3" />
                            Climate + {room.items?.length || 0} Item
                          </span>
                        ) : (
                          <span className="bg-[#FEF3C7] text-[#B45309] font-semibold text-[11px] px-2.5 py-0.5 rounded-full">
                            Area Publik (Skip Suhu)
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-base text-[#1C1E21]">
                        {room.name}
                      </h3>
                      {room.location && (
                        <p className="text-xs text-[#65676B] mt-0.5">
                          {room.location}
                        </p>
                      )}

                      <div className="mt-3.5 pt-3 border-t border-[#E4E6EB]">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-semibold text-[#65676B]">
                            Checklist Perangkat ({room.items?.length || 0})
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveItemModal(room)}
                            className="text-[11px] font-semibold text-[#0866FF] hover:underline flex items-center gap-1"
                          >
                            <ListPlus className="w-3.5 h-3.5" />
                            <span>Kelola Item</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                          {room.items && room.items.length > 0 ? (
                            room.items.map((itm) => (
                              <span
                                key={itm.id}
                                className="text-[11px] font-medium bg-[#F7F8FA] border border-[#E4E6EB] rounded-md px-2 py-0.5 text-[#1C1E21]"
                              >
                                {itm.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-[#8A8D91] italic">
                              Belum ada item perangkat.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E4E6EB] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveQrModal({ station: selectedStation, room })
                        }
                        className="flex-1 astryx-btn bg-[#E7F3FF] hover:bg-[#D8EAFF] text-[#0866FF] text-xs py-2 gap-1.5"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Cetak Stiker QR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(room.id, room.name)}
                        className="astryx-btn astryx-btn-secondary p-2 text-[#65676B] hover:text-[#E41E3F]"
                        title="Hapus Ruangan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inspeksi Khusus Per Hari Ini */}
        <div className="astryx-card p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#E4E6EB] pb-3 mb-4 gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#E7F3FF] text-[#0866FF] flex items-center justify-center">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[#1C1E21]">
                  Inspeksi Hari Ini ({selectedStation?.name})
                </h3>
                <p className="text-[11px] text-[#65676B]">
                  Menampilkan laporan inspeksi yang masuk pada hari ini
                </p>
              </div>
            </div>
            <span className="bg-[#F2F4F7] text-[#1C1E21] font-semibold text-xs px-3 py-1 rounded-full self-start sm:self-auto">
              Total: {inspectionLogs.length} Ruangan
            </span>
          </div>

          {inspectionLogs.length === 0 ? (
            <div className="p-6 bg-[#F7F8FA] border border-dashed border-[#DADDE1] rounded-xl text-center text-xs text-[#65676B]">
              Belum ada data inspeksi yang masuk per hari ini untuk stasiun {selectedStation?.name}.
            </div>
          ) : (
            <div className="space-y-3">
              {inspectionLogs.map((log) => {
                const abnormalItems = (log.inspection_items || []).filter(
                  (i: any) => i.status === 'ABNORMAL'
                );
                const normalCount = (log.inspection_items || []).length - abnormalItems.length;

                return (
                  <div
                    key={log.id}
                    className="p-4 border border-[#E4E6EB] rounded-xl bg-white hover:bg-[#F7F8FA]/60 transition-colors space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-[#1C1E21]">
                          {log.room?.name || 'Area Stasiun'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309]">
                          {log.session === 'SIANG' ? (
                            <Sunset className="w-3 h-3" />
                          ) : (
                            <Sun className="w-3 h-3" />
                          )}
                          {log.session === 'SIANG' ? 'Siang' : 'Pagi'}
                        </span>
                        <span className="text-[11px] bg-[#F2F4F7] text-[#65676B] font-medium px-2 py-0.5 rounded-md">
                          Teknisi: {log.user_id}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#65676B]">
                        {new Date(log.inspected_at).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        WIB
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#E4E6EB]">
                      {log.temperature ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium bg-[#F7F8FA] border border-[#E4E6EB] text-[#1C1E21] px-2.5 py-0.5 rounded-full">
                          <Thermometer className="w-3 h-3 text-[#E41E3F]" />
                          {log.temperature}°C
                          <Droplets className="w-3 h-3 text-[#0866FF] ml-1" />
                          {log.humidity}%
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium bg-[#FEF3C7] text-[#B45309] px-2.5 py-0.5 rounded-full">
                          Station Area (Tanpa Suhu)
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#E6F4EA] text-[#1E8E3E] px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        {normalCount} Normal
                      </span>

                      {abnormalItems.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#E41E3F] text-white px-2.5 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" />
                          {abnormalItems.length} Abnormal
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(log.inspection_items || []).map((itm: any) => (
                        <span
                          key={itm.id}
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                            itm.status === 'ABNORMAL'
                              ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                              : 'bg-[#F7F8FA] border-[#E4E6EB] text-[#1C1E21]'
                          }`}
                        >
                          {itm.item?.name || 'Item'} • {itm.status}
                        </span>
                      ))}
                    </div>

                    {log.evidence_photo && (
                      <div className="pt-1 flex items-center gap-2.5">
                        <a
                          href={log.evidence_photo}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0866FF] bg-[#E7F3FF] px-2.5 py-1 rounded-lg hover:underline"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Lihat Foto Bukti Sesi</span>
                        </a>
                      </div>
                    )}

                    {log.notes && (
                      <div className="mt-2 bg-[#F7F8FA] border border-[#E4E6EB] rounded-xl p-2.5 text-xs">
                        <span className="font-semibold text-[11px] text-[#65676B] block mb-0.5">
                          Catatan Utama Kunjungan Stasiun:
                        </span>
                        <p className="text-[#1C1E21] whitespace-pre-wrap">
                          {log.notes}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Modal QR Code Sticker Preview */}
      {activeQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:z-auto print:bg-transparent print:p-0 print:block print:overflow-visible">
          <div className="relative w-full max-w-md my-auto print:w-auto print:max-w-none print:m-0">
            <button
              onClick={() => setActiveQrModal(null)}
              className="absolute -top-3 -right-3 z-10 p-2 bg-red-600 border-2 border-white text-white font-black hover:bg-black no-print"
            >
              <X className="w-5 h-5" />
            </button>
            <PrintableQrSticker
              station={activeQrModal.station}
              room={activeQrModal.room}
            />
          </div>
        </div>
      )}

      {/* Modal Manage Items */}
      {activeItemModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-lg brutal-card-lg bg-white p-5 border-4 border-black relative">
            <button
              onClick={() => setActiveItemModal(null)}
              className="absolute top-4 right-4 p-1.5 border-2 border-black bg-black text-white hover:bg-red-600"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="border-b-2 border-black pb-3 mb-4">
              <span className="brutal-badge bg-black text-white text-[10px] mb-1">
                CHECKLIST PERANGKAT
              </span>
              <h2 className="text-base font-black uppercase text-black">
                {activeItemModal.name}
              </h2>
              <p className="text-xs font-semibold text-gray-500">
                Tambah atau hapus daftar perangkat yang wajib dicek oleh teknisi.
              </p>
            </div>

            {/* Form add item */}
            <form onSubmit={handleAddItemToRoom} className="flex gap-2 mb-4">
              <input
                type="text"
                placeholder="Nama Perangkat (e.g. UPS String 1, AC Presisi)"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                className="brutal-input text-xs py-2 flex-1"
                required
              />
              <button
                type="submit"
                className="brutal-btn brutal-btn-primary text-xs py-2 px-4"
              >
                + Tambah
              </button>
            </form>

            {/* Items list */}
            <div className="max-h-60 overflow-y-auto divide-y-2 divide-black border-2 border-black p-2 bg-gray-50">
              {activeItemModal.items && activeItemModal.items.length > 0 ? (
                activeItemModal.items.map((itm) => (
                  <div
                    key={itm.id}
                    className="py-2 px-1 flex items-center justify-between text-xs font-black"
                  >
                    <span>{itm.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(itm.id)}
                      className="text-red-600 hover:text-black p-1 font-black"
                      title="Hapus"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-center py-4 text-xs font-bold text-gray-400 italic">
                  Belum ada item perangkat.
                </p>
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveItemModal(null)}
                className="brutal-btn brutal-btn-secondary text-xs py-2 px-4"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
