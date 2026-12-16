import { useState } from 'react';
import { api, apiRequest } from './api';
import type {
  ConsultationRecord,
  Visit,
  Patient,
  VitalsRecord,
  NursingAdviceNote,
  NursingObservation,
} from '../types/clinic';

export interface EmrVisitData {
  visit: Visit;
  patient: Patient;
  vitals: VitalsRecord | null;
  consultation: ConsultationRecord | null;
  labOrders: any[];
  pharmacyOrders: any[];
  nursingMedOrders: any[];
  nursingAdvice: NursingAdviceNote[];
  procedures: any[];
  observations: NursingObservation[];
  token: any;
}

export function useEmr() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchVisitQueue = async () => {
    try {
      setLoading(true);
      setError(null);
      // Visit queue is included in the bootstrap payload
      const bootstrap = await api.bootstrap();
      return {
        visits: bootstrap.db.visits,
        tokens: bootstrap.db.tokens,
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load visit queue');
      return { visits: [], tokens: [] };
    } finally {
      setLoading(false);
    }
  };

  const fetchVisit = async (visitId: string): Promise<EmrVisitData | null> => {
    try {
      setLoading(true);
      setError(null);
      const response = await apiRequest<EmrVisitData>(`/api/visits/${encodeURIComponent(visitId)}`);
      return response;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load visit');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const saveConsultationDraft = async (visitId: string, payload: any) => {
    try {
      const result = await api.saveConsultationDraft(visitId, payload);
      return { ok: true, consultation: result.consultation };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save consultation draft');
      return { ok: false, error: err instanceof Error ? err.message : 'Save failed' };
    }
  };

  const signConsultation = async (visitId: string, payload: any) => {
    try {
      const result = await api.signConsultation(visitId, payload);
      return { ok: true, consultation: result.consultation };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign consultation');
      return { ok: false, error: err instanceof Error ? err.message : 'Sign failed' };
    }
  };

  const addConsultationAddendum = async (visitId: string, text: string) => {
    try {
      const result = await api.addConsultationAddendum(visitId, text);
      return { ok: true, addendum: result.addendum };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add addendum');
      return { ok: false, error: err instanceof Error ? err.message : 'Add failed' };
    }
  };

  const sendAdvice = async (visitId: string, payload: { adviceText: string; source?: string; priority?: string }) => {
    try {
      const result = await api.sendAdvice(visitId, payload);
      return { ok: true, advice: result.advice };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send advice');
      return { ok: false, error: err instanceof Error ? err.message : 'Send failed' };
    }
  };

  const requestRepeatVitals = async (visitId: string, reason?: string) => {
    try {
      const result = await api.requestRepeatVitals(visitId, reason);
      return { ok: true, advice: result.advice };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request repeat vitals');
      return { ok: false, error: err instanceof Error ? err.message : 'Request failed' };
    }
  };

  const clearAdverseObservation = async (visitId: string, observationId: string) => {
    try {
      const result = await api.clearAdverseObservation(visitId, observationId);
      return { ok: true, observation: result.observation };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear adverse observation');
      return { ok: false, error: err instanceof Error ? err.message : 'Clear failed' };
    }
  };

  return {
    loading,
    error,
    fetchVisitQueue,
    fetchVisit,
    saveConsultationDraft,
    signConsultation,
    addConsultationAddendum,
    sendAdvice,
    requestRepeatVitals,
    clearAdverseObservation,
  };
}
