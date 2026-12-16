import { useEffect, useState } from 'react';
import { api } from './api';
import type { Appointment } from '../types/clinic';

export function useAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAppointments = async () => {
    try {
      setLoading(true);
      setError(null);
      // Appointments are included in the bootstrap payload
      const bootstrap = await api.bootstrap();
      setAppointments(bootstrap.db.appointments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load appointments');
    } finally {
      setLoading(false);
    }
  };

  const bookAppointment = async (payload: Omit<Appointment, 'id' | 'aptCode' | 'status' | 'bookedBy' | 'createdAt'>) => {
    try {
      const result = await api.bookAppointment(payload);
      setAppointments((prev) => [result.appointment, ...prev.filter((a) => a.id !== result.appointment.id)]);
      return { ok: true, apt: result.appointment };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to book appointment');
      return { ok: false, error: err instanceof Error ? err.message : 'Booking failed' };
    }
  };

  const patchAppointment = async (id: string, payload: { status: string; reason?: string }) => {
    try {
      const result = await api.patchAppointment(id, payload);
      setAppointments((prev) =>
        prev.map((a) => (a.id === id ? result.appointment : a))
      );
      return { ok: true, appointment: result.appointment };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update appointment');
      return { ok: false, error: err instanceof Error ? err.message : 'Update failed' };
    }
  };

  const toggleDoctorDuty = async (doctorId: string) => {
    try {
      const result = await api.toggleDoctorDuty(doctorId);
      return { ok: true, doctorId: result.doctorId, status: result.status };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle doctor duty');
      return { ok: false, error: err instanceof Error ? err.message : 'Toggle failed' };
    }
  };

  const createSlotBlock = async (payload: {
    doctorId: string;
    blockDate: string;
    slotTime: string;
    blockType: 'Blocked' | 'Leave / Unavailable';
    reason: string;
  }) => {
    try {
      const result = await api.createSlotBlock(payload);
      return { ok: true, slotBlock: result.slotBlock };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create slot block');
      return { ok: false, error: err instanceof Error ? err.message : 'Creation failed' };
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  return {
    appointments,
    loading,
    error,
    refetch: fetchAppointments,
    bookAppointment,
    patchAppointment,
    toggleDoctorDuty,
    createSlotBlock,
  };
}
