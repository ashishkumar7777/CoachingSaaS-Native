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
import { ArrowLeft, Plus, Pencil, Trash2, XCircle } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface OwnerTeacherItem {
  id: string;
  name: string;
  phone: string;
  enrolled_subjects?: string[];
  assigned_classes?: string[];
  subject?: string;
}

interface OwnerFacultyScreenProps {
  instituteId: string;
  teachers: OwnerTeacherItem[];
  onBack: () => void;
  onDataChanged: () => Promise<void> | void;
}

const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'Biology'];
const CLASSES = ['9th', '10th', '11th', '12th'];

export const OwnerFacultyScreen: React.FC<OwnerFacultyScreenProps> = ({
  instituteId,
  teachers,
  onBack,
  onDataChanged,
}) => {
  const insets = useSafeAreaInsets();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('123456');
  const [subject, setSubject] = useState('Mathematics');
  const [assignedClasses, setAssignedClasses] = useState<string[]>(['9th', '10th']);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setName('');
    setPhone('');
    setPin('123456');
    setSubject('Mathematics');
    setAssignedClasses(['9th', '10th']);
  };

  const handleSave = async () => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!name.trim() || cleanPhone.length < 10) {
      Alert.alert('Validation Error', 'Enter teacher name and valid 10-digit mobile.');
      return;
    }
    if (!editingId && !/^\d{6}$/.test(pin.trim())) {
      Alert.alert('Validation Error', 'Enter a 6-digit login PIN.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const { error } = await supabase
          .from('profiles')
          .update({
            name: name.trim(),
            phone: cleanPhone,
            enrolled_subjects: [subject],
            assigned_classes: assignedClasses,
          })
          .eq('id', editingId)
          .eq('institute_id', instituteId);
        if (error) throw error;

        await supabase.rpc('update_user_credentials', {
          p_user_id: editingId,
          p_new_phone: cleanPhone,
          p_new_pin: pin.trim() || null,
        });
      } else {
        const { error } = await supabase.rpc('onboard_teacher', {
          p_institute_id: instituteId,
          p_name: name.trim(),
          p_phone: cleanPhone,
          p_pin: pin.trim() || '123456',
          p_subject: subject,
          p_assigned_classes: assignedClasses,
        });
        if (error) throw error;
      }

      await onDataChanged();
      resetForm();
      Alert.alert('Saved', 'Faculty details saved.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save faculty.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, teacherName: string) => {
    setDeletingId(id);
    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', id)
        .eq('institute_id', instituteId);
      if (error) throw error;
      await onDataChanged();
      Alert.alert('Removed', `${teacherName} removed from faculty.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not remove teacher.');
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
        <Text style={styles.topTitle}>Faculty Roster ({teachers.length})</Text>
        <TouchableOpacity
          onPress={() => {
            resetForm();
            setShowForm(true);
          }}
          style={styles.addBtn}
        >
          <Plus size={15} color="#ffffff" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
      >
        {showForm && (
          <View style={styles.formCard}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>{editingId ? 'Edit Faculty' : 'Add New Teacher'}</Text>
              <TouchableOpacity onPress={resetForm} style={styles.cancelBtn}>
                <XCircle size={14} color="#64748b" />
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Teacher Full Name"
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

            <Text style={styles.label}>Assigned Subject</Text>
            <View style={styles.chipRow}>
              {SUBJECTS.map((sub) => {
                const active = subject === sub;
                return (
                  <TouchableOpacity
                    key={sub}
                    onPress={() => setSubject(sub)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Assigned Classes</Text>
            <View style={styles.chipRow}>
              {CLASSES.map((cls) => {
                const active = assignedClasses.includes(cls);
                return (
                  <TouchableOpacity
                    key={cls}
                    onPress={() =>
                      setAssignedClasses((prev) =>
                        prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
                      )
                    }
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{cls}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity disabled={saving} onPress={handleSave} style={styles.saveBtn}>
              {saving ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.saveBtnText}>
                  {editingId ? 'Update Faculty' : 'Create Faculty Login'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {teachers.map((t) => (
          <View key={t.id} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{t.name}</Text>
              <Text style={styles.meta}>
                {(t.enrolled_subjects?.join(', ') || t.subject || 'Subject')} •{' '}
                {(t.assigned_classes?.join(', ') || 'All Classes')} • {t.phone}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                onPress={() => {
                  setEditingId(t.id);
                  setName(t.name);
                  setPhone(t.phone);
                  setSubject(t.enrolled_subjects?.[0] || t.subject || 'Mathematics');
                  setAssignedClasses(
                    t.assigned_classes?.length ? t.assigned_classes : ['9th', '10th']
                  );
                  setPin('');
                  setShowForm(true);
                }}
                style={styles.iconBtn}
              >
                <Pencil size={14} color="#2563eb" />
              </TouchableOpacity>
              <TouchableOpacity
                disabled={deletingId === t.id}
                onPress={() => handleDelete(t.id, t.name)}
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#4f46e5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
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
  chipActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#ffffff' },
  saveBtn: {
    backgroundColor: '#4f46e5',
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