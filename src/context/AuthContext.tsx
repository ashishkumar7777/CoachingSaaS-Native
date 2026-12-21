import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '../services/supabase';
import { registerForPushNotificationsAsync } from '../services/pushNotifications';

export type UserRole = 'owner' | 'teacher' | 'student';

export interface AuthUser {
  id: string;
  institute_id: string;
  institute_name: string;
  name: string;
  phone: string;
  role: UserRole;
  class_name?: string | null;
  enrolled_subjects?: string[];
  assigned_classes?: string[];
  monthly_fee?: number;
  fee_status?: 'PAID' | 'UNPAID';
  attendance_rate?: number;
}

interface AuthContextType {
  currentUser: AuthUser | null;
  isLoading: boolean;
  loginWithPin: (phone: string, pin: string, instituteId?: string) => Promise<{ ok: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const SESSION_STORAGE_KEY = '@educore_mt_session_v1';

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  isLoading: true,
  loginWithPin: async () => ({ ok: false }),
  logout: async () => {},
  refreshProfile: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const loadSession = async () => {
      try {
        const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
        if (raw) {
          setCurrentUser(JSON.parse(raw) as AuthUser);
        }
      } catch (err) {
        console.error('Failed to load session:', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadSession();
  }, []);

  // Automatically register push token whenever a user session is active
  useEffect(() => {
    if (!currentUser?.id || !currentUser?.institute_id) return;

    void registerForPushNotificationsAsync(
      currentUser.id,
      currentUser.institute_id,
      currentUser.role || 'student'
    );
  }, [currentUser?.id, currentUser?.institute_id, currentUser?.role]);

  const loginWithPin = async (
    phone: string,
    pin: string,
    instituteId?: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length < 10) {
      return { ok: false, message: 'Enter a valid 10-digit mobile number.' };
    }
    if (!/^\d{6}$/.test(pin.trim())) {
      return { ok: false, message: 'Enter a valid 6-digit PIN.' };
    }

    const { data, error } = await supabase.rpc('login_with_pin', {
      p_phone: cleanPhone,
      p_pin: pin.trim(),
      p_institute_id: instituteId?.trim() || null,
    });

    if (error) {
      return { ok: false, message: error.message };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return { ok: false, message: 'Invalid phone number, PIN, or institute ID.' };
    }

    const user: AuthUser = {
      id: row.id,
      institute_id: row.institute_id,
      institute_name: row.institute_name,
      name: row.name,
      phone: row.phone,
      role: row.role,
      class_name: row.class_name,
      enrolled_subjects: row.enrolled_subjects || [],
      assigned_classes: row.assigned_classes || [],
      monthly_fee: Number(row.monthly_fee ?? 1500),
      fee_status: row.fee_status === 'PAID' ? 'PAID' : 'UNPAID',
      attendance_rate: Number(row.attendance_rate ?? 100),
    };

    setCurrentUser(user);
    await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    return { ok: true };
  };

  const refreshProfile = async () => {
    if (!currentUser?.id) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*, institutes(name)')
      .eq('id', currentUser.id)
      .eq('institute_id', currentUser.institute_id)
      .single();

    if (!error && data) {
      const updated: AuthUser = {
        ...currentUser,
        name: data.name,
        phone: data.phone,
        institute_name: (data as any).institutes?.name || currentUser.institute_name,
        class_name: data.class_name,
        enrolled_subjects: data.enrolled_subjects || [],
        assigned_classes: data.assigned_classes || [],
        monthly_fee: Number(data.monthly_fee ?? 1500),
        fee_status: data.fee_status === 'PAID' ? 'PAID' : 'UNPAID',
        attendance_rate: Number(data.attendance_rate ?? 100),
      };
      setCurrentUser(updated);
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
    }
  };

  const logout = async () => {
    // Clean up this device's push token before clearing session
    try {
      if (Platform.OS !== 'web' && currentUser?.id) {
        const projectId =
          Constants.expoConfig?.extra?.eas?.projectId ??
          (Constants as any)?.easConfig?.projectId;
        const tokenData = await Notifications.getExpoPushTokenAsync(
          projectId ? { projectId } : undefined
        );
        if (tokenData?.data) {
          await supabase
            .from('push_tokens')
            .delete()
            .eq('user_id', currentUser.id)
            .eq('expo_push_token', tokenData.data);
        }
      }
    } catch {
      // Safe to ignore on Expo Go / simulator
    }

    setCurrentUser(null);
    await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
  };

  return (
    <AuthContext.Provider value={{ currentUser, isLoading, loginWithPin, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);