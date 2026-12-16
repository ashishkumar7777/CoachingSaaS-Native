import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { TeacherBatchItem, TeacherBatchStudent } from './TeacherBatchesScreen';

export interface TeacherAttendanceScreenProps {
  instituteId: string;
  teacherId?: string;
  subject: string;
  todayIso: string;
  batches: TeacherBatchItem[];
  students: TeacherBatchStudent[];
  initialBatchId?: string;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
}

export const TeacherAttendanceScreen: React.FC<TeacherAttendanceScreenProps> = ({
  instituteId,
  teacherId,
  subject,
  todayIso,
  batches,
  students,
  initialBatchId = 'ALL',
  onBack,
  onSaved,
}) => {
  const insets = useSafeAreaInsets();
  const [selectedBatchId, setSelectedBatchId] = useState<string>(initialBatchId);
  const [attendanceMap, setAttendanceMap] = useState<Record<string, 'PRESENT' | 'ABSENT'>>(
    () => {
      const initial: Record<string, 'PRESENT' | 'ABSENT'> = {};
      students.forEach((s) => {
        initial[s.id] = 'PRESENT';
      });
      return initial;
    }
  );
  const [saving, setSaving] = useState<boolean>(false);

  const visibleStudents = useMemo(() => {
    if (selectedBatchId === 'ALL') return students;
    const found = batches.find((b) => b.id === selectedBatchId);
    if (!found) return students;
    const allowed = new Set(found.student_ids);
    return students.filter((s) => allowed.has(s.id));
  }, [students, batches, selectedBatchId]);

  const presentCount = useMemo(
    () => visibleStudents.filter((s) => (attendanceMap[s.id] ?? 'PRESENT') === 'PRESENT').length,
    [visibleStudents, attendanceMap]
  );

  const toggleStudent = (id: string) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [id]: (prev[id] ?? 'PRESENT') === 'PRESENT' ? 'ABSENT' : 'PRESENT',
    }));
  };

  const handleMarkAllPresent = () => {
    setAttendanceMap((prev) => {
      const next = { ...prev };
      visibleStudents.forEach((s) => {
        next[s.id] = 'PRESENT';
      });
      return next;
    });
  };

  const handleSaveAttendance = async () => {
    if (visibleStudents.length === 0) return;
    setSaving(true);
    try {
      const rows = visibleStudents.map((s) => ({
        institute_id: instituteId,
        student_id: s.id,
        teacher_id: teacherId || null,
        subject,
        attendance_date: todayIso,
        status: attendanceMap[s.id] ?? 'PRESENT',
      }));

      const { error } = await supabase
        .from('attendance_records')
        .upsert(rows, { onConflict: 'student_id,attendance_date,subject' });
      if (error) throw error;

      for (const st of visibleStudents) {
        const { data: allRecs } = await supabase
          .from('attendance_records')
          .select('status')
          .eq('institute_id', instituteId)
          .eq('student_id', st.id);

        if (allRecs && allRecs.length > 0) {
          const present = allRecs.filter((r) => r.status === 'PRESENT').length;
          const pct = Math.round((present / allRecs.length) * 100);
          await supabase
            .from('profiles')
            .update({ attendance_rate: pct })
            .eq('id', st.id)
            .eq('institute_id', instituteId);
        }
      }

      await onSaved();
      Alert.alert('Saved', `Attendance recorded for ${visibleStudents.length} student(s).`, [
        { text: 'OK', onPress: onBack },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save attendance.');
    } finally {
      setSaving(false);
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
          <Text style={styles.topTitle}>Mark Attendance</Text>
          <Text style={styles.topSub}>
            {subject} • {todayIso}
          </Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        {batches.length > 0 && (
          <View style={styles.chipRow}>
            <TouchableOpacity
              onPress={() => setSelectedBatchId('ALL')}
              style={[styles.chip, selectedBatchId === 'ALL' && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedBatchId === 'ALL' && styles.chipTextActive]}>
                All Batches ({students.length})
              </Text>
            </TouchableOpacity>
            {batches.map((b) => (
              <TouchableOpacity
                key={b.id}
                onPress={() => setSelectedBatchId(b.id)}
                style={[styles.chip, selectedBatchId === b.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedBatchId === b.id && styles.chipTextActive]}>
                  {b.name} ({b.student_ids.length})
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.summaryBar}>
          <View>
            <Text style={styles.summaryTitle}>
              {presentCount} of {visibleStudents.length} Present
            </Text>
            <Text style={styles.summarySub}>Tap any row to toggle Present / Absent</Text>
          </View>
          <TouchableOpacity onPress={handleMarkAllPresent} style={styles.allPresentBtn}>
            <Text style={styles.allPresentText}>All Present</Text>
          </TouchableOpacity>
        </View>

        {visibleStudents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No students found for selected batch.</Text>
          </View>
        ) : (
          visibleStudents.map((s) => {
            const isPresent = (attendanceMap[s.id] ?? 'PRESENT') === 'PRESENT';
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => toggleStudent(s.id)}
                style={styles.rowCard}
                activeOpacity={0.8}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.studentName}>
                    {s.name} • {s.class_name || '10th'}
                  </Text>
                  <Text style={styles.studentMeta}>Current: {s.attendance_rate ?? 100}%</Text>
                </View>
                <View
                  style={[
                    styles.statusCircle,
                    { backgroundColor: isPresent ? '#10b981' : '#f43f5e' },
                  ]}
                >
                  <Text style={styles.statusLetter}>{isPresent ? 'P' : 'A'}</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

        <TouchableOpacity
          disabled={saving || visibleStudents.length === 0}
          onPress={handleSaveAttendance}
          style={styles.saveBtn}
          activeOpacity={0.85}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving...' : 'Save & Submit Attendance'}
          </Text>
        </TouchableOpacity>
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
  content: { padding: 16, gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    padding: 12,
    borderRadius: 14,
  },
  summaryTitle: { fontSize: 13, fontWeight: '800', color: '#065f46' },
  summarySub: { fontSize: 11, color: '#047857', marginTop: 1 },
  allPresentBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  allPresentText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  rowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  studentName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  studentMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  statusCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusLetter: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  saveBtn: {
    marginTop: 4,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748b' },
});