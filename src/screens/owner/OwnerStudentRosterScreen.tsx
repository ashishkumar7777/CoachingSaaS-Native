import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  ClassGroup,
  assignStudentToClassGroup,
  getClassGroups,
} from '../../services/classGroupsService';
import { OwnerStudentItem } from './OwnerFeeLedgerScreen';

interface OwnerStudentRosterScreenProps {
  instituteId: string;
  students: OwnerStudentItem[];
  onBack: () => void;
  onDataChanged: () => Promise<void> | void;
}

interface EnrollmentRow {
  student_id: string;
  class_group_id: string;
  is_active: boolean;
}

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

  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [loadingGroups, setLoadingGroups] = useState<boolean>(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingSubjects, setEditingSubjects] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('123456');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [monthlyFee, setMonthlyFee] = useState('1500');
  const [feeStatus, setFeeStatus] = useState<'PAID' | 'UNPAID'>('UNPAID');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadBatchesAndEnrollments = useCallback(async () => {
    if (!instituteId) return;
    setLoadingGroups(true);
    try {
      const [groupList, enrollRes] = await Promise.all([
        getClassGroups(instituteId),
        supabase
          .from('student_class_groups')
          .select('student_id, class_group_id, is_active')
          .eq('institute_id', instituteId)
          .eq('is_active', true),
      ]);

      setGroups(groupList);
      if (!enrollRes.error && enrollRes.data) {
        setEnrollments(enrollRes.data as EnrollmentRow[]);
      }

      setSelectedGroupId((prev) => {
        if (prev && groupList.some((g) => g.id === prev)) return prev;
        return groupList[0]?.id ?? null;
      });
    } catch (err: any) {
      console.error('Error loading batches for student roster:', err?.message);
    } finally {
      setLoadingGroups(false);
    }
  }, [instituteId]);

  useEffect(() => {
    void loadBatchesAndEnrollments();
  }, [loadBatchesAndEnrollments]);

  const groupNameById = useMemo(() => {
    const map: Record<string, string> = {};
    groups.forEach((g) => {
      map[g.id] = g.name;
    });
    return map;
  }, [groups]);

  const studentBatchNames = useMemo(() => {
    const map: Record<string, string[]> = {};
    enrollments.forEach((e) => {
      if (!e.is_active) return;
      const gName = groupNameById[e.class_group_id];
      if (!gName) return;
      if (!map[e.student_id]) map[e.student_id] = [];
      if (!map[e.student_id].includes(gName)) {
        map[e.student_id].push(gName);
      }
    });
    return map;
  }, [enrollments, groupNameById]);

  const resetForm = () => {
    setEditingId(null);
    setEditingSubjects([]);
    setName('');
    setPhone('');
    setPin('123456');
    setSelectedGroupId(groups[0]?.id ?? null);
    setMonthlyFee('1500');
    setFeeStatus('UNPAID');
  };

  const syncBatchEnrollment = async (studentId: string, groupId: string | null) => {
    if (!groupId) return;
    await assignStudentToClassGroup({
      instituteId,
      studentId,
      classGroupId: groupId,
    });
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
    const chosenBatchName = selectedGroupId ? groupNameById[selectedGroupId] : null;
    setSaving(true);

    try {
      if (editingId) {
        const updatePayload: Record<string, any> = {
          name: name.trim(),
          phone: cleanPhone,
          monthly_fee: assignedFee,
          fee_status: feeStatus,
          enrolled_subjects: editingSubjects,
        };
        if (chosenBatchName) {
          updatePayload.class_name = chosenBatchName;
        }

        const { error } = await supabase
          .from('profiles')
          .update(updatePayload)
          .eq('id', editingId)
          .eq('institute_id', instituteId);
        if (error) throw error;

        if (selectedGroupId) {
          await syncBatchEnrollment(editingId, selectedGroupId);
        }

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

        if (pin.trim()) {
          await supabase.rpc('update_user_credentials', {
            p_user_id: editingId,
            p_new_phone: cleanPhone,
            p_new_pin: pin.trim(),
          });
        }
      } else {
        const { data: createdId, error } = await supabase.rpc('onboard_student', {
          p_institute_id: instituteId,
          p_name: name.trim(),
          p_phone: cleanPhone,
          p_pin: pin.trim() || '123456',
          p_class_name: chosenBatchName || 'General',
          p_enrolled_subjects: [],
          p_monthly_fee: assignedFee,
          p_fee_status: feeStatus,
        });
        if (error) throw error;

        if (createdId) {
          if (selectedGroupId) {
            await syncBatchEnrollment(createdId, selectedGroupId);
          }

          if (feeStatus === 'PAID') {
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
      }

      await Promise.all([onDataChanged(), loadBatchesAndEnrollments()]);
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
      await Promise.all([onDataChanged(), loadBatchesAndEnrollments()]);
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

          <Text style={styles.label}>Batch / Group</Text>
          {loadingGroups ? (
            <ActivityIndicator size="small" color="#2563eb" style={{ alignSelf: 'flex-start' }} />
          ) : groups.length === 0 ? (
            <Text style={styles.hintText}>
              No batches created yet. Create a batch under Batches & Groups to link visibility.
            </Text>
          ) : (
            <View style={styles.chipRow}>
              {groups.map((grp) => {
                const active = selectedGroupId === grp.id;
                return (
                  <TouchableOpacity
                    key={grp.id}
                    onPress={() => setSelectedGroupId(grp.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {grp.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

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

        {students.map((s) => {
          const enrolledNames = studentBatchNames[s.id] || [];
          const batchLabel =
            enrolledNames.length > 0
              ? enrolledNames.join(', ')
              : s.class_name || 'Unassigned batch';

          return (
            <View key={s.id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  {s.name} • {batchLabel}
                </Text>
                <Text style={styles.meta}>
                  ₹{(s.monthly_fee || 1500).toLocaleString('en-IN')}/mo • {s.phone}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => {
                    const currentEnrollment = enrollments.find((e) => e.student_id === s.id);
                    const matchedGroup =
                      (currentEnrollment &&
                        groups.find((g) => g.id === currentEnrollment.class_group_id)) ||
                      groups.find((g) => g.name === s.class_name);

                    setEditingId(s.id);
                    setName(s.name);
                    setPhone(s.phone);
                    setSelectedGroupId(matchedGroup?.id ?? groups[0]?.id ?? null);
                    setMonthlyFee(String(s.monthly_fee || 1500));
                    setFeeStatus(s.fee_status === 'PAID' ? 'PAID' : 'UNPAID');
                    setEditingSubjects(
                      Array.isArray((s as any).enrolled_subjects)
                        ? (s as any).enrolled_subjects
                        : []
                    );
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
          );
        })}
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
  hintText: { fontSize: 11, color: '#64748b', lineHeight: 16 },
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