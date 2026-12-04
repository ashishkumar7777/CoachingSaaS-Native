import React from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { OwnerDashboardScreen } from './src/screens/owner/OwnerDashboardScreen';
import { TeacherDashboardScreen } from './src/screens/TeacherDashboardScreen';
import { StudentDashboardScreen } from './src/screens/StudentDashboardScreen';

const RootNavigator: React.FC = () => {
  const { currentUser, isLoading } = useAuth();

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
    return <OwnerDashboardScreen />;
  }

  if (currentUser.role === 'teacher') {
    return <TeacherDashboardScreen />;
  }

  if (currentUser.role === 'student') {
    return <StudentDashboardScreen />;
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