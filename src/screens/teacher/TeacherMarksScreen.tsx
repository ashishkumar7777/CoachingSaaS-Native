import React, { useMemo, useState } from 'react';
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
import { ArrowLeft } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { TeacherBatchItem, TeacherBatchStudent } from './TeacherBatchesScreen';

export interface TeacherMarksScreenProps {
  instituteId: string;
  teacherId?: string;
  subject: string;
  todayIso: string;
  batches: TeacherBatchItem[];
  students: TeacherBatchStudent[];
  initialBatchId?: string;
  onBack: () => void;
  onPublished: () => Promise<void> | void;
}

const computeGrade = (obtained: number, total: number): string => {
  if (total <= 0) return 'F';
  const pct = (obtained / total) * 100;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
};

export const TeacherMarksScreen: React.FC<TeacherMarksScreenProps> = ({
  instituteId,
  teacherId,
  subject,
  todayIso,
  batches,
  students,
  initialBatchId = 'ALL',
  onBack,
  onPublished,
}) => {
  const insets = useSafeAreaInsets();

  const [selectedBatchId, setSelectedBatchId] = useState<string>(initialBatchId);
  const [examName, setExamName] = useState<string>('Unit Test 1');
  const [examTotalMarks, setExamTotalMarks] = useState<string>('100');
  const [examDate, setExamDate] = useState<string>(todayIso);
  const [marksMap, setMarksMap] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    students.forEach((s) => {
      initial[s.id] = '75';
    });
    return initial;
  });
  const [publishing, setPublishing] = useState<boolean>(false);

  const visibleStudents = useMemo(() => {
    if (selectedBatchId === 'ALL') return students;
    const found = batches.find((b) => b.id === selectedBatchId);
    if (!found) return students;
    const allowed = new Set(found.student_ids);
    return students.filter((s) => allowed.has(s.id));
  }, [students, batches, selectedBatchId]);

  const handlePublish = async () => {
    const totalMax = Number(examTotalMarks) || 100;
    if (visibleStudents.length === 0) {
      Alert.alert('No Students', 'No students in selected batch.');
      return;
    }
    if (!examName.trim() || totalMax <= 0) {
      Alert.alert('Validation Error', 'Enter valid test title and max marks.');
      return;
    }

    setPublishing(true);
    try {
      const sorted = [...visibleStudents].sort((a, b) => {
        const scoreA = Number(marksMap[a.id]) || 0;
        const scoreB = Number(marksMap[b.id]) || 0;
        return scoreB - scoreA;
      });

      const payload = sorted.map((student, index) => {
        const obtained = Math.min(
          totalMax,
          Math.max(0, Number(marksMap[student.id]) || 0)
        );
        return {
          institute_id: instituteId,
          test_name: examName.trim(),
          subject,
          total_marks: totalMax,
          marks_obtained: obtained,
          grade: computeGrade(obtained, totalMax),
          rank_in_batch: index + 1,
          test_date: examDate.trim() || todayIso,
          student_id: student.id,
          teacher_id: teacherId || null,
        };
      });

      const { error } = await supabase.from('test_results').insert(payload);
      if (error) throw error;

      await onPublished();
      Alert.alert(
        'Published',
        `Marks for "${examName.trim()}" published with auto-ranks!`,
        [{ text: 'OK', onPress: onBack }]
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not publish marks.');
    } finally {
      setPublishing(false);
    }
  };

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;
  const maxMarksNum = Number(examTotalMarks) || 100;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            Grade & Rank: {subject}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {examName || 'Test'} • Out of {maxMarksNum}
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

        <View style={styles.formCard}>
          <Text style={styles.label}>Test Name</Text>
          <TextInput
            value={examName}
            onChangeText={setExamName}
            placeholder="e.g. Periodic Test 1"
            placeholderTextColor="#94a3b8"
            style={styles.input}
          />

          <View style={styles.rowInputs}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Max Marks</Text>
              <TextInput
                value={examTotalMarks}
                onChangeText={(v) => setExamTotalMarks(v.replace(/\D/g, ''))}
                placeholder="100"
                placeholderTextColor="#94a3b8"
                keyboardType="number-pad"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Test Date</Text>
              <TextInput
                value={examDate}
                onChangeText={setExamDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94a3b8"
                style={styles.input}
              />
            </View>
          </View>
        </View>

        {visibleStudents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No students in selected batch.</Text>
          </View>
        ) : (
          visibleStudents.map((s) => {
            const score = Number(marksMap[s.id]) || 0;
            const grade = computeGrade(score, maxMarksNum);
            return (
              <View key={s.id} style={styles.studentRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.studentName}>
                    {s.name} ({s.class_name || '10th'})
                  </Text>
                  <Text style={styles.studentMeta}>Grade: {grade}</Text>
                </View>

                <TextInput
                  value={marksMap[s.id] ?? ''}
                  onChangeText={(v) =>
                    setMarksMap((prev) => ({
                      ...prev,
                      [s.id]: v.replace(/\D/g, ''),
                    }))
                  }
                  keyboardType="number-pad"
                  style={styles.marksInput}
                />
              </View>
            );
          })
        )}

        <TouchableOpacity
          disabled={publishing || visibleStudents.length === 0}
          onPress={handlePublish}
          style={styles.publishBtn}
          activeOpacity={0.85}
        >
          <Text style={styles.publishBtnText}>
            {publishing ? 'Publishing...' : 'Publish & Compute Ranks'}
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
  chipActive: { backgroundColor: '#7e22ce', borderColor: '#7e22ce' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 2 },
  rowInputs: { flexDirection: 'row', gap: 10 },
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
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  studentName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  studentMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  marksInput: {
    width: 68,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingVertical: 7,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 13,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  publishBtn: {
    marginTop: 4,
    backgroundColor: '#7e22ce',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  publishBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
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