import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { OwnerDashboardScreen } from './src/screens/OwnerDashboardScreen';
import { TeacherDashboardScreen } from './src/screens/TeacherDashboardScreen';
import { StudentDashboardScreen } from './src/screens/StudentDashboardScreen';

export interface NotificationTapPayload {
  screen?: 'chat' | 'notices' | string;
  threadId?: string;
  noticeId?: string;
  instituteId?: string;
  tappedAt?: number;
}

const RootNavigator: React.FC = () => {
  const { currentUser, isLoading } = useAuth();
  const [pendingNotification, setPendingNotification] =
    useState<NotificationTapPayload | null>(null);

  const lastHandledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;

      const data = response.notification?.request?.content?.data as
        | Record<string, any>
        | undefined;
      if (!data?.screen) return;

      const threadId = data.threadId ?? data.thread_id;
      const noticeId = data.noticeId ?? data.notice_id;
      const instituteId = data.instituteId ?? data.institute_id;

      const eventKey = `${response.notification.request.identifier}:${String(
        threadId ?? noticeId ?? ''
      )}`;
      if (lastHandledKeyRef.current === eventKey) return;
      lastHandledKeyRef.current = eventKey;

      setPendingNotification({
        screen: String(data.screen),
        threadId: threadId ? String(threadId) : undefined,
        noticeId: noticeId ? String(noticeId) : undefined,
        instituteId: instituteId ? String(instituteId) : undefined,
        tappedAt: Date.now(),
      });

      void Notifications.clearLastNotificationResponseAsync?.();
    };

    // Cold start (app opened by tapping a notification)
    void Notifications.getLastNotificationResponseAsync().then(handleResponse);

    // Foreground / background tap
    const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);

    return () => {
      sub.remove();
    };
  }, []);

  const clearPendingNotification = () => {
    setPendingNotification(null);
  };

  if (isLoading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#4f46e5" />
      </View>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  if (currentUser.role === 'owner') {
    return (
      <OwnerDashboardScreen
        pendingNotification={pendingNotification}
        onNotificationHandled={clearPendingNotification}
      />
    );
  }

  if (currentUser.role === 'teacher') {
    return (
      <TeacherDashboardScreen
        pendingNotification={pendingNotification}
        onNotificationHandled={clearPendingNotification}
      />
    );
  }

  if (currentUser.role === 'student') {
    return (
      <StudentDashboardScreen
        pendingNotification={pendingNotification}
        onNotificationHandled={clearPendingNotification}
      />
    );
  }

  return <LoginScreen />;
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
});