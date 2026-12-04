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
import { ArrowLeft, Pencil, Trash2, XCircle } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { OwnerStudentItem } from './OwnerFeeLedgerScreen';

interface OwnerStudentRosterScreenProps {
  instituteId: string;
  students: OwnerStudentItem[];
  onBack: () => void;
  onDataChanged: () => Promise<void> | void;
}

const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'Biology'];
const CLASSES = ['9th', '10th', '11th', '12th'];
const FEE_PRESETS = ['1200', '1500', '2500', '3500'];

export const OwnerStudentRosterScreen: React.FC<OwnerStudentRosterScreenProps> = ({
  instituteId,
  students,
  onBack,
  onDataChanged,
}) => {
  const insets = useSafeAreaInsets();
  const currentMonthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
    2,
    '0'
  )}`;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('123456');
  const [className, setClassName] = useState('10th');
  const [subjects, setSubjects] = useState<string[]>(['Mathematics']);
  const [monthlyFee, setMonthlyFee] = useState('1500');
  const [feeStatus, setFeeStatus] = useState<'PAID' | 'UNPAID'>('UNPAID');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setPin('123456');
    setClassName('10th');
    setSubjects(['Mathematics']);
    setMonthlyFee('1500');
    setFeeStatus('UNPAID');
  };

  const handleSave = async () => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!name.trim() || cleanPhone.length < 10) {
      Alert.alert('Validation Error', 'Enter student name and valid 10-digit mobile.');
      return;
    }
    if (!editingId && !/^\d{6}$/.test(pin.trim())) {
      Alert.alert('Validation Error', 'Enter a 6-digit login PIN.');
      return;
    }

    const assignedFee = Number(monthlyFee) || 1500;
    setSaving(true);

    try {
      if (editingId) {
        const { error } = await supabase
          .from('profiles')
          .update({
            name: name.trim(),
            phone: cleanPhone,
            class_name: className,
            enrolled_subjects: subjects,
            monthly_fee: assignedFee,
            fee_status: feeStatus,
          })
          .eq('id', editingId)
          .eq('institute_id', instituteId);
        if (error) throw error;

        if (feeStatus === 'PAID') {
          await supabase.from('fee_payments').upsert(
            {
              student_id: editingId,
              institute_id: instituteId,
              fee_month: currentMonthKey,
              amount: assignedFee,
              status: 'PAID',
              payment_mode: 'CASH/UPI',
              paid_date: new Date().toISOString().split('T')[0],
            },
            { onConflict: 'student_id,fee_month' }
          );
        } else {
          await supabase
            .from('fee_payments')
            .delete()
            .eq('student_id', editingId)
            .eq('fee_month', currentMonthKey);
        }

        await supabase.rpc('update_user_credentials', {
          p_user_id: editingId,
          p_new_phone: cleanPhone,
          p_new_pin: pin.trim() || null,
        });
      } else {
        const { data: createdId, error } = await supabase.rpc('onboard_student', {
          p_institute_id: instituteId,
          p_name: name.trim(),
          p_phone: cleanPhone,
          p_pin: pin.trim() || '123456',
          p_class_name: className,
          p_enrolled_subjects: subjects,
          p_monthly_fee: assignedFee,
          p_fee_status: feeStatus,
        });
        if (error) throw error;

        if (createdId && feeStatus === 'PAID') {
          await supabase.from('fee_payments').upsert(
            {
              student_id: createdId,
              institute_id: instituteId,
              fee_month: currentMonthKey,
              amount: assignedFee,
              status: 'PAID',
              payment_mode: 'CASH/UPI',
              paid_date: new Date().toISOString().split('T')[0],
            },
            { onConflict: 'student_id,fee_month' }
          );
        }
      }

      await onDataChanged();
      resetForm();
      Alert.alert('Success', editingId ? 'Student updated.' : 'Student admitted.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save student.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, studentName: string) => {
    setDeletingId(id);
    try {
      const { error } = await supabase.rpc('delete_student_account', {
        p_institute_id: instituteId,
        p_student_id: id,
      });
      if (error) {
        await supabase.from('profiles').delete().eq('id', id).eq('institute_id', instituteId);
      }
      await onDataChanged();
      if (editingId === id) resetForm();
      Alert.alert('Deleted', `${studentName} removed.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not delete student.');
    } finally {
      setDeletingId(null);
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
        <Text style={styles.topTitle}>Student Roster ({students.length})</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
      >
        <View style={styles.formCard}>
          <View style={styles.formHeader}>
            <Text style={styles.formTitle}>{editingId ? 'Edit Student' : 'Admit New Student'}</Text>
            {editingId && (
              <TouchableOpacity onPress={resetForm} style={styles.cancelBtn}>
                <XCircle size={14} color="#64748b" />
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            )}
          </View>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Student Full Name"
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
            placeholder="10-digit Mobile Number"
            keyboardType="phone-pad"
            maxLength={10}
            style={styles.input}
          />
          <TextInput
            value={pin}
            onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))}
            placeholder={editingId ? 'New 6-digit PIN (Optional)' : '6-digit PIN'}
            keyboardType="number-pad"
            maxLength={6}
            style={styles.input}
          />

          <Text style={styles.label}>Class</Text>
          <View style={styles.chipRow}>
            {CLASSES.map((cls) => (
              <TouchableOpacity
                key={cls}
                onPress={() => setClassName(cls)}
                style={[styles.chip, className === cls && styles.chipActive]}
              >
                <Text style={[styles.chipText, className === cls && styles.chipTextActive]}>
                  {cls}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Subjects</Text>
          <View style={styles.chipRow}>
            {SUBJECTS.map((subj) => {
              const active = subjects.includes(subj);
              return (
                <TouchableOpacity
                  key={subj}
                  onPress={() =>
                    setSubjects((prev) =>
                      prev.includes(subj)
                        ? prev.length === 1
                          ? prev
                          : prev.filter((s) => s !== subj)
                        : [...prev, subj]
                    )
                  }
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{subj}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Monthly Fee (₹)</Text>
          <TextInput
            value={monthlyFee}
            onChangeText={(v) => setMonthlyFee(v.replace(/\D/g, ''))}
            placeholder="1500"
            keyboardType="number-pad"
            style={styles.input}
          />

          <View style={styles.chipRow}>
            {FEE_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset}
                onPress={() => setMonthlyFee(preset)}
                style={[styles.presetChip, monthlyFee === preset && styles.presetActive]}
              >
                <Text style={styles.presetText}>₹{preset}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.chipRow}>
            {(['PAID', 'UNPAID'] as const).map((st) => (
              <TouchableOpacity
                key={st}
                onPress={() => setFeeStatus(st)}
                style={[styles.chip, feeStatus === st && styles.chipActive]}
              >
                <Text style={[styles.chipText, feeStatus === st && styles.chipTextActive]}>
                  {st}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity disabled={saving} onPress={handleSave} style={styles.saveBtn}>
            {saving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.saveBtnText}>
                {editingId ? 'Update Student' : 'Admit to Institute'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {students.map((s) => (
          <View key={s.id} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {s.name} • {s.class_name || '10th'}
              </Text>
              <Text style={styles.meta}>
                ₹{(s.monthly_fee || 1500).toLocaleString('en-IN')}/mo • {s.phone}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                onPress={() => {
                  setEditingId(s.id);
                  setName(s.name);
                  setPhone(s.phone);
                  setClassName(s.class_name || '10th');
                  setMonthlyFee(String(s.monthly_fee || 1500));
                  setFeeStatus(s.fee_status === 'PAID' ? 'PAID' : 'UNPAID');
                  setSubjects(s.enrolled_subjects?.length ? s.enrolled_subjects : ['Mathematics']);
                  setPin('');
                }}
                style={styles.iconBtn}
              >
                <Pencil size={14} color="#2563eb" />
              </TouchableOpacity>
              <TouchableOpacity
                disabled={deletingId === s.id}
                onPress={() => handleDelete(s.id, s.name)}
                style={styles.delBtn}
              >
                <Trash2 size={14} color="#dc2626" />
              </TouchableOpacity>
            </View>
          </View>
        ))}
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
  content: { padding: 16, paddingBottom: 36, gap: 10 },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  formTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  cancelBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cancelText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  chipActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#ffffff' },
  presetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  presetActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  presetText: { fontSize: 10, fontWeight: '700', color: '#334155' },
  saveBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  name: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  iconBtn: { padding: 7, backgroundColor: '#eff6ff', borderRadius: 8 },
  delBtn: { padding: 7, backgroundColor: '#fef2f2', borderRadius: 8 },
});