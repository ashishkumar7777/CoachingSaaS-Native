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
import { ArrowLeft, MessageSquare } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';
import { ChatRoomScreen, ChatUserSummary } from '../chat/ChatRoomScreen';

interface TeacherThreadItem {
  id: string;
  student_id: string;
  teacher_id: string;
  last_message?: string | null;
  last_message_at?: string | null;
  student?: ChatUserSummary;
}

export interface TeacherChatInboxScreenProps {
  onBack: () => void;
}

export const TeacherChatInboxScreen: React.FC<TeacherChatInboxScreenProps> = ({
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [threads, setThreads] = useState<TeacherThreadItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeStudent, setActiveStudent] = useState<{
    threadId: string;
    student: ChatUserSummary;
  } | null>(null);

  const loadTeacherThreads = useCallback(
    async (showRefresh = false) => {
      if (!currentUser?.id || !instituteId) return;
      if (showRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const { data: threadRows, error } = await supabase
          .from('chat_threads')
          .select('id, student_id, teacher_id, last_message, last_message_at')
          .eq('institute_id', instituteId)
          .eq('teacher_id', currentUser.id)
          .order('last_message_at', { ascending: false });

        if (error || !threadRows || threadRows.length === 0) {
          setThreads([]);
          return;
        }

        const studentIds = Array.from(new Set(threadRows.map((t) => t.student_id)));
        const { data: studentRows } = await supabase
          .from('profiles')
          .select('id, name, role, class_name')
          .eq('institute_id', instituteId)
          .in('id', studentIds);

        const studentMap: Record<string, ChatUserSummary> = {};
        (studentRows as ChatUserSummary[] | null)?.forEach((s) => {
          studentMap[s.id] = s;
        });

        const merged: TeacherThreadItem[] = threadRows.map((t) => ({
          ...t,
          student: studentMap[t.student_id] || {
            id: t.student_id,
            name: 'Student',
            role: 'student',
          },
        }));

        setThreads(merged);
      } catch (err: any) {
        console.error('Error loading teacher chat inbox:', err?.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentUser?.id, instituteId]
  );

  useEffect(() => {
    loadTeacherThreads(false);
  }, [loadTeacherThreads]);

  useEffect(() => {
    if (!currentUser?.id || !instituteId) return;
    const channel = supabase
      .channel(`teacher_threads_${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_threads',
          filter: `teacher_id=eq.${currentUser.id}`,
        },
        () => {
          loadTeacherThreads(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, instituteId, loadTeacherThreads]);

  if (activeStudent && currentUser?.id) {
    return (
      <ChatRoomScreen
        instituteId={instituteId}
        currentUserId={currentUser.id}
        currentUserRole="teacher"
        peerUser={activeStudent.student}
        initialThreadId={activeStudent.threadId}
        onBack={() => {
          setActiveStudent(null);
          loadTeacherThreads(false);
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
          <Text style={styles.topTitle}>Student Messages</Text>
          <Text style={styles.topSub}>{threads.length} Conversation(s)</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTeacherThreads(true)}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 24 }} />
        ) : threads.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No student chats yet.</Text>
          </View>
        ) : (
          threads.map((item) => {
            const st = item.student;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() =>
                  setActiveStudent({
                    threadId: item.id,
                    student: st || { id: item.student_id, name: 'Student', role: 'student' },
                  })
                }
                style={styles.threadCard}
                activeOpacity={0.85}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(st?.name || 'S').charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.nameText}>
                    {st?.name || 'Student'} {st?.class_name ? `(${st.class_name})` : ''}
                  </Text>
                  <Text style={styles.previewText} numberOfLines={1}>
                    {item.last_message || 'Tap to view chat'}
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
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#15803d', fontWeight: '800', fontSize: 15 },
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