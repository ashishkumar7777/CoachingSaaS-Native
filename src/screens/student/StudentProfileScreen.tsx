import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, KeyRound } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface StudentProfileScreenProps {
  userId?: string;
  studentName: string;
  studentClass?: string;
  studentPhone: string;
  enrolledSubjects: string[];
  monthlyFeeAmount: number;
  onBack: () => void;
  onPinUpdated?: () => Promise<void> | void;
}

export const StudentProfileScreen: React.FC<StudentProfileScreenProps> = ({
  userId,
  studentName,
  studentClass,
  studentPhone,
  enrolledSubjects,
  monthlyFeeAmount,
  onBack,
  onPinUpdated,
}) => {
  const insets = useSafeAreaInsets();
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [updating, setUpdating] = useState<boolean>(false);

  const handleUpdatePin = async () => {
    if (!/^\d{6}$/.test(newPin.trim())) {
      Alert.alert('Invalid PIN', 'Please enter a valid 6-digit numeric PIN.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      Alert.alert('Mismatch', 'New PIN and Confirm PIN do not match.');
      return;
    }
    if (!userId) {
      Alert.alert('Error', 'Student account not found.');
      return;
    }

    setUpdating(true);
    try {
      const { error } = await supabase.rpc('update_user_credentials', {
        p_user_id: userId,
        p_new_phone: studentPhone,
        p_new_pin: newPin.trim(),
      });
      if (error) throw error;

      setNewPin('');
      setConfirmPin('');
      await onPinUpdated?.();
      Alert.alert('Updated', 'Login PIN updated successfully!');
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update PIN.');
    } finally {
      setUpdating(false);
    }
  };

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Student Profile & PIN</Text>
          <Text style={styles.topSub}>
            {studentClass ? `${studentClass} Class • Security` : 'Account & PIN'}
          </Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {studentName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>
              {studentName} {studentClass ? `(${studentClass})` : ''}
            </Text>
            <Text style={styles.profileMeta}>Phone: {studentPhone || 'Not set'}</Text>
            <Text style={styles.profileMeta}>
              Subjects: {enrolledSubjects.join(', ')} • ₹
              {monthlyFeeAmount.toLocaleString('en-IN')}/mo
            </Text>
          </View>
        </View>

        <View style={styles.formCard}>
          <View style={styles.formHeader}>
            <Text style={styles.formTitle}>Change Login PIN (6 Digits)</Text>
            <KeyRound size={15} color="#4f46e5" />
          </View>

          <TextInput
            value={newPin}
            onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter New 6-Digit PIN"
            placeholderTextColor="#94a3b8"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={styles.input}
          />

          <TextInput
            value={confirmPin}
            onChangeText={(v) => setConfirmPin(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="Confirm New 6-Digit PIN"
            placeholderTextColor="#94a3b8"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={styles.input}
          />

          <TouchableOpacity
            onPress={handleUpdatePin}
            disabled={updating}
            style={styles.saveBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.saveBtnText}>
              {updating ? 'Updating PIN...' : 'Update Login PIN'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  topSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  content: { padding: 16, gap: 14 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  profileName: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  profileMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  formCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  formHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  formTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  saveBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
});