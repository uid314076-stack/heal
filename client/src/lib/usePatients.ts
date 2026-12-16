import { useEffect, useState } from 'react';
import { api } from './api';
import type { Patient } from '../types/clinic';

export function usePatients() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPatients = async () => {
    try {
      setLoading(true);
      setError(null);
      // Patients are included in the bootstrap payload
      const bootstrap = await api.bootstrap();
      setPatients(bootstrap.db.patients);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load patients');
    } finally {
      setLoading(false);
    }
  };

  const searchPatients = async (query: string, limit = 10) => {
    try {
      const result = await api.searchPatients(query, limit);
      return result.patients;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to search patients');
      return [];
    }
  };

  const quickCreatePatient = async (payload: {
    fullName: string;
    mobile: string;
    ageValue: number;
    sex: Patient['sex'];
    place: string;
  }) => {
    try {
      const result = await api.quickCreatePatient(payload);
      setPatients((prev) => [result.patient, ...prev.filter((p) => p.id !== result.patient.id)]);
      return result.patient;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create patient');
      throw err;
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  return {
    patients,
    loading,
    error,
    refetch: fetchPatients,
    searchPatients,
    quickCreatePatient,
  };
}
