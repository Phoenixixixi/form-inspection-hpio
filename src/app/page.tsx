'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  Building2,
  UserCheck,
  Thermometer,
  Droplets,
  ArrowRight,
  ArrowLeft,
  Send,
  ClipboardCheck,
  Settings,
  Clock,
  Lock,
  Edit3,
  QrCode,
  Sun,
  Sunset,
  Upload,
  Image as ImageIcon,
  Trash2,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import QrCameraScanner from '@/components/QrCameraScanner';
import { QrInspectionPayload } from '@/lib/qr-security';
import { optimizeInspectionPhoto, formatBytes } from '@/lib/image-optimize';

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
}

interface Technician {
  id: string;
  name: string;
  user_id: string;
  specialization: string;
  station_id?: string | null;
}

interface CompletedRoomInspection {
  room_id: string;
  room_name: string;
  session: 'PAGI' | 'SIANG';
  has_climate: boolean;
  temperature?: number | null;
  humidity?: number | null;
  items: Array<{
    item_id: string;
    item_name: string;
    status: 'NORMAL' | 'ABNORMAL';
  }>;
}

interface SessionPhotoState {
  uploadedUrl: string;
  previewUrl: string;
  originalSize?: number;
  optimizedSize?: number;
}

export default function TechnicianApp() {
  const [stations, setStations] = useState<Station[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Step 1: Session state
  const [selectedTechnicianName, setSelectedTechnicianName] = useState('');
  const [selectedStationId, setSelectedStationId] = useState('');
  const [isSessionStarted, setIsSessionStarted] = useState(false);
  const [activeSession, setActiveSession] = useState<'PAGI' | 'SIANG'>('PAGI');

  useEffect(() => {
    if (new Date().getHours() >= 12) {
      setActiveSession('SIANG');
    }
  }, []);

  // Step 2: Inspection process state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [currentInspectingRoom, setCurrentInspectingRoom] = useState<Room | null>(null);

  // Step 3: Room Form State
  const [tempInput, setTempInput] = useState<string>('21.5');
  const [humInput, setHumInput] = useState<string>('55.0');
  const [itemStatuses, setItemStatuses] = useState<Record<string, 'NORMAL' | 'ABNORMAL'>>({});

  // Step 4: Station Aggregation State
  const [completedRooms, setCompletedRooms] = useState<CompletedRoomInspection[]>([]);
  const [pagiNotes, setPagiNotes] = useState<string>('');
  const [siangNotes, setSiangNotes] = useState<string>('');
  const [pagiPhoto, setPagiPhoto] = useState<SessionPhotoState | null>(null);
  const [siangPhoto, setSiangPhoto] = useState<SessionPhotoState | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [submittedSessions, setSubmittedSessions] = useState<{ PAGI: boolean; SIANG: boolean }>({
    PAGI: false,
    SIANG: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<any | null>(null);

  // Notification / Alert
  const [alertMessage, setAlertMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/stations');
      const data = await res.json();
      if (data.success) {
        setStations(data.stations || []);
        setTechnicians(data.technicians || []);
        if (data.stations.length > 0) {
          setSelectedStationId(data.stations[0].id);
        }
        if (data.technicians.length > 0) {
          setSelectedTechnicianName(data.technicians[0].name);
        }
      }
    } catch (err) {
      console.error('Failed to load initial data', err);
    } finally {
      setIsLoading(false);
    }
  };

  const currentStation = stations.find((s) => s.id === selectedStationId);

  const showAlert = (type: 'error' | 'success', text: string) => {
    setAlertMessage({ type, text });
    setTimeout(() => setAlertMessage(null), 4000);
  };

  const loadStationProgress = async (stationId: string) => {
    const todayKey = new Date().toISOString().split('T')[0];
    let localDrafts: CompletedRoomInspection[] = [];

    try {
      const raw = localStorage.getItem(`hpio_progress_${stationId}_${todayKey}`);
      if (raw) {
        localDrafts = JSON.parse(raw);
      }
    } catch {}

    try {
      const res = await fetch(`/api/inspections/history?station_id=${stationId}&today_only=true`);
      const data = await res.json();
      if (data.success && data.inspections) {
        const dbCompleted: CompletedRoomInspection[] = data.inspections
          .filter((insp: any) => insp.room_id)
          .map((insp: any) => ({
            room_id: insp.room_id,
            room_name: insp.room?.name || 'Ruangan',
            session: (insp.session as 'PAGI' | 'SIANG') || 'PAGI',
            has_climate: insp.temperature !== null,
            temperature: insp.temperature ? Number(insp.temperature) : null,
            humidity: insp.humidity ? Number(insp.humidity) : null,
            items: (insp.inspection_items || []).map((itm: any) => ({
              item_id: itm.item_id || '',
              item_name: itm.item?.name || 'Item',
              status: itm.status || 'NORMAL',
            })),
          }));

        const map = new Map<string, CompletedRoomInspection>();
        dbCompleted.forEach((item) => map.set(`${item.room_id}_${item.session}`, item));
        localDrafts.forEach((item) => map.set(`${item.room_id}_${item.session || 'PAGI'}`, item));

        const merged = Array.from(map.values());
        setCompletedRooms(merged);
        localStorage.setItem(`hpio_progress_${stationId}_${todayKey}`, JSON.stringify(merged));

        const hasPagi = data.inspections.some((i: any) => i.session === 'PAGI');
        const hasSiang = data.inspections.some((i: any) => i.session === 'SIANG');
        setSubmittedSessions({ PAGI: hasPagi, SIANG: hasSiang });

        const existingPagiNote = data.inspections.find(
          (i: any) => i.session === 'PAGI' && i.notes && i.notes.trim().length > 0
        )?.notes;
        if (existingPagiNote) setPagiNotes(existingPagiNote);

        const existingSiangNote = data.inspections.find(
          (i: any) => i.session === 'SIANG' && i.notes && i.notes.trim().length > 0
        )?.notes;
        if (existingSiangNote) setSiangNotes(existingSiangNote);

        const existingPagiPhoto = data.inspections.find(
          (i: any) => i.session === 'PAGI' && i.evidence_photo
        )?.evidence_photo;
        if (existingPagiPhoto) {
          setPagiPhoto({ uploadedUrl: existingPagiPhoto, previewUrl: existingPagiPhoto });
        }

        const existingSiangPhoto = data.inspections.find(
          (i: any) => i.session === 'SIANG' && i.evidence_photo
        )?.evidence_photo;
        if (existingSiangPhoto) {
          setSiangPhoto({ uploadedUrl: existingSiangPhoto, previewUrl: existingSiangPhoto });
        }
        return;
      }
    } catch (err) {
      console.error('Failed to sync today inspection history', err);
    }

    if (localDrafts.length > 0) {
      setCompletedRooms(localDrafts);
    }
  };

  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTechnicianName.trim() || !selectedStationId) {
      showAlert('error', 'Pilih nama teknisi dan stasiun terlebih dahulu.');
      return;
    }
    await loadStationProgress(selectedStationId);
    setIsSessionStarted(true);
  };

  const handleQrScanned = (payload: QrInspectionPayload) => {
    setIsScannerOpen(false);
    if (!currentStation) return;

    const matchedRoom = currentStation.rooms.find((r) => r.id === payload.room_id);

    if (!matchedRoom) {
      showAlert(
        'error',
        `Ruangan "${payload.room_name}" tidak ditemukan di database stasiun ${currentStation.name}.`
      );
      return;
    }

    const isAlreadyCompleted = completedRooms.some(
      (cr) => cr.room_id === matchedRoom.id && cr.session === activeSession
    );
    if (isAlreadyCompleted) {
      showAlert(
        'error',
        `Ruangan "${matchedRoom.name}" sudah berstatus selesai untuk Sesi ${activeSession}. Silakan scan ruangan lain.`
      );
      return;
    }

    startInspectingRoom(matchedRoom);
  };

  const startInspectingRoom = (room: Room) => {
    const isAlreadyCompleted = completedRooms.some(
      (cr) => cr.room_id === room.id && cr.session === activeSession
    );
    if (isAlreadyCompleted) {
      showAlert(
        'error',
        `Ruangan "${room.name}" sudah berstatus selesai untuk Sesi ${activeSession}.`
      );
      return;
    }

    setCurrentInspectingRoom(room);

    const initialItemMap: Record<string, 'NORMAL' | 'ABNORMAL'> = {};
    (room.items || []).forEach((itm) => {
      initialItemMap[itm.id] = 'NORMAL';
    });
    setItemStatuses(initialItemMap);

    const isStationArea = room.name.trim().toLowerCase() === 'station area';
    if (!isStationArea) {
      setTempInput('21.5');
      setHumInput('55.0');
    } else {
      setTempInput('');
      setHumInput('');
    }
  };

  const toggleItemStatus = (itemId: string, status: 'NORMAL' | 'ABNORMAL') => {
    setItemStatuses((prev) => ({
      ...prev,
      [itemId]: status,
    }));
  };

  const handleSaveRoomInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentInspectingRoom) return;

    const isStationArea = currentInspectingRoom.name.trim().toLowerCase() === 'station area';
    const hasClimate = !isStationArea;

    let parsedTemp: number | null = null;
    let parsedHum: number | null = null;

    if (hasClimate) {
      parsedTemp = parseFloat(tempInput);
      parsedHum = parseFloat(humInput);

      if (isNaN(parsedTemp) || parsedTemp < 10 || parsedTemp > 45) {
        showAlert('error', 'Input suhu harus berupa desimal valid (misal 21.5 °C).');
        return;
      }
      if (isNaN(parsedHum) || parsedHum < 20 || parsedHum > 95) {
        showAlert('error', 'Input kelembapan harus berupa desimal valid (misal 55.0 %).');
        return;
      }
    }

    const itemsPayload = (currentInspectingRoom.items || []).map((itm) => ({
      item_id: itm.id,
      item_name: itm.name,
      status: itemStatuses[itm.id] || 'NORMAL',
    }));

    const completed: CompletedRoomInspection = {
      room_id: currentInspectingRoom.id,
      room_name: currentInspectingRoom.name,
      session: activeSession,
      has_climate: hasClimate,
      temperature: parsedTemp,
      humidity: parsedHum,
      items: itemsPayload,
    };

    const updated = [
      ...completedRooms.filter(
        (r) => !(r.room_id === completed.room_id && r.session === completed.session)
      ),
      completed,
    ];
    setCompletedRooms(updated);

    if (currentInspectingRoom.station_id) {
      const todayKey = new Date().toISOString().split('T')[0];
      try {
        localStorage.setItem(
          `hpio_progress_${currentInspectingRoom.station_id}_${todayKey}`,
          JSON.stringify(updated)
        );
      } catch {}
    }

    showAlert(
      'success',
      `Inspeksi "${currentInspectingRoom.name}" (${activeSession === 'PAGI' ? 'Sesi Pagi' : 'Sesi Siang'}) berhasil dicatat.`
    );
    setCurrentInspectingRoom(null);
  };

  // Optimize & Upload Photo Proof
  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    if (!rawFile.type.startsWith('image/')) {
      showAlert('error', 'File harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }

    try {
      setIsUploadingPhoto(true);
      const optimized = await optimizeInspectionPhoto(rawFile);

      const formData = new FormData();
      formData.append('file', optimized.file);

      const res = await fetch('/api/inspections/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal mengunggah foto bukti');
      }

      const photoState: SessionPhotoState = {
        uploadedUrl: data.url,
        previewUrl: optimized.previewUrl,
        originalSize: optimized.originalSize,
        optimizedSize: optimized.optimizedSize,
      };

      if (activeSession === 'PAGI') {
        setPagiPhoto(photoState);
      } else {
        setSiangPhoto(photoState);
      }

      showAlert(
        'success',
        `Foto bukti dioptimasi (${formatBytes(optimized.originalSize)} ke ${formatBytes(optimized.optimizedSize)}) dan siap dikirim.`
      );
    } catch (err: any) {
      showAlert('error', err.message || 'Gagal memproses foto bukti inspeksi');
    } finally {
      setIsUploadingPhoto(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = () => {
    if (activeSession === 'PAGI') {
      setPagiPhoto(null);
    } else {
      setSiangPhoto(null);
    }
  };

  // Submit full station inspection
  const handleSubmitStationInspection = async () => {
    if (!currentStation) return;
    const totalRooms = currentStation.rooms?.length || 0;
    const sessionCompletedRooms = completedRooms.filter((r) => r.session === activeSession);
    const activePhoto = activeSession === 'PAGI' ? pagiPhoto : siangPhoto;

    if (submittedSessions[activeSession]) {
      showAlert(
        'error',
        `Sesi ${activeSession === 'PAGI' ? 'Pagi' : 'Siang'} sudah pernah disubmit hari ini dan terkunci.`
      );
      return;
    }

    if (totalRooms === 0 || sessionCompletedRooms.length < totalRooms) {
      showAlert(
        'error',
        `Submit sesi hanya dapat dikirim jika seluruh ruangan (${sessionCompletedRooms.length}/${totalRooms}) pada Sesi ${activeSession} sudah selesai diinspeksi.`
      );
      return;
    }

    if (!activePhoto?.uploadedUrl) {
      showAlert(
        'error',
        `Foto bukti inspeksi Sesi ${activeSession === 'PAGI' ? 'Pagi' : 'Siang'} wajib diupload sebelum submit.`
      );
      return;
    }

    const currentNote = activeSession === 'PAGI' ? pagiNotes : siangNotes;

    try {
      setIsSubmitting(true);

      const payload = {
        station_id: currentStation.id,
        technician_name: selectedTechnicianName,
        session: activeSession,
        station_notes: currentNote.trim() || null,
        evidence_photo: activePhoto.uploadedUrl,
        room_inspections: sessionCompletedRooms.map((r) => ({
          room_id: r.room_id,
          temperature: r.temperature,
          humidity: r.humidity,
          session: r.session,
          notes: null,
          items: r.items.map((i) => ({
            item_id: i.item_id,
            status: i.status,
            notes: null,
          })),
        })),
      };

      const res = await fetch('/api/inspections/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        setSubmittedSessions((prev) => ({ ...prev, [activeSession]: true }));
        setSubmissionSuccess({
          stationName: currentStation.name,
          stationCode: currentStation.code,
          technician: selectedTechnicianName,
          session: activeSession,
          roomCount: sessionCompletedRooms.length,
          savedCount: data.savedCount,
          evidencePhoto: activePhoto.uploadedUrl,
          time: new Date().toLocaleTimeString('id-ID'),
        });
        showAlert(
          'success',
          `Sesi ${activeSession === 'PAGI' ? 'Pagi' : 'Siang'} beserta foto bukti berhasil disimpan ke server.`
        );
        await loadStationProgress(currentStation.id);
      } else {
        showAlert('error', data.error || 'Gagal menyimpan hasil inspeksi');
      }
    } catch (err: any) {
      showAlert('error', err.message || 'Terjadi kesalahan sistem');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateSessionNotes = async () => {
    if (!currentStation) return;
    const currentNote = activeSession === 'PAGI' ? pagiNotes : siangNotes;

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/inspections/submit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          station_id: currentStation.id,
          session: activeSession,
          station_notes: currentNote.trim() || null,
        }),
      });

      const data = await res.json();
      if (data.success) {
        showAlert(
          'success',
          `Catatan utama Sesi ${activeSession === 'PAGI' ? 'Pagi' : 'Siang'} berhasil diperbarui.`
        );
      } else {
        showAlert('error', data.error || 'Gagal memperbarui catatan utama');
      }
    } catch (err: any) {
      showAlert('error', err.message || 'Terjadi kesalahan sistem');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSession = () => {
    setIsSessionStarted(false);
    setCurrentInspectingRoom(null);
    setCompletedRooms([]);
    setPagiNotes('');
    setSiangNotes('');
    setPagiPhoto(null);
    setSiangPhoto(null);
    setSubmittedSessions({ PAGI: false, SIANG: false });
    setSubmissionSuccess(null);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex flex-col items-center justify-center p-4">
        <div className="astryx-card p-6 text-center max-w-xs w-full animate-astryx-in">
          <div className="w-11 h-11 rounded-xl bg-[#0866FF] mx-auto mb-3 flex items-center justify-center text-white font-bold text-sm shadow-sm">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
          <h2 className="font-bold text-sm text-[#1C1E21]">Memuat Form Inspeksi...</h2>
          <p className="text-xs text-[#65676B] mt-1">Menghubungkan ke server HPIO</p>
        </div>
      </div>
    );
  }

  const activePhoto = activeSession === 'PAGI' ? pagiPhoto : siangPhoto;

  return (
    <div className="min-h-screen bg-[#F0F2F5] text-[#1C1E21] pb-20">
      {/* Top Header */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#E4E6EB] px-4 py-3 sticky top-0 z-30">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#0866FF] flex items-center justify-center font-bold text-xs text-white shadow-sm">
              IT
            </div>
            <div>
              <h1 className="font-bold text-sm text-[#1C1E21] leading-tight">
                HPIO Inspection
              </h1>
              <p className="text-[11px] text-[#65676B] font-medium">
                Mobile Field Form
              </p>
            </div>
          </div>
          <Link
            href="/admin"
            className="astryx-btn astryx-btn-secondary px-3 py-1.5 rounded-full text-xs gap-1.5"
          >
            <Settings className="w-3.5 h-3.5 text-[#65676B]" />
            <span>Admin</span>
          </Link>
        </div>
      </header>

      {/* Alert Toast */}
      {alertMessage && (
        <div className="fixed top-16 left-4 right-4 max-w-md mx-auto z-50 animate-astryx-toast">
          <div
            className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2.5 shadow-lg border ${
              alertMessage.type === 'success'
                ? 'bg-[#E6F4EA] border-[#A8DAB5] text-[#137333]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            {alertMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1E8E3E]" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#E41E3F]" />
            )}
            <span>{alertMessage.text}</span>
          </div>
        </div>
      )}

      <main className="max-w-md mx-auto p-4 space-y-3.5">
        {/* ============================================================== */}
        {/* SUCCESS SUMMARY SCREEN */}
        {/* ============================================================== */}
        {submissionSuccess && (
          <div className="astryx-card p-6 text-center space-y-4 animate-astryx-in">
            <div className="w-14 h-14 rounded-2xl bg-[#E6F4EA] mx-auto flex items-center justify-center text-[#1E8E3E]">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] text-[#1E8E3E] text-[11px] font-semibold px-3 py-1">
                <CheckCircle2 className="w-3 h-3" />
                Tersimpan • Sesi {submissionSuccess.session || 'PAGI'}
              </span>
              <h2 className="text-lg font-bold text-[#1C1E21] pt-1">
                Inspeksi Sesi {submissionSuccess.session === 'SIANG' ? 'Siang' : 'Pagi'} Selesai
              </h2>
              <p className="text-xs text-[#65676B]">
                Data inspeksi stasiun <span className="font-semibold text-[#1C1E21]">{submissionSuccess.stationName}</span> beserta foto bukti telah tersimpan.
              </p>
            </div>

            {submissionSuccess.evidencePhoto && (
              <div className="rounded-xl overflow-hidden border border-[#E4E6EB] bg-[#F7F8FA]">
                <img
                  src={submissionSuccess.evidencePhoto}
                  alt="Bukti Inspeksi"
                  className="w-full h-40 object-cover"
                />
              </div>
            )}

            <div className="bg-[#F7F8FA] border border-[#E4E6EB] rounded-xl p-3.5 text-xs text-left space-y-2">
              <div className="flex justify-between">
                <span className="text-[#65676B]">Stasiun</span>
                <span className="text-[#1C1E21] font-semibold">[{submissionSuccess.stationCode}] {submissionSuccess.stationName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#65676B]">Sesi</span>
                <span className="text-[#1C1E21] font-semibold inline-flex items-center gap-1">
                  {submissionSuccess.session === 'SIANG' ? (
                    <Sunset className="w-3.5 h-3.5 text-[#D97706]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#D97706]" />
                  )}
                  {submissionSuccess.session === 'SIANG' ? 'Inspeksi Siang' : 'Inspeksi Pagi'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#65676B]">Teknisi</span>
                <span className="text-[#1C1E21] font-semibold">{submissionSuccess.technician}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#65676B]">Ruangan Diinspeksi</span>
                <span className="text-[#1C1E21] font-semibold">{submissionSuccess.roomCount} Ruangan</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#65676B]">Waktu Kirim</span>
                <span className="text-[#1C1E21] font-semibold">{submissionSuccess.time} WIB</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {submissionSuccess.session === 'PAGI' && (
                <button
                  onClick={() => {
                    setActiveSession('SIANG');
                    setSubmissionSuccess(null);
                  }}
                  className="w-full astryx-btn astryx-btn-primary text-xs py-3 gap-2"
                >
                  <Sunset className="w-4 h-4" />
                  <span>Lanjut ke Inspeksi Siang</span>
                </button>
              )}
              <button
                onClick={() => setSubmissionSuccess(null)}
                className="w-full astryx-btn astryx-btn-secondary text-xs py-2.5 gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Lihat Ringkasan & Edit Catatan</span>
              </button>
              <button
                onClick={handleResetSession}
                className="w-full astryx-btn bg-[#1C1E21] hover:bg-[#2F3136] text-white text-xs py-2.5"
              >
                Pilih / Pindah ke Stasiun Lain
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STEP 1: LOGIN / SELECT SESSION */}
        {/* ============================================================== */}
        {!isSessionStarted && !submissionSuccess && (
          <div className="space-y-3.5 animate-astryx-in">
            <div className="astryx-card p-5 space-y-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center rounded-full bg-[#E7F3FF] text-[#0866FF] text-[11px] font-semibold px-2.5 py-0.5">
                  Langkah 1 • Sesi Lapangan
                </span>
                <h2 className="text-lg font-bold text-[#1C1E21]">
                  Identitas Teknisi & Stasiun
                </h2>
                <p className="text-xs text-[#65676B]">
                  Pilih nama teknisi dan stasiun KCIC yang akan diinspeksi hari ini.
                </p>
              </div>

              <form onSubmit={handleStartSession} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#1C1E21] mb-1.5 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#0866FF]" />
                    <span>Nama Teknisi</span>
                  </label>
                  {technicians.length > 0 ? (
                    <select
                      value={selectedTechnicianName}
                      onChange={(e) => setSelectedTechnicianName(e.target.value)}
                      className="astryx-input text-xs font-medium"
                    >
                      {technicians.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name} • {t.user_id} ({t.specialization})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="Ketik Nama Teknisi..."
                      value={selectedTechnicianName}
                      onChange={(e) => setSelectedTechnicianName(e.target.value)}
                      className="astryx-input"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#1C1E21] mb-1.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#0866FF]" />
                    <span>Kode / Nama Stasiun</span>
                  </label>
                  <select
                    value={selectedStationId}
                    onChange={(e) => setSelectedStationId(e.target.value)}
                    className="astryx-input text-xs font-medium"
                  >
                    {stations.map((st) => (
                      <option key={st.id} value={st.id}>
                        [{st.code}] {st.name} — {st.location || 'Stasiun'}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full astryx-btn astryx-btn-primary text-sm py-3 gap-2 mt-1"
                >
                  <span>Mulai Sesi Inspeksi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            <div className="astryx-card p-3.5 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#E7F3FF] text-[#0866FF] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#1C1E21]">
                  Anti-Cheat QR Verification Aktif
                </p>
                <p className="text-[11px] text-[#65676B] mt-0.5">
                  Setiap ruangan wajib dipindai menggunakan stiker QR fisik sebelum form inspeksi terbuka.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* ACTIVE INSPECTION SESSION */}
        {/* ============================================================== */}
        {isSessionStarted && !submissionSuccess && (
          <div className="space-y-3.5 animate-astryx-in">
            {/* Active Station Context Bar */}
            <div className="bg-[#1C1E21] text-white rounded-2xl px-4 py-3 flex items-center justify-between shadow-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-white truncate">
                    {currentStation?.name}
                  </span>
                  <span className="text-[10px] bg-[#3A3B3C] text-[#E4E6EB] font-semibold px-2 py-0.5 rounded-md">
                    {currentStation?.code}
                  </span>
                </div>
                <p className="text-[11px] text-[#B0B3B8] mt-0.5 truncate">
                  Teknisi: <span className="font-medium text-white">{selectedTechnicianName}</span>
                </p>
              </div>
              <button
                onClick={handleResetSession}
                className="astryx-btn text-xs font-semibold text-[#E4E6EB] bg-[#3A3B3C] hover:bg-[#4E4F50] px-3 py-1.5 rounded-lg shrink-0"
              >
                Ganti
              </button>
            </div>

            {/* ============================================================ */}
            {/* SCREEN A: ROOM LIST & QR SCANNER */}
            {/* ============================================================ */}
            {!currentInspectingRoom && (() => {
              const allStationRooms = currentStation?.rooms || [];
              const pagiRooms = completedRooms.filter((cr) => cr.session === 'PAGI');
              const siangRooms = completedRooms.filter((cr) => cr.session === 'SIANG');
              const activeDoneRooms = activeSession === 'PAGI' ? pagiRooms : siangRooms;

              const uncompletedRooms = allStationRooms.filter(
                (room) => !activeDoneRooms.some((cr) => cr.room_id === room.id)
              );
              const doneRooms = allStationRooms.filter(
                (room) => activeDoneRooms.some((cr) => cr.room_id === room.id)
              );
              const progressPercent = allStationRooms.length > 0
                ? Math.round((doneRooms.length / allStationRooms.length) * 100)
                : 0;
              const isAllRoomsDoneInCurrentSession =
                allStationRooms.length > 0 && doneRooms.length === allStationRooms.length;

              return (
                <div className="space-y-3.5">
                  {/* Segmented Session Selector */}
                  <div className="astryx-card p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#65676B] px-1">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Sesi Inspeksi Hari Ini (2x Sehari)</span>
                      </span>
                      <span className="text-[10px] text-[#0866FF] font-semibold bg-[#E7F3FF] px-2 py-0.5 rounded-full">
                        Catatan & Foto Tiap Sesi
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 bg-[#F2F4F7] p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setActiveSession('PAGI')}
                        className={`astryx-btn py-2 px-3 rounded-lg text-xs gap-1.5 ${
                          activeSession === 'PAGI'
                            ? 'bg-white text-[#0866FF] shadow-sm'
                            : 'bg-transparent text-[#65676B] hover:text-[#1C1E21]'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Pagi</span>
                        {submittedSessions.PAGI ? (
                          <span className="text-[10px] bg-[#E6F4EA] text-[#1E8E3E] px-1.5 py-0.5 rounded-md font-semibold">
                            Terkirim
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold">
                            ({pagiRooms.length}/{allStationRooms.length})
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveSession('SIANG')}
                        className={`astryx-btn py-2 px-3 rounded-lg text-xs gap-1.5 ${
                          activeSession === 'SIANG'
                            ? 'bg-white text-[#0866FF] shadow-sm'
                            : 'bg-transparent text-[#65676B] hover:text-[#1C1E21]'
                        }`}
                      >
                        <Sunset className="w-3.5 h-3.5" />
                        <span>Siang</span>
                        {submittedSessions.SIANG ? (
                          <span className="text-[10px] bg-[#E6F4EA] text-[#1E8E3E] px-1.5 py-0.5 rounded-md font-semibold">
                            Terkirim
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold">
                            ({siangRooms.length}/{allStationRooms.length})
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Scanner & Progress Card */}
                  <div className="astryx-card p-4 space-y-3">
                    <button
                      onClick={() => setIsScannerOpen(true)}
                      className="w-full astryx-btn astryx-btn-primary py-3 px-4 text-sm gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Scan QR Ruangan (Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'})</span>
                    </button>

                    <p className="text-[11px] text-[#65676B] text-center">
                      Arahkan kamera ke stiker QR fisik yang terpasang di ruangan
                    </p>

                    <div className="pt-2.5 border-t border-[#E4E6EB] space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#65676B] font-medium">
                          Progres Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'}
                        </span>
                        <span className="text-[#1C1E21] font-bold">
                          {doneRooms.length} / {allStationRooms.length} Ruangan ({progressPercent}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#E4E6EB] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1E8E3E] rounded-full transition-all duration-300 ease-out"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* DAFTAR 1: BELUM DIINSPEKSI */}
                  <div className="astryx-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-xs text-[#1C1E21]">
                        Belum Diinspeksi ({uncompletedRooms.length})
                      </h3>
                      <span className="text-[10px] font-semibold text-[#B45309] bg-[#FEF3C7] px-2.5 py-0.5 rounded-full">
                        Wajib Scan QR
                      </span>
                    </div>

                    <div className="space-y-2">
                      {uncompletedRooms.length > 0 ? (
                        uncompletedRooms.map((room) => {
                          const otherSession = activeSession === 'PAGI' ? 'SIANG' : 'PAGI';
                          const isOtherDone = completedRooms.some(
                            (cr) => cr.room_id === room.id && cr.session === otherSession
                          );

                          return (
                            <div
                              key={room.id}
                              className="p-3 border border-[#E4E6EB] rounded-xl bg-[#F7F8FA] flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-[#1C1E21] truncate flex items-center gap-1.5">
                                  <span>{room.name}</span>
                                  {isOtherDone && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#1E8E3E] bg-[#E6F4EA] px-1.5 py-0.5 rounded-md shrink-0">
                                      <CheckCircle2 className="w-3 h-3" />
                                      {otherSession}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#65676B] mt-0.5">
                                  {room.items?.length || 0} Perangkat {room.location ? `• ${room.location}` : ''}
                                </div>
                              </div>

                              <div className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-[#0866FF] bg-[#E7F3FF] px-2.5 py-1.5 rounded-lg">
                                <QrCode className="w-3.5 h-3.5" />
                                <span>Scan QR</span>
                              </div>
                            </div>
                          );
                        })
                      ) : allStationRooms.length === 0 ? (
                        <div className="p-3 bg-[#FEF3C7] rounded-xl text-xs font-medium text-center text-[#B45309]">
                          Belum ada ruangan di stasiun ini. Silakan buka menu{' '}
                          <Link href="/admin" className="underline font-bold">
                            Admin
                          </Link>{' '}
                          untuk generate ruangan.
                        </div>
                      ) : (
                        <div className="p-3.5 bg-[#E6F4EA] rounded-xl text-center space-y-1">
                          <CheckCircle2 className="w-5 h-5 text-[#1E8E3E] mx-auto" />
                          <p className="text-xs font-bold text-[#137333]">
                            Semua Ruangan Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'} Selesai
                          </p>
                          <p className="text-[11px] text-[#1E8E3E]">
                            Unggah foto bukti inspeksi dan lengkapi catatan di bawah untuk mengirim.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* DAFTAR 2: SELESAI DIINSPEKSI */}
                  <div className="astryx-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-xs text-[#1C1E21]">
                        Selesai Diinspeksi ({doneRooms.length})
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E8E3E] bg-[#E6F4EA] px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        Terkunci
                      </span>
                    </div>

                    <div className="space-y-2">
                      {doneRooms.length > 0 ? (
                        doneRooms.map((room) => {
                          const completedData = completedRooms.find(
                            (cr) => cr.room_id === room.id && cr.session === activeSession
                          );
                          const isStationArea = room.name.trim().toLowerCase() === 'station area';

                          return (
                            <div
                              key={room.id}
                              className="p-3 border border-[#BBF7D0] rounded-xl bg-[#F0FDF4] flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] shrink-0" />
                                  <span className="font-semibold text-sm text-[#1C1E21] truncate">
                                    {room.name}
                                  </span>
                                </div>

                                <div className="text-[11px] text-[#65676B] mt-0.5 flex items-center gap-2 pl-5.5 flex-wrap">
                                  {!isStationArea && completedData?.temperature !== undefined && completedData?.temperature !== null ? (
                                    <>
                                      <span className="inline-flex items-center gap-0.5">
                                        <Thermometer className="w-3 h-3 text-[#E41E3F]" />
                                        {completedData.temperature}°C
                                      </span>
                                      <span className="inline-flex items-center gap-0.5">
                                        <Droplets className="w-3 h-3 text-[#0866FF]" />
                                        {completedData.humidity}%
                                      </span>
                                    </>
                                  ) : null}
                                  <span>{completedData?.items?.length || room.items?.length || 0} Perangkat</span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  showAlert(
                                    'error',
                                    `Ruangan "${room.name}" sudah berstatus selesai untuk Sesi ${activeSession} dan terkunci.`
                                  )
                                }
                                className="astryx-btn shrink-0 text-[11px] font-semibold px-2.5 py-1 bg-white text-[#65676B] border border-[#E4E6EB] rounded-lg gap-1"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Selesai</span>
                              </button>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-3 bg-[#F7F8FA] border border-dashed border-[#DADDE1] rounded-xl text-center text-xs text-[#65676B]">
                          Belum ada ruangan yang selesai diinspeksi pada Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'}.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* SUBMIT SESI & WAJIB UPLOAD FOTO BUKTI */}
                  <div className="astryx-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309]">
                          {activeSession === 'PAGI' ? (
                            <Sun className="w-3 h-3" />
                          ) : (
                            <Sunset className="w-3 h-3" />
                          )}
                          Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'}
                        </span>
                      </div>
                      {submittedSessions[activeSession] ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E8E3E] bg-[#E6F4EA] px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          Tersimpan
                        </span>
                      ) : isAllRoomsDoneInCurrentSession ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E8E3E]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {doneRooms.length}/{allStationRooms.length} Siap Kirim
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <h3 className="font-bold text-sm text-[#1C1E21]">
                        Submit Sesi Inspeksi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'}
                      </h3>
                      <p className="text-[11px] text-[#65676B] mt-0.5">
                        Wajib menyertakan foto bukti inspeksi dan catatan utama sesi.
                      </p>
                    </div>

                    {submittedSessions[activeSession] ? (
                      <div className="space-y-3">
                        <div className="p-3 bg-[#E6F4EA] rounded-xl flex items-start gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-bold text-[#137333]">
                              Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'} Telah Disubmit
                            </p>
                            <p className="text-[#1E8E3E] text-[11px] mt-0.5">
                              Data ruangan, foto bukti, dan catatan utama telah tersimpan di database.
                            </p>
                          </div>
                        </div>

                        {activePhoto?.previewUrl && (
                          <div className="rounded-xl overflow-hidden border border-[#E4E6EB] bg-[#F7F8FA]">
                            <img
                              src={activePhoto.previewUrl}
                              alt="Foto Bukti Tersimpan"
                              className="w-full h-36 object-cover"
                            />
                          </div>
                        )}

                        <div className="space-y-2">
                          <label className="block text-xs font-semibold text-[#1C1E21]">
                            Catatan Utama (Tersimpan)
                          </label>
                          <textarea
                            rows={3}
                            value={activeSession === 'PAGI' ? pagiNotes : siangNotes}
                            onChange={(e) =>
                              activeSession === 'PAGI'
                                ? setPagiNotes(e.target.value)
                                : setSiangNotes(e.target.value)
                            }
                            placeholder={`Tuliskan catatan utama Sesi ${activeSession === 'PAGI' ? 'Pagi' : 'Siang'}...`}
                            className="astryx-input text-xs"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={handleUpdateSessionNotes}
                              className="flex-1 astryx-btn astryx-btn-primary text-xs py-2.5 gap-1.5"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{isSubmitting ? 'Menyimpan...' : 'Perbarui Catatan'}</span>
                            </button>
                            {activeSession === 'PAGI' && (
                              <button
                                type="button"
                                onClick={() => setActiveSession('SIANG')}
                                className="flex-1 astryx-btn astryx-btn-secondary text-xs py-2.5 gap-1.5"
                              >
                                <Sunset className="w-3.5 h-3.5" />
                                <span>Buka Sesi Siang</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : isAllRoomsDoneInCurrentSession ? (
                      <div className="space-y-3">
                        {/* Mandatory Photo Upload */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-[#1C1E21] flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5 text-[#0866FF]" />
                              <span>Foto Bukti Inspeksi (Wajib)</span>
                            </label>
                            {activePhoto?.optimizedSize && (
                              <span className="text-[10px] font-semibold text-[#1E8E3E] bg-[#E6F4EA] px-2 py-0.5 rounded-full">
                                Terkompresi {formatBytes(activePhoto.optimizedSize)}
                              </span>
                            )}
                          </div>

                          <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePhotoSelected}
                            className="hidden"
                          />

                          {activePhoto ? (
                            <div className="relative rounded-xl overflow-hidden border border-[#E4E6EB] bg-[#F7F8FA]">
                              <img
                                src={activePhoto.previewUrl}
                                alt="Preview Bukti Inspeksi"
                                className="w-full h-44 object-cover"
                              />
                              <div className="absolute bottom-2 right-2 flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => photoInputRef.current?.click()}
                                  disabled={isUploadingPhoto}
                                  className="astryx-btn bg-white/95 text-[#1C1E21] text-[11px] px-2.5 py-1.5 rounded-lg shadow-sm border border-[#E4E6EB] gap-1"
                                >
                                  <Camera className="w-3.5 h-3.5" />
                                  <span>Ganti</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleRemovePhoto}
                                  className="astryx-btn bg-[#E41E3F] text-white text-[11px] px-2.5 py-1.5 rounded-lg shadow-sm gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isUploadingPhoto}
                              onClick={() => photoInputRef.current?.click()}
                              className="w-full astryx-btn flex-col gap-1.5 py-5 px-4 border-2 border-dashed border-[#DADDE1] hover:border-[#0866FF] bg-[#F7F8FA] hover:bg-[#E7F3FF]/40 rounded-xl text-center"
                            >
                              {isUploadingPhoto ? (
                                <>
                                  <Loader2 className="w-6 h-6 text-[#0866FF] animate-spin" />
                                  <span className="text-xs font-semibold text-[#1C1E21]">
                                    Mengoptimasi & Mengunggah Foto...
                                  </span>
                                </>
                              ) : (
                                <>
                                  <div className="w-9 h-9 rounded-full bg-[#E7F3FF] text-[#0866FF] flex items-center justify-center">
                                    <Upload className="w-4 h-4" />
                                  </div>
                                  <span className="text-xs font-semibold text-[#1C1E21]">
                                    Ambil atau Unggah Foto Bukti
                                  </span>
                                  <span className="text-[10px] text-[#65676B]">
                                    Otomatis dioptimasi agar hemat penyimpanan & tetap jelas
                                  </span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {/* Notes */}
                        <div>
                          <label className="block text-xs font-semibold text-[#1C1E21] mb-1">
                            Catatan Utama Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'} (Opsional)
                          </label>
                          <textarea
                            rows={3}
                            value={activeSession === 'PAGI' ? pagiNotes : siangNotes}
                            onChange={(e) =>
                              activeSession === 'PAGI'
                                ? setPagiNotes(e.target.value)
                                : setSiangNotes(e.target.value)
                            }
                            placeholder={`Contoh: Perangkat IT, temperatur dan kebersihan ruangan pada Sesi ${activeSession === 'PAGI' ? 'Pagi' : 'Siang'} berjalan normal...`}
                            className="astryx-input text-xs"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={isSubmitting || isUploadingPhoto || !activePhoto?.uploadedUrl}
                          onClick={handleSubmitStationInspection}
                          className="w-full astryx-btn astryx-btn-primary text-xs py-3 gap-2"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Menyimpan ke Server...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4" />
                              <span>
                                Submit Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'} ({doneRooms.length} Ruangan)
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="bg-[#F7F8FA] border border-[#E4E6EB] rounded-xl p-3 text-center text-xs text-[#65676B]">
                        Submit sesi {activeSession === 'PAGI' ? 'pagi' : 'siang'} tersedia setelah{' '}
                        <span className="font-semibold text-[#1C1E21]">
                          seluruh ruangan ({doneRooms.length} / {allStationRooms.length})
                        </span>{' '}
                        selesai diinspeksi.
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ============================================================ */}
            {/* SCREEN B: ROOM INSPECTION FORM */}
            {/* ============================================================ */}
            {currentInspectingRoom && (
              <div className="astryx-card p-4 space-y-4 animate-astryx-in">
                <div className="border-b border-[#E4E6EB] pb-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold bg-[#E7F3FF] text-[#0866FF] px-2.5 py-0.5 rounded-full">
                        Form Ruangan
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309]">
                        {activeSession === 'PAGI' ? (
                          <Sun className="w-3 h-3" />
                        ) : (
                          <Sunset className="w-3 h-3" />
                        )}
                        Sesi {activeSession === 'PAGI' ? 'Pagi' : 'Siang'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentInspectingRoom(null)}
                      className="astryx-btn text-xs font-semibold text-[#65676B] hover:text-[#1C1E21] gap-1 px-2 py-1 rounded-lg hover:bg-[#F2F4F7]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Kembali</span>
                    </button>
                  </div>
                  <h2 className="text-lg font-bold text-[#1C1E21]">
                    {currentInspectingRoom.name}
                  </h2>
                  <p className="text-xs text-[#65676B]">
                    Stasiun {currentStation?.name} [{currentStation?.code}]
                    {currentInspectingRoom.location ? ` • ${currentInspectingRoom.location}` : ''}
                  </p>
                </div>

                <form onSubmit={handleSaveRoomInspection} className="space-y-4">
                  {currentInspectingRoom.name.trim().toLowerCase() === 'station area' ? null : (
                    <div className="p-3.5 bg-[#F7F8FA] border border-[#E4E6EB] rounded-xl space-y-3">
                      <div className="flex items-center gap-1.5">
                        <Thermometer className="w-4 h-4 text-[#E41E3F]" />
                        <h4 className="font-semibold text-xs text-[#1C1E21]">
                          Suhu & Kelembapan Lingkungan
                        </h4>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-white p-2.5 rounded-xl border border-[#DADDE1]">
                          <label className="text-[11px] font-semibold text-[#65676B] mb-1 flex items-center justify-center gap-1">
                            <Thermometer className="w-3.5 h-3.5 text-[#E41E3F]" />
                            <span>Suhu (°C)</span>
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            placeholder="21.5"
                            value={tempInput}
                            onChange={(e) => setTempInput(e.target.value)}
                            className="w-full text-center text-lg font-bold text-[#1C1E21] border border-[#E4E6EB] focus:border-[#0866FF] rounded-lg p-1.5 outline-none transition-colors"
                            required
                          />
                          <span className="text-[10px] text-[#8A8D91] block text-center mt-1">
                            Normal: 18.0 - 24.0 °C
                          </span>
                        </div>

                        <div className="bg-white p-2.5 rounded-xl border border-[#DADDE1]">
                          <label className="text-[11px] font-semibold text-[#65676B] mb-1 flex items-center justify-center gap-1">
                            <Droplets className="w-3.5 h-3.5 text-[#0866FF]" />
                            <span>Kelembapan (%)</span>
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            placeholder="55.0"
                            value={humInput}
                            onChange={(e) => setHumInput(e.target.value)}
                            className="w-full text-center text-lg font-bold text-[#1C1E21] border border-[#E4E6EB] focus:border-[#0866FF] rounded-lg p-1.5 outline-none transition-colors"
                            required
                          />
                          <span className="text-[10px] text-[#8A8D91] block text-center mt-1">
                            Normal: 45.0 - 65.0 %
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-[#E4E6EB] pb-2">
                      <h4 className="font-bold text-xs text-[#1C1E21] flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-[#0866FF]" />
                        <span>Checklist Perangkat ({currentInspectingRoom.items?.length || 0})</span>
                      </h4>
                      <span className="text-[11px] text-[#65676B]">Pilih status:</span>
                    </div>

                    {currentInspectingRoom.items && currentInspectingRoom.items.length > 0 ? (
                      <div className="space-y-2">
                        {currentInspectingRoom.items.map((itm) => {
                          const itmStatus = itemStatuses[itm.id] || 'NORMAL';
                          const isNormal = itmStatus === 'NORMAL';

                          return (
                            <div
                              key={itm.id}
                              className={`p-3 rounded-xl border transition-colors ${
                                isNormal
                                  ? 'bg-white border-[#E4E6EB]'
                                  : 'bg-[#FEF2F2] border-[#FCA5A5]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`font-semibold text-xs ${
                                    isNormal ? 'text-[#1C1E21]' : 'text-[#991B1B]'
                                  }`}
                                >
                                  {itm.name}
                                </span>

                                <div className="flex gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleItemStatus(itm.id, 'NORMAL')}
                                    className={`astryx-btn px-3 py-1.5 text-xs rounded-lg ${
                                      isNormal
                                        ? 'bg-[#1E8E3E] text-white'
                                        : 'bg-[#F2F4F7] text-[#65676B] hover:bg-[#E4E6EB]'
                                    }`}
                                  >
                                    Normal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleItemStatus(itm.id, 'ABNORMAL')}
                                    className={`astryx-btn px-3 py-1.5 text-xs rounded-lg ${
                                      !isNormal
                                        ? 'bg-[#E41E3F] text-white'
                                        : 'bg-[#F2F4F7] text-[#65676B] hover:bg-[#E4E6EB]'
                                    }`}
                                  >
                                    Abnormal
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#65676B] italic text-center py-3 bg-[#F7F8FA] rounded-xl border border-[#E4E6EB]">
                        Tidak ada item terdaftar pada ruangan ini.
                      </p>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      className="flex-1 astryx-btn astryx-btn-primary text-xs py-3"
                    >
                      Simpan Inspeksi ({activeSession === 'PAGI' ? 'Pagi' : 'Siang'})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentInspectingRoom(null)}
                      className="astryx-btn astryx-btn-secondary px-4 text-xs py-3"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Camera QR Scanner Modal */}
      {isScannerOpen && currentStation && (
        <QrCameraScanner
          expectedStationId={currentStation.id}
          expectedStationCode={currentStation.code}
          onScanSuccess={handleQrScanned}
          onClose={() => setIsScannerOpen(false)}
        />
      )}
    </div>
  );
}
