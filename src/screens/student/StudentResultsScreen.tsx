import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface StudentTestResultItem {
  id: string;
  test_name: string;
  subject: string;
  total_marks: number;
  marks_obtained: number;
  grade: string;
  rank_in_batch?: number;
  test_date: string;
}

export interface StudentResultsScreenProps {
  instituteId?: string;
  studentId?: string;
  initialResults?: StudentTestResultItem[];
  onBack: () => void;
}

const getPerformanceBadge = (obtained: number, total: number) => {
  if (total <= 0) return null;
  const pct = Math.round((obtained / total) * 100);
  if (pct >= 90) return { tier: '1st Tier', medal: '🥇', bg: '#fef3c7', color: '#92400e' };
  if (pct >= 80) return { tier: '2nd Tier', medal: '🥈', bg: '#e2e8f0', color: '#1e293b' };
  if (pct >= 70) return { tier: '3rd Tier', medal: '🥉', bg: '#ffedd5', color: '#9a3412' };
  return null;
};

const computeScoreTrend = (
  currentIndex: number,
  allResults: StudentTestResultItem[]
): { label: string; type: 'up' | 'down' | 'same' | 'first' } => {
  const current = allResults[currentIndex];
  if (!current || current.total_marks <= 0) return { label: 'Baseline', type: 'first' };

  const currentPct = (current.marks_obtained / current.total_marks) * 100;
  const previous = allResults
    .slice(currentIndex + 1)
    .find((r) => r.subject === current.subject);

  if (!previous || previous.total_marks <= 0) {
    return { label: 'Baseline', type: 'first' };
  }

  const prevPct = (previous.marks_obtained / previous.total_marks) * 100;
  const diff = Math.round(currentPct - prevPct);

  if (diff > 0) return { label: `▲ +${diff}%`, type: 'up' };
  if (diff < 0) return { label: `▼ ${diff}%`, type: 'down' };
  return { label: '▬ Stable', type: 'same' };
};

export const StudentResultsScreen: React.FC<StudentResultsScreenProps> = ({
  instituteId,
  studentId,
  initialResults = [],
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const [results, setResults] = useState<StudentTestResultItem[]>(initialResults);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    setResults(initialResults);
  }, [initialResults]);

  useEffect(() => {
    let isMounted = true;
    const loadResults = async () => {
      if (!studentId || !instituteId) return;
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('test_results')
          .select('*')
          .eq('institute_id', instituteId)
          .eq('student_id', studentId)
          .order('test_date', { ascending: false });

        if (!isMounted) return;
        if (!error && data) {
          setResults(data as StudentTestResultItem[]);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadResults();
    return () => {
      isMounted = false;
    };
  }, [studentId, instituteId]);

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Academic Performance & Rankings</Text>
          <Text style={styles.topSub}>{results.length} Report(s) Published</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#9333ea" style={{ marginVertical: 20 }} />
        ) : results.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No test reports published yet.</Text>
          </View>
        ) : (
          results.map((res, index) => {
            const badge = getPerformanceBadge(res.marks_obtained, res.total_marks);
            const trend = computeScoreTrend(index, results);
            const pct =
              res.total_marks > 0
                ? Math.round((res.marks_obtained / res.total_marks) * 100)
                : 0;

            return (
              <View key={res.id} style={styles.resultCard}>
                <View style={styles.resultTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {res.test_name} • {res.subject}
                    </Text>
                    <Text style={styles.itemSub}>
                      {res.test_date} • {trend.label}
                    </Text>
                  </View>
                  {badge && (
                    <View style={[styles.medalBadge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.medalText, { color: badge.color }]}>
                        {badge.medal} {badge.tier}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.resultBottomRow}>
                  <Text style={styles.itemSub}>
                    {res.rank_in_batch ? `Batch Rank #${res.rank_in_batch}` : `${pct}%`}
                  </Text>
                  <Text style={styles.scoreBold}>
                    {res.marks_obtained}/{res.total_marks} ({res.grade})
                  </Text>
                </View>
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
  resultCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  resultTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  medalBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99 },
  medalText: { fontSize: 10, fontWeight: '800' },
  resultBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
  scoreBold: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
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