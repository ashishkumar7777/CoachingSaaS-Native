import React, { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { ArrowLeft, Check, CheckCheck, ImagePlus, Send, X } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface ChatUserSummary {
  id: string;
  name?: string;
  role?: string;
  class_name?: string;
  subjects?: string[];
}

export interface ChatMessageItem {
  id: string;
  institute_id: string;
  thread_id: string;
  sender_id: string;
  sender_role: 'student' | 'teacher' | 'owner';
  body?: string | null;
  image_url?: string | null;
  image_path?: string | null;
  is_read?: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface ChatRoomScreenProps {
  instituteId: string;
  currentUserId: string;
  currentUserRole: 'student' | 'teacher';
  peerUser: ChatUserSummary;
  initialThreadId?: string;
  onBack: () => void;
}

const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB safety cap after compression
const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function formatMessageDateTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const timeStr = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) return timeStr;

  const dateStr = date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
  return `${dateStr}, ${timeStr}`;
}

export const ChatRoomScreen: React.FC<ChatRoomScreenProps> = ({
  instituteId,
  currentUserId,
  currentUserRole,
  peerUser,
  initialThreadId,
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [threadId, setThreadId] = useState<string | null>(initialThreadId || null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draftText, setDraftText] = useState<string>('');
  const [selectedImage, setSelectedImage] = useState<{
    uri: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [fullViewImageUrl, setFullViewImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);

  useEffect(() => {
    if (initialThreadId && initialThreadId !== threadId) {
      setThreadId(initialThreadId);
    }
  }, [initialThreadId, threadId]);

  const studentId = currentUserRole === 'student' ? currentUserId : peerUser.id;
  const teacherId = currentUserRole === 'teacher' ? currentUserId : peerUser.id;

  const markIncomingMessagesAsRead = useCallback(
    async (activeThreadId: string) => {
      if (!activeThreadId || !currentUserId || !instituteId) return;
      const nowIso = new Date().toISOString();

      try {
        const { error } = await supabase
          .from('chat_messages')
          .update({ is_read: true, read_at: nowIso })
          .eq('institute_id', instituteId)
          .eq('thread_id', activeThreadId)
          .neq('sender_id', currentUserId)
          .eq('is_read', false);

        if (!error) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.sender_id !== currentUserId && !msg.is_read
                ? { ...msg, is_read: true, read_at: nowIso }
                : msg
            )
          );
        }
      } catch (err: any) {
        console.error('Failed to mark messages read:', err?.message);
      }
    },
    [currentUserId, instituteId]
  );

  const ensureThreadAndLoadMessages = useCallback(async () => {
    if (!instituteId || !currentUserId || !peerUser?.id) return;
    setLoading(true);
    try {
      let activeId = threadId;

      if (!activeId) {
        const { data: existing } = await supabase
          .from('chat_threads')
          .select('id')
          .eq('institute_id', instituteId)
          .eq('student_id', studentId)
          .eq('teacher_id', teacherId)
          .maybeSingle();

        activeId = existing?.id || null;
        setThreadId(activeId);
      }

      if (activeId) {
        const { data: msgRows, error: msgErr } = await supabase
          .from('chat_messages')
          .select('*')
          .eq('institute_id', instituteId)
          .eq('thread_id', activeId)
          .order('created_at', { ascending: true })
          .limit(60);

        if (!msgErr && msgRows) {
          setMessages(msgRows as ChatMessageItem[]);
        }

        await markIncomingMessagesAsRead(activeId);
      } else {
        setMessages([]);
      }
    } catch (err: any) {
      console.error('Error initializing chat room:', err?.message);
    } finally {
      setLoading(false);
    }
  }, [
    instituteId,
    currentUserId,
    peerUser?.id,
    studentId,
    teacherId,
    threadId,
    markIncomingMessagesAsRead,
  ]);

  useEffect(() => {
    ensureThreadAndLoadMessages();
  }, [ensureThreadAndLoadMessages]);

  useEffect(() => {
    if (!threadId) return;

    const channel = supabase
      .channel(`chat_room_${threadId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessageItem;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });

          if (incoming.sender_id !== currentUserId) {
            void markIncomingMessagesAsRead(threadId);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'chat_messages',
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessageItem;
          setMessages((prev) =>
            prev.map((msg) => (msg.id === updated.id ? { ...msg, ...updated } : msg))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [threadId, currentUserId, markIncomingMessagesAsRead]);

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd?.({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [messages.length, loading]);

  const handlePickPhoto = async () => {
    if (sending) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Needed', 'Please allow photo access to attach pictures.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
        base64: false,
      });

      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];

      if (asset.mimeType && !ALLOWED_IMAGE_MIMES.includes(asset.mimeType.toLowerCase())) {
        Alert.alert(
          'Pictures Only',
          'Only JPG, PNG, or WEBP pictures are supported right now (no PDFs or documents).'
        );
        return;
      }

      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 1080 } }],
        {
          compress: 0.7,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        }
      );

      if (!manipulated.base64) {
        Alert.alert('Error', 'Could not process the selected image.');
        return;
      }

      const approxBytes = Math.floor((manipulated.base64.length * 3) / 4);
      if (approxBytes > MAX_IMAGE_BYTES) {
        Alert.alert(
          'Image Too Large',
          'Please choose a smaller picture (max 3 MB after compression).'
        );
        return;
      }

      setSelectedImage({
        uri: manipulated.uri,
        base64: manipulated.base64,
        mimeType: 'image/jpeg',
      });
    } catch (err: any) {
      Alert.alert('Image Error', err?.message || 'Could not select image.');
    }
  };

  const handleSend = async () => {
    if (sending) return;
    const cleanText = draftText.trim().slice(0, 1000);
    if (!cleanText && !selectedImage) return;

    setSending(true);
    try {
      const nowIso = new Date().toISOString();
      const previewText = cleanText || '📷 Photo';

      let activeThreadId = threadId;
      if (!activeThreadId) {
        const { data: existing } = await supabase
          .from('chat_threads')
          .select('id')
          .eq('institute_id', instituteId)
          .eq('student_id', studentId)
          .eq('teacher_id', teacherId)
          .maybeSingle();

        if (existing?.id) {
          activeThreadId = existing.id;
        } else {
          const { data: created, error: createErr } = await supabase
            .from('chat_threads')
            .insert({
              institute_id: instituteId,
              student_id: studentId,
              teacher_id: teacherId,
              last_message: previewText,
              last_message_at: nowIso,
            })
            .select('id')
            .single();

          if (createErr) throw createErr;
          activeThreadId = created.id;
        }
        setThreadId(activeThreadId);
      }

      if (!activeThreadId) return;

      let uploadedUrl: string | null = null;
      let uploadedPath: string | null = null;

      if (selectedImage) {
        const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
        const storagePath = `${instituteId}/${activeThreadId}/${fileName}`;
        const bytes = base64ToUint8Array(selectedImage.base64);

        const { error: uploadErr } = await supabase.storage
          .from('chat-attachments')
          .upload(storagePath, bytes, {
            contentType: selectedImage.mimeType,
            upsert: false,
          });

        if (uploadErr) throw uploadErr;

        const { data: pubData } = supabase.storage
          .from('chat-attachments')
          .getPublicUrl(storagePath);

        uploadedUrl = pubData?.publicUrl || null;
        uploadedPath = storagePath;
      }

      const { data: inserted, error: insertErr } = await supabase
        .from('chat_messages')
        .insert({
          institute_id: instituteId,
          thread_id: activeThreadId,
          sender_id: currentUserId,
          sender_role: currentUserRole,
          body: cleanText || null,
          image_url: uploadedUrl,
          image_path: uploadedPath,
          is_read: false,
          read_at: null,
        })
        .select('*')
        .single();

      if (insertErr) throw insertErr;

      await supabase
        .from('chat_threads')
        .update({
          last_message: previewText,
          last_message_at: nowIso,
        })
        .eq('id', activeThreadId)
        .eq('institute_id', instituteId);

      if (inserted) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === inserted.id)) return prev;
          return [...prev, inserted as ChatMessageItem];
        });
      }

      setDraftText('');
      setSelectedImage(null);
    } catch (err: any) {
      Alert.alert('Send Failed', err?.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 12) + 8;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {peerUser.name || (currentUserRole === 'student' ? 'Teacher' : 'Student')}
          </Text>
          <Text style={styles.topSub}>Pictures Only • Live Chat</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      {loading ? (
        <View style={styles.centerLoader}>
          <ActivityIndicator size="small" color="#2563eb" />
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd?.({ animated: false })}
        >
          {messages.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Start the conversation—send a message or a photo.
              </Text>
            </View>
          ) : (
            messages.map((msg) => {
              const isMine = msg.sender_id === currentUserId;
              const isRead = Boolean(msg.is_read || msg.read_at);

              return (
                <View
                  key={msg.id}
                  style={[
                    styles.bubble,
                    isMine ? styles.myBubble : styles.peerBubble,
                  ]}
                >
                  {msg.image_url ? (
                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() => setFullViewImageUrl(msg.image_url || null)}
                    >
                      <Image
                        source={{ uri: msg.image_url }}
                        style={styles.chatImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  ) : null}
                  {msg.body ? (
                    <Text
                      style={[
                        styles.bubbleText,
                        isMine ? styles.myBubbleText : styles.peerBubbleText,
                      ]}
                    >
                      {msg.body}
                    </Text>
                  ) : null}

                  <View style={styles.metaRow}>
                    <Text
                      style={[
                        styles.metaTime,
                        isMine ? styles.myMetaTime : styles.peerMetaTime,
                      ]}
                    >
                      {formatMessageDateTime(msg.created_at)}
                    </Text>
                    {isMine ? (
                      isRead ? (
                        <CheckCheck size={13} color="#38bdf8" strokeWidth={2.5} />
                      ) : msg.id ? (
                        <CheckCheck
                          size={13}
                          color="rgba(255, 255, 255, 0.72)"
                          strokeWidth={2.2}
                        />
                      ) : (
                        <Check size={12} color="rgba(255, 255, 255, 0.72)" strokeWidth={2.2} />
                      )
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {selectedImage && (
        <View style={styles.previewBar}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setFullViewImageUrl(selectedImage.uri)}
          >
            <Image source={{ uri: selectedImage.uri }} style={styles.previewThumb} />
          </TouchableOpacity>
          <Text style={styles.previewLabel}>Compressed photo ready to send</Text>
          <TouchableOpacity
            onPress={() => setSelectedImage(null)}
            style={styles.clearPreviewBtn}
          >
            <X size={16} color="#334155" />
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.composerBar, { paddingBottom: bottomPad }]}>
        <TouchableOpacity
          onPress={handlePickPhoto}
          disabled={sending}
          style={styles.iconBtn}
          activeOpacity={0.8}
        >
          <ImagePlus size={20} color="#2563eb" />
        </TouchableOpacity>

        <TextInput
          value={draftText}
          onChangeText={(t) => setDraftText(t.slice(0, 1000))}
          placeholder="Type a message..."
          placeholderTextColor="#94a3b8"
          multiline
          style={styles.textInput}
        />

        <TouchableOpacity
          onPress={handleSend}
          disabled={sending || (!draftText.trim() && !selectedImage)}
          style={[
            styles.sendBtn,
            (sending || (!draftText.trim() && !selectedImage)) && styles.sendBtnDisabled,
          ]}
          activeOpacity={0.85}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Send size={18} color="#ffffff" />
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={!!fullViewImageUrl}
        transparent
        animationType="fade"
        onRequestClose={() => setFullViewImageUrl(null)}
      >
        <View style={styles.fullViewBackdrop}>
          <TouchableOpacity
            style={[styles.fullViewCloseBtn, { top: Math.max(insets.top, 16) + 8 }]}
            onPress={() => setFullViewImageUrl(null)}
            activeOpacity={0.85}
          >
            <X size={22} color="#ffffff" />
          </TouchableOpacity>

          {fullViewImageUrl ? (
            <ScrollView
              contentContainerStyle={styles.fullViewScrollContent}
              maximumZoomScale={3}
              minimumZoomScale={1}
              centerContent
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
            >
              <Image
                source={{ uri: fullViewImageUrl }}
                style={styles.fullViewImage}
                resizeMode="contain"
              />
            </ScrollView>
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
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
  topTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  topSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  centerLoader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  messagesList: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    padding: 16,
    gap: 10,
  },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    marginTop: 20,
  },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  bubble: {
    maxWidth: '78%',
    borderRadius: 16,
    padding: 10,
    gap: 4,
  },
  myBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#2563eb',
  },
  peerBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chatImage: {
    width: 210,
    height: 160,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
  },
  bubbleText: { fontSize: 13, lineHeight: 18 },
  myBubbleText: { color: '#ffffff' },
  peerBubbleText: { color: '#0f172a' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 1,
  },
  metaTime: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '500',
  },
  myMetaTime: { color: 'rgba(255, 255, 255, 0.82)' },
  peerMetaTime: { color: '#64748b' },
  previewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#eff6ff',
    borderTopWidth: 1,
    borderTopColor: '#bfdbfe',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  previewThumb: { width: 42, height: 42, borderRadius: 8 },
  previewLabel: { flex: 1, fontSize: 12, fontWeight: '600', color: '#1e3a8a' },
  clearPreviewBtn: { padding: 4 },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#93c5fd' },
  fullViewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullViewCloseBtn: {
    position: 'absolute',
    right: 18,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullViewScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  fullViewImage: {
    width: 360,
    height: 540,
  },
});