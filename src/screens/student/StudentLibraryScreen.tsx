import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Eye, Lock } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface StudentMaterialItem {
  id: string;
  subject: string;
  chapter_title: string;
  page_count?: string;
  pdf_url?: string;
  target_class?: string;
  is_unlocked?: boolean;
}

export interface StudentLibraryScreenProps {
  instituteId: string;
  studentClass: string;
  enrolledSubjects: string[];
  isPaid: boolean;
  onBack: () => void;
}

export const StudentLibraryScreen: React.FC<StudentLibraryScreenProps> = ({
  instituteId,
  studentClass,
  enrolledSubjects,
  isPaid,
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const [selectedSubject, setSelectedSubject] = useState<string>(
    enrolledSubjects[0] || 'Mathematics'
  );
  const [materials, setMaterials] = useState<StudentMaterialItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (enrolledSubjects.length > 0 && !enrolledSubjects.includes(selectedSubject)) {
      setSelectedSubject(enrolledSubjects[0]);
    }
  }, [enrolledSubjects, selectedSubject]);

  useEffect(() => {
    let isMounted = true;
    const loadMaterials = async () => {
      if (!selectedSubject || !instituteId) return;
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('syllabus_materials')
          .select('*')
          .eq('institute_id', instituteId)
          .eq('subject', selectedSubject)
          .order('created_at', { ascending: true });

        if (!isMounted) return;
        if (!error && data) {
          const filtered = studentClass
            ? (data as StudentMaterialItem[]).filter((m) => {
                const matClass = (m.target_class || 'All').trim().toLowerCase();
                return matClass === 'all' || matClass === studentClass.toLowerCase();
              })
            : (data as StudentMaterialItem[]);
          setMaterials(filtered);
        } else {
          setMaterials([]);
        }
      } catch {
        if (isMounted) setMaterials([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadMaterials();
    return () => {
      isMounted = false;
    };
  }, [selectedSubject, studentClass, instituteId]);

  const handleOpenMaterial = async (item: StudentMaterialItem) => {
    if (!item.pdf_url) {
      Alert.alert(
        'Study Material',
        `${item.chapter_title} (${item.subject}) — No external link attached.`
      );
      return;
    }
    const supported = await Linking.canOpenURL(item.pdf_url);
    if (supported) {
      await Linking.openURL(item.pdf_url);
    } else {
      Alert.alert('Link', item.pdf_url);
    }
  };

  const unlockedCount = isPaid
    ? materials.filter((m) => m.is_unlocked !== false).length
    : 0;

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Syllabus & E-Library</Text>
          <Text style={styles.topSub}>
            {unlockedCount}/{materials.length} Chapters Available
          </Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.subjectSwitchRow}>
          {enrolledSubjects.map((sub) => {
            const active = selectedSubject === sub;
            return (
              <TouchableOpacity
                key={sub}
                onPress={() => setSelectedSubject(sub)}
                style={[styles.subjectSwitchBtn, active && styles.subjectSwitchBtnActive]}
              >
                <Text
                  style={[styles.subjectSwitchText, active && styles.subjectSwitchTextActive]}
                  numberOfLines={1}
                >
                  {sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 24 }} />
        ) : materials.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No chapters or notes published for {selectedSubject} yet.
            </Text>
          </View>
        ) : (
          materials.map((chap, idx) => {
            const isTeacherUnlocked = chap.is_unlocked !== false;
            const canRead = isPaid && isTeacherUnlocked;
            return (
              <View key={chap.id} style={styles.listCard}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.itemTitle}>
                    Ch {idx + 1}: {chap.chapter_title}
                  </Text>
                  <Text style={styles.itemSub}>
                    {chap.page_count || 'Study Notes'} •{' '}
                    {!isTeacherUnlocked
                      ? 'Locked by Teacher'
                      : !isPaid
                      ? 'Locked (Payment pending)'
                      : 'Ready for study'}
                  </Text>
                </View>

                {canRead ? (
                  <TouchableOpacity
                    onPress={() => handleOpenMaterial(chap)}
                    style={styles.readBtn}
                    activeOpacity={0.85}
                  >
                    <Eye size={13} color="#ffffff" />
                    <Text style={styles.readBtnText}>Read</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.lockedBadge}>
                    <Lock size={12} color="#64748b" />
                    <Text style={styles.lockedText}>Locked</Text>
                  </View>
                )}
              </View>
            );
          })
        )}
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
  subjectSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  subjectSwitchBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  subjectSwitchBtnActive: { backgroundColor: '#ffffff' },
  subjectSwitchText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  subjectSwitchTextActive: { color: '#2563eb' },
  listCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  readBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  readBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  lockedText: { color: '#475569', fontSize: 10, fontWeight: '700' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
});