import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MessageSquare, UserCheck } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';
import { ChatRoomScreen, ChatUserSummary } from '../chat/ChatRoomScreen';

interface ChatThreadRow {
  id: string;
  institute_id: string;
  student_id: string;
  teacher_id: string;
  last_message?: string | null;
  last_message_at?: string | null;
}

export interface StudentChatInboxScreenProps {
  onBack: () => void;
}

export const StudentChatInboxScreen: React.FC<StudentChatInboxScreenProps> = ({
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser } = useAuth();
  const instituteId = (currentUser?.institute_id || 'inst_demo_01').trim();

  const [teachers, setTeachers] = useState<ChatUserSummary[]>([]);
  const [threadsByTeacher, setThreadsByTeacher] = useState<Record<string, ChatThreadRow>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeTeacher, setActiveTeacher] = useState<ChatUserSummary | null>(null);

  const loadInboxData = useCallback(
    async (showRefresh = false) => {
      if (!currentUser?.id || !instituteId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (showRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const [
          { data: teacherRows, error: teacherErr },
          { data: threadRows, error: threadErr },
        ] = await Promise.all([
          supabase
            .from('profiles')
            .select('*')
            .eq('institute_id', instituteId)
            .ilike('role', 'teacher')
            .order('name', { ascending: true }),
          supabase
            .from('chat_threads')
            .select('id, institute_id, student_id, teacher_id, last_message, last_message_at')
            .eq('institute_id', instituteId)
            .eq('student_id', currentUser.id)
            .order('last_message_at', { ascending: false }),
        ]);

        if (teacherErr) throw teacherErr;
        if (threadErr) throw threadErr;

        const normalizedTeachers: ChatUserSummary[] = ((teacherRows as any[]) || [])
          .filter((row) => String(row.role || '').trim().toLowerCase() === 'teacher')
          .map((row) => {
            const rawSubs = row.enrolled_subjects ?? row.subjects;
            const subjectsList = Array.isArray(rawSubs)
              ? rawSubs
              : typeof rawSubs === 'string' && rawSubs.trim()
              ? rawSubs.split(',').map((s: string) => s.trim())
              : [];
            return {
              id: row.id,
              name: row.name,
              role: row.role,
              class_name: row.class_name,
              subjects: subjectsList,
            };
          });

        setTeachers(normalizedTeachers);

        const map: Record<string, ChatThreadRow> = {};
        (threadRows as ChatThreadRow[] | null)?.forEach((t) => {
          map[t.teacher_id] = t;
        });
        setThreadsByTeacher(map);
      } catch (err: any) {
        console.error('Error loading student chat inbox:', err?.message || err);
        setTeachers([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentUser?.id, instituteId]
  );

  useEffect(() => {
    loadInboxData(false);
  }, [loadInboxData]);

  useEffect(() => {
    if (!currentUser?.id || !instituteId) return;
    const channel = supabase
      .channel(`student_threads_${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_threads',
          filter: `student_id=eq.${currentUser.id}`,
        },
        () => {
          loadInboxData(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, instituteId, loadInboxData]);

  if (activeTeacher && currentUser?.id) {
    const existingThread = threadsByTeacher[activeTeacher.id];
    return (
      <ChatRoomScreen
        instituteId={instituteId}
        currentUserId={currentUser.id}
        currentUserRole="student"
        peerUser={activeTeacher}
        initialThreadId={existingThread?.id}
        onBack={() => {
          setActiveTeacher(null);
          loadInboxData(false);
        }}
      />
    );
  }

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Teacher Chats</Text>
          <Text style={styles.topSub}>Ask doubts & share photos</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadInboxData(true)} />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 24 }} />
        ) : teachers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No teachers available in your institute yet.</Text>
          </View>
        ) : (
          teachers.map((teacher) => {
            const thread = threadsByTeacher[teacher.id];
            const subtitle = thread?.last_message
              ? thread.last_message
              : Array.isArray(teacher.subjects) && teacher.subjects.length > 0
              ? `Teacher • ${teacher.subjects.join(', ')}`
              : 'Tap to start chat';

            return (
              <TouchableOpacity
                key={teacher.id}
                onPress={() => setActiveTeacher(teacher)}
                style={styles.threadCard}
                activeOpacity={0.85}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(teacher.name || 'T').charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.nameText}>{teacher.name || 'Teacher'}</Text>
                    <UserCheck size={13} color="#2563eb" />
                  </View>
                  <Text style={styles.previewText} numberOfLines={1}>
                    {subtitle}
                  </Text>
                </View>

                <MessageSquare size={16} color="#64748b" />
              </TouchableOpacity>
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
  threadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#1d4ed8', fontWeight: '800', fontSize: 15 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nameText: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  previewText: { fontSize: 12, color: '#64748b', marginTop: 2 },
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