import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { ChatScreen } from '@/screens/chat/ChatScreen';
import { LoginScreen } from '@/screens/auth/LoginScreen';
import { useAuth } from '@/auth/AuthProvider';
import { colors } from '@/utils/theme';

export default function HomeRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={styles.loading}>
        <Image
          source={require('../../assets/images/talk-r-splash-theme.png')}
          style={styles.splashLogo}
          contentFit="contain"
          accessibilityLabel="Talk R"
        />
      </View>
    );
  }
  return user ? <ChatScreen /> : <LoginScreen />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryDark },
  splashLogo: { width: 260, height: 113 },
});
