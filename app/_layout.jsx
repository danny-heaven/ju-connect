import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function Layout() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
    <Stack screenOptions={{
      headerTitleStyle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1aa4ffff',
      }
    }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    
    </Stack>
    </SafeAreaView>
  );
}
