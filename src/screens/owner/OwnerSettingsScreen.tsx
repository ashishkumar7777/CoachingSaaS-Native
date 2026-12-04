import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Lock } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';

export interface OwnerSettingsScreenProps {
  instituteId: string;
  initialOwnerName: string;
  initialInstituteName: string;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
}

export const OwnerSettingsScreen: React.FC<OwnerSettingsScreenProps> = ({
  instituteId,
  initialOwnerName,
  initialInstituteName,
  onBack,
  onSaved,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser, refreshProfile } = useAuth();
  const [ownerName, setOwnerName] = useState(initialOwnerName);
  const [instituteName, setInstituteName] = useState(initialInstituteName);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const handleSaveProfile = async () => {
    if (!ownerName.trim() || !instituteName.trim()) {
      Alert.alert('Validation Error', 'Enter both Owner Name and Institute Name.');
      return;
    }

    setSavingProfile(true);
    try {
      if (currentUser?.id) {
        const { error: pErr } = await supabase
          .from('profiles')
          .update({ name: ownerName.trim() })
          .eq('id', currentUser.id)
          .eq('institute_id', instituteId);
        if (pErr) throw pErr;
      }

      const { error: iErr } = await supabase
        .from('institutes')
        .update({ name: instituteName.trim() })
        .eq('id', instituteId);
      if (iErr) throw iErr;

      await refreshProfile();
      await onSaved();
      Alert.alert('Saved', 'Institute & Director profile updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePin = async () => {
    if (!/^\d{6}$/.test(newPin.trim())) {
      Alert.alert('Invalid PIN', 'Enter a 6-digit numeric PIN.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      Alert.alert('Mismatch', 'New PIN and Confirm PIN do not match.');
      return;
    }
    if (!currentUser?.id) return;

    setSavingPin(true);
    try {
      const { error } = await supabase.rpc('update_user_credentials', {
        p_user_id: currentUser.id,
        p_new_phone: currentUser.phone,
        p_new_pin: newPin.trim(),
      });
      if (error) throw error;

      setNewPin('');
      setConfirmPin('');
      Alert.alert('Updated', 'Your 6-digit login PIN has been updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top, 16) + 8 },
        ]}
      >
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Institute & Security</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
      >
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Director & Institute Details</Text>
          <Text style={styles.label}>Owner / Director Name</Text>
          <TextInput value={ownerName} onChangeText={setOwnerName} style={styles.input} />
          <Text style={styles.label}>Institute Name</Text>
          <TextInput
            value={instituteName}
            onChangeText={setInstituteName}
            style={styles.input}
          />
          <TouchableOpacity disabled={savingProfile} onPress={handleSaveProfile} style={styles.btn}>
            {savingProfile ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.btnText}>Save Settings</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.cardTitle}>Change Login PIN (6 Digits)</Text>
            <Lock size={15} color="#7e22ce" />
          </View>
          <TextInput
            value={newPin}
            onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter New 6-Digit PIN"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={styles.input}
          />
          <TextInput
            value={confirmPin}
            onChangeText={(v) => setConfirmPin(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="Confirm New 6-Digit PIN"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            style={styles.input}
          />
          <TouchableOpacity disabled={savingPin} onPress={handleUpdatePin} style={styles.btn}>
            {savingPin ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.btnText}>Update Login PIN</Text>
            )}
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
    paddingTop: 18,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  label: { fontSize: 11, fontWeight: '700', color: '#334155', marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  btn: {
    backgroundColor: '#6b21a8',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  btnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
});